import { Router } from 'express';
import { restoreBlock, tamperBlock } from '../controllers/batch.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/async-handler';

const router = Router();
router.patch('/tamper/:blockId', authenticate, authorize('ADMIN'), asyncHandler(tamperBlock));
router.patch('/restore/:blockId', authenticate, authorize('ADMIN'), asyncHandler(restoreBlock));
export default router;
