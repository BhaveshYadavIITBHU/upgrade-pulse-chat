const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    chatId: {
        type: mongoose.Schema.Types.ObjectId, ref: "chats",
        required: true
    },
    sender: {
        type: mongoose.Schema.Types.ObjectId, ref: "users",
        required: true
    },
    text: {
        type: String,
        required: false
    },
    image: {
        type: String,
        required: false
    },
    read: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

// Compound index powers O(log N + limit) tie-broken cursor pagination
messageSchema.index({ chatId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('messages', messageSchema);
