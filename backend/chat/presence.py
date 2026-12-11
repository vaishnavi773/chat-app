"""Tracks who is online.

A user is online while they have at least one open WebSocket (one per browser
tab). State lives in process memory, which is correct for the default
single-process deployment; for several server processes swap this for a
Redis-backed implementation with the same interface.
"""
from collections import defaultdict
from threading import Lock


class PresenceRegistry:
    def __init__(self):
        self._connections = defaultdict(int)
        self._lock = Lock()

    def connect(self, user_id) -> bool:
        """Register a connection. Returns True if the user just came online."""
        with self._lock:
            self._connections[user_id] += 1
            return self._connections[user_id] == 1

    def disconnect(self, user_id) -> bool:
        """Drop a connection. Returns True if the user just went offline."""
        with self._lock:
            if self._connections.get(user_id, 0) <= 1:
                self._connections.pop(user_id, None)
                return True
            self._connections[user_id] -= 1
            return False

    def is_online(self, user_id) -> bool:
        return self._connections.get(user_id, 0) > 0

    def clear(self):
        with self._lock:
            self._connections.clear()


presence = PresenceRegistry()
