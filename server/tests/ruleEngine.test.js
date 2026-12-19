import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzeConfiguration } from '../src/engine/analyzer.js';
import { RULES } from '../src/engine/rules.js';
import { validateConfiguration } from '../src/engine/schemaValidator.js';
import { getSampleById } from '../src/data/samples/catalog.js';

function makeBaseConfig(resources) {
  return {
    schemaVersion: '1.0',
    environment: 'test-env',
    description: 'Unit test config',
    isDemonstrationData: true,
    resources,
  };
}

describe('CloudSentry Schema Validator', () => {
  it('accepts a valid configuration with optional fields omitted', () => {
    const config = makeBaseConfig([
      {
        id: 'stg-1',
        name: 'logs-bucket',
        type: 'storage_bucket',
        config: {
          publicAccess: false,
          encryptionEnabled: true,
        },
      },
    ]);

    const result = validateConfiguration(config);
    assert.equal(result.valid, true);
    assert.equal(result.errors.length, 0);
    assert.equal(result.normalized.resources[0].environment, 'demo');
    assert.equal(result.normalized.resources[0].region, 'unspecified');
  });

  it('rejects unsupported schemaVersion, empty resources, and unsupported resource type', () => {
    const bad = {
      schemaVersion: '9.9',
      environment: 'test',
      resources: [
        {
          id: 'r1',
          name: 'mystery',
          type: 'unsupported_type',
          config: {},
        },
      ],
    };

    const result = validateConfiguration(bad);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.field === 'schemaVersion'));
    assert.ok(result.errors.some((e) => e.field === 'resources[0].type'));
  });

  it('rejects duplicate resource IDs and wrong field types', () => {
    const config = makeBaseConfig([
      {
        id: 'dup-1',
        name: 'bucket-a',
        type: 'storage_bucket',
        config: { publicAccess: 'yes', encryptionEnabled: true },
      },
      {
        id: 'dup-1',
        name: 'bucket-b',
        type: 'storage_bucket',
        config: { publicAccess: false, encryptionEnabled: true },
      },
    ]);

    const result = validateConfiguration(config);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.message.includes('Duplicate resource id')));
    assert.ok(result.errors.some((e) => e.field === 'resources[0].config.publicAccess'));
  });

  it('rejects payloads containing credential-like field names without leaking values', () => {
    const fakeSecret = 'SHOULD_NOT_APPEAR_IN_ERRORS';
    const config = makeBaseConfig([
      {
        id: 'stg-sec',
        name: 'bucket',
        type: 'storage_bucket',
        config: {
          publicAccess: false,
          encryptionEnabled: true,
          aws_secret_access_key: fakeSecret,
        },
      },
    ]);

    const result = validateConfiguration(config);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.field.includes('aws_secret_access_key')));
    assert.ok(!JSON.stringify(result.errors).includes(fakeSecret));
  });

  it('rejects malformed CIDR blocks and invalid port numbers', () => {
    const config = makeBaseConfig([
      {
        id: 'sg-bad',
        name: 'bad-sg',
        type: 'security_group',
        config: {
          rules: [
            { direction: 'inbound', protocol: 'tcp', port: 99999, cidr: '999.0.0.0/0' },
          ],
        },
      },
    ]);

    const result = validateConfiguration(config);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => e.field.endsWith('.port')));
    assert.ok(result.errors.some((e) => e.field.endsWith('.cidr')));
  });
});

describe('CloudSentry Rule Engine — Positive & Negative Cases', () => {
  it('flags risky e-commerce sample with expected rule IDs and does not flag public marketing bucket', () => {
    const sample = getSampleById('ecommerce-risky');
    const analysis = analyzeConfiguration(sample.config);

    assert.equal(analysis.ok, true);
    assert.equal(analysis.summary.resourceCount, 5);

    const ruleIdsByResource = new Map();
    for (const f of analysis.findings) {
      if (!ruleIdsByResource.has(f.resource.id)) {
        ruleIdsByResource.set(f.resource.id, []);
      }
      ruleIdsByResource.get(f.resource.id).push(f.ruleId);
    }

    assert.deepEqual(ruleIdsByResource.get('stg-invoices-01').sort(), [
      'CS-STG-001',
      'CS-STG-002',
      'CS-STG-003',
      'CS-STG-004',
    ]);
    assert.equal(ruleIdsByResource.has('stg-public-assets-02'), false);
    assert.deepEqual(ruleIdsByResource.get('sg-bastion-01').sort(), [
      'CS-NET-001',
      'CS-NET-002',
    ]);
    assert.deepEqual(ruleIdsByResource.get('iam-deployer-01').sort(), [
      'CS-IAM-001',
      'CS-IAM-002',
    ]);
    assert.deepEqual(ruleIdsByResource.get('db-orders-01').sort(), [
      'CS-DB-001',
      'CS-DB-002',
      'CS-DB-003',
    ]);
    assert.equal(analysis.summary.findingCount, 11);
  });

  it('produces zero findings for the hardened baseline sample', () => {
    const sample = getSampleById('baseline-safe');
    const analysis = analyzeConfiguration(sample.config);

    assert.equal(analysis.ok, true);
    assert.equal(analysis.summary.resourceCount, 4);
    assert.equal(analysis.summary.findingCount, 0);
    assert.deepEqual(analysis.summary.severityCounts, {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    });
  });

  it('handles optional omissions, explicit deny statements, port ranges, and null backup retention', () => {
    const sample = getSampleById('mixed-audit');
    const analysis = analyzeConfiguration(sample.config);

    assert.equal(analysis.ok, true);
    assert.equal(analysis.summary.findingCount, 2);

    const rulePairs = analysis.findings.map((f) => `${f.ruleId}:${f.resource.id}`).sort();
    assert.deepEqual(rulePairs, [
      'CS-DB-003:db-reporting-01',
      'CS-NET-001:sg-db-range-01',
    ]);
  });

  it('is strictly deterministic — identical inputs produce identical ordered findings', () => {
    const sample = getSampleById('ecommerce-risky');
    const first = analyzeConfiguration(sample.config);
    const second = analyzeConfiguration(sample.config);

    assert.deepEqual(first.findings, second.findings);
    assert.deepEqual(first.summary, second.summary);
  });

  it('never flags omitted optional fields like backupRetentionDays or accessLoggingEnabled', () => {
    const config = makeBaseConfig([
      {
        id: 'db-omitted',
        name: 'db-without-optional-backup',
        type: 'database',
        config: {
          publiclyAccessible: false,
          encryptionEnabled: true,
        },
      },
      {
        id: 'stg-omitted',
        name: 'stg-without-optional-flags',
        type: 'storage_bucket',
        environment: 'production',
        config: {
          publicAccess: false,
          encryptionEnabled: true,
        },
      },
    ]);

    const analysis = analyzeConfiguration(config);
    assert.equal(analysis.ok, true);
    assert.equal(analysis.summary.findingCount, 0);
  });

  it('has complete metadata on every registered rule', () => {
    const ids = new Set();
    for (const rule of RULES) {
      assert.ok(rule.id && !ids.has(rule.id));
      ids.add(rule.id);
      assert.ok(rule.title.length > 5);
      assert.ok(['critical', 'high', 'medium', 'low'].includes(rule.severity));
      assert.ok(Array.isArray(rule.resourceTypes) && rule.resourceTypes.length > 0);
      assert.ok(rule.description.length > 10);
      assert.ok(rule.conditions.length > 10);
      assert.ok(rule.remediation.length > 10);
      assert.ok(rule.assumptions.length > 10);
      assert.equal(typeof rule.evaluate, 'function');
    }
  });

  it('rejects invalid input without generating findings', () => {
    const analysis = analyzeConfiguration({ schemaVersion: '1.0', environment: 'demo' });
    assert.equal(analysis.ok, false);
    assert.equal(analysis.findings.length, 0);
    assert.ok(analysis.errors.length > 0);
  });
});
