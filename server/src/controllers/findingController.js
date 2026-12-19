import mongoose from 'mongoose';
import {
  FINDING_STATUSES,
  LIMITS,
  SEVERITIES,
  SEVERITY_RANK,
} from '../constants/domain.js';
import { Finding } from '../models/Finding.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveInt(value, fallback, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

export async function listFindings(req, res, next) {
  try {
    const {
      search = '',
      severity = '',
      status = '',
      ruleId = '',
      reviewId = '',
      sort = 'severity_desc',
    } = req.query;

    const filter = {};

    if (severity) {
      const list = String(severity)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (!list.every((s) => SEVERITIES.includes(s))) {
        return res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_FILTER',
            message: `Invalid severity filter. Allowed values: ${SEVERITIES.join(', ')}.`,
          },
        });
      }
      filter.severity = { $in: list };
    }

    if (status) {
      const list = String(status)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (!list.every((s) => FINDING_STATUSES.includes(s))) {
        return res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_FILTER',
            message: `Invalid status filter. Allowed values: ${FINDING_STATUSES.join(', ')}.`,
          },
        });
      }
      filter.status = { $in: list };
    }

    if (ruleId && typeof ruleId === 'string') {
      filter.ruleId = ruleId.trim().toUpperCase();
    }

    if (reviewId && typeof reviewId === 'string') {
      if (!mongoose.Types.ObjectId.isValid(reviewId)) {
        return res.status(400).json({
          ok: false,
          error: {
            code: 'INVALID_ID',
            message: 'The reviewId filter is not a valid record identifier.',
          },
        });
      }
      filter.reviewId = new mongoose.Types.ObjectId(reviewId);
    }

    const searchText = typeof search === 'string' ? search.trim() : '';
    if (searchText) {
      const regex = new RegExp(escapeRegex(searchText), 'i');
      filter.$or = [
        { title: regex },
        { ruleId: regex },
        { 'resource.name': regex },
        { 'resource.id': regex },
        { 'resource.type': regex },
        { triggerReason: regex },
      ];
    }

    const page = parsePositiveInt(req.query.page, 1, 10000);
    const limit = parsePositiveInt(
      req.query.limit,
      LIMITS.DEFAULT_PAGE_SIZE,
      LIMITS.MAX_PAGE_SIZE
    );
    const skip = (page - 1) * limit;

    const total = await Finding.countDocuments(filter);

    let items;
    if (sort === 'severity_desc' || sort === 'severity_asc') {
      const direction = sort === 'severity_desc' ? -1 : 1;
      items = await Finding.aggregate([
        { $match: filter },
        {
          $addFields: {
            severityOrder: {
              $switch: {
                branches: [
                  { case: { $eq: ['$severity', 'critical'] }, then: SEVERITY_RANK.critical },
                  { case: { $eq: ['$severity', 'high'] }, then: SEVERITY_RANK.high },
                  { case: { $eq: ['$severity', 'medium'] }, then: SEVERITY_RANK.medium },
                  { case: { $eq: ['$severity', 'low'] }, then: SEVERITY_RANK.low },
                ],
                default: 0,
              },
            },
          },
        },
        { $sort: { severityOrder: direction, createdAt: -1, ruleId: 1 } },
        { $skip: skip },
        { $limit: limit },
        { $project: { severityOrder: 0 } },
      ]);
    } else {
      const sortMap = {
        newest: { createdAt: -1, ruleId: 1 },
        oldest: { createdAt: 1, ruleId: 1 },
        title_asc: { title: 1, createdAt: -1 },
        status: { status: 1, createdAt: -1 },
      };
      const sortObj = sortMap[sort] || sortMap.newest;
      items = await Finding.find(filter).sort(sortObj).skip(skip).limit(limit).lean();
    }

    return res.json({
      ok: true,
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getFindingById(req, res, next) {
  try {
    const finding = await Finding.findById(req.params.id)
      .populate({
        path: 'reviewId',
        select: 'title environment sourceType fileName isDemonstrationData createdAt',
      })
      .lean();

    if (!finding) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'FINDING_NOT_FOUND',
          message: 'Finding record not found.',
        },
      });
    }

    const { reviewId, ...rest } = finding;
    return res.json({
      ok: true,
      data: {
        ...rest,
        reviewId: reviewId?._id ?? reviewId,
        review: reviewId && typeof reviewId === 'object' ? reviewId : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateFindingStatus(req, res, next) {
  try {
    const { status, note = '' } = req.body || {};

    if (!FINDING_STATUSES.includes(status)) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_STATUS',
          message: `Status must be one of: ${FINDING_STATUSES.join(', ')}.`,
        },
      });
    }

    if (typeof note !== 'string') {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_NOTE',
          message: 'Remediation note must be a string.',
        },
      });
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length > LIMITS.MAX_NOTE_LENGTH) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'NOTE_TOO_LONG',
          message: `Remediation note cannot exceed ${LIMITS.MAX_NOTE_LENGTH} characters.`,
        },
      });
    }

    const finding = await Finding.findById(req.params.id);
    if (!finding) {
      return res.status(404).json({
        ok: false,
        error: {
          code: 'FINDING_NOT_FOUND',
          message: 'Finding record not found.',
        },
      });
    }

    const statusChanged = finding.status !== status;
    const noteChanged = trimmedNote !== finding.remediationNote;

    finding.status = status;
    if (noteChanged || statusChanged) {
      finding.remediationNote = trimmedNote;
      finding.statusHistory.push({
        status,
        note:
          trimmedNote ||
          (statusChanged
            ? `Status updated to "${status.replace('_', ' ')}" inside CloudSentry tracker.`
            : 'Remediation note updated.'),
        updatedAt: new Date(),
      });
    }

    if (status === 'resolved') {
      finding.resolvedAt = finding.resolvedAt || new Date();
    } else {
      finding.resolvedAt = null;
    }

    await finding.save();

    return res.json({
      ok: true,
      data: finding.toObject(),
    });
  } catch (err) {
    return next(err);
  }
}
