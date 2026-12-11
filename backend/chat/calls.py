"""In-memory registry of calls that are ringing or in progress.

Media never touches the server: browsers talk peer-to-peer over WebRTC. The
server only relays signaling (offer / answer / ICE candidates) between the two
specific browser tabs taking part, which is why each call remembers the
channel name of the caller's tab and, once answered, the callee's tab.
"""
from dataclasses import dataclass
from threading import Lock


@dataclass
class ActiveCall:
    id: str
    caller_id: int
    callee_id: int
    call_type: str
    caller_channel: str
    callee_channel: str | None = None

    @property
    def answered(self):
        return self.callee_channel is not None

    def involves(self, user_id):
        return user_id in (self.caller_id, self.callee_id)

    def peer_of(self, user_id):
        return self.callee_id if user_id == self.caller_id else self.caller_id

    def peer_channel(self, channel_name):
        """The other participant's channel (None if the callee hasn't answered)."""
        return self.callee_channel if channel_name == self.caller_channel else self.caller_channel


class CallRegistry:
    def __init__(self):
        self._calls: dict[str, ActiveCall] = {}
        self._lock = Lock()

    def add(self, call: ActiveCall):
        with self._lock:
            self._calls[call.id] = call

    def get(self, call_id) -> ActiveCall | None:
        return self._calls.get(str(call_id))

    def pop(self, call_id) -> ActiveCall | None:
        with self._lock:
            return self._calls.pop(str(call_id), None)

    def is_busy(self, user_id) -> bool:
        return any(c.involves(user_id) for c in list(self._calls.values()))

    def for_channel(self, channel_name):
        return [c for c in list(self._calls.values()) if channel_name in (c.caller_channel, c.callee_channel)]

    def unanswered_for_callee(self, user_id):
        return [c for c in list(self._calls.values()) if c.callee_id == user_id and not c.answered]

    def clear(self):
        with self._lock:
            self._calls.clear()


calls = CallRegistry()
