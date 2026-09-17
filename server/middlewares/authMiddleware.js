const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
    try {
        if (!req.headers.authorization) {
            return res.status(401).send({
                message: 'No authorization header provided',
                success: false
            });
        }

        const token = req.headers.authorization.split(' ')[1];
        const secretKey = process.env.JWT_SECRET || 'your_super_secret_jwt_key_12345';

        const decodedToken = jwt.verify(token, secretKey);
        req.body.userId = decodedToken.userId;

        next();
    } catch (error) {
        res.status(401).send({
            message: error.message,
            success: false
        });
    }
};