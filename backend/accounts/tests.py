from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

User = get_user_model()


class AuthApiTests(APITestCase):
    def register(self, **overrides):
        data = {
            "username": "neo", "email": "neo@example.com", "password": "Sup3r-secret!",
            "display_name": "Neo", "birth_date": "1995-05-05", "gender": "male",
        }
        data.update(overrides)
        return self.client.post("/api/auth/register/", data, format="json")

    def test_register_returns_token_and_profile(self):
        res = self.register()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertIn("token", res.data)
        self.assertEqual(res.data["user"]["display_name"], "Neo")
        self.assertEqual(res.data["user"]["age"] >= 18, True)

    def test_register_rejects_duplicate_email_and_minors(self):
        self.register()
        res = self.register(username="other", email="NEO@example.com")
        self.assertEqual(res.status_code, 400)
        self.assertIn("email", res.data)
        res = self.register(username="kid", email="kid@example.com", birth_date="2015-01-01")
        self.assertIn("birth_date", res.data)

    def test_login_with_username_or_email(self):
        self.register()
        for ident in ("neo", "neo@example.com"):
            res = self.client.post("/api/auth/login/", {"username": ident, "password": "Sup3r-secret!"}, format="json")
            self.assertEqual(res.status_code, 200, res.data)
        res = self.client.post("/api/auth/login/", {"username": "neo", "password": "wrong"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_profile_update_and_people_list(self):
        token = self.register().data["token"]
        User.objects.create_user("trinity", "t@example.com", "pw-12345678", display_name="Trinity")
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")

        res = self.client.patch("/api/auth/me/", {"bio": "Hello", "interests": ["Code", "code", " Kung fu "]}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["interests"], ["Code", "Kung fu"])

        res = self.client.get("/api/users/")
        self.assertEqual([u["username"] for u in res.data], ["trinity"])

    def test_multipart_profile_update_with_avatar(self):
        import io
        import json

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        token = self.register().data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        buf = io.BytesIO()
        Image.new("RGB", (10, 10), "red").save(buf, "PNG")
        upload = SimpleUploadedFile("me.png", buf.getvalue(), content_type="image/png")
        res = self.client.patch(
            "/api/auth/me/",
            {"bio": "multi", "birth_date": "", "interests": json.dumps(["Art"]), "avatar_upload": upload},
            format="multipart",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["interests"], ["Art"])
        self.assertIsNone(res.data["birth_date"])
        self.assertTrue(res.data["avatar"].startswith("/media/avatars/"))
        User.objects.get(username="neo").avatar.delete(save=False)

    def test_endpoints_require_auth(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.client.get("/api/chat/conversations/").status_code, 401)
