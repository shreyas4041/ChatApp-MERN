# Vynora

A full-stack real-time messaging, workspace collaboration, and WebRTC audio/video calling platform built with React, Node.js, Express, MongoDB, Socket.IO, and Tailwind CSS.

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.6-010101?style=flat-square&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-Calls_%26_Meetings-FF6F00?style=flat-square&logo=webrtc&logoColor=white)

---

## Feature Tour

| Feature Area | What It Includes | Key Screens / Routes |
| :--- | :--- | :--- |
| **1:1 & Group Chat** | Real-time Socket.IO messaging, replies, threaded discussions, forwarding, editing, typing indicators, `@mentions`, pinned & starred messages, **Saved Messages**, search filters (sender, type, date), drafts, custom chat folders, wallpapers, and `All / Personal / Work` sidebar filtering | `/chat` |
| **Workspaces & Channels** | Public/private channels, workspace roles (`owner`, `admin`, `member`, `guest`), custom emojis, **Single-Channel Guest Access** (join one channel via invite link without full workspace access), and channel archiving | `/chat` |
| **Channel Collaboration** | **Persistent Notes & Shared Checklists** with assignees, due dates and a **My tasks** view, **Per-Channel Notification Levels** (`All` / `Mentions & Keywords` / `Muted`) + custom keyword alerts, slash commands (`/meet`, `/poll`, `/remind`, `/shrug`), and **Incoming & Outgoing Webhooks** (HMAC-SHA256 signed) | `/chat` (Channel Info) |
| **Voice & Media** | Hold-to-record voice notes with waveform + `1x`/`1.5x`/`2x` playback, **Voice Note Transcription** (Web Speech API + editable transcripts), **Inline Message Translation** (`EN`, `HI`, `GU`, `ES`, `FR`), GIFs/stickers, polls (anonymous voting, auto-close), automatic photo compression, and 25 MB attachments | `/chat` |
| **Calls & Meetings** | 1:1 WebRTC calls (call waiting, hold/swap, escalate to meeting, Picture-in-Picture), mesh/LiveKit-ready group rooms (`/meet/:code`), shared whiteboard, **Push-to-Talk (`Space`)**, attendance tracking, and **`.ics` Calendar Invites** (daily/weekly recurrence) | `/calls`, `/meetings`, `/meet/:code` |
| **Recordings Vault** | Local `.webm` call & meeting recordings saved in `backend/uploads/recordings` with playback, download, email link sharing, and editable **Recording Transcripts** | `/calls?tab=recordings` |
| **Stories, Safety & Admin** | 24-hour friend stories, privacy & Do-Not-Disturb hours, blocking/reporting, active sessions, account data export/deletion, and Admin moderation console | `/people`, `/settings`, `/admin` |

---

## Screenshots

| Landing Page | Login & Animated Preview |
| :---: | :---: |
| ![Vynora Landing](./docs/screenshots/home-landing.png) | ![Vynora Login](./docs/screenshots/auth-login.png) |

| Chat Workspace (Dot Grid & Shared Notes) | Meetings & Scheduling |
| :---: | :---: |
| ![Chat Workspace](./docs/screenshots/chat-workspace.png) | ![Meetings](./docs/screenshots/meetings-page.png) |

| Calls & Recordings | People & Contacts |
| :---: | :---: |
| ![Calls](./docs/screenshots/calls-page.png) | ![People](./docs/screenshots/people-page.png) |

| Settings & Status Presets | Appearance, Languages & Themes |
| :---: | :---: |
| ![Settings Profile](./docs/screenshots/settings-profile.png) | ![Appearance & Themes](./docs/screenshots/settings-themes.png) |

---

## Key Features in Detail

### Chat, Threads & Workspace Collaboration
- **Focused Navigation:** Switch seamlessly between **All**, **Personal** (DMs/groups), and **Work** (channels) in the sidebar header alongside custom chat folders, global/scoped message search, and a `Ctrl+K` quick switcher.
- **Per-Channel Notification Levels & Keyword Alerts:** Set each channel to **All messages**, **@Mentions & keyword alerts**, or **Muted**, and trigger alerts on custom keywords (e.g. `deploy`, `incident`).
- **Persistent Channel Notes & Checklists:** Keep team decisions and action items organized right inside the **Notes & Tasks** tab of the Channel Info panel with real-time sync. Tasks can be assigned to a member and given a due date; the assignee is notified, reminded when it falls due, and sees all their tasks under **Mentions & threads → My tasks**.
- **Saved Messages:** A private chat with yourself for notes, links and files.
- **Search Filters:** Narrow in-chat or global search by type (image, video, audio, file, link) and date range, plus sender inside a chat, with **Load more results**.
- **Polls:** Single or multiple choice, optional **anonymous voting** (voter identities are never sent to clients), and automatic closing after 1 hour to 1 week.
- **Slash Commands & Webhooks:** Run `/meet`, `/poll`, `/remind`, and `/shrug` directly from the composer; connect external bots via **Incoming Webhooks** or send HMAC-SHA256 (`X-Vynora-Signature`) events via **Outgoing Webhooks**.
- **Single-Channel Guest Access:** Share a channel invite link so external collaborators can join *only* that channel as a `guest` without exposing the rest of the workspace.
- **Inline Translation & Voice Transcripts:** Translate text messages inline (`EN`, `HI`, `GU`, `ES`, `FR`) and capture/edit searchable transcripts for voice messages.

### Voice, Video, Meetings & Calendar
- **1:1 Calling & Concurrency:** Peer-to-peer WebRTC voice/video calls with screen sharing, background blur, call waiting, hold/resume/swap, Picture-in-Picture (PiP), and 1-click escalation into a multi-party meeting.
- **Group Meetings (`/meet/:code`):** Lobby preview, active-speaker highlighting, shared whiteboard, in-meeting chat, raise hand, emoji reactions, waiting room, **Push-to-Talk** (hold `Space`), and no limit on how many people can join. Video goes directly between browsers (WebRTC mesh) and each person's video quality is lowered automatically as the room grows; very large meetings need a media server (`GET /api/meetings/:code/sfu-token` issues LiveKit tokens, but the web client does not connect to LiveKit yet).
- **Meeting chats:** Chat from a meeting is saved and listed under **Meeting chats** in the sidebar, where invitees and attendees can read and reply after it ends.
- **Staying organised:** An **Unread** filter, a **Drafts** list of unsent messages, and **Chat / Shared / Notes** tabs at the top of every conversation.
- **`.ics` Calendar Invites:** Download RFC 5545 `.ics` invites (including `RRULE:FREQ=DAILY` / `RRULE:FREQ=WEEKLY` for repeating meetings) directly from the Meetings page or schedule modal.
- **Recordings Vault & Local Storage:** All recordings, chat media, documents, and avatars are stored locally under `backend/uploads/` (`photos/`, `videos/`, `audios/`, `documents/`, `others/`, `avatars/`, `recordings/`) with automatic orphaned-file cleanup and editable recording transcripts.

### Account, Safety, Admin & PWA
- **Auth & Privacy:** JWT sessions with revocation, forgot/reset password flow, active device sessions manager, privacy visibility controls (`online`, `lastSeen`, read receipts), Do-Not-Disturb hours, blocking, reporting, and GDPR-style data export / account deletion.
- **Notifications & i18n:** Desktop notifications, Web Push (VAPID), and **English**, **Hindi**, and **Gujarati** across navigation, chat, calls and meetings. Settings, People, Admin and some pop-ups are still mostly English.
- **Admin Console (`/admin`):** Overview metrics, user suspension/ban/restore controls, report triage, audit logs, and live error logs.
- **Installable PWA:** Web manifest, custom Vynora branding/favicon, and offline-capable service worker (`sw.js`).

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Redux, Redux Thunk, React Router v6 | UI state, routing, WebRTC hooks |
| **Styling & Icons** | Tailwind CSS, Lucide React, Emoji Picker React, React Toastify | Light/dark themes, responsive components, alerts |
| **Backend** | Node.js, Express 4 | REST API, Multer uploads, auth & rate limiting |
| **Real-Time & Calls** | Socket.IO 4, WebRTC (`RTCPeerConnection`), BullMQ (optional Redis) | Chat/presence sync, signaling, scheduled & cleanup jobs |
| **Database** | MongoDB, Mongoose 7 | Users, conversations, messages, calls, meetings, recordings, reports |
| **Testing** | Node `--test`, React Testing Library / Jest, Playwright | Backend API integration tests, frontend component tests, two-browser E2E specs |
| **Security** | `jsonwebtoken`, `bcryptjs`, Helmet, `express-rate-limit`, `validator` | Auth, HTTP hardening, input/NoSQL sanitization, HMAC-SHA256 webhooks |

---

## Architecture Overview

```mermaid
flowchart LR
    React["React SPA + PWA<br/>(Redux + Tailwind + WebRTC)"]
    REST["REST API (/api/*)<br/>JWT + Multer"]
    WS["Socket.IO<br/>Chat, Sync & Call Signaling"]
    Express["Node.js / Express<br/>Controllers & Services"]
    Workers["Workers / Scheduler<br/>(Inline or BullMQ + Redis)"]
    Mongo[("MongoDB")]
    Disk[("Local Storage<br/>(/uploads & Vault)")]

    React -->|HTTPS / JSON / Multipart| REST
    React <-->|WebSocket| WS
    REST --> Express
    WS --> Express
    Express --> Workers
    Express --> Mongo
    Express --> Disk
```

---

## Setup Steps

### Prerequisites
- **Node.js** (v18+ recommended, v20 used in CI) & **npm**
- **MongoDB** (local instance or MongoDB Atlas URI)

### 1. Clone the repository

```bash
git clone https://github.com/shreyas4041/ChatApp-MERN.git
cd ChatApp-MERN
```

### 2. Install dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Configure environment variables

Copy the example environment files and customize them for your environment:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key values in `backend/.env`:

```env
PORT=8080
MONGO_URI=mongodb://127.0.0.1:27017/vynora
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3001
NODE_ENV=development
APP_NAME=Vynora
```

See [backend/.env.example](backend/.env.example) for optional settings (`REDIS_URL`, SMTP email, STUN/TURN WebRTC relays, `ADMIN_EMAILS`, `VAPID_*`, `LIVEKIT_*`, and `LIBRETRANSLATE_URL`).

Key values in `frontend/.env`:

```env
REACT_APP_API_URL=http://localhost:8080/api
REACT_APP_SOCKET_URL=http://localhost:8080
```

### 4. Run locally

```bash
# Terminal 1 — Backend (http://localhost:8080)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:3001)
cd frontend
npm start
```

### 5. Run automated tests & build

```bash
# Backend unit & integration tests (Node test runner + MongoDB)
cd backend && npm test

# Frontend unit & component tests
cd frontend && CI=true npm test -- --watchAll=false

# Frontend production build
cd frontend && npm run build

# End-to-end tests in a real browser. Playwright starts its own backend (:8090)
# and frontend (:3090); MongoDB must be running.
npm install
npx playwright install chromium   # or: E2E_CHANNEL=chrome to use installed Chrome
npm run test:e2e
```
