# Skype Clone

A full-stack real-time messaging and WebRTC audio/video calling web application built with React, Node.js, Express, MongoDB, and Socket.IO.

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.6-010101?style=flat-square&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-Audio%2FVideo-FF6F00?style=flat-square&logo=webrtc&logoColor=white)

---

## Demo & Live Link

- **Live Demo:** `[Add your deployed URL here](https://your-live-app-url.com)`

<!-- Replace the placeholders below with your actual GIF or screenshots before publishing -->
| Chat & Messaging | Audio / Video Calling |
| :---: | :---: |
| ![Chat Demo](./docs/screenshots/chat-demo.gif) | ![Video Call Demo](./docs/screenshots/call-demo.png) |

---

## Features

- **JWT Authentication:** User registration, login, persistent sessions, password hashing with `bcryptjs`, and automatic session expiration handling (`401`/`403` interceptor).
- **User Search:** Search registered users by username/profile to discover contacts and start conversations.
- **Friend Requests:** Send, accept, decline, or cancel friend requests, manage your friends list, and block/unblock users.
- **1:1 & Group Real-Time Chat:** Instant message delivery via Socket.IO with typing indicators, online/offline presence, read receipts, message editing/deletion, forwarding, emoji reactions (`❤️`, `😂`, `😮`, `😢`, `👍`, `👎`), and conversation pinning, archiving, and categories (`personal`, `work`, `news`, `friends`).
- **Audio / Video Calling:** Peer-to-peer WebRTC voice and video calls with screen sharing, mic mute/camera toggles, ringtones, call timer, busy/offline detection, and a 45-second unanswered call timeout.
- **File & Photo Sharing:** Upload and preview images, videos, audio files, PDFs, Word documents, text files, and archives directly in chat, plus profile and group avatar uploads.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Redux, Redux Thunk, React Router v6 | UI rendering, global state management, client-side routing |
| **UI & UX** | Material UI v5, Emotion, Emoji Picker React, React Toastify | Light/Dark themes, responsive layout, emoji picker, toast alerts |
| **Backend** | Node.js, Express 4 | REST API server, middleware pipeline, static upload serving |
| **Real-Time & Calls** | Socket.IO 4, WebRTC (`RTCPeerConnection`) | Bi-directional chat/presence events & P2P audio/video signaling |
| **Database** | MongoDB, Mongoose 7 | Persistent storage for users, conversations, messages, friend requests, and notifications |
| **Auth & Security** | `jsonwebtoken`, `bcryptjs`, Helmet, `express-rate-limit`, `validator` | JWT auth, password hashing, HTTP hardening, rate limiting, input sanitization |
| **File Uploads** | Multer | Multipart file validation, MIME filtering, and disk storage |

---

## Architecture Diagram

```mermaid
flowchart LR
    React["React Frontend<br/>(Redux + MUI + WebRTC)"]
    REST["REST API (/api/*)<br/>JWT + Axios"]
    WS["WebSocket (Socket.IO)<br/>Chat, Presence & Signaling"]
    Express["Node.js / Express<br/>Controllers & Middleware"]
    Mongo[("MongoDB<br/>(Mongoose Models)")]
    Disk[("Local Storage<br/>(/uploads)")]

    React -->|HTTP / JSON / Multipart| REST
    React <-->|Persistent Socket| WS
    REST --> Express
    WS --> Express
    Express --> Mongo
    Express --> Disk
```

---

## Setup Steps

### Prerequisites

- **Node.js** (v16+ recommended) & **npm**
- **MongoDB** (local instance or MongoDB Atlas URI)

### 1. Clone the repository

```bash
git clone https://github.com/sbhuva23/Skype_Clone-final.git
cd Skype_Clone-final
```

### 2. Install dependencies

Install packages for both `backend` and `frontend`:

```bash
# Backend dependencies
cd backend
npm install

# Frontend dependencies
cd ../frontend
npm install
```

### 3. Add environment variables

Create `backend/.env`:

```env
PORT=8080
MONGO_URI=mongodb://localhost:27017/skype_clone
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000
NODE_ENV=development
```

Create `frontend/.env`:

```env
REACT_APP_API_URL=http://localhost:8080/api
REACT_APP_SOCKET_URL=http://localhost:8080
```

> By default, `frontend/package.json` proxies `/api` requests to `http://localhost:8080`, and `socketService.js` defaults to `http://localhost:8080`.

### 4. Run the application

Start the backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend (runs on http://localhost:8080)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend (runs on http://localhost:3000)
cd frontend
npm start
```

---

## Design Decisions

### Why WebSockets (Socket.IO) instead of HTTP polling?
Real-time chat, typing indicators, online presence, and WebRTC call signaling require low-latency, server-initiated updates. HTTP polling adds unnecessary request overhead and delay, whereas Socket.IO keeps a persistent bi-directional channel open (with automatic transport fallback between WebSocket and polling) and cleanly maps users to rooms (`userId` rooms for direct notifications/calls and `conversationId` rooms for group/1:1 chat).

### How Authentication Works
1. **Registration & Login:** Passwords are hashed before persistence using `bcryptjs` (12 salt rounds). On successful login or registration, the backend signs a JWT containing the user's ID (`JWT_SECRET`, `JWT_EXPIRES_IN`).
2. **REST Requests:** The frontend Axios interceptor attaches `Authorization: Bearer <token>` to outgoing requests, and the `protect` middleware verifies the JWT and loads `req.user` (excluding the password field). If the API returns `401` or `403`, a global event logs the user out cleanly.
3. **WebSocket Handshake:** Socket.IO connections are authenticated in `io.use()` middleware before joining rooms—verifying that `query.token` is valid and `decoded.id === query.userId`.
4. **API Protection:** Express routes are further protected with tiered `express-rate-limit` rules (e.g., stricter limits on `/api/auth` and `/api/files/upload`), `helmet` headers, and a custom request sanitizer that strips `__proto__`, `constructor`, `prototype`, `$`-prefixed keys, and dotted keys to prevent prototype pollution and NoSQL injection.

### How Files Are Stored
Chat attachments and avatars are handled by Multer middleware with MIME-type allowlists, filename sanitization, and size limits:
- **Chat attachments (`POST /api/files/upload`):** Limited to **25 MB** and automatically routed by MIME type into `backend/uploads/photos`, `videos`, `audios`, `documents`, or `others`.
- **Profile & group avatars (`PUT /api/users/profile`, `PUT /api/conversations/group/:conversationId/avatar`):** Restricted to image MIME types and capped at **5 MB** under `backend/uploads/avatars`.
- **Serving & Tradeoff:** Express serves files statically at `/uploads`. Storing files on local disk keeps local setup simple with zero external credentials; for multi-instance or cloud deployments, this storage adapter can be swapped for S3 or Cloudinary.

### Why WebRTC with STUN Signaling over Socket.IO
Media streams (audio, video, and screen sharing) flow peer-to-peer between browsers using `RTCPeerConnection` to avoid routing high-bandwidth media through the Node.js server. Socket.IO acts solely as the signaling plane (`callUser`, `answerCall`, `signal`, `iceCandidate`, `endCall`, `callRejected`), while Google STUN servers (`stun:stun.l.google.com:19302`) handle NAT discovery. For strict corporate firewalls in production, a TURN relay can be added in `frontend/src/components/Call/CallModal.js`.
