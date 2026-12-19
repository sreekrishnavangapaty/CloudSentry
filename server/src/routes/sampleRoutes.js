import { Router } from 'express';
import { getSampleDetail, getSamples } from '../controllers/sampleController.js';

const router = Router();
router.get('/', getSamples);
router.get('/:sampleId', getSampleDetail);

export default router;
