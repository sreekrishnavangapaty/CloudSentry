import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const SAMPLE_REGISTRY = [
  {
    id: 'ecommerce-risky',
    title: 'E-Commerce Stack (Intentional Risks)',
    fileName: 'sample-ecommerce-risky.json',
    summary:
      'Contains 5 demonstration resources across storage, firewall, IAM, and database tiers with multiple high and critical findings plus an intentionally public assets bucket.',
    profile: 'risky',
  },
  {
    id: 'baseline-safe',
    title: 'Hardened Baseline (Safe Reference)',
    fileName: 'sample-baseline-safe.json',
    summary:
      'Contains 4 properly restricted resources expected to pass all built-in checks with zero findings.',
    profile: 'safe',
  },
  {
    id: 'mixed-audit',
    title: 'Mixed Staging Snapshot (Edge Cases)',
    fileName: 'sample-mixed-audit.json',
    summary:
      'Demonstrates valid optional field omissions, an explicit deny statement (not flagged), a wide port range overlapping 5432, and null backup retention.',
    profile: 'mixed',
  },
];

function loadSampleFile(fileName) {
  const fullPath = path.join(currentDir, fileName);
  const rawText = fs.readFileSync(fullPath, 'utf8');
  return JSON.parse(rawText);
}

export function listSamples() {
  return SAMPLE_REGISTRY.map((entry) => {
    const config = loadSampleFile(entry.fileName);
    const resourceTypes = [...new Set(config.resources.map((r) => r.type))];
    return {
      id: entry.id,
      title: entry.title,
      fileName: entry.fileName,
      summary: entry.summary,
      profile: entry.profile,
      environment: config.environment,
      resourceCount: config.resources.length,
      resourceTypes,
      isDemonstrationData: Boolean(config.isDemonstrationData),
    };
  });
}

export function getSampleById(sampleId) {
  const entry = SAMPLE_REGISTRY.find((item) => item.id === sampleId);
  if (!entry) return null;
  const config = loadSampleFile(entry.fileName);
  return {
    ...entry,
    config,
  };
}
