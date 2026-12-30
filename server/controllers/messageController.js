const route = require('express').Router();
const mongoose = require('mongoose');
const authMiddleware = require('./../middlewares/authMiddleware');
const { messageRateLimiter } = require('../middlewares/rateLimiter');
const Chat = require('./../models/chat');
const Message = require('./../models/message');

const MAX_TEXT_LENGTH = 2000;
const MAX_IMAGE_CHARS = 7 * 1024 * 1024; // ~5MB raw image encoded in base64
const ALLOWED_IMAGE_PREFIX = /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i;

function isChatMember(chat, userId) {
    return Boolean(chat && chat.members.some((m) => String(m) === String(userId)));
}

// POST: Create and persist new message (IDOR-checked, sender bound to JWT, rate-limited)
route.post('/new-message', authMiddleware, messageRateLimiter, async (req, res) => {
    try {
        const { text, image, chatId } = req.body;
        const senderId = String(req.userId);

        if (!chatId || !mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).send({ message: 'Invalid chatId', success: false });
        }

        // Anti-Abuse Check 1: Empty payload check
        if ((!text || !String(text).trim()) && !image) {
            return res.status(400).send({
                message: 'Cannot send empty message',
                success: false
            });
        }

        // Anti-Abuse Check 2: Max text length cap
        if (text && String(text).length > MAX_TEXT_LENGTH) {
            return res.status(400).send({
                message: `Message exceeds maximum allowable limit of ${MAX_TEXT_LENGTH} characters`,
                success: false
            });
        }

        // Anti-Abuse Check 3: Image MIME & size validation
        if (image) {
            const imgStr = String(image);
            if (!ALLOWED_IMAGE_PREFIX.test(imgStr) && !imgStr.startsWith('https://')) {
                return res.status(400).send({
                    message: 'Unsupported image format. Use PNG, JPEG, GIF, WebP, or an HTTPS URL.',
                    success: false
                });
            }
            if (imgStr.length > MAX_IMAGE_CHARS) {
                return res.status(400).send({
                    message: 'Image exceeds maximum allowed size.',
                    success: false
                });
            }
        }

        // IDOR Check: Confirm sender is a member of the target chat
        const chat = await Chat.findById(chatId);
        if (!chat || !isChatMember(chat, senderId)) {
            return res.status(403).send({
                message: 'Unauthorized: You are not a member of this chat.',
                success: false
            });
        }

        const newMessage = new Message({
            chatId,
            sender: senderId, // Never trust req.body.sender
            text: text ? String(text).trim() : '',
            image: image || ''
        });
        const savedMessage = await newMessage.save();

        // Increment per-recipient unread counters (leave sender's count untouched)
        const incFields = {};
        for (const member of chat.members) {
            const memberId = String(member);
            if (memberId !== senderId) {
                incFields[`unreadCounts.${memberId}`] = 1;
            }
        }

        await Chat.findByIdAndUpdate(chatId, {
            lastMessage: savedMessage._id,
            $inc: incFields
        });

        res.status(201).send({
            message: 'Message sent successfully',
            success: true,
            data: savedMessage
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

// GET: Tie-broken composite cursor pagination (Chunks of 30)
route.get('/get-all-messages/:chatId', authMiddleware, async (req, res) => {
    try {
        const { chatId } = req.params;
        const currentUserId = String(req.userId);
        const { cursor } = req.query;
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));

        if (!mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).send({ message: 'Invalid chatId', success: false });
        }

        const chat = await Chat.findById(chatId);
        if (!chat || !isChatMember(chat, currentUserId)) {
            return res.status(403).send({
                message: 'Unauthorized: You are not a member of this chat.',
                success: false
            });
        }

        const query = { chatId };
        if (cursor) {
            const [cursorDateStr, cursorId] = String(cursor).split('|');
            const cursorDate = new Date(cursorDateStr);
            if (!Number.isNaN(cursorDate.getTime())) {
                if (cursorId && mongoose.Types.ObjectId.isValid(cursorId)) {
                    query.$or = [
                        { createdAt: { $lt: cursorDate } },
                        { createdAt: cursorDate, _id: { $lt: new mongoose.Types.ObjectId(cursorId) } }
                    ];
                } else {
                    query.createdAt = { $lt: cursorDate };
                }
            }
        }

        const messages = await Message.find(query)
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit);

        const oldest = messages.length > 0 ? messages[messages.length - 1] : null;
        const nextCursor = oldest
            ? `${oldest.createdAt.toISOString()}|${oldest._id.toString()}`
            : null;

        res.send({
            message: 'Messages fetched successfully',
            success: true,
            data: messages.reverse(),
            nextCursor
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

// PUT: Mark unread messages from OTHER members as read (Double-Tick Update)
route.put('/mark-messages-as-read', authMiddleware, async (req, res) => {
    try {
        const { chatId } = req.body;
        const currentUserId = String(req.userId);

        if (!chatId || !mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).send({ message: 'Invalid chatId', success: false });
        }

        const chat = await Chat.findById(chatId);
        if (!chat || !isChatMember(chat, currentUserId)) {
            return res.status(403).send({
                message: 'Unauthorized: You are not a member of this chat.',
                success: false
            });
        }

        await Message.updateMany(
            { chatId, sender: { $ne: currentUserId }, read: false },
            { $set: { read: true } }
        );

        res.status(200).send({
            message: 'Messages marked as read',
            success: true
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

module.exports = route;
