import { isDatabaseConnected } from '../config/db.js';

/**
 * Blocks database-backed routes cleanly when MongoDB is unavailable.
 * Never falls back to in-memory storage.
 */
export function requireDb(req, res, next) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'MongoDB is currently disconnected. Start MongoDB and verify MONGODB_URI in server/.env, then retry.',
      },
    });
  }
  return next();
}
