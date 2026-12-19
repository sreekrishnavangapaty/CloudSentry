import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Finding } from '../src/models/Finding.js';
import { Review } from '../src/models/Review.js';

const ALLOWED_TEST_DB_NAME = 'cloudsentry_test';

function extractDatabaseName(uri) {
  if (typeof uri !== 'string') return '';
  const match = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?\s]*)/.exec(uri.trim());
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function assertSafeTestDatabaseName(dbName, context) {
  if (dbName !== ALLOWED_TEST_DB_NAME) {
    throw new Error(
      `Refusing to run destructive persistence test cleanup (${context}): ` +
        `database target must be exactly "${ALLOWED_TEST_DB_NAME}", got "${dbName || '(none)'}".`
    );
  }
}

function checkTcpPort(host, port, timeoutMs = 600) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => finish(true));
    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));
  });
}

async function resolveTestMongoUri() {
  if (process.env.TEST_MONGODB_URI) {
    const candidate = process.env.TEST_MONGODB_URI.trim();
    const dbName = extractDatabaseName(candidate);
    assertSafeTestDatabaseName(dbName, 'TEST_MONGODB_URI');
    return candidate;
  }
  const localOpen = await checkTcpPort('127.0.0.1', 27017);
  if (localOpen) {
    return `mongodb://127.0.0.1:27017/${ALLOWED_TEST_DB_NAME}`;
  }
  return null;
}

const resolvedUri = await resolveTestMongoUri();

if (!resolvedUri) {
  describe('CloudSentry MongoDB Persistence Integration (skipped — no live MongoDB)', () => {
    it(
      'requires a running MongoDB instance (set TEST_MONGODB_URI targeting cloudsentry_test or start mongod on 127.0.0.1:27017)',
      { skip: 'No live MongoDB instance reachable in this environment.' },
      () => {}
    );
  });
} else {
  describe('CloudSentry MongoDB Persistence Integration', () => {
    let server;
    let baseUrl;
    let createdReviewId;
    let targetFindingId;

    before(async () => {
      await connectDatabase(resolvedUri, { serverSelectionTimeoutMS: 5000 });
      assertSafeTestDatabaseName(mongoose.connection.name, 'mongoose.connection.name');
      await Finding.deleteMany({});
      await Review.deleteMany({});

      const app = createApp({ enableLogger: false });
      server = http.createServer(app);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    after(async () => {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      if (mongoose.connection.readyState === 1) {
        assertSafeTestDatabaseName(mongoose.connection.name, 'cleanup');
        await Finding.deleteMany({});
        await Review.deleteMany({});
      }
      await disconnectDatabase();
    });

    it('creates a review from a built-in sample and persists findings in MongoDB', async () => {
      const res = await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleId: 'ecommerce-risky' }),
      });
      const body = await res.json();

      assert.equal(res.status, 201);
      assert.equal(body.ok, true);
      assert.equal(body.data.findingsCount, 11);
      createdReviewId = body.data.review._id;
      targetFindingId = body.data.findings[0]._id;
    });

    it('rejects malformed ObjectIds with 400 and unknown IDs with 404', async () => {
      const badRes = await fetch(`${baseUrl}/api/findings/not-an-object-id`);
      assert.equal(badRes.status, 400);

      const missRes = await fetch(`${baseUrl}/api/findings/507f1f77bcf86cd799439011`);
      assert.equal(missRes.status, 404);
    });

    it('supports searching, filtering, and sorting findings', async () => {
      const res = await fetch(
        `${baseUrl}/api/findings?severity=critical&search=postgres&sort=severity_desc`
      );
      const body = await res.json();

      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.ok(body.data.length >= 1);
      assert.ok(body.data.every((f) => f.severity === 'critical'));
    });

    it('persists remediation status updates and reflects them in overview stats', async () => {
      const patchRes = await fetch(`${baseUrl}/api/findings/${targetFindingId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'resolved',
          note: 'Tracked in demo remediation sprint.',
        }),
      });
      const patchBody = await patchRes.json();

      assert.equal(patchRes.status, 200);
      assert.equal(patchBody.data.status, 'resolved');
      assert.ok(patchBody.data.resolvedAt);

      const overviewRes = await fetch(`${baseUrl}/api/overview`);
      const overviewBody = await overviewRes.json();
      assert.equal(overviewRes.status, 200);
      assert.equal(overviewBody.data.totalReviews, 1);
      assert.equal(overviewBody.data.statusCounts.resolved, 1);
      assert.equal(overviewBody.data.statusCounts.open, 10);
    });

    it('survives disconnecting and reconnecting to MongoDB (restart simulation)', async () => {
      await new Promise((resolve) => server.close(resolve));
      await disconnectDatabase();

      await connectDatabase(resolvedUri, { serverSelectionTimeoutMS: 5000 });
      assertSafeTestDatabaseName(mongoose.connection.name, 'reconnect');
      const freshApp = createApp({ enableLogger: false });
      server = http.createServer(freshApp);
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const res = await fetch(`${baseUrl}/api/findings/${targetFindingId}`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.data.status, 'resolved');
      assert.equal(body.data.remediationNote, 'Tracked in demo remediation sprint.');
    });

    it('deletes a saved review and cascades deletion of its findings', async () => {
      const delRes = await fetch(`${baseUrl}/api/reviews/${createdReviewId}`, {
        method: 'DELETE',
      });
      const delBody = await delRes.json();
      assert.equal(delRes.status, 200);
      assert.equal(delBody.data.deletedFindingsCount, 11);

      const remainingFindings = await Finding.countDocuments({ reviewId: createdReviewId });
      assert.equal(remainingFindings, 0);
    });
  });
}
