const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { getJwtSecret } = require('./config/env');
const { createSubClient, waitForRedis } = require('./config/redis');

// Route Handlers
const authRouter = require('./controllers/authController');
const userRouter = require('./controllers/userController');
const chatRouter = require('./controllers/chatController');
const messageRouter = require('./controllers/messageController');

const app = express();

const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

// ==========================================
// MIDDLEWARES
// ==========================================
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || CLIENT_ORIGINS.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
    },
    credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/user', userRouter);
app.use('/api/chat', chatRouter);
app.use('/api/message', messageRouter);

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: CLIENT_ORIGINS,
        methods: ['GET', 'POST', 'PUT'],
        credentials: true
    }
});

// ==========================================
// SHARED REDIS PUB/SUB ADAPTER
// ==========================================
if (process.env.REDIS_URL) {
    createSubClient()
        .then((pair) => {
            if (pair) {
                io.adapter(createAdapter(pair.pubClient, pair.subClient));
                console.log('Connected to Redis Pub/Sub adapter successfully!');
            }
        })
        .catch((err) => {
            console.error('Redis Adapter Connection Error:', err.message);
            console.log('Falling back to default in-memory Socket.io adapter.');
        });
} else {
    console.log('No REDIS_URL found. Running with default in-memory socket adapter.');
}

// ==========================================
// DISTRIBUTED PRESENCE & SPAM HELPERS (Redis + in-memory fallback)
// ==========================================
const inMemoryUserSockets = new Map(); // userId -> Set<socketId>
const inMemorySpamTracker = new Map(); // userId -> { count, startTime }
const SOCKET_SPAM_WINDOW_MS = 5000;
const SOCKET_SPAM_MAX = 10;

async function addOnlineSocket(userId, socketId) {
    const idStr = String(userId);
    const redis = await waitForRedis();
    if (redis) {
        await redis.sAdd(`presence:sockets:${idStr}`, socketId);
        await redis.expire(`presence:sockets:${idStr}`, 24 * 60 * 60);
        await redis.sAdd('presence:online', idStr);
        return await redis.sMembers('presence:online');
    }
    if (!inMemoryUserSockets.has(idStr)) {
        inMemoryUserSockets.set(idStr, new Set());
    }
    inMemoryUserSockets.get(idStr).add(socketId);
    return Array.from(inMemoryUserSockets.keys());
}

async function removeOnlineSocket(userId, socketId) {
    const idStr = String(userId);
    const redis = await waitForRedis();
    if (redis) {
        await redis.sRem(`presence:sockets:${idStr}`, socketId);
        const remaining = await redis.sCard(`presence:sockets:${idStr}`);
        if (remaining === 0) {
            await redis.del(`presence:sockets:${idStr}`);
            await redis.sRem('presence:online', idStr);
        }
        return await redis.sMembers('presence:online');
    }
    const sockets = inMemoryUserSockets.get(idStr);
    if (sockets) {
        sockets.delete(socketId);
        if (sockets.size === 0) {
            inMemoryUserSockets.delete(idStr);
        }
    }
    return Array.from(inMemoryUserSockets.keys());
}

async function isSocketRateLimited(userId) {
    const key = `rl:ws:${String(userId)}`;
    const redis = await waitForRedis();
    if (redis) {
        const count = await redis.incr(key);
        if (count === 1) {
            await redis.pExpire(key, SOCKET_SPAM_WINDOW_MS);
        }
        return count > SOCKET_SPAM_MAX;
    }

    const now = Date.now();
    const tracker = inMemorySpamTracker.get(key) || { count: 0, startTime: now };
    if (now - tracker.startTime > SOCKET_SPAM_WINDOW_MS) {
        tracker.count = 1;
        tracker.startTime = now;
    } else {
        tracker.count += 1;
    }
    inMemorySpamTracker.set(key, tracker);
    return tracker.count > SOCKET_SPAM_MAX;
}

function broadcastToMembers(members, eventName, payload) {
    if (!Array.isArray(members)) return;
    members.forEach((member) => {
        const memberId = String(typeof member === 'object' ? member._id : member);
        io.to(memberId).emit(eventName, payload);
    });
}

// ==========================================
// SOCKET.IO JWT HANDSHAKE AUTHENTICATION
// ==========================================
io.use((socket, next) => {
    try {
        const authToken = socket.handshake.auth?.token;
        const headerAuth = socket.handshake.headers?.authorization;
        const rawToken = authToken || (headerAuth && headerAuth.startsWith('Bearer ') ? headerAuth.split(' ')[1] : null);

        if (!rawToken) {
            return next(new Error('Authentication error: token required'));
        }

        const decoded = jwt.verify(rawToken, getJwtSecret());
        socket.data.userId = String(decoded.userId);
        return next();
    } catch (err) {
        return next(new Error('Authentication error: invalid token'));
    }
});

// ==========================================
// SOCKET.IO EVENT HANDLERS
// ==========================================
io.on('connection', async (socket) => {
    const authedUserId = socket.data.userId;

    // Bind socket strictly to the authenticated user's own room
    socket.join(authedUserId);

    try {
        const onlineUsers = await addOnlineSocket(authedUserId, socket.id);
        io.emit('online-users', onlineUsers);
        io.emit('online-users-updated', onlineUsers);
    } catch (err) {
        console.error('Presence add error:', err.message);
    }

    // Legacy event kept harmlessly scoped to authenticated userId only
    socket.on('join-room', () => {
        socket.join(authedUserId);
    });

    socket.on('send-message', async (message) => {
        if (await isSocketRateLimited(authedUserId)) {
            socket.emit('error-notice', 'Rate limit exceeded: You are sending messages too fast.');
            return;
        }
        if (!message || !Array.isArray(message.members)) return;

        // Enforce sender identity from authenticated socket session
        const safeMessage = { ...message, sender: authedUserId };
        broadcastToMembers(safeMessage.members, 'receive-message', safeMessage);
        broadcastToMembers(safeMessage.members, 'set-message-count', safeMessage);
    });

    socket.on('mark-as-read', (data) => {
        if (!data || !Array.isArray(data.members)) return;
        broadcastToMembers(data.members, 'messages-marked-as-read', {
            ...data,
            readBy: authedUserId
        });
    });

    socket.on('clear-unread-messages', (data) => {
        if (!data || !Array.isArray(data.members)) return;
        broadcastToMembers(data.members, 'message-count-cleared', data);
    });

    socket.on('user-typing', (data) => {
        if (!data || !Array.isArray(data.members)) return;
        broadcastToMembers(data.members, 'started-typing', {
            ...data,
            sender: authedUserId
        });
    });

    socket.on('user-login', async () => {
        try {
            const onlineUsers = await addOnlineSocket(authedUserId, socket.id);
            io.emit('online-users', onlineUsers);
            io.emit('online-users-updated', onlineUsers);
        } catch (err) {
            console.error('Presence login error:', err.message);
        }
    });

    socket.on('user-offline', async () => {
        try {
            const onlineUsers = await removeOnlineSocket(authedUserId, socket.id);
            io.emit('online-users-updated', onlineUsers);
        } catch (err) {
            console.error('Presence offline error:', err.message);
        }
    });

    socket.on('disconnect', async () => {
        try {
            const onlineUsers = await removeOnlineSocket(authedUserId, socket.id);
            io.emit('online-users-updated', onlineUsers);
        } catch (err) {
            console.error('Presence disconnect error:', err.message);
        }
    });
});

module.exports = server;
