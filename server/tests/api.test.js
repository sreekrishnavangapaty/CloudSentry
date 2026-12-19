import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { loadEnv, redactMongoUri } from '../src/config/env.js';
import { Finding } from '../src/models/Finding.js';
import { Review } from '../src/models/Review.js';

let server;
let baseUrl;

async function startTestServer() {
  const app = createApp({ clientOrigins: ['http://localhost:5173'], enableLogger: false });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
}

describe('CloudSentry API (without live MongoDB connection)', () => {
  before(async () => {
    await disconnectDatabase();
    await startTestServer();
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/health returns 503 degraded status when MongoDB is disconnected', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();

    assert.equal(res.status, 503);
    assert.equal(body.ok, false);
    assert.equal(body.data.status, 'degraded');
    assert.equal(body.data.database.connected, false);
    assert.equal(body.data.ruleCount, 11);
  });

  it('GET /api/samples returns all built-in demonstration configurations', async () => {
    const res = await fetch(`${baseUrl}/api/samples`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.length, 3);
    assert.ok(body.data.every((s) => s.isDemonstrationData === true));
  });

  it('GET /api/samples/unknown returns 404 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/samples/does-not-exist`);
    const body = await res.json();

    assert.equal(res.status, 404);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'SAMPLE_NOT_FOUND');
  });

  it('GET /api/rules returns documented rule catalog', async () => {
    const res = await fetch(`${baseUrl}/api/rules`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.length, 11);
    assert.equal(body.data[0].id, 'CS-STG-001');
  });

  it('POST /api/reviews/validate validates a safe sample without needing MongoDB', async () => {
    const sampleRes = await fetch(`${baseUrl}/api/samples/ecommerce-risky`);
    const sampleBody = await sampleRes.json();

    const res = await fetch(`${baseUrl}/api/reviews/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: sampleBody.data.config }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.valid, true);
    assert.equal(body.data.resourceCount, 5);
    assert.equal(body.data.estimatedFindingCount, 11);
  });

  it('POST /api/reviews/validate rejects invalid config with HTTP 400 and field errors', async () => {
    const res = await fetch(`${baseUrl}/api/reviews/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: {
          schemaVersion: '1.0',
          environment: 'demo',
          resources: [{ id: 'x', name: 'bad', type: 'quantum_storage', config: {} }],
        },
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'INVALID_CONFIGURATION');
    assert.ok(Array.isArray(body.error.details) && body.error.details.length > 0);
  });

  it('handles malformed JSON bodies with HTTP 400 without exposing stack traces', async () => {
    const res = await fetch(`${baseUrl}/api/reviews/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ invalid json',
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'MALFORMED_JSON');
    assert.equal(body.error.stack, undefined);
  });

  it('returns clear 503 DATABASE_UNAVAILABLE on DB-backed routes when disconnected (no silent fallback)', async () => {
    const endpoints = [
      '/api/overview',
      '/api/reviews',
      '/api/findings',
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      const body = await res.json();
      assert.equal(res.status, 503, `Expected 503 for ${ep}`);
      assert.equal(body.ok, false);
      assert.equal(body.error.code, 'DATABASE_UNAVAILABLE');
    }
  });

  it('returns 404 for unknown API paths', async () => {
    const res = await fetch(`${baseUrl}/api/nonexistent`);
    const body = await res.json();

    assert.equal(res.status, 404);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('rejects oversized JSON payloads (> 1 MB) with HTTP 413', async () => {
    const huge = JSON.stringify({ padding: 'x'.repeat(1024 * 1024 + 100) });
    const res = await fetch(`${baseUrl}/api/reviews/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: huge,
    });
    const body = await res.json();

    assert.equal(res.status, 413);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'PAYLOAD_TOO_LARGE');
  });

  it('rejects disallowed CORS origins with HTTP 403', async () => {
    const res = await fetch(`${baseUrl}/api/samples`, {
      headers: { Origin: 'https://untrusted.example.com' },
    });
    const body = await res.json();

    assert.equal(res.status, 403);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'CORS_FORBIDDEN');
  });

  it('rejects standalone samples/invalid-config-example.json with HTTP 400', async () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const samplePath = path.resolve(currentDir, '../../samples/invalid-config-example.json');
    const sampleJson = JSON.parse(fs.readFileSync(samplePath, 'utf8'));

    const res = await fetch(`${baseUrl}/api/reviews/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: sampleJson }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'INVALID_CONFIGURATION');
    assert.ok(body.error.details.some((d) => d.field === 'resources[0].type'));
  });

  it('rejects missing/invalid MONGODB_URI clearly and redacts credentials in logs', async () => {
    await assert.rejects(() => connectDatabase(''), /MONGODB_URI is missing or invalid/);
    await assert.rejects(() => connectDatabase('postgres://localhost/db'), /MONGODB_URI is missing or invalid/);
    assert.equal(
      redactMongoUri('mongodb+srv://alice:supersecret@cluster.example.net/cloudsentry'),
      'mongodb+srv://***:***@cluster.example.net/cloudsentry'
    );
    const env = loadEnv({ PORT: '5050', MONGODB_URI: '', CLIENT_ORIGIN: 'http://localhost:5173' });
    assert.equal(env.port, 5050);
  });

  it('enforces Mongoose schema validation rules on Review and Finding models', () => {
    const badReview = new Review({ sourceType: 'invalid_source', resourceCount: 0 });
    const reviewErr = badReview.validateSync();
    assert.ok(reviewErr);
    assert.ok(reviewErr.errors.title);
    assert.ok(reviewErr.errors.sourceType);
    assert.ok(reviewErr.errors.resourceCount);

    const badFinding = new Finding({ severity: 'extreme', status: 'closed' });
    const findingErr = badFinding.validateSync();
    assert.ok(findingErr);
    assert.ok(findingErr.errors.reviewId);
    assert.ok(findingErr.errors.severity);
    assert.ok(findingErr.errors.status);
  });
});
