"""One WebSocket per browser tab carries everything real-time.

Client → server events
    chat.send     {to, content, client_id?}
    chat.typing   {to}
    chat.read     {user_id}                  mark that user's messages to me as read
    call.invite   {to, call_type}            call_type: "audio" | "video"
    call.accept   {call_id}
    call.reject   {call_id}
    call.cancel   {call_id}                  caller gives up before it's answered
    call.end      {call_id}                  hang up an answered call
    call.signal   {call_id, signal}          WebRTC SDP / ICE, relayed to the peer

Server → client events
    chat.message, chat.typing, chat.read, presence,
    call.ringing, call.incoming, call.accepted, call.rejected, call.cancelled,
    call.ended, call.busy, call.unavailable, call.dismissed, call.signal, error
"""
import logging
import uuid

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from django.utils import timezone

from accounts.serializers import public_user_dict

from .calls import ActiveCall, calls
from .models import MAX_MESSAGE_LENGTH, Call, Message
from .presence import presence
from .serializers import message_dict

logger = logging.getLogger(__name__)
User = get_user_model()

PRESENCE_GROUP = "presence"


def user_group(user_id):
    return f"user_{user_id}"


class ClientError(Exception):
    pass


class RealtimeConsumer(AsyncJsonWebsocketConsumer):
    # ------------------------------------------------------------------ lifecycle
    async def connect(self):
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add(user_group(self.user.id), self.channel_name)
        await self.channel_layer.group_add(PRESENCE_GROUP, self.channel_name)
        await self.accept()

        if presence.connect(self.user.id):
            await self.broadcast_presence(online=True, last_seen=None)

    async def disconnect(self, code):
        if not getattr(self, "user", None) or not self.user.is_authenticated:
            return
        await self.channel_layer.group_discard(user_group(self.user.id), self.channel_name)
        await self.channel_layer.group_discard(PRESENCE_GROUP, self.channel_name)

        # A tab that closes mid-call hangs that call up.
        for call in calls.for_channel(self.channel_name):
            await self.finish_call(call, reason="disconnected")

        if presence.disconnect(self.user.id):
            # Last tab gone: nobody can answer calls still ringing for this user.
            for call in calls.unanswered_for_callee(self.user.id):
                await self.finish_call(call, reason="unavailable")
            last_seen = await self.touch_last_seen()
            await self.broadcast_presence(online=False, last_seen=last_seen.isoformat())

    async def receive_json(self, content, **kwargs):
        event_type = content.get("type") if isinstance(content, dict) else None
        handler = self.HANDLERS.get(event_type)
        if handler is None:
            await self.send_error(f"Unknown event type: {event_type!r}")
            return
        try:
            await handler(self, content)
        except ClientError as exc:
            await self.send_error(str(exc), event_type)
        except Exception:  # keep the socket alive whatever happens
            logger.exception("Error handling %s", event_type)
            await self.send_error("Internal error", event_type)

    # ------------------------------------------------------------------ helpers
    async def forward(self, event):
        """Channel-layer handler: push a payload down this socket."""
        await self.send_json(event["payload"])

    async def to_user(self, user_id, payload):
        await self.channel_layer.group_send(user_group(user_id), {"type": "forward", "payload": payload})

    async def to_channel(self, channel_name, payload):
        await self.channel_layer.send(channel_name, {"type": "forward", "payload": payload})

    async def send_error(self, message, event_type=None):
        await self.send_json({"type": "error", "message": message, "event": event_type})

    async def broadcast_presence(self, online, last_seen):
        await self.channel_layer.group_send(
            PRESENCE_GROUP,
            {"type": "forward", "payload": {"type": "presence", "user_id": self.user.id, "online": online, "last_seen": last_seen}},
        )

    async def get_other_user(self, raw_id):
        try:
            user_id = int(raw_id)
        except (TypeError, ValueError):
            raise ClientError("Invalid user id.")
        if user_id == self.user.id:
            raise ClientError("You can't do that with yourself.")
        user = await database_sync_to_async(User.objects.filter(pk=user_id, is_active=True).first)()
        if user is None:
            raise ClientError("User not found.")
        return user

    def get_call(self, data):
        call = calls.get(data.get("call_id"))
        if call is None:
            raise ClientError("This call is no longer active.")
        if not call.involves(self.user.id):
            raise ClientError("Not your call.")
        return call

    # ------------------------------------------------------------------ database
    @database_sync_to_async
    def touch_last_seen(self):
        now = timezone.now()
        User.objects.filter(pk=self.user.pk).update(last_seen=now)
        return now

    @database_sync_to_async
    def create_message(self, recipient, content):
        return message_dict(Message.objects.create(sender=self.user, recipient=recipient, content=content))

    @database_sync_to_async
    def mark_read(self, partner_id):
        now = timezone.now()
        count = Message.objects.filter(sender_id=partner_id, recipient=self.user, read_at__isnull=True).update(read_at=now)
        return count, now

    @database_sync_to_async
    def log_call(self, callee, call_type, status):
        return Call.objects.create(caller=self.user, callee=callee, call_type=call_type, status=status)

    @database_sync_to_async
    def update_call(self, call_id, **fields):
        Call.objects.filter(pk=call_id).update(**fields)

    # ------------------------------------------------------------------ chat
    async def handle_chat_send(self, data):
        recipient = await self.get_other_user(data.get("to"))
        content = str(data.get("content", "")).strip()
        if not content:
            raise ClientError("Message is empty.")
        if len(content) > MAX_MESSAGE_LENGTH:
            raise ClientError(f"Message is longer than {MAX_MESSAGE_LENGTH} characters.")
        message = await self.create_message(recipient, content)
        payload = {"type": "chat.message", "message": message, "client_id": data.get("client_id")}
        await self.to_user(recipient.id, payload)
        await self.to_user(self.user.id, payload)  # echo to all of the sender's tabs

    async def handle_chat_typing(self, data):
        try:
            to = int(data.get("to"))
        except (TypeError, ValueError):
            raise ClientError("Invalid user id.")
        await self.to_user(to, {"type": "chat.typing", "user_id": self.user.id})

    async def handle_chat_read(self, data):
        partner = await self.get_other_user(data.get("user_id"))
        count, now = await self.mark_read(partner.id)
        payload = {"type": "chat.read", "reader": self.user.id, "partner": partner.id, "read_at": now.isoformat()}
        await self.to_user(self.user.id, payload)  # clears unread badges in my other tabs
        if count:
            await self.to_user(partner.id, payload)  # partner sees "seen" ticks

    # ------------------------------------------------------------------ calls
    async def handle_call_invite(self, data):
        callee = await self.get_other_user(data.get("to"))
        call_type = data.get("call_type")
        if call_type not in Call.Type.values:
            raise ClientError("call_type must be 'audio' or 'video'.")
        if calls.is_busy(self.user.id):
            raise ClientError("You are already in a call.")

        if not presence.is_online(callee.id):
            await self.log_call(callee, call_type, Call.Status.MISSED)
            await self.send_json({"type": "call.unavailable", "reason": "offline", "callee_id": callee.id})
            return
        if calls.is_busy(callee.id):
            await self.log_call(callee, call_type, Call.Status.BUSY)
            await self.send_json({"type": "call.busy", "callee_id": callee.id})
            return

        record = await self.log_call(callee, call_type, Call.Status.RINGING)
        call = ActiveCall(
            id=str(record.id), caller_id=self.user.id, callee_id=callee.id,
            call_type=call_type, caller_channel=self.channel_name,
        )
        calls.add(call)
        await self.send_json({"type": "call.ringing", "call_id": call.id, "call_type": call_type, "callee": public_user_dict(callee)})
        await self.to_user(callee.id, {
            "type": "call.incoming", "call_id": call.id, "call_type": call_type, "caller": public_user_dict(self.user),
        })

    async def handle_call_accept(self, data):
        call = self.get_call(data)
        if call.callee_id != self.user.id or call.answered:
            raise ClientError("This call can't be accepted.")
        call.callee_channel = self.channel_name
        await self.update_call(call.id, status=Call.Status.ONGOING, answered_at=timezone.now())
        await self.to_channel(call.caller_channel, {"type": "call.accepted", "call_id": call.id})
        # Stop it ringing in the callee's other tabs.
        await self.to_user(self.user.id, {"type": "call.dismissed", "call_id": call.id, "reason": "answered_elsewhere"})

    async def handle_call_reject(self, data):
        call = self.get_call(data)
        if call.callee_id != self.user.id or call.answered:
            raise ClientError("This call can't be rejected.")
        calls.pop(call.id)
        await self.update_call(call.id, status=Call.Status.REJECTED, ended_at=timezone.now())
        await self.to_channel(call.caller_channel, {"type": "call.rejected", "call_id": call.id})
        await self.to_user(self.user.id, {"type": "call.dismissed", "call_id": call.id, "reason": "rejected"})

    async def handle_call_cancel(self, data):
        call = self.get_call(data)
        if call.caller_id != self.user.id:
            raise ClientError("Only the caller can cancel.")
        await self.finish_call(call, reason="cancelled")

    async def handle_call_end(self, data):
        await self.finish_call(self.get_call(data), reason="hangup")

    async def handle_call_signal(self, data):
        call = self.get_call(data)
        target = call.peer_channel(self.channel_name)
        if not call.answered or target is None:
            raise ClientError("Call is not connected yet.")
        await self.to_channel(target, {"type": "call.signal", "call_id": call.id, "signal": data.get("signal")})

    async def finish_call(self, call, reason):
        """End a call (answered or not), log it, and tell whoever is left."""
        if calls.pop(call.id) is None:
            return  # already finished
        now = timezone.now()
        if call.answered:
            await self.update_call(call.id, status=Call.Status.COMPLETED, ended_at=now)
            other = call.peer_channel(self.channel_name)
            if other:
                await self.to_channel(other, {"type": "call.ended", "call_id": call.id, "reason": reason})
            return

        await self.update_call(call.id, status=Call.Status.MISSED, ended_at=now)
        if self.user.id == call.caller_id:
            await self.to_user(call.callee_id, {"type": "call.cancelled", "call_id": call.id, "reason": reason})
        else:
            await self.to_channel(call.caller_channel, {"type": "call.ended", "call_id": call.id, "reason": reason})

    HANDLERS = {
        "chat.send": handle_chat_send,
        "chat.typing": handle_chat_typing,
        "chat.read": handle_chat_read,
        "call.invite": handle_call_invite,
        "call.accept": handle_call_accept,
        "call.reject": handle_call_reject,
        "call.cancel": handle_call_cancel,
        "call.end": handle_call_end,
        "call.signal": handle_call_signal,
    }
