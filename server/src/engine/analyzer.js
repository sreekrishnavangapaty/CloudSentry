import { SEVERITY_RANK } from '../constants/domain.js';
import { RULES } from './rules.js';
import { validateConfiguration } from './schemaValidator.js';

export function buildEmptySeverityCounts() {
  return { critical: 0, high: 0, medium: 0, low: 0 };
}

/**
 * Pure, deterministic analysis runner.
 * Validates the raw JSON input first; returns structured validation errors
 * without creating false findings if input is invalid.
 */
export function analyzeConfiguration(rawPayload) {
  const validation = validateConfiguration(rawPayload);
  if (!validation.valid) {
    return {
      ok: false,
      errors: validation.errors,
      normalized: null,
      findings: [],
      summary: null,
    };
  }

  const normalized = validation.normalized;
  const findings = [];

  for (const resource of normalized.resources) {
    for (const rule of RULES) {
      if (!rule.resourceTypes.includes(resource.type)) continue;

      const matches = rule.evaluate(resource);
      for (const match of matches) {
        findings.push({
          ruleId: rule.id,
          findingKey: `${rule.id}::${resource.id}::${match.evidenceKey}`,
          title: rule.title,
          severity: rule.severity,
          status: 'open',
          resource: {
            id: resource.id,
            name: resource.name,
            type: resource.type,
            region: resource.region,
            environment: resource.environment,
          },
          description: rule.description,
          conditions: rule.conditions,
          triggerReason: match.triggerReason,
          evidence: match.evidence,
          remediation: rule.remediation,
          assumptions: rule.assumptions,
        });
      }
    }
  }

  // Sort deterministically so identical input always produces the exact same ordering.
  findings.sort((a, b) => {
    const rankDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
    if (rankDiff !== 0) return rankDiff;
    if (a.ruleId !== b.ruleId) return a.ruleId.localeCompare(b.ruleId);
    if (a.resource.id !== b.resource.id) return a.resource.id.localeCompare(b.resource.id);
    return a.findingKey.localeCompare(b.findingKey);
  });

  const severityCounts = buildEmptySeverityCounts();
  for (const finding of findings) {
    severityCounts[finding.severity] += 1;
  }

  return {
    ok: true,
    errors: [],
    normalized,
    findings,
    summary: {
      resourceCount: normalized.resources.length,
      findingCount: findings.length,
      severityCounts,
    },
  };
}
