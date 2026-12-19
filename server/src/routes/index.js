import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import overviewRoutes from './overviewRoutes.js';
import sampleRoutes from './sampleRoutes.js';
import ruleRoutes from './ruleRoutes.js';
import reviewRoutes from './reviewRoutes.js';
import findingRoutes from './findingRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/overview', overviewRoutes);
router.use('/samples', sampleRoutes);
router.use('/rules', ruleRoutes);
router.use('/reviews', reviewRoutes);
router.use('/findings', findingRoutes);

export default router;
