import { Router } from 'express';
import { getReport } from '../controllers/report.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));
router.get('/:type', getReport);

export default router;
