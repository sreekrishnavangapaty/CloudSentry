import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { AlertIcon, ScanIcon } from '../components/Icons.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { SeverityBadge } from '../components/SeverityBadge.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatResourceType, formatShortDate } from '../utils/formatters.js';

export function FindingsPage({ queryParams }) {
  const [searchInput, setSearchInput] = useState(queryParams.search || '');
  const [search, setSearch] = useState(queryParams.search || '');
  const [severity, setSeverity] = useState(queryParams.severity || '');
  const [status, setStatus] = useState(queryParams.status || '');
  const [ruleId, setRuleId] = useState(queryParams.ruleId || '');
  const [reviewId, setReviewId] = useState(queryParams.reviewId || '');
  const [sort, setSort] = useState('severity_desc');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, totalPages: 1, limit: 12 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Sync incoming hash query parameters when navigating from Overview/History links.
  useEffect(() => {
    setRuleId(queryParams.ruleId || '');
    setReviewId(queryParams.reviewId || '');
    if (queryParams.severity !== undefined) setSeverity(queryParams.severity || '');
    if (queryParams.status !== undefined) setStatus(queryParams.status || '');
    setPage(1);
  }, [queryParams.ruleId, queryParams.reviewId, queryParams.severity, queryParams.status]);

  // Light debounce for search input so typing feels responsive without flooding the API.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadFindings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getFindings({
        search,
        severity,
        status,
        ruleId,
        reviewId,
        sort,
        page,
        limit: 12,
      });
      setItems(response.data);
      setMeta(response.meta);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, severity, status, ruleId, reviewId, sort, page]);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  const hasFilters = Boolean(search || severity || status || ruleId || reviewId);

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setSeverity('');
    setStatus('');
    setRuleId('');
    setReviewId('');
    setSort('severity_desc');
    setPage(1);
    if (window.location.hash.includes('?')) {
      window.location.hash = '#/findings';
    }
  }

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Findings</h1>
          <p className="page-subtitle">
            Search, filter, sort, and inspect security findings persisted in MongoDB.
          </p>
        </div>
        <a href="#/review" className="btn btn-primary">
          <ScanIcon size={16} />
          New Review
        </a>
      </div>

      {ruleId || reviewId ? (
        <AlertBanner
          type="info"
          message={`Showing filtered results${ruleId ? ` for rule ${ruleId}` : ''}${reviewId ? ` inside review ${reviewId}` : ''}.`}
          action={
            <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
              Clear Scope
            </button>
          }
        />
      ) : null}

      <section className="card">
        <div className="filter-bar">
          <div className="field-group grow">
            <label htmlFor="finding-search" className="field-label">
              Search
            </label>
            <input
              id="finding-search"
              type="search"
              className="input"
              placeholder="Title, rule ID, resource name or ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="field-group filter-select">
            <label htmlFor="finding-severity" className="field-label">
              Severity
            </label>
            <select
              id="finding-severity"
              className="select"
              value={severity}
              onChange={(e) => {
                setSeverity(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="field-group filter-select">
            <label htmlFor="finding-status" className="field-label">
              Status
            </label>
            <select
              id="finding-status"
              className="select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          <div className="field-group filter-select-wide">
            <label htmlFor="finding-sort" className="field-label">
              Sort By
            </label>
            <select
              id="finding-sort"
              className="select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="severity_desc">Severity (Critical first)</option>
              <option value="severity_asc">Severity (Low first)</option>
              <option value="newest">Detected Date (Newest)</option>
              <option value="oldest">Detected Date (Oldest)</option>
              <option value="title_asc">Title (A–Z)</option>
              <option value="status">Status</option>
            </select>
          </div>

          {hasFilters ? (
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Reset
            </button>
          ) : null}
        </div>

        {loading ? (
          <LoadingSpinner label="Loading findings..." />
        ) : error ? (
          <div className="card-body">
            <AlertBanner
              type="error"
              title="Failed to load findings"
              message={error.message}
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadFindings}>
                  Retry
                </button>
              }
            />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={AlertIcon}
            title={hasFilters ? 'No findings match your filters' : 'No findings recorded yet'}
            description={
              hasFilters
                ? 'Try clearing your search term or selecting a broader severity or status filter.'
                : 'Run a configuration review against a risky demonstration sample to see findings appear here.'
            }
            action={
              hasFilters ? (
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  Clear Filters
                </button>
              ) : (
                <a href="#/review" className="btn btn-primary">
                  Start New Review
                </a>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Finding</th>
                    <th>Severity</th>
                    <th>Affected Resource</th>
                    <th>Rule ID</th>
                    <th>Status</th>
                    <th>Detected</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((finding) => (
                    <tr key={finding._id}>
                      <td className="col-primary">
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
                          {formatResourceType(finding.resource.type)} ·{' '}
                          <span className="mono">{finding.resource.id}</span>
                        </span>
                      </td>
                      <td>
                        <span className="rule-chip">{finding.ruleId}</span>
                      </td>
                      <td>
                        <StatusBadge status={finding.status} />
                      </td>
                      <td className="text-sm text-muted" style={{ whiteSpace: 'nowrap' }}>
                        {formatShortDate(finding.createdAt)}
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

            <div className="pagination-bar">
              <span>
                Showing {items.length} of {meta.total} finding{meta.total === 1 ? '' : 's'} · Page{' '}
                {meta.page} of {meta.totalPages}
              </span>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
