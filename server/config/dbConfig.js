const mongoose = require('mongoose');

// Fallback directly to 127.0.0.1 if CONN_STRING is missing or empty
const dbURI = process.env.CONN_STRING || 'mongodb://127.0.0.1:27017/pulse-chat-app';

mongoose.connect(dbURI);

const db = mongoose.connection;

db.on('connected', () => {
    console.log('DB Connection Successful (Local MongoDB)!');
});

db.on('error', (err) => {
    console.error('DB Connection failed:', err.message);
});

module.exports = db;