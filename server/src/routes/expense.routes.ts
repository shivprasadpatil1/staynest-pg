import { Router } from 'express';
import {
  createExpense,
  deleteExpense,
  listExpenses,
  updateExpense,
} from '../controllers/expense.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));

router.post('/', createExpense);
router.get('/', listExpenses);
router.patch('/:id', updateExpense);
router.delete('/:id', authorize('owner'), deleteExpense);

export default router;
