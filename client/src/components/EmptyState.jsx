import { InfoIcon } from './Icons.jsx';

export function EmptyState({ icon: Icon = InfoIcon, title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Icon size={20} />
      </div>
      <h3 className="empty-state-title">{title}</h3>
      <p className="empty-state-text">{description}</p>
      {action || null}
    </div>
  );
}
