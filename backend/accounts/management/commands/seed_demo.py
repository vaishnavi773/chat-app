from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from chat.models import Message

User = get_user_model()

DEMO_PASSWORD = "VibeDemo#2026"

PEOPLE = [
    ("alice", "Alice", "female", 26, "Kochi", ["Travel", "Coffee", "Photography"], "Chasing sunsets and good coffee ☕"),
    ("bob", "Bob", "male", 29, "Bengaluru", ["Football", "Gaming", "Music"], "Weekend footballer, weekday coder."),
    ("carol", "Carol", "female", 24, "Mumbai", ["Dance", "Books", "Yoga"], "Bookworm who dances like nobody's watching."),
    ("dev", "Dev", "male", 31, "Delhi", ["Cooking", "Movies", "Hiking"], "I'll cook, you pick the movie."),
    ("sam", "Sam", "other", 27, "Chennai", ["Art", "Music", "Cats"], "Painter, playlist curator, cat parent."),
]


class Command(BaseCommand):
    help = "Create demo users (and a short conversation) for trying out the app."

    def handle(self, *args, **options):
        users = {}
        for username, name, gender, age, city, interests, bio in PEOPLE:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "email": f"{username}@demo.vibe",
                    "display_name": name,
                    "gender": gender,
                    "birth_date": date.today() - timedelta(days=age * 365 + 30),
                    "location": city,
                    "interests": interests,
                    "bio": bio,
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
            users[username] = user

        alice, bob = users["alice"], users["bob"]
        if not Message.objects.filter(sender=alice, recipient=bob).exists():
            now = timezone.now()
            convo = [
                (alice, bob, "Hey Bob! 👋 Saw you're into football too"),
                (bob, alice, "Hi Alice! Yes, every Sunday. You play?"),
                (alice, bob, "Only on FIFA 😄 Want to hop on a video call later?"),
            ]
            for i, (s, r, text) in enumerate(convo):
                m = Message.objects.create(sender=s, recipient=r, content=text)
                Message.objects.filter(pk=m.pk).update(created_at=now - timedelta(minutes=10 - i))

        self.stdout.write(self.style.SUCCESS(
            f"Demo users ready: {', '.join(users)} — password: {DEMO_PASSWORD}"
        ))
