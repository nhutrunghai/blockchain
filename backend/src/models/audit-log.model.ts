import { Document, model, Schema } from 'mongoose';
import { Role } from '../types';

export type AuditAction = 'CREATE_BATCH' | 'ADD_BLOCK' | 'TAMPER_BLOCK' | 'RESTORE_BLOCK';

export interface IAuditLog extends Document {
  action: AuditAction;
  actorId: string;
  actorUsername: string;
  actorRole: Role;
  batchCode?: string;
  blockId?: string;
  details: Record<string, unknown>;
  timestamp: Date;
  previousHash: string;
  hash: string;
}

const auditLogSchema = new Schema<IAuditLog>({
  action: { type: String, enum: ['CREATE_BATCH', 'ADD_BLOCK', 'TAMPER_BLOCK', 'RESTORE_BLOCK'], required: true },
  actorId: { type: String, required: true },
  actorUsername: { type: String, required: true },
  actorRole: { type: String, enum: ['ADMIN', 'FARMER', 'PACKAGER', 'LOGISTICS'], required: true },
  batchCode: { type: String, index: true },
  blockId: { type: String },
  details: { type: Schema.Types.Mixed, required: true },
  timestamp: { type: Date, required: true },
  previousHash: { type: String, required: true },
  hash: { type: String, required: true, unique: true },
}, { timestamps: true });

auditLogSchema.index({ timestamp: 1 });
export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
