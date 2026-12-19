import { Router } from 'express';
import {
  getFindingById,
  listFindings,
  updateFindingStatus,
} from '../controllers/findingController.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateObjectId } from '../middleware/validateObjectId.js';

const router = Router();

router.use(requireDb);
router.get('/', listFindings);
router.get('/:id', validateObjectId('id'), getFindingById);
router.patch('/:id/status', validateObjectId('id'), updateFindingStatus);

export default router;
