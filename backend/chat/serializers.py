from rest_framework import serializers

from accounts.serializers import PublicUserSerializer

from .models import Call, Message


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ["id", "sender", "recipient", "content", "created_at", "read_at"]


def message_dict(message):
    return MessageSerializer(message).data


class CallSerializer(serializers.ModelSerializer):
    caller = PublicUserSerializer(read_only=True)
    callee = PublicUserSerializer(read_only=True)
    duration_seconds = serializers.IntegerField(read_only=True)

    class Meta:
        model = Call
        fields = ["id", "caller", "callee", "call_type", "status", "created_at", "answered_at", "ended_at", "duration_seconds"]
