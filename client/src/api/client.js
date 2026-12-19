/**
 * Dedicated API helper for CloudSentry.
 * All requests go to /api (proxied to Express on port 5000 during Vite dev).
 */
const API_BASE = '/api';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the CloudSentry backend API. Make sure the Express server is running on port 5000.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload?.error?.message ||
      `Request failed with HTTP ${response.status}.`;
    throw new ApiError(message, {
      status: response.status,
      code: payload?.error?.code || 'HTTP_ERROR',
      details: payload?.error?.details || null,
    });
  }

  return payload;
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value).trim());
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export const api = {
  async getHealth() {
    // Health endpoint returns 503 JSON when MongoDB is disconnected, so parse directly.
    try {
      const response = await fetch(`${API_BASE}/health`);
      const payload = await response.json();
      return { status: response.status, ...payload };
    } catch {
      return {
        status: 0,
        ok: false,
        data: { status: 'unreachable', database: { connected: false, status: 'unreachable' } },
      };
    }
  },

  getOverview() {
    return request('/overview');
  },

  getSamples() {
    return request('/samples');
  },

  getSample(sampleId) {
    return request(`/samples/${encodeURIComponent(sampleId)}`);
  },

  getRules() {
    return request('/rules');
  },

  validateConfig(config) {
    return request('/reviews/validate', {
      method: 'POST',
      body: JSON.stringify({ config }),
    });
  },

  createReview(payload) {
    return request('/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  uploadReviewFile(file, title = '') {
    const formData = new FormData();
    formData.append('file', file);
    if (title.trim()) {
      formData.append('title', title.trim());
    }
    return request('/reviews/upload', {
      method: 'POST',
      body: formData,
    });
  },

  getReviews(params = {}) {
    return request(`/reviews${buildQuery(params)}`);
  },

  getReview(id) {
    return request(`/reviews/${encodeURIComponent(id)}`);
  },

  deleteReview(id) {
    return request(`/reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getFindings(params = {}) {
    return request(`/findings${buildQuery(params)}`);
  },

  getFinding(id) {
    return request(`/findings/${encodeURIComponent(id)}`);
  },

  updateFindingStatus(id, { status, note }) {
    return request(`/findings/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
  },
};
