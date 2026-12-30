function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error('JWT_SECRET environment variable must be set (minimum 16 characters).');
    }
    return secret;
}

module.exports = { getJwtSecret };
