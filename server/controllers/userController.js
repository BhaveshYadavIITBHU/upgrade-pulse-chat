const router = require('express').Router();
const User = require('./../models/user');
const authMiddleware = require('./../middlewares/authMiddleware');
const fs = require('fs');
const path = require('path');

// Ensure the uploads directory exists
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// GET Details of current logged-in user
router.get('/get-logged-user', authMiddleware, async (req, res) => {
    try {
        const user = await User.findOne({ _id: req.body.userId });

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

// GET All users
router.get('/get-all-users', authMiddleware, async (req, res) => {
    try {
        const userid = req.body.userId;
        const allUsers = await User.find({ _id: { $ne: userid } });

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

// POST Upload Profile Picture (Offline / Local Storage)
router.post('/upload-profile-pic', authMiddleware, async (req, res) => {
    try {
        const image = req.body.image;

        if (!image) {
            return res.status(400).send({
                message: 'No image data provided',
                success: false
            });
        }

        // Extract base64 format and clean image data
        const matches = image.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
        let extension = 'png';
        let base64Data = image;

        if (matches && matches.length === 3) {
            extension = matches[1];
            base64Data = matches[2];
        } else {
            base64Data = image.replace(/^data:image\/\w+;base64,/, '');
        }

        // Generate unique filename and write to local disk
        const fileName = `profile-${req.body.userId}-${Date.now()}.${extension}`;
        const filePath = path.join(uploadDir, fileName);

        fs.writeFileSync(filePath, base64Data, 'base64');

        // Construct local URL (served statically via express.static in app.js)
        const localImageUrl = `http://localhost:5000/uploads/${fileName}`;

        // Update user model with the local image URL
        const updatedUser = await User.findByIdAndUpdate(
            req.body.userId,
            { profilePic: localImageUrl },
            { new: true }
        );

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