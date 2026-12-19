import { Router } from 'express';
import { getRules } from '../controllers/ruleController.js';

const router = Router();
router.get('/', getRules);

export default router;
