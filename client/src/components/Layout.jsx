import { useState } from 'react';
import {
  AlertIcon,
  BookIcon,
  CloseIcon,
  DashboardIcon,
  HistoryIcon,
  InfoIcon,
  MenuIcon,
  ScanIcon,
  ShieldIcon,
} from './Icons.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Overview', href: '#/dashboard', Icon: DashboardIcon },
  { id: 'review', label: 'New Review', href: '#/review', Icon: ScanIcon },
  { id: 'findings', label: 'Findings', href: '#/findings', Icon: AlertIcon },
  { id: 'history', label: 'Review History', href: '#/history', Icon: HistoryIcon },
  { id: 'rules', label: 'Rule Catalog', href: '#/rules', Icon: BookIcon },
];

export function Layout({ activeSection, health, children }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const dbConnected = Boolean(health?.data?.database?.connected);
  const dbStatusLabel =
    health === null
      ? 'Checking API...'
      : dbConnected
        ? 'MongoDB connected'
        : health?.data?.status === 'unreachable'
          ? 'Backend unreachable'
          : 'MongoDB disconnected';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div
        className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <ShieldIcon size={20} />
          </div>
          <div>
            <div className="brand-name">CloudSentry</div>
            <div className="brand-subtitle">Config Risk Tracker</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          {NAV_ITEMS.map(({ id, label, href, Icon }) => (
            <a
              key={id}
              href={href}
              className={`nav-link ${activeSection === id ? 'active' : ''}`}
              aria-current={activeSection === id ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="db-status-row">
            <span
              className={`status-dot ${health === null ? '' : dbConnected ? 'online' : 'offline'}`}
              aria-hidden="true"
            />
            <span>{dbStatusLabel}</span>
          </div>
          <div>Offline rule engine · Schema v1.0</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-topbar">
          <div className="inline-actions">
            <ShieldIcon size={18} />
            <strong>CloudSentry</strong>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
          </button>
        </header>

        <div className="demo-strip" role="note">
          <div className="demo-strip-content">
            <InfoIcon size={14} />
            <span>
              <strong>Demonstration environment:</strong> CloudSentry evaluates uploaded or sample
              JSON snapshots using local rules. It does not connect to, scan, or modify live cloud
              accounts.
            </span>
          </div>
          <span className="mono">schema v1.0</span>
        </div>

        <main id="main-content" className="page-container">
          {children}
        </main>
      </div>
    </div>
  );
}
