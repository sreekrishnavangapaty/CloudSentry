import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const serverEnvPath = path.resolve(currentDir, '../../.env');

// Load server/.env if present; shell environment variables take precedence.
dotenv.config({ path: serverEnvPath });

export function loadEnv(overrides = {}) {
  const source = { ...process.env, ...overrides };
  const rawPort = source.PORT ?? '5000';
  const port = Number.parseInt(rawPort, 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value "${rawPort}". Expected an integer between 1 and 65535.`);
  }

  const nodeEnv = source.NODE_ENV || 'development';
  const mongoUri = typeof source.MONGODB_URI === 'string' ? source.MONGODB_URI.trim() : '';
  const clientOrigins = (source.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    mongoUri,
    clientOrigins,
  };
}

/**
 * Redacts credentials inside a MongoDB URI before displaying it in logs or errors.
 */
export function redactMongoUri(uri) {
  if (!uri) return '(not set)';
  return uri.replace(/\/\/([^@/]+)@/, '//***:***@');
}
