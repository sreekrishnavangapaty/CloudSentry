import { LIMITS, SEVERITY_RANK, SOURCE_TYPES } from '../constants/domain.js';
import { getSampleById } from '../data/samples/catalog.js';
import { analyzeConfiguration } from '../engine/analyzer.js';
import { validateConfiguration } from '../engine/schemaValidator.js';
import { Finding } from '../models/Finding.js';
import { Review } from '../models/Review.js';

function sanitizeTitle(rawTitle, fallback) {
  const candidate = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : fallback;
  return candidate.slice(0, LIMITS.MAX_TITLE_LENGTH);
}

function sanitizeFileName(rawName) {
  if (typeof rawName !== 'string' || !rawName.trim()) return null;
  // Keep only the basename without path separators.
  const base = rawName.replace(/^.*[\\/]/, '').trim();
  return base.slice(0, 160) || null;
}

async function persistAnalysisResult({
  analysis,
  title,
  sourceType,
  sampleId = null,
  fileName = null,
}) {
  const { normalized, findings, summary } = analysis;
  const now = new Date();

  const reviewDoc = await Review.create({
    title: sanitizeTitle(title, `Review — ${normalized.environment}`),
    sourceType,
    sampleId,
    fileName,
    environment: normalized.environment,
    description: normalized.description,
    schemaVersion: normalized.schemaVersion,
    isDemonstrationData: normalized.isDemonstrationData,
    resourceCount: summary.resourceCount,
    findingCount: summary.findingCount,
    severityCounts: summary.severityCounts,
    snapshot: normalized.resources,
  });

  let createdFindings = [];
  if (findings.length > 0) {
    try {
      const findingDocs = findings.map((item) => ({
        ...item,
        reviewId: reviewDoc._id,
        status: 'open',
        remediationNote: '',
        statusHistory: [
          {
            status: 'open',
            note: 'Detected during CloudSentry rule-based configuration analysis.',
            updatedAt: now,
          },
        ],
        resolvedAt: null,
      }));
      createdFindings = await Finding.insertMany(findingDocs, { ordered: true });
    } catch (insertError) {
      // Avoid leaving an orphaned Review document if saving findings fails.
      await Review.findByIdAndDelete(reviewDoc._id);
      throw insertError;
    }
  }

  return {
    review: {
      _id: reviewDoc._id,
      title: reviewDoc.title,
      sourceType: reviewDoc.sourceType,
      sampleId: reviewDoc.sampleId,
      fileName: reviewDoc.fileName,
      environment: reviewDoc.environment,
      description: reviewDoc.description,
      schemaVersion: reviewDoc.schemaVersion,
      isDemonstrationData: reviewDoc.isDemonstrationData,
      resourceCount: reviewDoc.resourceCount,
      findingCount: reviewDoc.findingCount,
      severityCounts: reviewDoc.severityCounts,
      createdAt: reviewDoc.createdAt,
      updatedAt: reviewDoc.updatedAt,
    },
    findingsCount: createdFindings.length,
    findings: createdFindings,
  };
}

export function validateReviewInput(req, res) {
  const payload = req.body?.config ?? req.body;
  const result = validateConfiguration(payload);

  if (!result.valid) {
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_CONFIGURATION',
        message: 'Configuration JSON failed schema validation.',
        details: result.errors,
      },
    });
  }

  const analysis = analyzeConfiguration(result.normalized);
  return res.json({
    ok: true,
    data: {
      valid: true,
      environment: result.normalized.environment,
      schemaVersion: result.normalized.schemaVersion,
      resourceCount: analysis.summary.resourceCount,
      estimatedFindingCount: analysis.summary.findingCount,
      severityCounts: analysis.summary.severityCounts,
      isDemonstrationData: result.normalized.isDemonstrationData,
    },
  });
}

export async function createReview(req, res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_REQUEST_BODY',
          message: 'Request body must be a JSON object containing sampleId or config.',
        },
      });
    }

    let rawConfig = null;
    let sourceType = SOURCE_TYPES.includes(body.sourceType) ? body.sourceType : 'paste';
    let sampleId = null;
    let fileName = sanitizeFileName(body.fileName);
    let defaultTitle = 'Configuration Review';

    if (typeof body.sampleId === 'string' && body.sampleId.trim()) {
      const sample = getSampleById(body.sampleId.trim());
      if (!sample) {
        return res.status(404).json({
          ok: false,
          error: {
            code: 'SAMPLE_NOT_FOUND',
            message: `Built-in sample "${body.sampleId.trim()}" does not exist.`,
          },
        });
      }
      rawConfig = sample.config;
      sourceType = 'sample';
      sampleId = sample.id;
      fileName = sample.fileName;
      defaultTitle = sample.title;
    } else if (body.config !== undefined) {
      rawConfig = body.config;
      if (sourceType === 'sample') sourceType = 'paste';
      defaultTitle = fileName ? `Upload — ${fileName}` : 'Submitted Configuration Review';
    } else {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'MISSING_CONFIGURATION',
          message: 'Provide either a valid "sampleId" or a "config" JSON object.',
        },
      });
    }

    const analysis = analyzeConfiguration(rawConfig);
    if (!analysis.ok) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_CONFIGURATION',
          message: 'Configuration JSON failed schema validation and was not saved.',
          details: analysis.errors,
        },
      });
    }

    const result = await persistAnalysisResult({
      analysis,
      title: body.title || defaultTitle,
      sourceType,
      sampleId,
      fileName,
    });

    return res.status(201).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function uploadReviewFile(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'FILE_REQUIRED',
          message: 'Please attach a .json configuration file under the "file" form field.',
        },
      });
    }

    let parsed;
    try {
      const text = req.file.buffer.toString('utf8');
      parsed = JSON.parse(text);
    } catch {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'MALFORMED_JSON',
          message: 'The uploaded file does not contain valid JSON syntax.',
        },
      });
    }

    const analysis = analyzeConfiguration(parsed);
    if (!analysis.ok) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_CONFIGURATION',
          message: 'Uploaded JSON failed schema validation and was not saved.',
          details: analysis.errors,
        },
      });
    }

    const safeName = sanitizeFileName(req.file.originalname) || 'uploaded-config.json';
    const result = await persistAnalysisResult({
      analysis,
      title: req.body?.title || `Upload — ${safeName}`,
      sourceType: 'upload',
      fileName: safeName,
    });

    return res.status(201).json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listReviews(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    const filter = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ title: regex }, { environment: regex }, { fileName: regex }];
    }

    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      findings_desc: { findingCount: -1, createdAt: -1 },
      resources_desc: { resourceCount: -1, createdAt: -1 },
    };
    const sort = sortMap[sortParam] || sortMap.newest;

    const reviews = await Review.find(filter).select('-snapshot').sort(sort).lean();

    const reviewIds = reviews.map((r) => r._id);
    const statusAgg = await Finding.aggregate([
      { $match: { reviewId: { $in: reviewIds } } },
      {
        $group: {
          _id: '$reviewId',
          open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
          in_progress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
        },
      },
    ]);

    const statusMap = new Map(statusAgg.map((row) => [String(row._id), row]));
    const data = reviews.map((review) => {
      const counts = statusMap.get(String(review._id)) || {
        open: 0,
        in_progress: 0,
        resolved: 0,
      };
      return {
        ...review,
        statusCounts: {
          open: counts.open,
          in_progress: counts.in_progress,
          resolved: counts.resolved,
        },
      };
    });

    return res.json({
      ok: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getReviewById(req, res, next) {
  try {
    const review = await Review.findById(req.params.id).lean();
    if (!review) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'REVIEW_NOT_FOUND',
          message: 'Configuration review not found.',
        },
      });
    }

    const findings = await Finding.find({ reviewId: review._id }).lean();
    findings.sort((a, b) => {
      const diff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
      if (diff !== 0) return diff;
      return a.ruleId.localeCompare(b.ruleId);
    });

    const statusCounts = { open: 0, in_progress: 0, resolved: 0 };
    for (const finding of findings) {
      if (finding.status in statusCounts) statusCounts[finding.status] += 1;
    }

    return res.json({
      ok: true,
      data: {
        ...review,
        statusCounts,
        findings,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteReview(req, res, next) {
  try {
    const review = await Review.findById(req.params.id).select('_id title findingCount').lean();
    if (!review) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'REVIEW_NOT_FOUND',
          message: 'Configuration review not found.',
        },
      });
    }

    const deletedFindings = await Finding.deleteMany({ reviewId: review._id });
    await Review.findByIdAndDelete(review._id);

    return res.json({
      ok: true,
      data: {
        deletedReviewId: String(review._id),
        title: review.title,
        deletedFindingsCount: deletedFindings.deletedCount,
      },
    });
  } catch (err) {
    return next(err);
  }
}
