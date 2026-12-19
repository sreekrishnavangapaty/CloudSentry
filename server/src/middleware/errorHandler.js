import multer from 'multer';
import { LIMITS } from '../constants/domain.js';

export function notFoundHandler(req, res) {
  return res.status(404).json({
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message: `API route not found: ${req.method} ${(req.originalUrl || req.url).split('?')[0]}`,
    },
  });
}

// Express identifies error-handling middleware by its 4-parameter signature.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        ok: false,
        error: {
          code: 'FILE_TOO_LARGE',
          message: `Uploaded file exceeds the ${Math.round(LIMITS.MAX_UPLOAD_BYTES / 1024)} KB limit.`,
        },
      });
    }
    return res.status(400).json({
      ok: false,
      error: {
        code: 'UPLOAD_ERROR',
        message: 'File upload could not be processed. Upload a single .json file under 1 MB.',
      },
    });
  }

  // Malformed JSON sent in request body
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body contains invalid JSON syntax.',
      },
    });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      ok: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: `Configuration payload exceeds the ${Math.round(LIMITS.MAX_UPLOAD_BYTES / 1024)} KB limit.`,
      },
    });
  }

  // Mongoose validation or cast errors
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return res.status(400).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Data validation failed.',
        details,
      },
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_ID',
        message: 'One or more supplied identifiers are invalid.',
      },
    });
  }

  // Controlled domain errors with explicit statusCode
  if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      ok: false,
      error: {
        code: err.code || 'REQUEST_ERROR',
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  // Log internally without returning stack traces or secrets to the client.
  if (process.env.NODE_ENV !== 'test') {
    console.error('[error]', err?.name || 'Error', err?.message || 'Unexpected server error');
  }

  return res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred while processing the request.',
    },
  });
}
