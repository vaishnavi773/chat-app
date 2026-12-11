# Vibe: real-time chat, voice and video calling

Vibe is a social and dating style app, inspired by [Wibe Chat](https://wibechat.com/). People create a profile, see everyone else in the app in their chat list, chat in real time, and start **one-to-one voice or video calls**. Calls have proper incoming and outgoing screens with accept and decline.

It is built with **Django + Django Channels** (backend) and **React** (frontend). Calls use **WebRTC** in the browser.

| Chat | Incoming call | Video call |
|---|---|---|
| ![chat](docs/screenshots/chat.png) | ![incoming](docs/screenshots/incoming-call.png) | ![video](docs/screenshots/video-call.png) |

| Call history | Sign up |
|---|---|
| ![calls](docs/screenshots/calls.png) | ![register](docs/screenshots/register.png) |

> The video call screenshot was taken by an automated test. It shows Chrome's built-in fake camera, which is why it is green. With a real webcam you see the other person.

---

## 1. Requirements checklist

| Requirement | Where it is |
|---|---|
| **User registration & login** | Sign up and log in with username **or** email. Token auth. Password strength rules. Must be 18 or older. |
| **Profile creation & management** | *Me* tab: photo upload and remove, display name, bio, gender, birthday (age is calculated), city, and up to 10 interests. Other people see a public profile page. |
| **Real-time one-to-one messaging** | WebSocket. Messages appear instantly in every open tab of both users. |
| **Message history** | Stored in the database. Loads the latest 50, then more as you scroll up. |
| **Online / offline status** | Green dot, "Online" or "Last seen 5m ago", updated live. Multiple tabs per user are handled. |
| **One-to-one audio calling** | WebRTC voice call with mute. |
| **One-to-one video calling** | WebRTC video call with your own camera in a picture-in-picture box, mute and camera on/off. |
| **Incoming & outgoing call UI** | The caller sees "Calling… → Ringing…" and hears a ringback tone. The callee sees a full-screen incoming-call card with a ringtone. |
| **Accept / reject** | Accept, Decline, Cancel (before it's answered) and Hang up. If nobody answers in 30 s the call stops on its own. Calling someone who is offline or busy gives a clear message. |
| **Extras** | Typing indicator, read receipts (✓ sent, blue ✓✓ read), unread badges, call history with call-back, a People list in the sidebar for starting new chats, search, emoji picker, automatic reconnect, mobile layout. |

---

## 2. Technology stack

| Layer | Technology | Why |
|---|---|---|
| Backend API | **Python 3.11, Django 5.2, Django REST Framework** | Auth, profiles, history, and the admin panel. |
| Real-time | **Django Channels 4 + Daphne (ASGI)** | WebSockets for chat, presence, typing, read receipts and call signaling. |
| Database | **SQLite** (any Django database works) | No setup needed. Switch to PostgreSQL with one setting. |
| Calls | **WebRTC** (browser) + public **STUN** server | Audio and video go browser to browser. The server only relays signaling. |
| Frontend | **React 19, React Router 7, Vite 7** | Plain CSS with no UI library, inline SVG icons, and ringtones generated with the Web Audio API. |
| Tests | Django test runner (REST + WebSocket), Node smoke test, **Puppeteer** browser test | The browser test runs a real video call between two browsers. |

The app does not depend on any paid or sign-up service. Everything runs locally.

---

## 3. AI development tools used

The application was built with **Claude Code** (Anthropic's AI coding agent, model Claude Opus 5.5), used from VS Code.

* **Requirements analysis.** Claude read the assignment and the Wibe Chat website and developer docs. From them it took the concepts this app follows: presence, typing, read receipts, call states, and the incoming-call screen being the app's job.
* **Architecture and planning.** It chose the stack and designed the WebSocket event protocol and the call state machine.
* **Code generation.** It wrote the backend, the frontend, styling and documentation.
* **Testing and verification.** It wrote and ran the Django unit tests and a live WebSocket smoke test. It also ran a **headless two-browser Chrome test** that logs in through the UI, chats, checks read receipts, and places a real WebRTC video call (with a fake camera). It fixed the issues those tests found and reviewed screenshots to polish the UI.

---

## 4. Quick start (local)

**You need** Python 3.10+ and Node.js 18+.

### Windows (PowerShell)

```powershell
# 1) Backend
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python manage.py migrate
.\.venv\Scripts\python manage.py seed_demo          # optional demo users
# 2) Frontend (new terminal, from the project root)
cd frontend
npm install
npm run build
# 3) Run (back in backend/)
.\.venv\Scripts\python manage.py runserver
```

### macOS / Linux

```bash
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_demo
(cd ../frontend && npm install && npm run build)
.venv/bin/python manage.py runserver
```

Open **http://localhost:8000**. Django serves the built React app, the API and the WebSocket from one address.

**Developing the frontend?** Run `npm run dev` in `frontend/` and open http://localhost:5173 for hot reload. Vite forwards `/api`, `/ws` and `/media` to Django on port 8000.

### Demo accounts

`python manage.py seed_demo` creates **alice, bob, carol, dev, sam** (all with password **`VibeDemo#2026`**) and a short chat between Alice and Bob.

### Trying chat and calls on one computer

Each **browser tab keeps its own login**, so:

1. In tab 1, log in as **alice**.
2. In tab 2 (or another browser), log in as **bob**.
3. Alice opens *Chats → Bob*, sends a message, then presses the 📞 or 🎥 button. Bob's tab rings. Accept it.

The browser asks for microphone and camera permission. Allow it.

### Trying it between two devices (phone, another laptop)

Browsers only allow camera and microphone on **HTTPS** or `localhost`. To test across devices, put the local server behind an HTTPS tunnel. For example:

```bash
ngrok http 8000          # or: cloudflared tunnel --url http://localhost:8000
```

Then start Django with the tunnel host allowed:

```powershell
$env:DJANGO_ALLOWED_HOSTS="localhost,127.0.0.1,your-subdomain.ngrok-free.app"
$env:DJANGO_CSRF_TRUSTED_ORIGINS="https://your-subdomain.ngrok-free.app"
.\.venv\Scripts\python manage.py runserver
```

On the same Wi-Fi this works with the default STUN server. Across mobile data or strict corporate networks, WebRTC may need a TURN server (see `ICE_SERVERS` below).

---

## 5. Running the tests

```bash
# Backend unit + WebSocket tests (12 tests)
cd backend && .venv/Scripts/python manage.py test      # macOS/Linux: .venv/bin/python

# End-to-end (needs the server running with seed_demo data)
cd e2e && npm install
npm run smoke      # API + WebSocket: login, presence, chat, typing, read, call accept/reject/end
npm run browser    # two headless Chrome sessions: UI login, chat, read receipts, a real WebRTC video call
                   # set CHROME_PATH if Chrome isn't in the default Windows location
```

---

## 6. Architecture

```
┌──────────────── Browser (React) ────────────────┐            ┌──────────── Django (ASGI / Daphne) ────────────┐
│ AuthContext   → REST: login, register, profile  │── HTTPS ──▶│ accounts/  User model, DRF views, token auth   │
│ ChatContext   → conversations, history, unread  │            │ chat/views REST: conversations, history, calls │
│ SocketContext → one WebSocket per tab ──────────┼──── WS ───▶│ chat/consumers.RealtimeConsumer                │
│ CallContext   → call state machine + WebRTC     │            │   ├─ chat.send / typing / read → DB + fan-out  │
│                                                 │            │   ├─ presence (online/offline)                 │
│      ▲ audio/video (peer-to-peer, WebRTC)       │            │   └─ call.invite/accept/reject/end/signal      │
└──────┼──────────────────────────────────────────┘            │ Channel layer: in-memory (Redis optional)      │
       ▼                                                       │ SQLite: users, messages, call log              │
 the other user's browser                                      └────────────────────────────────────────────────┘
```

* **One WebSocket per tab** carries everything real-time. Each socket joins a per-user group (`user_<id>`), so all of a user's tabs stay in sync.
* **Presence.** A user is online while at least one tab is connected. When the last tab closes, `last_seen` is saved and everyone is told.
* **Calls.** The server keeps a small registry of ringing and active calls. It knows **which tab** answered, relays SDP and ICE only between the two tabs in the call, refuses calls to busy or offline users, and hangs up a call if a tab disconnects. Every call attempt is saved (`completed`, `missed`, `rejected`, `busy`) with timestamps and duration.

### Call flow

```mermaid
sequenceDiagram
    participant A as Alice (caller)
    participant S as Django Channels
    participant B as Bob (callee)
    A->>A: getUserMedia (mic/camera)
    A->>S: call.invite {to: Bob, call_type}
    S-->>A: call.ringing {call_id}
    S-->>B: call.incoming {call_id, caller}
    Note over B: Ringtone + Accept / Decline
    alt Bob accepts
        B->>B: getUserMedia, create RTCPeerConnection
        B->>S: call.accept
        S-->>A: call.accepted
        A->>S: call.signal {sdp: offer}
        S-->>B: call.signal (relayed)
        B->>S: call.signal {sdp: answer}
        S-->>A: call.signal (relayed)
        A-->>B: ICE candidates both ways (relayed)
        A<<->>B: Audio / video, peer-to-peer
        A->>S: call.end
        S-->>B: call.ended
    else Bob declines
        B->>S: call.reject
        S-->>A: call.rejected
    end
```

### WebSocket protocol (`/ws/?token=<auth token>`)

| Client → server | Server → client |
|---|---|
| `chat.send {to, content, client_id}` | `chat.message {message, client_id}` (sent to both users) |
| `chat.typing {to}` | `chat.typing {user_id}` |
| `chat.read {user_id}` | `chat.read {reader, partner, read_at}` |
| `call.invite {to, call_type}` | `call.ringing`, `call.incoming`, `call.busy`, `call.unavailable` |
| `call.accept / call.reject {call_id}` | `call.accepted`, `call.rejected`, `call.dismissed` (other tabs) |
| `call.cancel / call.end {call_id}` | `call.cancelled`, `call.ended {reason}` |
| `call.signal {call_id, signal}` | `call.signal {signal}` (SDP offer/answer or ICE candidate) |
| | `presence {user_id, online, last_seen}`, `error {message}` |

### REST API (`Authorization: Token <key>`)

| Method & path | Purpose |
|---|---|
| `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/logout/` | Account and session |
| `GET / PATCH /api/auth/me/` | Your own profile. Accepts JSON or multipart (photo upload) |
| `GET /api/users/?search=`, `GET /api/users/<id>/` | People list (everyone else), public profiles |
| `GET /api/chat/conversations/` | Chat list with last message and unread count |
| `GET /api/chat/messages/<user_id>/?before=<id>&limit=50` | Message history, paged backwards |
| `GET /api/chat/calls/` | Call history |
| `GET /api/config/` | ICE (STUN/TURN) servers for WebRTC |

---

## 7. Project structure

```
backend/
  config/          settings (env-driven), ASGI routing, URL conf (also serves the built React app)
  accounts/        custom User model + profile fields, serializers, auth/profile/people views, seed_demo command, tests
  chat/            Message & Call models, RealtimeConsumer (WebSocket), presence & call registries,
                   token-auth WebSocket middleware, REST views, tests
frontend/src/
  api/client.js    fetch wrapper (token, readable error messages)
  context/         AuthContext, SocketContext (auto-reconnect), ChatContext (reducer), CallContext (WebRTC)
  components/      AppLayout, ConversationList, ChatWindow, CallOverlay, Avatar, Icons
  pages/           Auth, Chats, Calls, Profile, UserPage
  utils/           date/time formatting, synthesized ringtones
e2e/               live smoke test + two-browser Puppeteer test
docs/screenshots/  screenshots used in this README
```

---

## 8. Configuration & deployment

All settings come from environment variables (see `backend/config/settings.py`):

| Variable | Default | Meaning |
|---|---|---|
| `DJANGO_SECRET_KEY` | dev key | **Set this in production** |
| `DJANGO_DEBUG` | `true` | Set `false` in production |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,[::1]` | Comma-separated host names |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | – | e.g. `https://vibe.example.com` |
| `ICE_SERVERS` | Google STUN | JSON list. Add TURN for strict NATs, e.g. `[{"urls":"turn:turn.example.com:3478","username":"u","credential":"p"}]` |
| `REDIS_URL` | – | Use Redis for the channel layer (install `channels-redis`) |
| `SQLITE_PATH` | `backend/db.sqlite3` | Database file location |

**Deploying** to any host that runs Python and supports WebSockets (Render, Railway, Fly.io, a VPS):

```bash
cd frontend && npm ci && npm run build
cd ../backend && pip install -r requirements.txt && python manage.py migrate
daphne -b 0.0.0.0 -p $PORT config.asgi:application
```

The host must serve the app over HTTPS, or browsers will block the camera and microphone.

---

## 9. Design decisions & known limitations

* **Peer-to-peer media** keeps the server light and private. Without a TURN server, some networks (symmetric NAT, strict firewalls) cannot connect a call. The app then shows "Call connection failed". Adding TURN credentials through `ICE_SERVERS` fixes this.
* **Presence and active-call state live in process memory.** That is correct for one server process, which is the default here. To run several processes, use `REDIS_URL` and move these two small registries (`chat/presence.py`, `chat/calls.py`, which share the same interface) to Redis.
* **Login is per tab** (sessionStorage) so one computer can demo two users. Switch to localStorage in `frontend/src/api/client.js` for "stay logged in" across tabs.
* **Not in scope:** group chat, media messages, push notifications for calls when the app is closed, blocking and reporting. The models and event protocol were designed so these can be added.
