const router = require('express').Router();
const mongoose = require('mongoose');
const authMiddleware = require('../middlewares/authMiddleware');
const Chat = require('./../models/chat');
const Message = require('./../models/message');

function formatChatForUser(chatDoc, currentUserId) {
    const obj = typeof chatDoc.toObject === 'function' ? chatDoc.toObject() : { ...chatDoc };
    const counts = chatDoc.unreadCounts;
    let userUnread = 0;
    if (counts && typeof counts.get === 'function') {
        userUnread = Number(counts.get(String(currentUserId)) || 0);
    } else if (counts && typeof counts === 'object') {
        userUnread = Number(counts[String(currentUserId)] || 0);
    }
    obj.unreadMessageCount = userUnread;
    return obj;
}

router.post('/create-new-chat', authMiddleware, async (req, res) => {
    try {
        const currentUserId = String(req.userId);
        let targetUserId = req.body.members;

        if (Array.isArray(targetUserId)) {
            targetUserId = targetUserId.find((id) => String(id) !== currentUserId) || targetUserId[0];
        }

        if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
            return res.status(400).send({
                message: 'Valid target user is required to create a chat',
                success: false
            });
        }

        const existingChat = await Chat.findOne({
            members: { $all: [currentUserId, targetUserId] }
        }).populate('members', '-password').populate('lastMessage');

        if (existingChat) {
            return res.status(200).send({
                message: 'Chat already exists',
                success: true,
                data: formatChatForUser(existingChat, currentUserId)
            });
        }

        const newChat = new Chat({
            members: [currentUserId, targetUserId]
        });

        const savedChat = await newChat.save();
        await savedChat.populate('members', '-password');

        res.status(201).send({
            message: 'Chat created successfully',
            success: true,
            data: formatChatForUser(savedChat, currentUserId)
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
        const currentUserId = String(req.userId);
        const allChats = await Chat.find({ members: { $in: [currentUserId] } })
            .populate('members', '-password')
            .populate('lastMessage')
            .sort({ updatedAt: -1 });

        res.status(200).send({
            message: 'Chats fetched successfully',
            success: true,
            data: allChats.map((c) => formatChatForUser(c, currentUserId))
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
        const currentUserId = String(req.userId);
        const chatId = req.body.chatId;

        if (!chatId || !mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).send({ message: 'Invalid chat ID.', success: false });
        }

        const chat = await Chat.findById(chatId);
        if (!chat) {
            return res.status(404).send({
                message: 'No chat found with given chat ID.',
                success: false
            });
        }

        if (!chat.members.some((m) => String(m) === currentUserId)) {
            return res.status(403).send({
                message: 'Unauthorized: You are not a member of this chat.',
                success: false
            });
        }

        const updatedChat = await Chat.findByIdAndUpdate(
            chatId,
            { $set: { [`unreadCounts.${currentUserId}`]: 0 } },
            { new: true }
        ).populate('members', '-password').populate('lastMessage');

        await Message.updateMany(
            { chatId, sender: { $ne: currentUserId }, read: false },
            { $set: { read: true } }
        );

        res.send({
            message: 'Unread message cleared successfully',
            success: true,
            data: formatChatForUser(updatedChat, currentUserId)
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

module.exports = router;
