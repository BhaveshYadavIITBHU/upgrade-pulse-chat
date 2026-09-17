const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');

// Route Handlers
const authRouter = require('./controllers/authController');
const userRouter = require('./controllers/userController');
const chatRouter = require('./controllers/chatController');
const messageRouter = require('./controllers/messageController');

const app = express();

// ==========================================
// MIDDLEWARES
// ==========================================
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static route for serving local uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/user', userRouter);
app.use('/api/chat', chatRouter);
app.use('/api/message', messageRouter);

// HTTP & Socket Server Setup
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: 'http://localhost:3000',
        methods: ['GET', 'POST', 'PUT']
    }
});

// ==========================================
// REDIS PUB/SUB ADAPTER CONFIGURATION
// ==========================================
const redisUrl = process.env.REDIS_URL;

if (redisUrl) {
    const pubClient = createClient({ url: redisUrl });
    const subClient = pubClient.duplicate();

    Promise.all([pubClient.connect(), subClient.connect()])
        .then(() => {
            io.adapter(createAdapter(pubClient, subClient));
            console.log('Connected to Upstash Redis Pub/Sub successfully!');
        })
        .catch((err) => {
            console.error('Redis Adapter Connection Error:', err.message);
            console.log('Falling back to default in-memory Socket.io adapter.');
        });
} else {
    console.log('No REDIS_URL found. Running with default in-memory socket adapter.');
}

// ==========================================
// SOCKET.IO EVENT HANDLERS & BOT PROTECTION
// ==========================================
let onlineUsers = [];
const socketSpamTracker = new Map();

io.on('connection', (socket) => {
    // 1. Join user's individual room
    socket.on('join-room', (userId) => {
        if (userId) {
            socket.join(String(userId));
        }
    });

    // 2. Handle messaging with anti-bot rate-limiting
    socket.on('send-message', (message) => {
        const now = Date.now();
        const tracker = socketSpamTracker.get(socket.id) || { count: 0, startTime: now };

        // Reset spam window every 5 seconds
        if (now - tracker.startTime > 5000) {
            tracker.count = 1;
            tracker.startTime = now;
        } else {
            tracker.count += 1;
        }

        socketSpamTracker.set(socket.id, tracker);

        // Discard spam if bot sends more than 10 socket messages within 5 seconds
        if (tracker.count > 10) {
            socket.emit('error-notice', 'Rate limit exceeded: You are sending messages too fast.');
            return;
        }

        if (message.members && Array.isArray(message.members)) {
            message.members.forEach((member) => {
                const memberId = String(typeof member === 'object' ? member._id : member);
                io.to(memberId).emit('receive-message', message);
                io.to(memberId).emit('set-message-count', message);
            });
        }
    });

    // 3. Handle double-tick read receipts
    socket.on('mark-as-read', (data) => {
        if (data.members && Array.isArray(data.members)) {
            data.members.forEach((member) => {
                const memberId = String(typeof member === 'object' ? member._id : member);
                io.to(memberId).emit('messages-marked-as-read', data);
            });
        }
    });

    // 4. Handle unread count reset
    socket.on('clear-unread-messages', (data) => {
        if (data.members && Array.isArray(data.members)) {
            data.members.forEach((member) => {
                const memberId = String(typeof member === 'object' ? member._id : member);
                io.to(memberId).emit('message-count-cleared', data);
            });
        }
    });

    // 5. Handle typing indicators
    socket.on('user-typing', (data) => {
        if (data.members && Array.isArray(data.members)) {
            data.members.forEach((member) => {
                const memberId = String(typeof member === 'object' ? member._id : member);
                io.to(memberId).emit('started-typing', data);
            });
        }
    });

    // 6. User Presence (Online / Offline)
    socket.on('user-login', (userId) => {
        const idStr = String(userId);
        if (!onlineUsers.includes(idStr)) {
            onlineUsers.push(idStr);
        }
        io.emit('online-users', onlineUsers);
        io.emit('online-users-updated', onlineUsers);
    });

    socket.on('user-offline', (userId) => {
        const idStr = String(userId);
        onlineUsers = onlineUsers.filter((id) => id !== idStr);
        io.emit('online-users-updated', onlineUsers);
    });

    socket.on('disconnect', () => {
        socketSpamTracker.delete(socket.id);
    });
});

module.exports = server;