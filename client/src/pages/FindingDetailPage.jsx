import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { ArrowLeftIcon } from '../components/Icons.jsx';
import { JsonPreview } from '../components/JsonPreview.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { SeverityBadge } from '../components/SeverityBadge.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatDate, formatResourceType } from '../utils/formatters.js';

export function FindingDetailPage({ findingId }) {
  const [finding, setFinding] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusInput, setStatusInput] = useState('open');
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSaveMessage(null);
    setSaveError(null);

    api
      .getFinding(findingId)
      .then((res) => {
        if (!active) return;
        setFinding(res.data);
        setStatusInput(res.data.status);
        setNoteInput(res.data.remediationNote || '');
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
  }, [findingId]);

  async function handleStatusSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    try {
      const response = await api.updateFindingStatus(findingId, {
        status: statusInput,
        note: noteInput,
      });
      setFinding((prev) => ({
        ...prev,
        ...response.data,
        review: prev.review,
      }));
      setSaveMessage('Remediation status saved to MongoDB.');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading finding details..." />;
  }

  if (error || !finding) {
    return (
      <div className="stack-md">
        <div>
          <a href="#/findings" className="btn btn-secondary btn-sm">
            <ArrowLeftIcon size={15} />
            Back to Findings
          </a>
        </div>
        <AlertBanner
          type="error"
          title="Could not load finding"
          message={error?.message || 'Finding not found.'}
        />
      </div>
    );
  }

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <div style={{ marginBottom: '0.5rem' }}>
            <a href="#/findings" className="btn btn-secondary btn-sm">
              <ArrowLeftIcon size={15} />
              Back to Findings
            </a>
          </div>
          <div className="inline-actions" style={{ marginBottom: '0.35rem' }}>
            <span className="rule-chip">{finding.ruleId}</span>
            <SeverityBadge severity={finding.severity} />
            <StatusBadge status={finding.status} />
          </div>
          <h1 className="page-title">{finding.title}</h1>
          <p className="page-subtitle">
            Detected on {formatDate(finding.createdAt)} · Resource{' '}
            <span className="mono">{finding.resource.name}</span>
          </p>
        </div>
      </div>

      <div className="detail-grid">
        <div className="stack-md">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Why This Setting May Be Risky</h2>
            </div>
            <div className="card-body stack-md">
              <p className="text-sm" style={{ marginBottom: 0 }}>
                {finding.description}
              </p>
              <div>
                <div className="field-label" style={{ marginBottom: '0.25rem' }}>
                  What Triggered This Rule
                </div>
                <p className="text-sm" style={{ marginBottom: 0 }}>
                  {finding.triggerReason}
                </p>
              </div>
              <div>
                <div className="field-label" style={{ marginBottom: '0.25rem' }}>
                  Rule Evaluation Condition
                </div>
                <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
                  {finding.conditions}
                </p>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Configuration Evidence</h2>
            </div>
            <div className="card-body stack-sm">
              <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                Exact excerpt from the analyzed JSON configuration that matched rule{' '}
                <code>{finding.ruleId}</code>.
              </p>
              <JsonPreview value={finding.evidence} />
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Recommended Corrective Action</h2>
            </div>
            <div className="card-body stack-md">
              <p className="text-sm" style={{ marginBottom: 0 }}>
                {finding.remediation}
              </p>
              <AlertBanner
                type="info"
                title="Scope & Assumptions"
                message={finding.assumptions}
              />
            </div>
          </section>
        </div>

        <aside className="stack-md">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Affected Resource</h2>
            </div>
            <div className="card-body">
              <dl className="meta-grid">
                <div className="meta-item">
                  <dt>Name</dt>
                  <dd>{finding.resource.name}</dd>
                </div>
                <div className="meta-item">
                  <dt>Resource ID</dt>
                  <dd className="mono">{finding.resource.id}</dd>
                </div>
                <div className="meta-item">
                  <dt>Type</dt>
                  <dd>{formatResourceType(finding.resource.type)}</dd>
                </div>
                <div className="meta-item">
                  <dt>Region</dt>
                  <dd>{finding.resource.region}</dd>
                </div>
                <div className="meta-item">
                  <dt>Environment</dt>
                  <dd>{finding.resource.environment}</dd>
                </div>
                <div className="meta-item">
                  <dt>Source Review</dt>
                  <dd>
                    {finding.review ? (
                      <a href={`#/history/${finding.review._id}`}>{finding.review.title}</a>
                    ) : (
                      <a href={`#/history/${finding.reviewId}`}>Inspect Review</a>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Remediation Tracking</h2>
                <p className="card-subtitle">Updates tracker status in MongoDB only</p>
              </div>
            </div>
            <form className="card-body stack-md" onSubmit={handleStatusSubmit}>
              {saveMessage ? <AlertBanner type="success" message={saveMessage} /> : null}
              {saveError ? <AlertBanner type="error" message={saveError} /> : null}

              <div className="field-group">
                <label htmlFor="remediation-status" className="field-label">
                  Status
                </label>
                <select
                  id="remediation-status"
                  className="select"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value)}
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="remediation-note" className="field-label">
                  Tracker Note (optional)
                </label>
                <textarea
                  id="remediation-note"
                  className="textarea"
                  maxLength={500}
                  placeholder="Document who is reviewing this item or what change was planned..."
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
                <span className="text-xs text-muted">{noteInput.length} / 500 characters</span>
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Remediation Status'}
              </button>

              <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                Changing status records your progress inside CloudSentry. It does not modify any
                live cloud resource.
              </p>
            </form>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Status History</h2>
            </div>
            <div className="card-body">
              {Array.isArray(finding.statusHistory) && finding.statusHistory.length > 0 ? (
                <ul className="timeline">
                  {[...finding.statusHistory].reverse().map((entry, index) => (
                    <li key={`${entry.updatedAt}-${index}`} className="timeline-item">
                      <div className="timeline-meta">
                        <StatusBadge status={entry.status} />
                        <span className="text-xs text-muted">{formatDate(entry.updatedAt)}</span>
                      </div>
                      {entry.note ? <p className="timeline-note">{entry.note}</p> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                  No status updates recorded yet.
                </p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
