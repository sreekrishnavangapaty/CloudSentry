import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ArrowLeftIcon, CheckCircleIcon } from '../components/Icons.jsx';
import { JsonPreview } from '../components/JsonPreview.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { SeverityBadge } from '../components/SeverityBadge.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatDate, formatResourceType, formatSourceType } from '../utils/formatters.js';

export function ReviewDetailPage({ reviewId }) {
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getReview(reviewId)
      .then((res) => {
        if (active) setReview(res.data);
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
  }, [reviewId]);

  if (loading) {
    return <LoadingSpinner label="Loading saved configuration review..." />;
  }

  if (error || !review) {
    return (
      <div className="stack-md">
        <div>
          <a href="#/history" className="btn btn-secondary btn-sm">
            <ArrowLeftIcon size={15} />
            Back to Review History
          </a>
        </div>
        <AlertBanner
          type="error"
          title="Could not load review"
          message={error?.message || 'Configuration review not found.'}
        />
      </div>
    );
  }

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <div style={{ marginBottom: '0.5rem' }}>
            <a href="#/history" className="btn btn-secondary btn-sm">
              <ArrowLeftIcon size={15} />
              Back to Review History
            </a>
          </div>
          <h1 className="page-title">{review.title}</h1>
          <p className="page-subtitle">
            {formatSourceType(review.sourceType)} · Environment{' '}
            <span className="mono">{review.environment}</span> · Saved {formatDate(review.createdAt)}
          </p>
        </div>
        <a href={`#/findings?reviewId=${review._id}`} className="btn btn-primary">
          Filter in Findings View
        </a>
      </div>

      <section className="card">
        <div className="card-body">
          <dl className="meta-grid meta-grid-4">
            <div className="meta-item">
              <dt>Resources</dt>
              <dd>{review.resourceCount}</dd>
            </div>
            <div className="meta-item">
              <dt>Total Findings</dt>
              <dd>{review.findingCount}</dd>
            </div>
            <div className="meta-item">
              <dt>Open / In Progress</dt>
              <dd>
                {review.statusCounts.open} / {review.statusCounts.in_progress}
              </dd>
            </div>
            <div className="meta-item">
              <dt>Resolved</dt>
              <dd>{review.statusCounts.resolved}</dd>
            </div>
          </dl>
          {review.description ? (
            <p className="text-sm text-muted" style={{ marginTop: '1rem', marginBottom: 0 }}>
              {review.description}
            </p>
          ) : null}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Findings From This Review</h2>
        </div>
        {review.findings.length === 0 ? (
          <EmptyState
            icon={CheckCircleIcon}
            title="Zero findings triggered"
            description="Every supported resource in this configuration snapshot passed all 11 built-in CloudSentry checks."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Finding</th>
                  <th>Severity</th>
                  <th>Resource</th>
                  <th>Rule ID</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {review.findings.map((finding) => (
                  <tr key={finding._id}>
                    <td>
                      <a href={`#/findings/${finding._id}`} className="cell-primary">
                        {finding.title}
                      </a>
                      <span className="cell-secondary">{finding.triggerReason}</span>
                    </td>
                    <td>
                      <SeverityBadge severity={finding.severity} />
                    </td>
                    <td>
                      <span className="cell-primary">{finding.resource.name}</span>
                      <span className="cell-secondary">
                        {formatResourceType(finding.resource.type)}
                      </span>
                    </td>
                    <td>
                      <span className="rule-chip">{finding.ruleId}</span>
                    </td>
                    <td>
                      <StatusBadge status={finding.status} />
                    </td>
                    <td>
                      <a href={`#/findings/${finding._id}`} className="btn btn-secondary btn-sm">
                        Details
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Reviewed Configuration Snapshot</h2>
            <p className="card-subtitle">
              Sanitized resource JSON stored with this review ({review.fileName || 'submitted payload'})
            </p>
          </div>
        </div>
        <div className="card-body">
          <JsonPreview value={review.snapshot} />
        </div>
      </section>
    </div>
  );
}
