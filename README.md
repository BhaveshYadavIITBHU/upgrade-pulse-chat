# Pulse Chat (Upgraded)

Pulse Chat is a modern, real-time messaging web application featuring email OTP authentication, live messaging with typing indicators, read receipts, image sharing, cursor-based pagination, user presence detection, and distributed multi-instance scaling capabilities powered by Redis.

## Features

- **Authentication & Security**:
  - Secure Email OTP Verification (Signup & Passwordless Login) via Nodemailer.
  - JWT (JSON Web Token) authentication with route protection.
  - Anti-bot and distributed rate-limiting powered by Redis and express-rate-limit.
  - 2,000 character limits and payload sanitization on incoming messages.

- **Real-Time Communication**:
  - Built with Socket.IO and @socket.io/redis-adapter for scalable multi-server horizontal broadcasting.
  - Active user presence (real-time online / offline indicator badges).
  - Live typing indicator with automatic 2-second timeout resets.
  - Delivery and read receipts: single tick (sent/delivered) and double green tick (read).
  - Unread badge counter with automatic clearance upon viewing.

- **Chat & Media**:
  - Optimistic UI updates with instant message preview while sending.
  - Cursor-based message pagination (loads 30 messages at a time on scroll-up without jumping).
  - Image attachments (Base64 file reader and local upload).
  - Full Emoji Picker (emoji-picker-react).

- **User Profile Management**:
  - Avatar picture upload and live preview.
  - Bio / About me and user metadata management.

## Tech Stack

- **Frontend**: React 18, Redux Toolkit, React Router v6, Axios, Socket.IO Client, React Hot Toast, Moment.js
- **Backend**: Node.js, Express, Socket.IO, Mongoose, Redis, Nodemailer, BcryptJS, JWT, Multer
- **Database & Cache**: MongoDB, Upstash Redis

## Project Structure

`
├── client/          # React Single Page Application
│   ├── src/
│   │   ├── apiCalls/    # Axios HTTP endpoints & interceptors
│   │   ├── components/  # Loader, ProtectedRoute
│   │   ├── pages/       # Home, Login, Signup, Profile
│   │   └── redux/       # Redux Toolkit store & slices
└── server/          # Express API & Socket.IO server
    ├── config/          # MongoDB connection
    ├── controllers/     # Auth, User, Chat, Message endpoints
    ├── middlewares/     # JWT Auth & Redis rate limiters
    ├── models/          # User, Chat, Message Mongoose schemas
    └── services/        # Email OTP generation & verification
`

## Getting Started

### 1. Prerequisites
- Node.js (v18+)
- MongoDB (local or Atlas)
- Redis instance (optional for local dev; recommended Upstash Redis for distributed pub/sub)

### 2. Backend Setup
`ash
cd server
npm install
cp config.env.example config.env
# Update credentials inside config.env (PORT, CONN_STRING, JWT_SECRET, EMAIL_USER, EMAIL_PASS, REDIS_URL)
npm run dev
`

### 3. Frontend Setup
`ash
cd client
npm install
npm start
`
The client will start on http://localhost:3000 and communicate with the backend on http://localhost:5000.

## License
ISC
