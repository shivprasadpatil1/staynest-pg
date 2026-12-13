import { Router } from 'express';
import {
  createManager,
  createPortalComplaint,
  createTenantLogin,
  downloadPortalReceipt,
  getPortal,
} from '../controllers/portal.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.get('/me', authorize('tenant'), getPortal);
router.post('/complaints', authorize('tenant'), createPortalComplaint);
router.get('/payments/:paymentId/receipt', authorize('tenant'), downloadPortalReceipt);
router.post('/tenants/:id/login', authorize('owner'), createTenantLogin);
router.post('/managers', authorize('owner'), createManager);

export default router;
