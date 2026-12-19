import { AlertIcon, CheckCircleIcon, InfoIcon } from './Icons.jsx';

export function AlertBanner({ type = 'info', title, message, details, action }) {
  const Icon =
    type === 'success' ? CheckCircleIcon : type === 'error' || type === 'warning' ? AlertIcon : InfoIcon;

  return (
    <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={18} />
      <div className="alert-content">
        {title ? <div className="alert-title">{title}</div> : null}
        {message ? <div>{message}</div> : null}
        {Array.isArray(details) && details.length > 0 ? (
          <ul className="alert-list">
            {details.map((item, idx) => (
              <li key={`${item.field || 'err'}-${idx}`}>
                {item.field ? <span className="mono">{item.field}: </span> : null}
                {item.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {action || null}
    </div>
  );
}
