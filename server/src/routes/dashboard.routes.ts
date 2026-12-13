import { Router } from 'express';
import { getDashboard } from '../controllers/dashboard.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));
router.get('/', getDashboard);

export default router;
