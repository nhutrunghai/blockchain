import { Router } from 'express';
import { listAuditLogs } from '../controllers/audit-log.controller';
import { asyncHandler } from '../middleware/async-handler';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
router.get('/', authenticate, authorize('ADMIN'), asyncHandler(listAuditLogs));
export default router;
