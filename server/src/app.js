import cors from 'cors';
import express from 'express';
import { LIMITS } from './constants/domain.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import apiRoutes from './routes/index.js';

/**
 * Builds the Express application without opening a network port or connecting
 * to MongoDB. Keeping this separate makes automated testing straightforward.
 */
export function createApp(options = {}) {
  const clientOrigins = options.clientOrigins || ['http://localhost:5173'];
  const enableLogger = options.enableLogger ?? process.env.NODE_ENV !== 'test';

  const app = express();

  app.disable('x-powered-by');

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (curl, server-to-server, same-origin proxy).
        if (!origin) return callback(null, true);
        if (clientOrigins.includes(origin)) return callback(null, true);
        const err = new Error('Origin not allowed by CORS policy.');
        err.statusCode = 403;
        err.code = 'CORS_FORBIDDEN';
        return callback(err);
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    })
  );

  // Basic security headers for API responses.
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  if (enableLogger) {
    app.use(requestLogger);
  }

  // Enforce explicit JSON size limit matching upload limit.
  app.use(express.json({ limit: LIMITS.MAX_UPLOAD_BYTES, strict: true }));

  app.get('/', (req, res) => {
    res.json({
      ok: true,
      data: {
        name: 'CloudSentry API',
        description: 'Cloud Configuration Risk Review and Remediation Tracker (demo mode)',
        health: '/api/health',
      },
    });
  });

  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
