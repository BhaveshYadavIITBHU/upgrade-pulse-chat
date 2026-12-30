const { createClient } = require('redis');

let sharedClient = null;
let connectPromise = null;

function getRedisClient() {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) return null;

    if (!sharedClient) {
        sharedClient = createClient({ url: redisUrl });
        sharedClient.on('error', (err) => {
            console.error('Redis client error:', err.message);
        });
        connectPromise = sharedClient.connect().catch((err) => {
            console.error('Redis connection failed:', err.message);
            return null;
        });
    }
    return sharedClient;
}

async function waitForRedis() {
    const client = getRedisClient();
    if (!client) return null;
    if (connectPromise) await connectPromise;
    return client.isOpen ? client : null;
}

function isRedisReady() {
    return Boolean(sharedClient && sharedClient.isOpen);
}

async function createSubClient() {
    const pub = await waitForRedis();
    if (!pub) return null;
    const sub = pub.duplicate();
    sub.on('error', (err) => {
        console.error('Redis subClient error:', err.message);
    });
    await sub.connect();
    return { pubClient: pub, subClient: sub };
}

module.exports = {
    getRedisClient,
    waitForRedis,
    isRedisReady,
    createSubClient,
};
