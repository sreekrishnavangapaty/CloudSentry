export function StatCard({ label, value, meta, icon: Icon }) {
  return (
    <div className="stat-card">
      <div className="stat-header">
        <span>{label}</span>
        {Icon ? <Icon size={16} /> : null}
      </div>
      <div className="stat-value">{value}</div>
      {meta ? <div className="stat-meta">{meta}</div> : null}
    </div>
  );
}
