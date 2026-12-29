import { Router } from 'express';
import { blockchainHealth, miningAnalytics } from '../controllers/advanced.controller';
import { asyncHandler } from '../middleware/async-handler';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
router.get('/mining-analytics', authenticate, authorize('ADMIN'), asyncHandler(miningAnalytics));
router.get('/health', authenticate, authorize('ADMIN'), asyncHandler(blockchainHealth));
export default router;
