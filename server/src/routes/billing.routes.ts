import { Router } from 'express';
import {
  generateBills,
  listBills,
  listPayments,
  recordPayment,
  reversePayment,
  downloadReceipt,
} from '../controllers/billing.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));

router.post('/generate', generateBills);
router.get('/bills', listBills);
router.post('/bills/:billId/payments', recordPayment);
router.get('/payments', listPayments);
router.post('/payments/:paymentId/reverse', authorize('owner'), reversePayment);
router.get('/payments/:paymentId/receipt', downloadReceipt);

export default router;
