from django.contrib.auth import get_user_model
from django.db.models import Count, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import PublicUserSerializer

from .models import Call, Message
from .serializers import CallSerializer, MessageSerializer

User = get_user_model()

DEFAULT_PAGE = 50
MAX_PAGE = 100


class ConversationListView(APIView):
    """Everyone I've exchanged messages with, newest first, with unread counts."""

    def get(self, request):
        me = request.user
        between = Q(sender=me, recipient=OuterRef("pk")) | Q(sender=OuterRef("pk"), recipient=me)
        last = Message.objects.filter(between).order_by("-created_at", "-id")
        unread = (
            Message.objects.filter(sender=OuterRef("pk"), recipient=me, read_at__isnull=True)
            .values("sender").annotate(c=Count("id")).values("c")
        )
        partners = (
            User.objects.filter(
                Q(pk__in=Message.objects.filter(sender=me).values("recipient"))
                | Q(pk__in=Message.objects.filter(recipient=me).values("sender"))
            )
            .annotate(last_message_id=Subquery(last.values("id")[:1]), unread_count=Subquery(unread))
            .order_by("-last_message_id")
        )
        partners = list(partners)
        messages = Message.objects.in_bulk([p.last_message_id for p in partners])
        return Response([
            {
                "user": PublicUserSerializer(p).data,
                "last_message": MessageSerializer(messages[p.last_message_id]).data,
                "unread_count": p.unread_count or 0,
            }
            for p in partners
        ])


class MessageHistoryView(APIView):
    """Message history with one user. Paginate backwards with ?before=<message id>."""

    def get(self, request, user_id):
        other = get_object_or_404(User, pk=user_id)
        me = request.user
        try:
            limit = min(int(request.query_params.get("limit", DEFAULT_PAGE)), MAX_PAGE)
        except ValueError:
            limit = DEFAULT_PAGE
        qs = Message.objects.filter(Q(sender=me, recipient=other) | Q(sender=other, recipient=me))
        before = request.query_params.get("before")
        if before and before.isdigit():
            qs = qs.filter(id__lt=int(before))
        page = list(qs.order_by("-id")[: limit + 1])
        has_more = len(page) > limit
        page = page[:limit][::-1]
        return Response({"results": MessageSerializer(page, many=True).data, "has_more": has_more})


class CallHistoryView(generics.ListAPIView):
    serializer_class = CallSerializer

    def get_queryset(self):
        me = self.request.user
        return Call.objects.filter(Q(caller=me) | Q(callee=me)).select_related("caller", "callee")[:100]
