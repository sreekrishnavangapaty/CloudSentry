import mongoose from 'mongoose';
import { FINDING_STATUSES, RESOURCE_TYPES, SEVERITIES } from '../constants/domain.js';

const resourceSummarySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 100 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    type: { type: String, enum: RESOURCE_TYPES, required: true },
    region: { type: String, default: 'unspecified', trim: true, maxlength: 60 },
    environment: { type: String, default: 'demo', trim: true, maxlength: 60 },
  },
  { _id: false }
);

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: FINDING_STATUSES, required: true },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const findingSchema = new mongoose.Schema(
  {
    reviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Review',
      required: true,
      index: true,
    },
    ruleId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      index: true,
    },
    findingKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 260,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    severity: {
      type: String,
      enum: SEVERITIES,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: FINDING_STATUSES,
      default: 'open',
      required: true,
      index: true,
    },
    resource: {
      type: resourceSummarySchema,
      required: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 1200,
    },
    conditions: {
      type: String,
      required: true,
      maxlength: 800,
    },
    triggerReason: {
      type: String,
      required: true,
      maxlength: 800,
    },
    evidence: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    remediation: {
      type: String,
      required: true,
      maxlength: 1200,
    },
    assumptions: {
      type: String,
      required: true,
      maxlength: 800,
    },
    remediationNote: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: () => [],
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

findingSchema.index({ reviewId: 1, findingKey: 1 }, { unique: true });
findingSchema.index({ status: 1, severity: 1, createdAt: -1 });
findingSchema.index({ createdAt: -1 });

export const Finding = mongoose.models.Finding || mongoose.model('Finding', findingSchema);
