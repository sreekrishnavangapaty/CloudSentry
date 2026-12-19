import { formatSeverity } from '../utils/formatters.js';

export function SeverityBadge({ severity }) {
  const safe = ['critical', 'high', 'medium', 'low'].includes(severity) ? severity : 'low';
  return <span className={`badge badge-${safe}`}>{formatSeverity(safe)}</span>;
}
