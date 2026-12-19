import mongoose from 'mongoose';
import { SCHEMA_VERSION, SOURCE_TYPES } from '../constants/domain.js';

const severityCountsSchema = new mongoose.Schema(
  {
    critical: { type: Number, default: 0, min: 0 },
    high: { type: Number, default: 0, min: 0 },
    medium: { type: Number, default: 0, min: 0 },
    low: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Review title is required.'],
      trim: true,
      maxlength: [120, 'Review title cannot exceed 120 characters.'],
    },
    sourceType: {
      type: String,
      enum: SOURCE_TYPES,
      required: true,
    },
    sampleId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    fileName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 160,
    },
    environment: {
      type: String,
      required: [true, 'Environment label is required.'],
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    schemaVersion: {
      type: String,
      required: true,
      default: SCHEMA_VERSION,
    },
    isDemonstrationData: {
      type: Boolean,
      default: true,
    },
    resourceCount: {
      type: Number,
      required: true,
      min: 1,
    },
    findingCount: {
      type: Number,
      required: true,
      min: 0,
    },
    severityCounts: {
      type: severityCountsSchema,
      default: () => ({ critical: 0, high: 0, medium: 0, low: 0 }),
    },
    /**
     * Sanitized copy of the analyzed configuration resources so users can inspect
     * what was reviewed after restart. Excluded from list queries via select('-snapshot').
     */
    snapshot: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

reviewSchema.index({ createdAt: -1 });

export const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
