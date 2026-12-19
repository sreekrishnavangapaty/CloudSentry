const STATUS_LABELS = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

const SEVERITY_LABELS = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const RESOURCE_TYPE_LABELS = {
  storage_bucket: 'Storage Bucket',
  security_group: 'Security Group',
  iam_policy: 'IAM Policy',
  database: 'Database',
};

const SOURCE_LABELS = {
  sample: 'Built-in Sample',
  upload: 'JSON Upload',
  paste: 'Pasted JSON',
};

export function formatStatus(status) {
  return STATUS_LABELS[status] || status || 'Unknown';
}

export function formatSeverity(severity) {
  return SEVERITY_LABELS[severity] || severity || 'Unknown';
}

export function formatResourceType(type) {
  return RESOURCE_TYPE_LABELS[type] || type || 'Resource';
}

export function formatSourceType(sourceType) {
  return SOURCE_LABELS[sourceType] || sourceType || 'Manual';
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function safePercent(count, total) {
  if (!total || total <= 0) return 0;
  return Math.round((count / total) * 100);
}
