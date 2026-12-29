import crypto from 'crypto';
import { ClientSession } from 'mongoose';
import { AuthUser } from '../types';
import { AuditAction, AuditLog, IAuditLog } from '../models/audit-log.model';

export interface AuditEntry {
  action: AuditAction;
  actor: AuthUser;
  batchCode?: string;
  blockId?: string;
  details?: Record<string, unknown>;
}

type AuditRecord = Omit<AuditEntry, 'actor'> & {
  actorId: string;
  actorUsername: string;
  actorRole: AuditEntry['actor']['role'];
  details: Record<string, unknown>;
  timestamp: Date;
  previousHash: string;
};

function hashEntry(entry: AuditRecord): string {
  const payload = JSON.stringify({
    action: entry.action,
    actorId: entry.actorId,
    actorUsername: entry.actorUsername,
    actorRole: entry.actorRole,
    batchCode: entry.batchCode || null,
    blockId: entry.blockId || null,
    details: entry.details,
    timestamp: new Date(entry.timestamp).toISOString(),
    previousHash: entry.previousHash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function recordAudit(entry: AuditEntry, session?: ClientSession): Promise<IAuditLog> {
  const previous = await AuditLog.findOne({}, { hash: 1 }).sort({ timestamp: -1, _id: -1 }).session(session || null).lean();
  const timestamp = new Date();
  const base = {
    action: entry.action,
    actorId: entry.actor.id,
    actorUsername: entry.actor.username,
    actorRole: entry.actor.role,
    batchCode: entry.batchCode,
    blockId: entry.blockId,
    details: entry.details || {},
    timestamp,
    previousHash: previous?.hash || '0',
  };
  const [created] = await AuditLog.create([{ ...base, hash: hashEntry(base) }], session ? { session } : undefined);
  return created;
}

export function calculateAuditHash(log: Pick<IAuditLog, 'action' | 'actorId' | 'actorUsername' | 'actorRole' | 'batchCode' | 'blockId' | 'details' | 'timestamp' | 'previousHash'>): string {
  return hashEntry(log);
}

export function verifyAuditChain(logs: Array<AuditRecord & { hash: string }>): { isValid: boolean; invalidIndex?: number; reason?: string } {
  for (let index = 0; index < logs.length; index += 1) {
    const current = logs[index];
    if (calculateAuditHash(current) !== current.hash) return { isValid: false, invalidIndex: index, reason: 'Hash của audit log không khớp dữ liệu.' };
    const expectedPrevious = index === 0 ? '0' : logs[index - 1].hash;
    if (current.previousHash !== expectedPrevious) return { isValid: false, invalidIndex: index, reason: 'Liên kết previousHash của audit log không hợp lệ.' };
  }
  return { isValid: true };
}
