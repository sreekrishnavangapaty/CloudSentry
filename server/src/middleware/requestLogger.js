/**
 * Minimal HTTP request logger. Logs only metadata (method, path, status, duration)
 * and never logs request bodies, headers, credentials, or configuration payloads.
 */
export function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const pathOnly = (req.originalUrl || req.url).split('?')[0];
    console.log(`[http] ${req.method} ${pathOnly} -> ${res.statusCode} (${durationMs}ms)`);
  });
  next();
}
