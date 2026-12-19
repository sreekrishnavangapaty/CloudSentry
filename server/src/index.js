import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { loadEnv, redactMongoUri } from './config/env.js';

async function startServer() {
  const env = loadEnv();

  if (!env.mongoUri) {
    console.error(
      '[startup] ERROR: MONGODB_URI is not set.\n' +
        'Copy server/.env.example to server/.env and set MONGODB_URI to a running MongoDB instance.'
    );
    process.exit(1);
  }

  try {
    await connectDatabase(env.mongoUri);
    console.log(`[db] Connected to MongoDB (${redactMongoUri(env.mongoUri)})`);
  } catch (err) {
    console.error(`[db] ERROR: ${err.message}`);
    console.error(
      '[db] CloudSentry will start in degraded mode so /api/health reports the failure cleanly.\n' +
        '[db] No in-memory fallback is used. Start MongoDB and restart the server to persist data.'
    );
  }

  const app = createApp({ clientOrigins: env.clientOrigins });
  const server = app.listen(env.port, () => {
    console.log(`[server] CloudSentry API listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[server] Received ${signal}. Closing server and database connection...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[startup] Fatal error:', err.message);
  process.exit(1);
});
