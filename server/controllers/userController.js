const router = require('express').Router();
const User = require('./../models/user');
const authMiddleware = require('./../middlewares/authMiddleware');
const fs = require('fs');
const path = require('path');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);

// GET Details of current logged-in user (never exposes password hash)
router.get('/get-logged-user', authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('-password');
        res.send({
            message: 'user fetched successfully',
            success: true,
            data: user
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

// GET All users (never exposes password hashes)
router.get('/get-all-users', authMiddleware, async (req, res) => {
    try {
        const allUsers = await User.find({ _id: { $ne: req.userId } }).select('-password');
        res.send({
            message: 'All users fetched successfully',
            success: true,
            data: allUsers
        });
    } catch (error) {
        res.status(400).send({
            message: error.message,
            success: false
        });
    }
});

// POST Upload Profile Picture (strict image extension allowlist + configurable base URL)
router.post('/upload-profile-pic', authMiddleware, async (req, res) => {
    try {
        const image = req.body.image;
        if (!image || typeof image !== 'string') {
            return res.status(400).send({
                message: 'No image data provided',
                success: false
            });
        }

        const matches = image.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
        if (!matches || matches.length !== 3) {
            return res.status(400).send({
                message: 'Invalid image payload. Expected a base64 image data URI.',
                success: false
            });
        }

        const extension = matches[1].toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(extension)) {
            return res.status(400).send({
                message: 'Unsupported image type. Allowed: png, jpg, jpeg, gif, webp.',
                success: false
            });
        }

        const base64Data = matches[2];
        const buffer = Buffer.from(base64Data, 'base64');
        if (buffer.length > 5 * 1024 * 1024) {
            return res.status(400).send({
                message: 'Profile picture exceeds 5MB limit.',
                success: false
            });
        }

        const safeUserId = String(req.userId).replace(/[^a-zA-Z0-9]/g, '');
        const fileName = `profile-${safeUserId}-${Date.now()}.${extension}`;
        const filePath = path.join(uploadDir, fileName);

        fs.writeFileSync(filePath, buffer);

        const baseUrl = process.env.SERVER_URL || `${req.protocol}://${req.get('host')}`;
        const imageUrl = `${baseUrl}/uploads/${fileName}`;

        const updatedUser = await User.findByIdAndUpdate(
            req.userId,
            { profilePic: imageUrl },
            { new: true }
        ).select('-password');

        res.send({
            message: 'Profile picture uploaded successfully',
            success: true,
            data: updatedUser
        });
    } catch (error) {
        res.status(500).send({
            message: error.message,
            success: false
        });
    }
});

module.exports = router;
