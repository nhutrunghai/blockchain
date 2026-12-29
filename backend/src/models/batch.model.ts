import { Document, model, Schema } from 'mongoose';

export interface IBatch extends Document {
  batchCode: string; productName: string; category?: string; owner?: string; standard?: string; farmerId: string; packagerId?: string; logisticsId?: string; recalled: boolean;
  recalledAt?: Date; recalledBy?: string; recallReason?: string; recallWalletAddress?: string; recallTxHash?: string; recallBlockNumber?: number; createdAt: Date;
}

const batchSchema = new Schema<IBatch>({
  batchCode: { type: String, required: true, unique: true, uppercase: true, index: true },
  productName: { type: String, required: true },
  category: { type: String },
  owner: { type: String },
  standard: { type: String },
  farmerId: { type: String, required: true },
  packagerId: { type: String, index: true },
  logisticsId: { type: String, index: true },
  recalled: { type: Boolean, default: false, index: true },
  recalledAt: { type: Date },
  recalledBy: { type: String },
  recallReason: { type: String },
  recallWalletAddress: { type: String, lowercase: true, trim: true },
  recallTxHash: { type: String },
  recallBlockNumber: { type: Number },
}, { timestamps: true });

export const Batch = model<IBatch>('Batch', batchSchema);
