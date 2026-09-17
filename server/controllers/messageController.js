const route = require('express').Router();
const authMiddleware = require('./../middlewares/authMiddleware');
const { messageRateLimiter } = require('../middlewares/rateLimiter');
const Chat = require('./../models/chat');
const Message = require('./../models/message');

// POST: Create and broadcast new message with anti-bot rate limiter
route.post('/new-message', authMiddleware, messageRateLimiter, async (req, res) => {
    try {
        const { text, image, chatId, sender } = req.body;

        // Anti-Bot Check 1: Empty payload check
        if ((!text || !text.trim()) && !image) {
            return res.status(400).send({
                message: 'Cannot send empty message',
                success: false
            });
        }

        // Anti-Bot Check 2: Max length restriction (Prevents DB buffer exhaustion)
        if (text && text.length > 2000) {
            return res.status(400).send({
                message: 'Message exceeds maximum allowable limit of 2000 characters',
                success: false
            });
        }

        const newMessage = new Message({
            chatId,
            sender,
            text: text ? text.trim() : '',
            image
        });
        const savedMessage = await newMessage.save();

        await Chat.findOneAndUpdate(
            { _id: chatId },
            {
                lastMessage: savedMessage._id,
                $inc: { unreadMessageCount: 1 }
            }
        );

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

// GET: Cursor-based message pagination (Chunks of 30)
route.get('/get-all-messages/:chatId', authMiddleware, async (req, res) => {
    try {
        const { chatId } = req.params;
        const { cursor, limit = 30 } = req.query;

        const query = { chatId };
        if (cursor) {
            query.createdAt = { $lt: new Date(cursor) };
        }

        const messages = await Message.find(query)
            .sort({ createdAt: -1 })
            .limit(parseInt(limit));

        const nextCursor = messages.length > 0 ? messages[messages.length - 1].createdAt : null;

        res.send({
            message: 'Messages fetched successfully',
            success: true,
            data: messages.reverse(),
            nextCursor: nextCursor
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

// PUT: Mark all unread messages in a chat as read (Double-Tick Update)
route.put('/mark-messages-as-read', authMiddleware, async (req, res) => {
    try {
        const { chatId } = req.body;
        const currentUserId = req.body.userId;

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