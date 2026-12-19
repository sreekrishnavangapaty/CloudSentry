import { Router } from 'express';
import { getOverview } from '../controllers/overviewController.js';
import { requireDb } from '../middleware/requireDb.js';

const router = Router();
router.get('/', requireDb, getOverview);

export default router;
