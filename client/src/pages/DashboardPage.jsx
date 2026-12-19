import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { BarBreakdown } from '../components/BarBreakdown.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { AlertIcon, CheckCircleIcon, HistoryIcon, ScanIcon, ShieldIcon } from '../components/Icons.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { SeverityBadge } from '../components/SeverityBadge.jsx';
import { StatCard } from '../components/StatCard.jsx';
import { formatDate, formatSourceType } from '../utils/formatters.js';

export function DashboardPage({ onRefreshHealth }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getOverview();
      setOverview(response.data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading) {
    return <LoadingSpinner label="Loading overview metrics from MongoDB..." />;
  }

  if (error) {
    return (
      <div className="stack-md">
        <div className="page-header">
          <div>
            <h1 className="page-title">Overview</h1>
            <p className="page-subtitle">Summary of saved configuration reviews and findings.</p>
          </div>
          <a href="#/review" className="btn btn-primary">
            <ScanIcon size={16} />
            New Review
          </a>
        </div>
        <AlertBanner
          type="error"
          title="Could not load dashboard metrics"
          message={error.message}
          action={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onRefreshHealth();
                loadOverview();
              }}
            >
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const totalFindings = overview.totalFindings;
  const openCount = overview.statusCounts.open + overview.statusCounts.in_progress;

  const severityRows = [
    { key: 'critical', label: 'Critical', count: overview.severityCounts.critical },
    { key: 'high', label: 'High', count: overview.severityCounts.high },
    { key: 'medium', label: 'Medium', count: overview.severityCounts.medium },
    { key: 'low', label: 'Low', count: overview.severityCounts.low },
  ];

  const statusRows = [
    { key: 'open', label: 'Open', count: overview.statusCounts.open },
    { key: 'in_progress', label: 'In Progress', count: overview.statusCounts.in_progress },
    { key: 'resolved', label: 'Resolved', count: overview.statusCounts.resolved },
  ];

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">
            Database-computed metrics across saved CloudSentry configuration reviews.
            {overview.totalReviews > 0 && overview.hasOnlyDemonstrationData
              ? ' Showing demonstration data only.'
              : ''}
          </p>
        </div>
        <div className="inline-actions">
          <a href="#/findings" className="btn btn-secondary">
            View Findings
          </a>
          <a href="#/review" className="btn btn-primary">
            <ScanIcon size={16} />
            Start New Review
          </a>
        </div>
      </div>

      <section className="stats-grid" aria-label="Summary metrics">
        <StatCard
          label="Reviewed Resources"
          value={overview.totalResources}
          meta={`Across ${overview.totalReviews} saved review${overview.totalReviews === 1 ? '' : 's'}`}
          icon={ShieldIcon}
        />
        <StatCard
          label="Total Findings"
          value={totalFindings}
          meta={`${overview.activeRules} predefined rules active`}
          icon={AlertIcon}
        />
        <StatCard
          label="Active / Unresolved"
          value={openCount}
          meta={`${overview.statusCounts.open} open · ${overview.statusCounts.in_progress} in progress`}
          icon={HistoryIcon}
        />
        <StatCard
          label="Resolved Findings"
          value={overview.statusCounts.resolved}
          meta="Tracked inside CloudSentry"
          icon={CheckCircleIcon}
        />
      </section>

      {overview.totalReviews === 0 ? (
        <div className="card">
          <EmptyState
            icon={ScanIcon}
            title="No configuration reviews saved yet"
            description="Run your first demonstration review using a built-in sample or upload a schema v1.0 JSON file to inspect findings and track remediation."
            action={
              <a href="#/review" className="btn btn-primary">
                Run First Configuration Review
              </a>
            }
          />
        </div>
      ) : (
        <>
          <div className="two-col-grid">
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Findings by Severity</h2>
                  <p className="card-subtitle">Distribution across all saved findings</p>
                </div>
              </div>
              <div className="card-body">
                {totalFindings === 0 ? (
                  <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
                    Zero findings detected across all reviewed resources so far.
                  </p>
                ) : (
                  <BarBreakdown rows={severityRows} total={totalFindings} />
                )}
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Remediation Progress</h2>
                  <p className="card-subtitle">Tracker status stored in MongoDB</p>
                </div>
              </div>
              <div className="card-body">
                {totalFindings === 0 ? (
                  <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
                    No findings require remediation tracking yet.
                  </p>
                ) : (
                  <BarBreakdown rows={statusRows} total={totalFindings} />
                )}
              </div>
            </section>
          </div>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Recently Reviewed Configurations</h2>
                <p className="card-subtitle">Latest snapshots persisted in MongoDB</p>
              </div>
              <a href="#/history" className="btn btn-secondary btn-sm">
                View All History
              </a>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Review</th>
                    <th>Source</th>
                    <th>Resources</th>
                    <th>Findings</th>
                    <th>Resolved</th>
                    <th>Reviewed At</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recentReviews.map((review) => (
                    <tr key={review._id}>
                      <td>
                        <span className="cell-primary">{review.title}</span>
                        <span className="cell-secondary mono">{review.environment}</span>
                      </td>
                      <td>
                        <span className="badge badge-neutral">
                          {formatSourceType(review.sourceType)}
                        </span>
                      </td>
                      <td>{review.resourceCount}</td>
                      <td>{review.findingCount}</td>
                      <td>
                        {review.resolvedCount} / {review.findingCount}
                      </td>
                      <td className="text-sm text-muted">{formatDate(review.createdAt)}</td>
                      <td>
                        <a href={`#/history/${review._id}`} className="btn btn-secondary btn-sm">
                          Inspect
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {overview.topRules.length > 0 ? (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Most Triggered Rules</h2>
                  <p className="card-subtitle">Click a rule to filter matching findings</p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Rule ID</th>
                      <th>Finding Title</th>
                      <th>Severity</th>
                      <th>Total Matches</th>
                      <th>Still Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.topRules.map((rule) => (
                      <tr key={rule.ruleId}>
                        <td>
                          <a href={`#/findings?ruleId=${encodeURIComponent(rule.ruleId)}`} className="rule-chip">
                            {rule.ruleId}
                          </a>
                        </td>
                        <td>{rule.title}</td>
                        <td>
                          <SeverityBadge severity={rule.severity} />
                        </td>
                        <td>{rule.count}</td>
                        <td>{rule.openCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
