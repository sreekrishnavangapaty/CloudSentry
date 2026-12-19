import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { SeverityBadge } from '../components/SeverityBadge.jsx';
import { formatResourceType } from '../utils/formatters.js';

export function RulesPage() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .getRules()
      .then((res) => {
        if (active) setRules(res.data);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Rule Catalog</h1>
          <p className="page-subtitle">
            Every check performed by CloudSentry&apos;s deterministic offline engine, including conditions and limitations.
          </p>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading rule catalog..." />
      ) : error ? (
        <AlertBanner type="error" title="Could not load rules" message={error.message} />
      ) : (
        <div className="stack-md">
          {rules.map((rule) => (
            <section key={rule.id} className="card">
              <div className="card-header">
                <div className="inline-actions">
                  <span className="rule-chip">{rule.id}</span>
                  <h2 className="card-title">{rule.title}</h2>
                </div>
                <div className="inline-actions">
                  {rule.resourceTypes.map((type) => (
                    <span key={type} className="badge badge-neutral">
                      {formatResourceType(type)}
                    </span>
                  ))}
                  <SeverityBadge severity={rule.severity} />
                </div>
              </div>
              <div className="card-body stack-sm">
                <p className="text-sm" style={{ marginBottom: 0 }}>
                  {rule.description}
                </p>
                <div className="text-sm">
                  <strong>Trigger condition: </strong>
                  <span className="text-muted">{rule.conditions}</span>
                </div>
                <div className="text-sm">
                  <strong>Recommended remediation: </strong>
                  <span className="text-muted">{rule.remediation}</span>
                </div>
                <div className="text-xs text-muted">
                  <strong>Assumptions / limits: </strong>
                  {rule.assumptions}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
