const { rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { createClient } = require('redis');

const redisUrl = process.env.REDIS_URL;
let redisClient;

if (redisUrl) {
    redisClient = createClient({ url: redisUrl });
    redisClient.connect().catch((err) => console.error('Redis Rate Limiter Error:', err));
}

// 1. Message Sending Limiter: Max 15 messages every 10 seconds per user
const messageRateLimiter = rateLimit({
    windowMs: 10 * 1000, // 10 seconds
    limit: 15, // Max 15 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    store: redisClient ? new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix: 'rl:msg:'
    }) : undefined,
    keyGenerator: (req) => {
        // Rate limit by authenticated user ID (or fallback to IP)
        return req.body.userId || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    },
    handler: (req, res) => {
        res.status(429).send({
            message: 'Too many messages sent! Slow down to prevent spam.',
            success: false,
            isRateLimited: true
        });
    }
});

// 2. OTP/Auth Route Limiter: Max 5 attempts every 5 minutes per IP
const authRateLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 minutes
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    store: redisClient ? new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix: 'rl:auth:'
    }) : undefined,
    handler: (req, res) => {
        res.status(429).send({
            message: 'Too many OTP requests. Please wait 5 minutes before trying again.',
            success: false
        });
    }
});

module.exports = { messageRateLimiter, authRateLimiter };