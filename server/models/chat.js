const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema({
    members: {
        type: [
            { type: mongoose.Schema.Types.ObjectId, ref: "users" }
        ]
    },
    lastMessage: {
        type: mongoose.Schema.Types.ObjectId, ref: "messages"
    },
    unreadCounts: {
        type: Map,
        of: Number,
        default: {}
    },
    // Retained for backward compatibility with older records/clients
    unreadMessageCount: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

chatSchema.index({ members: 1, updatedAt: -1 });

module.exports = mongoose.model("chats", chatSchema);
