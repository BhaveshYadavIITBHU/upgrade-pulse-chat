const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/env');

module.exports = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).send({
                message: 'No authorization token provided',
                success: false
            });
        }

        const token = authHeader.split(' ')[1];
        const decodedToken = jwt.verify(token, getJwtSecret());

        req.userId = decodedToken.userId;
        // Preserve backward compatibility for handlers reading req.body.userId
        if (req.body && typeof req.body === 'object') {
            req.body.userId = decodedToken.userId;
        }

        next();
    } catch (error) {
        const status = error.message.includes('JWT_SECRET') ? 500 : 401;
        res.status(status).send({
            message: status === 500 ? 'Server auth configuration error' : 'Invalid or expired token',
            success: false
        });
    }
};
