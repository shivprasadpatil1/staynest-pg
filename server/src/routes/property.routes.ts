import { Router } from 'express';
import {
  createProperty,
  deleteProperty,
  getProperty,
  listProperties,
  updateProperty,
} from '../controllers/property.controller';
import {
  createRoom,
  deleteRoom,
  listRooms,
  updateBedStatus,
  updateRoom,
} from '../controllers/room.controller';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

router.use(authenticate);

// Properties: owner manages, manager can view. Tenants never see this list.
router.post('/', authorize('owner'), createProperty);
router.get('/', authorize('owner', 'manager'), listProperties);
router.get('/:id', authorize('owner', 'manager'), getProperty);
router.patch('/:id', authorize('owner'), updateProperty);
router.delete('/:id', authorize('owner'), deleteProperty);

// Rooms & beds inside a property.
router.post('/:propertyId/rooms', authorize('owner', 'manager'), createRoom);
router.get('/:propertyId/rooms', authorize('owner', 'manager'), listRooms);
router.patch('/:propertyId/rooms/:roomId', authorize('owner', 'manager'), updateRoom);
router.delete('/:propertyId/rooms/:roomId', authorize('owner'), deleteRoom);

export default router;
