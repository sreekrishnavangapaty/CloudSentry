import { formatStatus } from '../utils/formatters.js';

export function StatusBadge({ status }) {
  const safe = ['open', 'in_progress', 'resolved'].includes(status) ? status : 'open';
  return <span className={`badge badge-${safe}`}>{formatStatus(safe)}</span>;
}
