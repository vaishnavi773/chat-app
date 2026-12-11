from django.contrib import admin

from .models import Call, Message


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ("sender", "recipient", "content", "created_at", "read_at")
    list_filter = ("created_at",)
    search_fields = ("content", "sender__username", "recipient__username")


@admin.register(Call)
class CallAdmin(admin.ModelAdmin):
    list_display = ("caller", "callee", "call_type", "status", "created_at", "answered_at", "ended_at")
    list_filter = ("call_type", "status")
