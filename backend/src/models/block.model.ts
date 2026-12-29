import { Document, model, Schema } from 'mongoose';
import { BlockData, Stage } from '../types';

export interface IBlock extends Document {
  index: number; timestamp: Date; batchCode: string; productName: string; stage: Stage;
  data: BlockData; previousHash: string; nonce: number; hash: string;
  merkleRoot?: string; signature?: string; signerPublicKey?: string;
  miningDurationMs?: number; nonceAttempts?: number; powDifficulty?: number;
  actorId: string; actorUsername: string; actorRole: 'ADMIN' | 'FARMER' | 'PACKAGER' | 'LOGISTICS'; walletAddress?: string;
  originalHash?: string; originalData?: BlockData; tamperedAt?: Date;
  onChainTxHash?: string; onChainBlockNumber?: number; onChainDataHash?: string;
  onChainStatus?: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'DISABLED';
  onChainError?: string;
}

const blockSchema = new Schema<IBlock>({
  index: { type: Number, required: true },
  timestamp: { type: Date, required: true },
  batchCode: { type: String, required: true, index: true },
  productName: { type: String, required: true },
  stage: { type: String, enum: ['GIEO_TRONG', 'THU_HOACH', 'DONG_GOI', 'PHAN_PHOI'], required: true },
  data: { type: Schema.Types.Mixed, required: true },
  previousHash: { type: String, required: true },
  nonce: { type: Number, required: true },
  hash: { type: String, required: true, unique: true },
  merkleRoot: { type: String },
  signature: { type: String },
  signerPublicKey: { type: String },
  miningDurationMs: { type: Number },
  nonceAttempts: { type: Number },
  powDifficulty: { type: Number },
  actorId: { type: String, required: true },
  actorUsername: { type: String, required: true },
  actorRole: { type: String, enum: ['ADMIN', 'FARMER', 'PACKAGER', 'LOGISTICS'], required: true },
  walletAddress: { type: String, lowercase: true, trim: true },
  originalHash: { type: String },
  originalData: { type: Schema.Types.Mixed },
  tamperedAt: { type: Date },
  onChainTxHash: { type: String },
  onChainBlockNumber: { type: Number },
  onChainDataHash: { type: String },
  onChainStatus: { type: String, enum: ['PENDING', 'CONFIRMED', 'FAILED', 'DISABLED'] },
  onChainError: { type: String },
}, { timestamps: true });

blockSchema.index({ batchCode: 1, index: 1 }, { unique: true });
export const Block = model<IBlock>('Block', blockSchema);
