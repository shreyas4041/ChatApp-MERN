# Vynora

A full-stack real-time messaging, group collaboration, and WebRTC audio/video calling platform built with React, Node.js, Express, MongoDB, Socket.IO, and Tailwind CSS.

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.6-010101?style=flat-square&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-Calls_%26_Meetings-FF6F00?style=flat-square&logo=webrtc&logoColor=white)

---

## Key Features

### Chat & Messaging
- **1:1 & Group Chat:** Instant messaging over Socket.IO with replies, forwarding, editing, typing indicators, `@mentions` in groups, pinned messages, starred messages, drafts (local + synced), and categories (`personal`, `work`, `news`, `friends`).
- **Voice Notes:** Hold-to-record (or tap for hands-free) audio recording with a live volume waveform preview, listen-before-send preview, and **`1x` / `1.5x` / `2x`** playback speed controls.
- **Rich Sharing & Utilities:** Polls, scheduled messages, disappearing messages, GIFs & stickers, link previews (with SSRF protections), location & contact sharing, and 25 MB file/media attachments with PDF preview.
- **Global & Scoped Search:** Search across all conversations or inside a specific chat from the server.
- **Scoped Deletion & Multi-Tab Sync:** **Delete for me** vs **Delete for everyone** on individual messages, chat clearing, and full conversations—plus real-time socket synchronization across all of a user's open tabs and read-receipt timestamps (**Sent** / **Read by…** / **Message info**).

### Voice, Video & Group Meetings
- **1:1 Calling:** Peer-to-peer WebRTC voice and video calls with screen sharing, camera/mic toggles, background blur, ringtones, call timer, and call recording.
- **Advanced Call Concurrency:**
  - Busy and in-meeting detection (`"in_meeting"` / `"on_call"` notifications).
  - **Call Waiting:** Receive incoming calls while already on a call with **Hold & Answer** or **Decline**.
  - **Hold, Resume & Swap:** Put calls on hold with a soft hold chime, swap between an active and held call, and automatically promote a held call when the active call ends.
  - **Escalate to Group Call:** Add one or more users to a running 1:1 call to upgrade both participants seamlessly into a live meeting room.
- **Group Meetings (`/meet/:code`):** Mesh WebRTC video rooms with lobby preview, active-speaker highlighting, in-meeting chat, raise hand, emoji reactions, waiting room, host controls (admit/reject, mute all, mute/kick participant), and background blur.
- **In-Call Device Switcher:** Switch microphone, camera, and speaker outputs (`setSinkId`) mid-call without dropping the connection.

### Recordings Vault & Local Media Storage
- **Vynora Recordings Vault (`/calls?tab=recordings`):** Automatically saves `.webm` call and meeting recordings per user into `backend/uploads/recordings` alongside browser downloads, with inline video playback, download, deletion, and email link sharing.
- **Local File & Photo Storage:** Chat photos, videos, voice notes, documents, and profile/group avatars are stored locally under `backend/uploads/` (`photos/`, `videos/`, `audios/`, `documents/`, `others/`, `avatars/`, and `recordings/`) with automatic orphaned-file cleanup.

### Account, Safety, Admin & PWA
- **Auth & Privacy:** JWT sessions with revocation, forgot/reset password flow, active device sessions manager, privacy visibility controls (`online`, `lastSeen`, read receipts), blocking, and user/message reporting.
- **Notifications & i18n:** Mute chats cleanly, desktop notifications + Web Push (VAPID), and UI localization in **English**, **Hindi**, and **Gujarati**.
- **Admin Console (`/admin`):** Overview metrics, user account suspension/ban/restore controls, report triage, audit logs, and live error logs.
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
| **Security** | `jsonwebtoken`, `bcryptjs`, Helmet, `express-rate-limit`, `validator` | Auth, HTTP hardening, input/NoSQL sanitization |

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
- **Node.js** (v18+ recommended) & **npm**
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

See [backend/.env.example](backend/.env.example) for optional settings (`REDIS_URL`, SMTP email, STUN/TURN WebRTC relays, `ADMIN_EMAILS`, and VAPID keys).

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
cd frontend && npm test -- --watchAll=false

# Frontend production build
cd frontend && npm run build
```
