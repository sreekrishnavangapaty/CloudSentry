import mongoose from 'mongoose';
import { redactMongoUri } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let lastConnectionError = null;
let listenersAttached = false;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    lastConnectionError = null;
  });

  mongoose.connection.on('error', (err) => {
    lastConnectionError = err?.message || 'Unknown MongoDB connection error';
  });

  mongoose.connection.on('disconnected', () => {
    // Keep lastConnectionError if a failure triggered the disconnect.
  });
}

export function isValidMongoUriFormat(uri) {
  if (typeof uri !== 'string' || !uri.trim()) return false;
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

export async function connectDatabase(mongoUri, options = {}) {
  attachConnectionListeners();

  if (!isValidMongoUriFormat(mongoUri)) {
    const message =
      'MONGODB_URI is missing or invalid. Expected a connection string starting with mongodb:// or mongodb+srv://.';
    lastConnectionError = message;
    throw new Error(message);
  }

  const serverSelectionTimeoutMS = options.serverSelectionTimeoutMS ?? 5000;

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS,
      autoIndex: true,
    });
    lastConnectionError = null;
    return getDatabaseStatus();
  } catch (err) {
    lastConnectionError = `Unable to connect to MongoDB (${redactMongoUri(mongoUri)}): ${err.message}`;
    const safeError = new Error(lastConnectionError);
    safeError.code = 'DB_CONNECTION_FAILED';
    throw safeError;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    status: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
    ...(readyState !== 1 && lastConnectionError ? { message: 'Database unavailable.' } : {}),
  };
}
