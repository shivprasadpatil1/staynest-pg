import { Router } from 'express';
import {
  addComplaintComment,
  assignComplaintToMe,
  createComplaint,
  listComplaints,
  updateComplaintStatus,
} from '../controllers/complaint.controller';
import {
  createNotice,
  deleteNotice,
  getMessMenu,
  listNotices,
  updateMessMenu,
} from '../controllers/notice.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate, authorize('owner', 'manager'));

router.post('/complaints', createComplaint);
router.get('/complaints', listComplaints);
router.patch('/complaints/:id/status', updateComplaintStatus);
router.post('/complaints/:id/assign-me', assignComplaintToMe);
router.post('/complaints/:id/comments', addComplaintComment);

router.post('/notices', authorize('owner'), createNotice);
router.get('/notices', listNotices);
router.delete('/notices/:id', authorize('owner'), deleteNotice);

router.get('/mess-menu', getMessMenu);
router.put('/mess-menu', updateMessMenu);

export default router;
