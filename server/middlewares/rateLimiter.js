const { rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient } = require('../config/redis');

const redisClient = getRedisClient();

function buildRedisStore(prefix) {
    if (!redisClient) return undefined;
    return new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix,
    });
}

// 1. Message Sending Limiter: Max 15 messages every 10 seconds per authenticated user
const messageRateLimiter = rateLimit({
    windowMs: 10 * 1000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    store: buildRedisStore('rl:msg:'),
    keyGenerator: (req) => String(req.userId || req.ip),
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
    windowMs: 5 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    store: buildRedisStore('rl:auth:'),
    handler: (req, res) => {
        res.status(429).send({
            message: 'Too many authentication attempts. Please wait 5 minutes before trying again.',
            success: false
        });
    }
});

module.exports = { messageRateLimiter, authRateLimiter };
