import { Request } from 'express';

export type Role = 'ADMIN' | 'FARMER' | 'PACKAGER' | 'LOGISTICS';
export type Stage = 'GIEO_TRONG' | 'THU_HOACH' | 'DONG_GOI' | 'PHAN_PHOI';

export interface AuthUser { id: string; username: string; role: Role; walletAddress?: string; }
export interface AuthRequest extends Request { user?: AuthUser; }

export interface BlockData { [key: string]: unknown; }
export interface BlockLike {
  index: number; timestamp: string | Date; batchCode: string; stage: Stage;
  productName: string; data: BlockData; previousHash: string; nonce: number; hash: string;
  actorId: string; actorUsername: string; actorRole: Role;
  merkleRoot?: string; signature?: string; signerPublicKey?: string;
  miningDurationMs?: number; nonceAttempts?: number; powDifficulty?: number;
}
