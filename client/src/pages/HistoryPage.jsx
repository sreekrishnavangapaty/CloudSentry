import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { HistoryIcon, ScanIcon, TrashIcon } from '../components/Icons.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { formatDate, formatSourceType } from '../utils/formatters.js';

export function HistoryPage() {
  const [reviews, setReviews] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getReviews({ search, sort });
      setReviews(response.data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, sort]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await api.deleteReview(pendingDelete._id);
      setFeedback({
        type: 'success',
        message: `Deleted "${res.data.title}" and ${res.data.deletedFindingsCount} associated finding(s).`,
      });
      setPendingDelete(null);
      await loadReviews();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">Configuration Review History</h1>
          <p className="page-subtitle">
            Revisit saved snapshots, inspect findings, or remove old demonstration reviews.
          </p>
        </div>
        <a href="#/review" className="btn btn-primary">
          <ScanIcon size={16} />
          New Review
        </a>
      </div>

      {feedback ? <AlertBanner type={feedback.type} message={feedback.message} /> : null}

      <section className="card">
        <div className="filter-bar">
          <div className="field-group grow">
            <label htmlFor="history-search" className="field-label">
              Search Reviews
            </label>
            <input
              id="history-search"
              type="search"
              className="input"
              placeholder="Title, environment, or filename..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="field-group filter-select-wide">
            <label htmlFor="history-sort" className="field-label">
              Sort By
            </label>
            <select
              id="history-sort"
              className="select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="newest">Review Date (Newest)</option>
              <option value="oldest">Review Date (Oldest)</option>
              <option value="findings_desc">Most Findings</option>
              <option value="resources_desc">Most Resources</option>
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading saved review history..." />
        ) : error ? (
          <div className="card-body">
            <AlertBanner
              type="error"
              title="Could not load review history"
              message={error.message}
              action={
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadReviews}>
                  Retry
                </button>
              }
            />
          </div>
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={HistoryIcon}
            title={search ? 'No reviews match your search' : 'No saved configuration reviews yet'}
            description={
              search
                ? 'Try a different keyword or clear the search input.'
                : 'Submit a built-in demonstration sample or upload a JSON configuration file to build your review history.'
            }
            action={
              search ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSearchInput('')}
                >
                  Clear Search
                </button>
              ) : (
                <a href="#/review" className="btn btn-primary">
                  Start New Review
                </a>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Review Title</th>
                  <th>Source</th>
                  <th>Review Date</th>
                  <th>Resources</th>
                  <th>Findings</th>
                  <th>Status Breakdown</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((review) => (
                  <tr key={review._id}>
                    <td className="col-primary">
                      <a href={`#/history/${review._id}`} className="cell-primary">
                        {review.title}
                      </a>
                      <span className="cell-secondary mono">{review.environment}</span>
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {formatSourceType(review.sourceType)}
                      </span>
                    </td>
                    <td className="text-sm text-muted" style={{ whiteSpace: 'nowrap' }}>
                      {formatDate(review.createdAt)}
                    </td>
                    <td>{review.resourceCount}</td>
                    <td>{review.findingCount}</td>
                    <td className="text-xs text-muted" style={{ whiteSpace: 'nowrap' }}>
                      {review.findingCount === 0 ? (
                        <span className="badge badge-resolved">Clean</span>
                      ) : (
                        <>
                          {review.statusCounts.open} open · {review.statusCounts.in_progress} in
                          prog · {review.statusCounts.resolved} resolved
                        </>
                      )}
                    </td>
                    <td>
                      <div className="inline-actions">
                        <a href={`#/history/${review._id}`} className="btn btn-secondary btn-sm">
                          Inspect
                        </a>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setPendingDelete(review)}
                          aria-label={`Delete review ${review.title}`}
                        >
                          <TrashIcon size={14} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete saved review?"
        message={
          pendingDelete
            ? `This permanently deletes "${pendingDelete.title}" and all ${pendingDelete.findingCount} associated finding record(s) from MongoDB.`
            : ''
        }
        confirmLabel="Delete Review"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
