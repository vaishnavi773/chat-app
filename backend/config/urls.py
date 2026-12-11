from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404
from django.urls import include, path, re_path
from django.views.static import serve


def spa(request, path=""):
    """Serve the built React app (frontend/dist) for any non-API URL."""
    dist = settings.FRONTEND_DIST
    candidate = (dist / path).resolve()
    if path and candidate.is_file() and dist.resolve() in candidate.parents:
        return FileResponse(open(candidate, "rb"))
    index = dist / "index.html"
    if not index.exists():
        raise Http404("Frontend not built. Run `npm run build` in frontend/, or use the Vite dev server.")
    return FileResponse(open(index, "rb"), content_type="text/html")


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path("api/chat/", include("chat.urls")),
    # Uploaded avatars. Fine for a demo; use object storage / a CDN in production.
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    re_path(r"^(?!api/|admin/|media/|ws/)(?P<path>.*)$", spa),
]
