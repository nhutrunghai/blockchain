import { Response } from 'express';
import { AuthRequest } from '../types';
import { AuditLog } from '../models/audit-log.model';
import { calculateAuditHash, verifyAuditChain } from '../services/audit-log.service';

export async function listAuditLogs(_req: AuthRequest, res: Response): Promise<void> {
  const logs = await AuditLog.find({}).sort({ timestamp: 1, _id: 1 }).limit(500).lean();
  const verification = verifyAuditChain(logs);
  res.json({
    logs: logs.map((log) => ({ ...log, recalculatedHash: calculateAuditHash(log) })),
    verification,
  });
}
