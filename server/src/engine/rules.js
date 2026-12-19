import { SENSITIVE_PORTS } from '../constants/domain.js';

const ANY_PUBLIC_CIDRS = new Set(['0.0.0.0/0', '::/0']);

function getMatchedSensitivePorts(rule) {
  if (rule.protocol === 'all') {
    return [...SENSITIVE_PORTS];
  }
  if (Number.isInteger(rule.port)) {
    return SENSITIVE_PORTS.includes(rule.port) ? [rule.port] : [];
  }
  if (Number.isInteger(rule.fromPort) && Number.isInteger(rule.toPort)) {
    return SENSITIVE_PORTS.filter((port) => port >= rule.fromPort && port <= rule.toPort);
  }
  return [];
}

function isServiceWildcard(action) {
  return action === '*' || /^[a-z0-9-]+:\*$/i.test(action);
}

/**
 * Transparent, deterministic CloudSentry rule catalog (11 rules).
 * Each rule evaluates only documented fields in schema v1.0 and makes no network calls.
 */
export const RULES = Object.freeze([
  {
    id: 'CS-STG-001',
    title: 'Public access enabled on non-public storage bucket',
    severity: 'critical',
    resourceTypes: ['storage_bucket'],
    description:
      'A storage bucket allows public access even though it is not explicitly classified as public data. Anyone who discovers the bucket address may be able to read or download stored files.',
    conditions:
      'Triggers when config.publicAccess is true and config.dataClassification is not "public".',
    remediation:
      'Set config.publicAccess to false unless the bucket is deliberately used for public static assets. If public hosting is intentional, set dataClassification to "public" and serve only non-sensitive files.',
    assumptions:
      'If dataClassification is omitted, CloudSentry assumes the bucket is intended to stay private/internal. This rule inspects the JSON snapshot only and cannot verify live bucket policies.',
    evaluate(resource) {
      const { publicAccess, dataClassification } = resource.config;
      if (publicAccess === true && dataClassification !== 'public') {
        return [
          {
            evidenceKey: 'publicAccess',
            triggerReason:
              dataClassification === undefined
                ? 'publicAccess is true and dataClassification is not set to "public" (defaults to private assumption).'
                : `publicAccess is true on a bucket classified as "${dataClassification}".`,
            evidence: {
              publicAccess,
              dataClassification: dataClassification ?? '(omitted — treated as non-public)',
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-STG-002',
    title: 'Encryption at rest disabled on storage bucket',
    severity: 'high',
    resourceTypes: ['storage_bucket'],
    description:
      'Encryption at rest protects stored objects if underlying storage media is accessed improperly. This bucket has encryption explicitly turned off.',
    conditions: 'Triggers when config.encryptionEnabled is false.',
    remediation:
      'Enable default server-side encryption (set config.encryptionEnabled to true) using a managed or customer-controlled encryption key.',
    assumptions:
      'Evaluates only the boolean encryptionEnabled flag; it does not verify key rotation or cipher strength.',
    evaluate(resource) {
      if (resource.config.encryptionEnabled === false) {
        return [
          {
            evidenceKey: 'encryptionEnabled',
            triggerReason: 'config.encryptionEnabled is explicitly set to false.',
            evidence: {
              encryptionEnabled: false,
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-STG-003',
    title: 'Versioning disabled on production or confidential storage bucket',
    severity: 'medium',
    resourceTypes: ['storage_bucket'],
    description:
      'Without object versioning, accidental overwrites or deletions on important buckets cannot be easily rolled back.',
    conditions:
      'Triggers when config.versioningEnabled is explicitly false AND either resource.environment is "production" or config.dataClassification is "confidential".',
    remediation:
      'Enable versioning (set config.versioningEnabled to true) and pair it with lifecycle rules to manage old object versions cleanly.',
    assumptions:
      'If versioningEnabled is omitted, no finding is created because omission is allowed by schema v1.0.',
    evaluate(resource) {
      const { versioningEnabled, dataClassification } = resource.config;
      const isHighValueBucket =
        resource.environment === 'production' || dataClassification === 'confidential';
      if (versioningEnabled === false && isHighValueBucket) {
        return [
          {
            evidenceKey: 'versioningEnabled',
            triggerReason: `versioningEnabled is false on a bucket with environment="${resource.environment}" and dataClassification="${dataClassification ?? 'omitted'}".`,
            evidence: {
              versioningEnabled: false,
              environment: resource.environment,
              ...(dataClassification !== undefined ? { dataClassification } : {}),
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-STG-004',
    title: 'Access logging disabled on storage bucket',
    severity: 'low',
    resourceTypes: ['storage_bucket'],
    description:
      'Access logs record who requested objects and when. Disabling access logging makes it harder to investigate unusual downloads or misconfigurations.',
    conditions: 'Triggers when config.accessLoggingEnabled is explicitly set to false.',
    remediation:
      'Set config.accessLoggingEnabled to true and forward access logs to a dedicated audit bucket with restricted permissions.',
    assumptions:
      'If accessLoggingEnabled is omitted from the configuration, this rule does not flag it.',
    evaluate(resource) {
      if (resource.config.accessLoggingEnabled === false) {
        return [
          {
            evidenceKey: 'accessLoggingEnabled',
            triggerReason: 'config.accessLoggingEnabled is explicitly set to false.',
            evidence: {
              accessLoggingEnabled: false,
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-NET-001',
    title: 'Sensitive port or all protocols open to the public internet',
    severity: 'critical',
    resourceTypes: ['security_group'],
    description:
      'An inbound firewall rule exposes a remote administration or database port (or every port) to any IP address on the internet. This invites automated brute-force attempts and unauthorized access.',
    conditions:
      'Triggers for each inbound rule with cidr "0.0.0.0/0" or "::/0" where protocol is "all" or the port/range includes 22, 3389, 3306, 5432, 27017, or 6379.',
    remediation:
      'Restrict the source CIDR to trusted corporate or VPN IP ranges, remove direct public database exposure, and allow only required ports (for example, HTTPS 443 on public web load balancers).',
    assumptions:
      'Assumes 0.0.0.0/0 and ::/0 represent unrestricted internet access. Does not account for upstream NAT gateways, WAFs, or VPN tunnels absent from the sample JSON.',
    evaluate(resource) {
      const matches = [];
      resource.config.rules.forEach((rule, index) => {
        if (rule.direction !== 'inbound' || !ANY_PUBLIC_CIDRS.has(rule.cidr)) return;
        const matchedPorts = getMatchedSensitivePorts(rule);
        if (matchedPorts.length === 0) return;

        const portLabel =
          rule.protocol === 'all'
            ? 'all ports/protocols'
            : `sensitive port(s) ${matchedPorts.join(', ')}`;

        matches.push({
          evidenceKey: `rule-${index}-${rule.protocol}-${rule.cidr}`,
          triggerReason: `Inbound rule #${index + 1} permits ${portLabel} from ${rule.cidr}.`,
          evidence: {
            ruleIndex: index,
            ...rule,
            matchedSensitivePorts: matchedPorts,
          },
        });
      });
      return matches;
    },
  },
  {
    id: 'CS-NET-002',
    title: 'Unrestricted outbound traffic on all protocols',
    severity: 'low',
    resourceTypes: ['security_group'],
    description:
      'Allowing outbound traffic on every port and protocol to any address gives compromised workloads wide freedom to reach external destinations.',
    conditions:
      'Triggers for each outbound rule where protocol is "all" and cidr is "0.0.0.0/0" or "::/0".',
    remediation:
      'Replace wildcard outbound rules with targeted egress rules specifying only the protocols, ports, and destination CIDR ranges the workload needs.',
    assumptions:
      'Outbound-all rules are common defaults in starter cloud templates; treat this as a defense-in-depth hardening recommendation rather than a confirmed breach.',
    evaluate(resource) {
      const matches = [];
      resource.config.rules.forEach((rule, index) => {
        if (
          rule.direction === 'outbound' &&
          rule.protocol === 'all' &&
          ANY_PUBLIC_CIDRS.has(rule.cidr)
        ) {
          matches.push({
            evidenceKey: `outbound-all-${index}-${rule.cidr}`,
            triggerReason: `Outbound rule #${index + 1} allows all protocols to ${rule.cidr}.`,
            evidence: {
              ruleIndex: index,
              ...rule,
            },
          });
        }
      });
      return matches;
    },
  },
  {
    id: 'CS-IAM-001',
    title: 'Full administrator wildcard permission in IAM policy',
    severity: 'critical',
    resourceTypes: ['iam_policy'],
    description:
      'An "allow" statement grants every action ("*") on every resource ("*"). If attached to an account or service, it violates least privilege and expands the blast radius of any mistake or compromised credential.',
    conditions:
      'Triggers for each IAM statement where effect is "allow", actions includes "*", AND resources includes "*".',
    remediation:
      'Break the statement into scoped permissions that list only the specific actions and resource identifiers the user or service genuinely needs.',
    assumptions:
      'Evaluates statement fields directly; does not resolve IAM policy conditions, permission boundaries, or explicit deny overrides from other policies.',
    evaluate(resource) {
      const matches = [];
      resource.config.statements.forEach((stmt, index) => {
        if (
          stmt.effect === 'allow' &&
          stmt.actions.includes('*') &&
          stmt.resources.includes('*')
        ) {
          matches.push({
            evidenceKey: `stmt-admin-${index}`,
            triggerReason: `Statement ${stmt.sid || `#${index + 1}`} allows action "*" on resource "*".`,
            evidence: {
              statementIndex: index,
              ...(stmt.sid ? { sid: stmt.sid } : {}),
              effect: stmt.effect,
              actions: stmt.actions,
              resources: stmt.resources,
            },
          });
        }
      });
      return matches;
    },
  },
  {
    id: 'CS-IAM-002',
    title: 'Overly broad wildcard action in IAM policy',
    severity: 'high',
    resourceTypes: ['iam_policy'],
    description:
      'An "allow" statement uses a wildcard action (such as "*" or "storage:*"). Granting every action in a service often includes destructive or privilege-changing operations that are rarely needed together.',
    conditions:
      'Triggers for each "allow" statement containing "*" or "<service>:*" in actions, excluding statements already flagged as full admin by CS-IAM-001.',
    remediation:
      'Replace wildcard actions with the exact read/write operations required (for example, replace "storage:*" with ["storage:GetObject", "storage:ListBucket"]).',
    assumptions:
      'Does not evaluate IAM condition clauses or resource-level deny statements. Scoped admin roles may legitimately require some service wildcards if justified.',
    evaluate(resource) {
      const matches = [];
      resource.config.statements.forEach((stmt, index) => {
        if (stmt.effect !== 'allow') return;
        const isFullAdmin = stmt.actions.includes('*') && stmt.resources.includes('*');
        if (isFullAdmin) return;

        const wildcardActions = stmt.actions.filter(isServiceWildcard);
        if (wildcardActions.length > 0) {
          matches.push({
            evidenceKey: `stmt-wildcard-${index}`,
            triggerReason: `Statement ${stmt.sid || `#${index + 1}`} allows wildcard action(s): ${wildcardActions.join(', ')}.`,
            evidence: {
              statementIndex: index,
              ...(stmt.sid ? { sid: stmt.sid } : {}),
              effect: stmt.effect,
              wildcardActions,
              resources: stmt.resources,
            },
          });
        }
      });
      return matches;
    },
  },
  {
    id: 'CS-DB-001',
    title: 'Database instance marked publicly accessible',
    severity: 'critical',
    resourceTypes: ['database'],
    description:
      'A publicly accessible database can be targeted directly from the public internet instead of staying isolated inside a private network tier.',
    conditions: 'Triggers when config.publiclyAccessible is true.',
    remediation:
      'Set config.publiclyAccessible to false, place the database in private subnets, and allow application servers to connect over internal networking only.',
    assumptions:
      'Checks the boolean publiclyAccessible field only; does not inspect accompanying firewall rules or TLS enforcement.',
    evaluate(resource) {
      if (resource.config.publiclyAccessible === true) {
        return [
          {
            evidenceKey: 'publiclyAccessible',
            triggerReason: 'config.publiclyAccessible is explicitly set to true.',
            evidence: {
              publiclyAccessible: true,
              ...(resource.config.engine ? { engine: resource.config.engine } : {}),
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-DB-002',
    title: 'Encryption at rest disabled on database instance',
    severity: 'high',
    resourceTypes: ['database'],
    description:
      'Databases frequently hold sensitive user, billing, or application records. Disabling encryption at rest leaves underlying storage files and snapshots unprotected.',
    conditions: 'Triggers when config.encryptionEnabled is false.',
    remediation:
      'Enable storage encryption at rest (set config.encryptionEnabled to true) when provisioning or migrating the database instance.',
    assumptions:
      'Verifies only the encryptionEnabled flag in the sample schema, not encryption-in-transit (TLS) settings.',
    evaluate(resource) {
      if (resource.config.encryptionEnabled === false) {
        return [
          {
            evidenceKey: 'encryptionEnabled',
            triggerReason: 'config.encryptionEnabled is explicitly set to false.',
            evidence: {
              encryptionEnabled: false,
              ...(resource.config.engine ? { engine: resource.config.engine } : {}),
            },
          },
        ];
      }
      return [];
    },
  },
  {
    id: 'CS-DB-003',
    title: 'Database automated backup retention disabled or unconfigured',
    severity: 'medium',
    resourceTypes: ['database'],
    description:
      'When backup retention is explicitly set to 0 days or null, accidental data deletion or corruption may lead to permanent data loss.',
    conditions:
      'Triggers when config.backupRetentionDays is explicitly 0 or null. Omitting the field entirely is valid in schema v1.0 and does not trigger this rule.',
    remediation:
      'Configure automated backups with a retention period suited to your recovery requirements (for example, 7 to 30 days).',
    assumptions:
      'Distinguishes between omitted optional configuration (not flagged) and an explicit 0/null value indicating backups are turned off or unset.',
    evaluate(resource) {
      if (!Object.prototype.hasOwnProperty.call(resource.config, 'backupRetentionDays')) {
        return [];
      }
      const value = resource.config.backupRetentionDays;
      if (value === 0 || value === null) {
        return [
          {
            evidenceKey: 'backupRetentionDays',
            triggerReason:
              value === null
                ? 'config.backupRetentionDays is explicitly set to null (unconfigured).'
                : 'config.backupRetentionDays is set to 0 days (automated backups disabled).',
            evidence: {
              backupRetentionDays: value,
              ...(resource.config.engine ? { engine: resource.config.engine } : {}),
            },
          },
        ];
      }
      return [];
    },
  },
]);

export function getPublicRuleCatalog() {
  return RULES.map(({ id, title, severity, resourceTypes, description, conditions, remediation, assumptions }) => ({
    id,
    title,
    severity,
    resourceTypes,
    description,
    conditions,
    remediation,
    assumptions,
  }));
}
