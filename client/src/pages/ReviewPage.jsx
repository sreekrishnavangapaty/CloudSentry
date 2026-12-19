import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { CheckCircleIcon, ScanIcon, UploadIcon } from '../components/Icons.jsx';
import { JsonPreview } from '../components/JsonPreview.jsx';
import { LoadingSpinner } from '../components/LoadingSpinner.jsx';
import { formatResourceType } from '../utils/formatters.js';

const MAX_CLIENT_BYTES = 1024 * 1024;

export function ReviewPage({ onRefreshHealth }) {
  const [mode, setMode] = useState('sample'); // 'sample' | 'upload' | 'paste'
  const [samples, setSamples] = useState([]);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [samplesError, setSamplesError] = useState(null);

  const [selectedSampleId, setSelectedSampleId] = useState('');
  const [samplePreview, setSamplePreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [customTitle, setCustomTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [pastedJson, setPastedJson] = useState('');

  const [validationResult, setValidationResult] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyState, setBusyState] = useState(''); // '' | 'validating' | 'analyzing'
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadSamples() {
      setSamplesLoading(true);
      try {
        const response = await api.getSamples();
        if (!active) return;
        setSamples(response.data);
        if (response.data.length > 0) {
          setSelectedSampleId(response.data[0].id);
        }
      } catch (err) {
        if (active) setSamplesError(err);
      } finally {
        if (active) setSamplesLoading(false);
      }
    }
    loadSamples();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSampleId) {
      setSamplePreview(null);
      return;
    }
    let active = true;
    setPreviewLoading(true);
    api
      .getSample(selectedSampleId)
      .then((res) => {
        if (active) setSamplePreview(res.data.config);
      })
      .catch(() => {
        if (active) setSamplePreview(null);
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSampleId]);

  function resetMessages() {
    setActionError(null);
    setValidationResult(null);
    setCreatedResult(null);
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
    resetMessages();
  }

  function handleFileChange(event) {
    resetMessages();
    const file = event.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.json')) {
      setSelectedFile(null);
      setActionError({
        message: 'Only .json configuration files are supported.',
      });
      event.target.value = '';
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setSelectedFile(null);
      setActionError({
        message: 'Selected file exceeds the 1 MB upload size limit.',
      });
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
  }

  async function resolveCurrentConfigObject() {
    if (mode === 'sample') {
      if (!selectedSampleId) {
        throw new Error('Select a built-in demonstration sample first.');
      }
      if (samplePreview) return samplePreview;
      const res = await api.getSample(selectedSampleId);
      return res.data.config;
    }

    if (mode === 'upload') {
      if (!selectedFile) {
        throw new Error('Choose a .json configuration file before validating or analyzing.');
      }
      const text = await selectedFile.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new Error('The selected file contains malformed JSON syntax.');
      }
    }

    if (!pastedJson.trim()) {
      throw new Error('Paste a configuration JSON object before validating or analyzing.');
    }
    try {
      return JSON.parse(pastedJson);
    } catch {
      throw new Error('Pasted input is not valid JSON syntax. Check brackets, quotes, and commas.');
    }
  }

  async function handleValidateOnly() {
    resetMessages();
    setBusyState('validating');
    try {
      const configObj = await resolveCurrentConfigObject();
      const response = await api.validateConfig(configObj);
      setValidationResult(response.data);
    } catch (err) {
      setActionError({
        message: err.message,
        details: err.details || null,
      });
    } finally {
      setBusyState('');
    }
  }

  async function handleRunReview(event) {
    event.preventDefault();
    resetMessages();
    setBusyState('analyzing');

    try {
      let response;
      if (mode === 'sample') {
        if (!selectedSampleId) {
          throw new Error('Select a built-in sample configuration.');
        }
        response = await api.createReview({
          sampleId: selectedSampleId,
          title: customTitle.trim() || undefined,
        });
      } else if (mode === 'upload') {
        if (!selectedFile) {
          throw new Error('Choose a .json configuration file to upload.');
        }
        // Validate syntax client-side before sending the multipart upload.
        const text = await selectedFile.text();
        try {
          JSON.parse(text);
        } catch {
          throw new Error('The selected file contains invalid JSON syntax.');
        }
        response = await api.uploadReviewFile(selectedFile, customTitle);
      } else {
        const configObj = await resolveCurrentConfigObject();
        response = await api.createReview({
          config: configObj,
          sourceType: 'paste',
          title: customTitle.trim() || undefined,
        });
      }

      setCreatedResult(response.data);
      onRefreshHealth();
    } catch (err) {
      setActionError({
        message: err.message,
        details: err.details || null,
      });
    } finally {
      setBusyState('');
    }
  }

  return (
    <div className="stack-md">
      <div className="page-header">
        <div>
          <h1 className="page-title">New Configuration Review</h1>
          <p className="page-subtitle">
            Choose a built-in sample or submit a schema v1.0 JSON file to run deterministic checks.
          </p>
        </div>
        <a href="#/rules" className="btn btn-secondary">
          Inspect Active Rules
        </a>
      </div>

      {actionError ? (
        <AlertBanner
          type="error"
          title="Configuration could not be processed"
          message={actionError.message}
          details={actionError.details}
        />
      ) : null}

      {validationResult ? (
        <AlertBanner
          type="success"
          title="Schema validation passed (not saved yet)"
          message={`Environment "${validationResult.environment}" contains ${validationResult.resourceCount} valid resource(s). Dry-run analysis estimates ${validationResult.estimatedFindingCount} finding(s) (${validationResult.severityCounts.critical} critical, ${validationResult.severityCounts.high} high, ${validationResult.severityCounts.medium} medium, ${validationResult.severityCounts.low} low).`}
        />
      ) : null}

      {createdResult ? (
        <AlertBanner
          type="success"
          title="Configuration review saved to MongoDB"
          message={`"${createdResult.review.title}" analyzed ${createdResult.review.resourceCount} resource(s) and persisted ${createdResult.findingsCount} finding(s).`}
          action={
            <div className="inline-actions">
              <a
                href={`#/history/${createdResult.review._id}`}
                className="btn btn-secondary btn-sm"
              >
                Inspect Review
              </a>
              <a
                href={`#/findings?reviewId=${createdResult.review._id}`}
                className="btn btn-primary btn-sm"
              >
                Open Findings
              </a>
            </div>
          }
        />
      ) : null}

      <form className="card" onSubmit={handleRunReview}>
        <div className="tabs" role="tablist" aria-label="Configuration input mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sample'}
            className={`tab-btn ${mode === 'sample' ? 'active' : ''}`}
            onClick={() => handleModeChange('sample')}
          >
            1. Built-in Sample
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            className={`tab-btn ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => handleModeChange('upload')}
          >
            2. Upload JSON File
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'paste'}
            className={`tab-btn ${mode === 'paste' ? 'active' : ''}`}
            onClick={() => handleModeChange('paste')}
          >
            3. Paste JSON
          </button>
        </div>

        <div className="card-body stack-md">
          <div className="field-group" style={{ maxWidth: '460px' }}>
            <label htmlFor="review-title" className="field-label">
              Review Title (optional)
            </label>
            <input
              id="review-title"
              type="text"
              className="input"
              maxLength={120}
              placeholder="e.g., Sprint 4 Staging Baseline Check"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
          </div>

          {mode === 'sample' ? (
            <div className="stack-md">
              {samplesLoading ? (
                <LoadingSpinner label="Loading built-in samples..." />
              ) : samplesError ? (
                <AlertBanner type="error" title="Could not load samples" message={samplesError.message} />
              ) : (
                <>
                  <div className="sample-grid" role="radiogroup" aria-label="Built-in sample configurations">
                    {samples.map((sample) => {
                      const selected = selectedSampleId === sample.id;
                      return (
                        <button
                          key={sample.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`sample-card ${selected ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedSampleId(sample.id);
                            resetMessages();
                          }}
                        >
                          <div className="inline-actions" style={{ justifyContent: 'space-between', width: '100%' }}>
                            <span className={`badge badge-${sample.profile === 'risky' ? 'high' : sample.profile === 'safe' ? 'resolved' : 'medium'}`}>
                              {sample.profile === 'risky'
                                ? 'Contains Risks'
                                : sample.profile === 'safe'
                                  ? 'Safe Reference'
                                  : 'Mixed Edge Cases'}
                            </span>
                            <span className="text-xs text-muted">{sample.resourceCount} resources</span>
                          </div>
                          <div className="sample-card-title">{sample.title}</div>
                          <div className="sample-card-summary">{sample.summary}</div>
                          <div className="text-xs text-muted">
                            Types: {sample.resourceTypes.map(formatResourceType).join(', ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {previewLoading ? (
                    <LoadingSpinner label="Loading sample JSON preview..." />
                  ) : samplePreview ? (
                    <div className="stack-sm">
                      <div className="field-label">Sample Configuration JSON Preview</div>
                      <JsonPreview value={samplePreview} />
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {mode === 'upload' ? (
            <div className="stack-md">
              <div className="dropzone">
                <UploadIcon size={24} />
                <label htmlFor="config-file-input" className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  Select .json file
                </label>
                <input
                  id="config-file-input"
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={handleFileChange}
                />
                <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                  Accepts CloudSentry schema v1.0 JSON files up to 1 MB. Never upload real cloud access keys or secrets.
                </p>
                {selectedFile ? (
                  <div className="badge badge-resolved" style={{ marginTop: '0.25rem' }}>
                    <CheckCircleIcon size={14} />
                    {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {mode === 'paste' ? (
            <div className="field-group">
              <label htmlFor="paste-json-input" className="field-label">
                Configuration JSON (schemaVersion: &quot;1.0&quot;)
              </label>
              <textarea
                id="paste-json-input"
                className="textarea code-textarea"
                placeholder={`{\n  "schemaVersion": "1.0",\n  "environment": "demo-sandbox",\n  "isDemonstrationData": true,\n  "resources": []\n}`}
                value={pastedJson}
                onChange={(e) => {
                  setPastedJson(e.target.value);
                  resetMessages();
                }}
              />
              <span className="text-xs text-muted">
                Supported resource types: <code>storage_bucket</code>, <code>security_group</code>,{' '}
                <code>iam_policy</code>, <code>database</code>. Do not paste real secrets or credentials.
              </span>
            </div>
          ) : null}

          <div
            className="inline-actions"
            style={{ justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}
          >
            <div className="text-xs text-muted">
              {busyState === 'validating'
                ? 'Checking JSON schema rules...'
                : busyState === 'analyzing'
                  ? 'Running deterministic rules and saving to MongoDB...'
                  : 'Validate runs a dry-run check without saving to MongoDB.'}
            </div>
            <div className="inline-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={Boolean(busyState)}
                onClick={handleValidateOnly}
              >
                {busyState === 'validating' ? 'Validating...' : 'Validate Input'}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={Boolean(busyState)}
              >
                <ScanIcon size={16} />
                {busyState === 'analyzing' ? 'Analyzing...' : 'Run Analysis & Save'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
