import { Document, model, Schema } from 'mongoose';
import { Role } from '../types';

export interface IUser extends Document {
  username: string; passwordHash: string; role: Role; walletAddress?: string; createdAt: Date;
}

const userSchema = new Schema<IUser>({
  username: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['ADMIN', 'FARMER', 'PACKAGER', 'LOGISTICS'], required: true },
  walletAddress: { type: String, lowercase: true, trim: true },
}, { timestamps: true });

export const User = model<IUser>('User', userSchema);
