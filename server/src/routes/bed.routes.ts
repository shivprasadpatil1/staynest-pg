import { Router } from 'express';
import { updateBedStatus } from '../controllers/room.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.patch('/:bedId/status', authorize('owner', 'manager'), updateBedStatus);

export default router;
