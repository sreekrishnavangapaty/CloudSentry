import { safePercent } from '../utils/formatters.js';

export function BarBreakdown({ rows, total }) {
  return (
    <div className="bar-list">
      {rows.map((row) => {
        const pct = safePercent(row.count, total);
        return (
          <div key={row.key} className="bar-row">
            <div className="bar-label-row">
              <span>{row.label}</span>
              <span>
                <strong>{row.count}</strong> ({pct}%)
              </span>
            </div>
            <div
              className="bar-track"
              role="progressbar"
              aria-label={`${row.label}: ${row.count} of ${total}`}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className={`bar-fill ${row.key}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
