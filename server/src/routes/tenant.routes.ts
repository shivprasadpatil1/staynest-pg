import { Router } from 'express';
import {
  createTenant,
  getTenant,
  listTenants,
  moveOutTenant,
  transferTenant,
  updateTenant,
} from '../controllers/tenant.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));

router.post('/', createTenant);
router.get('/', listTenants);
router.get('/:id', getTenant);
router.patch('/:id', updateTenant);
router.post('/:id/transfer', transferTenant);
router.post('/:id/move-out', moveOutTenant);

export default router;
