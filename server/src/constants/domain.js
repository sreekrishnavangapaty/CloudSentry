export const SCHEMA_VERSION = '1.0';

export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);

export const SEVERITY_RANK = Object.freeze({
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
});

export const FINDING_STATUSES = Object.freeze(['open', 'in_progress', 'resolved']);

export const RESOURCE_TYPES = Object.freeze([
  'storage_bucket',
  'security_group',
  'iam_policy',
  'database',
]);

export const DATA_CLASSIFICATIONS = Object.freeze(['public', 'internal', 'confidential']);

export const RESOURCE_ENVIRONMENTS = Object.freeze([
  'development',
  'staging',
  'production',
  'demo',
]);

export const SOURCE_TYPES = Object.freeze(['sample', 'upload', 'paste']);

export const SENSITIVE_PORTS = Object.freeze([22, 3389, 3306, 5432, 27017, 6379]);

export const LIMITS = Object.freeze({
  MAX_UPLOAD_BYTES: 1024 * 1024, // 1 MB JSON upload cap
  MAX_RESOURCES: 200,
  MAX_NESTED_ITEMS: 100, // max firewall rules or IAM statements per resource
  MAX_TITLE_LENGTH: 120,
  MAX_NOTE_LENGTH: 500,
  MAX_DESCRIPTION_LENGTH: 500,
  DEFAULT_PAGE_SIZE: 12,
  MAX_PAGE_SIZE: 100,
});

/**
 * Field names that suggest real credentials. CloudSentry is an offline demo tool
 * and explicitly refuses payloads that appear to contain real secrets.
 */
export const FORBIDDEN_SECRET_KEYS = Object.freeze([
  'aws_access_key_id',
  'aws_secret_access_key',
  'aws_session_token',
  'accesskeyid',
  'secretaccesskey',
  'sessiontoken',
  'privatekey',
  'private_key',
  'clientsecret',
  'client_secret',
  'password',
  'dbpassword',
  'apikey',
  'api_key',
  'accesstoken',
  'access_token',
  'connectionstring',
  'mongodb_uri',
]);

export const FORBIDDEN_OBJECT_KEYS = Object.freeze(['__proto__', 'constructor', 'prototype']);
