const router = require('express').Router();
const authMiddleware = require('../middlewares/authMiddleware');
const Chat = require('./../models/chat');
const Message = require('./../models/message');

router.post('/create-new-chat', authMiddleware, async (req, res) => {
    try {
        const currentUserId = req.body.userId;
        let targetUserId = req.body.members;

        // Ensure we extract target user properly if passed as array or single ID
        if (Array.isArray(targetUserId)) {
            targetUserId = targetUserId.find((id) => id !== currentUserId) || targetUserId[0];
        }

        if (!targetUserId) {
            return res.status(400).send({
                message: 'Target user is required to create a chat',
                success: false
            });
        }

        // Check if chat already exists between these 2 users
        let existingChat = await Chat.findOne({
            members: { $all: [currentUserId, targetUserId] }
        }).populate('members').populate('lastMessage');

        if (existingChat) {
            return res.status(200).send({
                message: 'Chat already exists',
                success: true,
                data: existingChat
            });
        }

        // Create new chat with BOTH members explicitly
        const newChat = new Chat({
            members: [currentUserId, targetUserId]
        });

        const savedChat = await newChat.save();
        await savedChat.populate('members');

        res.status(201).send({
            message: 'Chat created successfully',
            success: true,
            data: savedChat
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

router.get('/get-all-chats', authMiddleware, async (req, res) => {
    try {
        const allChats = await Chat.find({ members: { $in: [req.body.userId] } })
            .populate('members')
            .populate('lastMessage')
            .sort({ updatedAt: -1 });

        res.status(200).send({
            message: 'Chats fetched successfully',
            success: true,
            data: allChats
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

router.post('/clear-unread-message', authMiddleware, async (req, res) => {
    try {
        const chatId = req.body.chatId;

        const chat = await Chat.findById(chatId);
        if (!chat) {
            return res.status(404).send({
                message: "No chat found with given chat ID.",
                success: false
            });
        }

        const updatedChat = await Chat.findByIdAndUpdate(
            chatId,
            { unreadMessageCount: 0 },
            { new: true }
        ).populate('members').populate('lastMessage');

        await Message.updateMany(
            { chatId: chatId, read: false },
            { read: true }
        );

        res.send({
            message: "Unread message cleared successfully",
            success: true,
            data: updatedChat
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

module.exports = router;