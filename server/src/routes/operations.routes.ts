import { Router } from 'express';
import {
  completeSettlement,
  getSettlement,
  listAuditLogs,
  listNotifications,
  runReminderJob,
} from '../controllers/operations.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));

router.post('/reminders/run', runReminderJob);
router.get('/notifications', listNotifications);
router.get('/audit-logs', listAuditLogs);
router.get('/tenants/:id/settlement', getSettlement);
router.post('/tenants/:id/settlement', authorize('owner'), completeSettlement);

export default router;
