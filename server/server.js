const path = require('path');
const dotenv = require('dotenv');

// Force load config.env from the current server directory
dotenv.config({ path: path.resolve(__dirname, 'config.env') });

// Load DB after environment variables are loaded
const dbconfig = require('./config/dbConfig');

const server = require('./app');

const port = process.env.PORT || 5000;

server.listen(port, () => {
    console.log('Listening to requests on PORT: ' + port);
});