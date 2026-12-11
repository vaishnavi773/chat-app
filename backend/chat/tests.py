from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from config.asgi import application

from .calls import calls
from .models import Call, Message
from .presence import presence

User = get_user_model()


class RealtimeTests(TransactionTestCase):
    def setUp(self):
        presence.clear()
        calls.clear()
        self.alice = User.objects.create_user("alice", "a@x.com", "pw-12345678", display_name="Alice")
        self.bob = User.objects.create_user("bob", "b@x.com", "pw-12345678", display_name="Bob")
        self.tokens = {u.id: Token.objects.create(user=u).key for u in (self.alice, self.bob)}

    async def connect(self, user):
        comm = WebsocketCommunicator(application, f"/ws/?token={self.tokens[user.id]}", headers=[(b"origin", b"http://localhost")])
        connected, _ = await comm.connect()
        self.assertTrue(connected)
        return comm

    async def receive(self, comm, event_type, **match):
        """Read events until one of the given type (and matching fields) arrives."""
        for _ in range(10):
            event = await comm.receive_json_from(timeout=2)
            if event["type"] == event_type and all(event.get(k) == v for k, v in match.items()):
                return event
        self.fail(f"never received {event_type}")

    async def test_rejects_anonymous(self):
        comm = WebsocketCommunicator(application, "/ws/?token=bad", headers=[(b"origin", b"http://localhost")])
        connected, code = await comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4401)

    async def test_chat_message_typing_read_and_presence(self):
        a = await self.connect(self.alice)
        b = await self.connect(self.bob)
        online = await self.receive(a, "presence", user_id=self.bob.id)
        self.assertTrue(online["online"])

        await a.send_json_to({"type": "chat.send", "to": self.bob.id, "content": " hi bob ", "client_id": "c1"})
        received = await self.receive(b, "chat.message")
        echoed = await self.receive(a, "chat.message")
        self.assertEqual(received["message"]["content"], "hi bob")
        self.assertEqual(echoed["client_id"], "c1")

        await b.send_json_to({"type": "chat.typing", "to": self.alice.id})
        self.assertEqual((await self.receive(a, "chat.typing"))["user_id"], self.bob.id)

        await b.send_json_to({"type": "chat.read", "user_id": self.alice.id})
        read = await self.receive(a, "chat.read")
        self.assertEqual(read["reader"], self.bob.id)
        self.assertIsNotNone(await database_sync_to_async(lambda: Message.objects.get().read_at)())

        await b.disconnect()
        offline = await self.receive(a, "presence")
        self.assertEqual((offline["user_id"], offline["online"]), (self.bob.id, False))
        await a.disconnect()

    async def test_full_call_flow(self):
        a = await self.connect(self.alice)
        b = await self.connect(self.bob)

        await a.send_json_to({"type": "call.invite", "to": self.bob.id, "call_type": "video"})
        call_id = (await self.receive(a, "call.ringing"))["call_id"]
        incoming = await self.receive(b, "call.incoming")
        self.assertEqual((incoming["call_id"], incoming["caller"]["id"]), (call_id, self.alice.id))

        await b.send_json_to({"type": "call.accept", "call_id": call_id})
        await self.receive(a, "call.accepted")

        await a.send_json_to({"type": "call.signal", "call_id": call_id, "signal": {"sdp": {"type": "offer", "sdp": "x"}}})
        self.assertEqual((await self.receive(b, "call.signal"))["signal"]["sdp"]["type"], "offer")
        await b.send_json_to({"type": "call.signal", "call_id": call_id, "signal": {"candidate": {"c": 1}}})
        await self.receive(a, "call.signal")

        await b.send_json_to({"type": "call.end", "call_id": call_id})
        self.assertEqual((await self.receive(a, "call.ended"))["reason"], "hangup")
        call = await database_sync_to_async(Call.objects.get)()
        self.assertEqual(call.status, Call.Status.COMPLETED)
        self.assertIsNotNone(call.answered_at)
        await a.disconnect()
        await b.disconnect()

    async def test_reject_busy_and_offline(self):
        a = await self.connect(self.alice)
        await a.send_json_to({"type": "call.invite", "to": self.bob.id, "call_type": "audio"})
        self.assertEqual((await self.receive(a, "call.unavailable"))["reason"], "offline")

        b = await self.connect(self.bob)
        await a.send_json_to({"type": "call.invite", "to": self.bob.id, "call_type": "audio"})
        call_id = (await self.receive(a, "call.ringing"))["call_id"]
        await self.receive(b, "call.incoming")
        await b.send_json_to({"type": "call.reject", "call_id": call_id})
        await self.receive(a, "call.rejected")

        statuses = await database_sync_to_async(lambda: sorted(Call.objects.values_list("status", flat=True)))()
        self.assertEqual(statuses, ["missed", "rejected"])
        await a.disconnect()
        await b.disconnect()

    async def test_caller_disconnect_cancels_ringing_call(self):
        a = await self.connect(self.alice)
        b = await self.connect(self.bob)
        await a.send_json_to({"type": "call.invite", "to": self.bob.id, "call_type": "audio"})
        await self.receive(b, "call.incoming")
        await a.disconnect()
        await self.receive(b, "call.cancelled")
        self.assertFalse(calls.is_busy(self.bob.id))
        await b.disconnect()


class ConversationApiTests(TransactionTestCase):
    def test_conversations_and_history(self):
        me = User.objects.create_user("me", "me@x.com", "pw-12345678")
        u1 = User.objects.create_user("u1", "u1@x.com", "pw-12345678")
        u2 = User.objects.create_user("u2", "u2@x.com", "pw-12345678")
        Message.objects.create(sender=u1, recipient=me, content="old")
        Message.objects.create(sender=me, recipient=u2, content="hey")
        for i in range(3):
            Message.objects.create(sender=u2, recipient=me, content=f"m{i}")

        client = APIClient()
        client.force_authenticate(me)
        convos = client.get("/api/chat/conversations/").data
        self.assertEqual([c["user"]["username"] for c in convos], ["u2", "u1"])
        self.assertEqual([c["unread_count"] for c in convos], [3, 1])
        self.assertEqual(convos[0]["last_message"]["content"], "m2")

        page = client.get(f"/api/chat/messages/{u2.id}/?limit=2").data
        self.assertTrue(page["has_more"])
        self.assertEqual([m["content"] for m in page["results"]], ["m1", "m2"])
        older = client.get(f"/api/chat/messages/{u2.id}/?limit=2&before={page['results'][0]['id']}").data
        self.assertEqual([m["content"] for m in older["results"]], ["hey", "m0"])
        self.assertFalse(older["has_more"])
