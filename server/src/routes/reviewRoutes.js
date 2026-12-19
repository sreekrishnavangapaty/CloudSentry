import { Router } from 'express';
import {
  createReview,
  deleteReview,
  getReviewById,
  listReviews,
  uploadReviewFile,
  validateReviewInput,
} from '../controllers/reviewController.js';
import { requireDb } from '../middleware/requireDb.js';
import { uploadJsonSingle } from '../middleware/uploadJson.js';
import { validateObjectId } from '../middleware/validateObjectId.js';

const router = Router();

// Dry-run validation works even without touching MongoDB.
router.post('/validate', validateReviewInput);

// Database-backed review routes.
router.get('/', requireDb, listReviews);
router.post('/', requireDb, createReview);
router.post('/upload', requireDb, uploadJsonSingle, uploadReviewFile);
router.get('/:id', requireDb, validateObjectId('id'), getReviewById);
router.delete('/:id', requireDb, validateObjectId('id'), deleteReview);

export default router;
