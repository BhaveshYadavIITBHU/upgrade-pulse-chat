require('dotenv').config({ path: './config.env' }); // Adjust if using .env
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

async function testEmail() {
    try {
        console.log("Testing connection with:", process.env.EMAIL_USER);
        const info = await transporter.sendMail({
            from: `"Pulse Chat Test" <${process.env.EMAIL_USER}>`,
            to: process.env.EMAIL_USER, // Sends test mail to yourself
            subject: "Pulse Chat OTP Setup Success",
            html: "<h3>Nodemailer and Gmail App Password are working properly!</h3>"
        });
        console.log("Email sent successfully! Message ID:", info.messageId);
    } catch (error) {
        console.error("Error sending test email:", error);
    }
}

testEmail();