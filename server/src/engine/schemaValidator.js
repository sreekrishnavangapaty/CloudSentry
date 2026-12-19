import {
  DATA_CLASSIFICATIONS,
  FORBIDDEN_OBJECT_KEYS,
  FORBIDDEN_SECRET_KEYS,
  LIMITS,
  RESOURCE_ENVIRONMENTS,
  RESOURCE_TYPES,
  SCHEMA_VERSION,
} from '../constants/domain.js';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value, maxLength = 200) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

function isValidCidr(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(trimmed);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1, 5).map(Number);
    const prefix = Number(ipv4Match[5]);
    return octets.every((n) => n >= 0 && n <= 255) && prefix >= 0 && prefix <= 32;
  }
  const ipv6Match = /^[0-9a-fA-F:]+\/(\d{1,3})$/.exec(trimmed);
  if (ipv6Match) {
    const prefix = Number(ipv6Match[1]);
    return trimmed.includes(':') && prefix >= 0 && prefix <= 128;
  }
  return false;
}

/**
 * Recursively scans for prototype-pollution keys and credential-like field names.
 * Only reports key paths, never key values, so secrets cannot leak into errors/logs.
 */
function scanUnsafeKeys(value, pathPrefix, errors, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') return;

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      scanUnsafeKeys(item, `${pathPrefix}[${index}]`, errors, depth + 1);
    });
    return;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    const currentPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    if (FORBIDDEN_OBJECT_KEYS.includes(key)) {
      errors.push({
        field: currentPath,
        message: `Disallowed object key "${key}" is rejected for safety.`,
      });
      continue;
    }

    const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (FORBIDDEN_SECRET_KEYS.includes(normalized)) {
      errors.push({
        field: currentPath,
        message:
          'This field appears to hold a real credential or secret. CloudSentry is an offline demo tool — remove credentials before uploading.',
      });
      continue;
    }

    scanUnsafeKeys(value[key], currentPath, errors, depth + 1);
  }
}

function validateStorageBucket(config, prefix, errors) {
  if (typeof config.publicAccess !== 'boolean') {
    errors.push({
      field: `${prefix}.publicAccess`,
      message: 'Required boolean field "publicAccess" must be true or false.',
    });
  }
  if (typeof config.encryptionEnabled !== 'boolean') {
    errors.push({
      field: `${prefix}.encryptionEnabled`,
      message: 'Required boolean field "encryptionEnabled" must be true or false.',
    });
  }
  if (config.versioningEnabled !== undefined && typeof config.versioningEnabled !== 'boolean') {
    errors.push({
      field: `${prefix}.versioningEnabled`,
      message: 'Optional field "versioningEnabled" must be a boolean when provided.',
    });
  }
  if (
    config.accessLoggingEnabled !== undefined &&
    typeof config.accessLoggingEnabled !== 'boolean'
  ) {
    errors.push({
      field: `${prefix}.accessLoggingEnabled`,
      message: 'Optional field "accessLoggingEnabled" must be a boolean when provided.',
    });
  }
  if (
    config.dataClassification !== undefined &&
    !DATA_CLASSIFICATIONS.includes(config.dataClassification)
  ) {
    errors.push({
      field: `${prefix}.dataClassification`,
      message: `Optional field "dataClassification" must be one of: ${DATA_CLASSIFICATIONS.join(', ')}.`,
    });
  }

  return {
    publicAccess: config.publicAccess,
    encryptionEnabled: config.encryptionEnabled,
    ...(config.versioningEnabled !== undefined
      ? { versioningEnabled: config.versioningEnabled }
      : {}),
    ...(config.accessLoggingEnabled !== undefined
      ? { accessLoggingEnabled: config.accessLoggingEnabled }
      : {}),
    ...(config.dataClassification !== undefined
      ? { dataClassification: config.dataClassification }
      : {}),
  };
}

function validateSecurityGroup(config, prefix, errors) {
  if (!Array.isArray(config.rules)) {
    errors.push({
      field: `${prefix}.rules`,
      message: 'Required field "rules" must be an array of firewall rule objects.',
    });
    return null;
  }

  if (config.rules.length > LIMITS.MAX_NESTED_ITEMS) {
    errors.push({
      field: `${prefix}.rules`,
      message: `A security group may contain at most ${LIMITS.MAX_NESTED_ITEMS} rules.`,
    });
    return null;
  }

  const sanitizedRules = [];
  config.rules.forEach((rule, index) => {
    const rulePath = `${prefix}.rules[${index}]`;
    if (!isPlainObject(rule)) {
      errors.push({ field: rulePath, message: 'Each firewall rule must be an object.' });
      return;
    }

    if (!['inbound', 'outbound'].includes(rule.direction)) {
      errors.push({
        field: `${rulePath}.direction`,
        message: 'Field "direction" must be "inbound" or "outbound".',
      });
    }

    if (!['tcp', 'udp', 'all'].includes(rule.protocol)) {
      errors.push({
        field: `${rulePath}.protocol`,
        message: 'Field "protocol" must be "tcp", "udp", or "all".',
      });
    }

    if (rule.protocol === 'all') {
      if (rule.port !== undefined && rule.port !== null) {
        errors.push({
          field: `${rulePath}.port`,
          message: 'When protocol is "all", omit "port" or set it to null.',
        });
      }
    } else if (rule.port !== undefined && rule.port !== null) {
      if (!Number.isInteger(rule.port) || rule.port < 1 || rule.port > 65535) {
        errors.push({
          field: `${rulePath}.port`,
          message: 'Field "port" must be an integer between 1 and 65535.',
        });
      }
    } else {
      const hasRange =
        Number.isInteger(rule.fromPort) &&
        Number.isInteger(rule.toPort) &&
        rule.fromPort >= 1 &&
        rule.toPort <= 65535 &&
        rule.fromPort <= rule.toPort;
      if (!hasRange) {
        errors.push({
          field: `${rulePath}.port`,
          message:
            'Specify either an integer "port" (1-65535) or a valid "fromPort"/"toPort" range.',
        });
      }
    }

    if (!isValidCidr(rule.cidr)) {
      errors.push({
        field: `${rulePath}.cidr`,
        message: 'Field "cidr" must be a valid IPv4 or IPv6 CIDR block (e.g., 10.0.0.0/16).',
      });
    }

    const sanitizedRule = {
      direction: rule.direction,
      protocol: rule.protocol,
      cidr: typeof rule.cidr === 'string' ? rule.cidr.trim() : rule.cidr,
      ...(rule.port !== undefined ? { port: rule.port } : {}),
      ...(rule.fromPort !== undefined ? { fromPort: rule.fromPort } : {}),
      ...(rule.toPort !== undefined ? { toPort: rule.toPort } : {}),
      ...(typeof rule.description === 'string'
        ? { description: rule.description.trim().slice(0, 160) }
        : {}),
    };
    sanitizedRules.push(sanitizedRule);
  });

  return { rules: sanitizedRules };
}

function validateIamPolicy(config, prefix, errors) {
  if (!Array.isArray(config.statements) || config.statements.length === 0) {
    errors.push({
      field: `${prefix}.statements`,
      message: 'Required field "statements" must be a non-empty array of IAM statements.',
    });
    return null;
  }

  if (config.statements.length > LIMITS.MAX_NESTED_ITEMS) {
    errors.push({
      field: `${prefix}.statements`,
      message: `An IAM policy may contain at most ${LIMITS.MAX_NESTED_ITEMS} statements.`,
    });
    return null;
  }

  const sanitizedStatements = [];
  config.statements.forEach((stmt, index) => {
    const stmtPath = `${prefix}.statements[${index}]`;
    if (!isPlainObject(stmt)) {
      errors.push({ field: stmtPath, message: 'Each IAM statement must be an object.' });
      return;
    }

    if (!['allow', 'deny'].includes(stmt.effect)) {
      errors.push({
        field: `${stmtPath}.effect`,
        message: 'Field "effect" must be "allow" or "deny".',
      });
    }

    if (
      !Array.isArray(stmt.actions) ||
      stmt.actions.length === 0 ||
      !stmt.actions.every((action) => isNonEmptyString(action, 120))
    ) {
      errors.push({
        field: `${stmtPath}.actions`,
        message: 'Field "actions" must be a non-empty array of action strings.',
      });
    }

    if (
      !Array.isArray(stmt.resources) ||
      stmt.resources.length === 0 ||
      !stmt.resources.every((res) => isNonEmptyString(res, 240))
    ) {
      errors.push({
        field: `${stmtPath}.resources`,
        message: 'Field "resources" must be a non-empty array of resource strings.',
      });
    }

    sanitizedStatements.push({
      ...(typeof stmt.sid === 'string' ? { sid: stmt.sid.trim().slice(0, 80) } : {}),
      effect: stmt.effect,
      actions: Array.isArray(stmt.actions)
        ? stmt.actions.map((a) => (typeof a === 'string' ? a.trim() : a))
        : [],
      resources: Array.isArray(stmt.resources)
        ? stmt.resources.map((r) => (typeof r === 'string' ? r.trim() : r))
        : [],
    });
  });

  return { statements: sanitizedStatements };
}

function validateDatabase(config, prefix, errors) {
  if (typeof config.publiclyAccessible !== 'boolean') {
    errors.push({
      field: `${prefix}.publiclyAccessible`,
      message: 'Required boolean field "publiclyAccessible" must be true or false.',
    });
  }
  if (typeof config.encryptionEnabled !== 'boolean') {
    errors.push({
      field: `${prefix}.encryptionEnabled`,
      message: 'Required boolean field "encryptionEnabled" must be true or false.',
    });
  }

  // Note: backupRetentionDays is intentionally optional at the structural level.
  // Omitting it is valid and NOT flagged; explicitly setting null or 0 triggers CS-DB-003.
  if (config.backupRetentionDays !== undefined && config.backupRetentionDays !== null) {
    if (
      !Number.isInteger(config.backupRetentionDays) ||
      config.backupRetentionDays < 0 ||
      config.backupRetentionDays > 3650
    ) {
      errors.push({
        field: `${prefix}.backupRetentionDays`,
        message:
          'Optional field "backupRetentionDays" must be null or an integer between 0 and 3650.',
      });
    }
  }

  if (config.engine !== undefined && !isNonEmptyString(config.engine, 60)) {
    errors.push({
      field: `${prefix}.engine`,
      message: 'Optional field "engine" must be a non-empty string when provided.',
    });
  }

  return {
    publiclyAccessible: config.publiclyAccessible,
    encryptionEnabled: config.encryptionEnabled,
    ...(config.engine !== undefined ? { engine: config.engine.trim() } : {}),
    ...(Object.prototype.hasOwnProperty.call(config, 'backupRetentionDays')
      ? { backupRetentionDays: config.backupRetentionDays }
      : {}),
  };
}

/**
 * Validates and sanitizes an incoming configuration payload strictly against
 * CloudSentry schema v1.0. Returns `{ valid, errors, normalized }`.
 */
export function validateConfiguration(payload) {
  const errors = [];

  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errors: [{ field: 'root', message: 'Configuration must be a JSON object.' }],
      normalized: null,
    };
  }

  scanUnsafeKeys(payload, '', errors);
  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  if (payload.schemaVersion !== SCHEMA_VERSION) {
    errors.push({
      field: 'schemaVersion',
      message: `Unsupported or missing schemaVersion. Expected "${SCHEMA_VERSION}".`,
    });
  }

  if (!isNonEmptyString(payload.environment, 80)) {
    errors.push({
      field: 'environment',
      message: 'Required field "environment" must be a non-empty string (max 80 characters).',
    });
  }

  if (payload.description !== undefined && typeof payload.description !== 'string') {
    errors.push({
      field: 'description',
      message: 'Optional field "description" must be a string.',
    });
  } else if (
    typeof payload.description === 'string' &&
    payload.description.length > LIMITS.MAX_DESCRIPTION_LENGTH
  ) {
    errors.push({
      field: 'description',
      message: `Optional field "description" cannot exceed ${LIMITS.MAX_DESCRIPTION_LENGTH} characters.`,
    });
  }

  if (
    payload.isDemonstrationData !== undefined &&
    typeof payload.isDemonstrationData !== 'boolean'
  ) {
    errors.push({
      field: 'isDemonstrationData',
      message: 'Optional field "isDemonstrationData" must be a boolean.',
    });
  }

  if (!Array.isArray(payload.resources) || payload.resources.length === 0) {
    errors.push({
      field: 'resources',
      message: 'Required field "resources" must be a non-empty array.',
    });
    return { valid: false, errors, normalized: null };
  }

  if (payload.resources.length > LIMITS.MAX_RESOURCES) {
    errors.push({
      field: 'resources',
      message: `A single configuration review cannot exceed ${LIMITS.MAX_RESOURCES} resources.`,
    });
    return { valid: false, errors, normalized: null };
  }

  const seenIds = new Set();
  const normalizedResources = [];

  payload.resources.forEach((resource, index) => {
    const prefix = `resources[${index}]`;
    if (!isPlainObject(resource)) {
      errors.push({ field: prefix, message: 'Each resource entry must be an object.' });
      return;
    }

    if (!isNonEmptyString(resource.id, 100)) {
      errors.push({
        field: `${prefix}.id`,
        message: 'Required field "id" must be a non-empty string (max 100 characters).',
      });
    } else if (seenIds.has(resource.id.trim())) {
      errors.push({
        field: `${prefix}.id`,
        message: `Duplicate resource id "${resource.id.trim()}" found. Every resource must have a unique id.`,
      });
    } else {
      seenIds.add(resource.id.trim());
    }

    if (!isNonEmptyString(resource.name, 160)) {
      errors.push({
        field: `${prefix}.name`,
        message: 'Required field "name" must be a non-empty string (max 160 characters).',
      });
    }

    if (!RESOURCE_TYPES.includes(resource.type)) {
      errors.push({
        field: `${prefix}.type`,
        message: `Unsupported resource type "${String(resource.type)}". Supported types: ${RESOURCE_TYPES.join(', ')}.`,
      });
    }

    if (resource.region !== undefined && !isNonEmptyString(resource.region, 60)) {
      errors.push({
        field: `${prefix}.region`,
        message: 'Optional field "region" must be a non-empty string when provided.',
      });
    }

    if (
      resource.environment !== undefined &&
      !RESOURCE_ENVIRONMENTS.includes(resource.environment)
    ) {
      errors.push({
        field: `${prefix}.environment`,
        message: `Optional field "environment" must be one of: ${RESOURCE_ENVIRONMENTS.join(', ')}.`,
      });
    }

    if (!isPlainObject(resource.config)) {
      errors.push({
        field: `${prefix}.config`,
        message: 'Required field "config" must be a JSON object.',
      });
      return;
    }

    let sanitizedConfig = null;
    switch (resource.type) {
      case 'storage_bucket':
        sanitizedConfig = validateStorageBucket(resource.config, `${prefix}.config`, errors);
        break;
      case 'security_group':
        sanitizedConfig = validateSecurityGroup(resource.config, `${prefix}.config`, errors);
        break;
      case 'iam_policy':
        sanitizedConfig = validateIamPolicy(resource.config, `${prefix}.config`, errors);
        break;
      case 'database':
        sanitizedConfig = validateDatabase(resource.config, `${prefix}.config`, errors);
        break;
      default:
        break;
    }

    if (sanitizedConfig) {
      normalizedResources.push({
        id: typeof resource.id === 'string' ? resource.id.trim() : '',
        name: typeof resource.name === 'string' ? resource.name.trim() : '',
        type: resource.type,
        region: typeof resource.region === 'string' ? resource.region.trim() : 'unspecified',
        environment: resource.environment || 'demo',
        config: sanitizedConfig,
      });
    }
  });

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      schemaVersion: SCHEMA_VERSION,
      environment: payload.environment.trim(),
      description: typeof payload.description === 'string' ? payload.description.trim() : '',
      isDemonstrationData: payload.isDemonstrationData ?? true,
      resources: normalizedResources,
    },
  };
}
