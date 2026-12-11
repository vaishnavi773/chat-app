from datetime import date

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from chat.presence import presence

User = get_user_model()

MAX_INTERESTS = 10


def public_user_dict(user):
    """Plain-dict representation, used outside DRF (e.g. in WebSocket events)."""
    return PublicUserSerializer(user).data


class PublicUserSerializer(serializers.ModelSerializer):
    """What other people can see about a user."""

    name = serializers.CharField(read_only=True)
    age = serializers.IntegerField(read_only=True)
    avatar = serializers.SerializerMethodField()
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "display_name", "name", "bio", "avatar", "gender",
            "age", "location", "interests", "is_online", "last_seen",
        ]

    def get_avatar(self, obj):
        return obj.avatar.url if obj.avatar else None

    def get_is_online(self, obj):
        return presence.is_online(obj.id)


class ProfileSerializer(PublicUserSerializer):
    """The logged-in user's own, editable profile."""

    avatar_upload = serializers.ImageField(write_only=True, required=False, allow_null=True)
    remove_avatar = serializers.BooleanField(write_only=True, required=False)

    class Meta(PublicUserSerializer.Meta):
        fields = PublicUserSerializer.Meta.fields + ["email", "birth_date", "avatar_upload", "remove_avatar"]
        read_only_fields = ["username", "last_seen"]

    def validate_email(self, value):
        qs = User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk if self.instance else None)
        if qs.exists():
            raise serializers.ValidationError("This email is already in use.")
        return value.lower()

    def validate_birth_date(self, value):
        if value and value > date.today():
            raise serializers.ValidationError("Birth date cannot be in the future.")
        return value

    def validate_interests(self, value):
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise serializers.ValidationError("Interests must be a list of strings.")
        cleaned = []
        for v in value:
            v = v.strip()[:30]
            if v and v.lower() not in (c.lower() for c in cleaned):
                cleaned.append(v)
        return cleaned[:MAX_INTERESTS]

    def validate_avatar_upload(self, value):
        if value and value.size > settings.MAX_AVATAR_BYTES:
            raise serializers.ValidationError("Image must be smaller than 3 MB.")
        return value

    def update(self, instance, validated_data):
        upload = validated_data.pop("avatar_upload", None)
        if validated_data.pop("remove_avatar", False) and instance.avatar:
            instance.avatar.delete(save=False)
            instance.avatar = None
        if upload:
            if instance.avatar:
                instance.avatar.delete(save=False)
            instance.avatar = upload
        return super().update(instance, validated_data)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    class Meta:
        model = User
        fields = ["username", "email", "password", "display_name", "gender", "birth_date"]
        extra_kwargs = {"display_name": {"required": True, "allow_blank": False}}

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.lower()

    def validate_birth_date(self, value):
        if value:
            age = User(birth_date=value).age
            if age < 18:
                raise serializers.ValidationError("You must be at least 18 years old.")
        return value

    def validate(self, attrs):
        validate_password(attrs["password"], User(username=attrs.get("username"), email=attrs.get("email")))
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(help_text="Username or email")
    password = serializers.CharField(style={"input_type": "password"})
