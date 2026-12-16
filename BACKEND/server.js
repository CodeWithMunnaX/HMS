const dotenv = require('dotenv');

dotenv.config({ quiet: true });

// Fail fast if the JWT secret is missing in production
require('./config/jwt').getJwtSecret();

const connectDB = require('./config/db');
const seedData = require('./seeders/seedData');
const app = require('./app');
const { attachTelehealth } = require('./lib/telehealth');

// Connect to MongoDB (retries until reachable), then seed demo data on first run
connectDB.connectWithRetry(seedData);

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`CarePulse HMS API on port ${PORT} (health: /api/health)`);
});

// Video consultation signaling shares the same port
attachTelehealth(server, { allowedOrigins: app.allowedOrigins });

process.on('unhandledRejection', (err) => {
  console.error(`[Server Error]: ${err.message}`);
});

// Let Render stop the service cleanly on redeploy
process.on('SIGTERM', () => server.close(() => process.exit(0)));

module.exports = server;
