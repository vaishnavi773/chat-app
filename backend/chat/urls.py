from django.urls import path

from . import views

urlpatterns = [
    path("conversations/", views.ConversationListView.as_view(), name="conversations"),
    path("messages/<int:user_id>/", views.MessageHistoryView.as_view(), name="messages"),
    path("calls/", views.CallHistoryView.as_view(), name="calls"),
]
