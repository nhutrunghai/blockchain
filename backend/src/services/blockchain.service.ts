import crypto from 'crypto';
import { BlockData, BlockLike, Role, Stage } from '../types';
import { signHash, verifySignature } from './crypto.service';
import { merkleProof, merkleRoot, MerkleProofItem, verifyMerkleProof } from './merkle.service';

export interface VerificationResult { isValid: boolean; invalidBlockIndex?: number; reason?: string; }

type HashInput = Pick<BlockLike, 'index' | 'previousHash' | 'timestamp' | 'batchCode' | 'stage' | 'data' | 'nonce'>
  & Partial<Pick<BlockLike, 'productName' | 'actorId' | 'actorUsername' | 'actorRole' | 'merkleRoot' | 'powDifficulty'>>;

export class BlockchainService {
  constructor(private readonly difficulty = 3) {}

  private canonicalize(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((item) => this.canonicalize(item));
    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
        result[key] = this.canonicalize((value as Record<string, unknown>)[key]);
        return result;
      }, {});
    }
    return value;
  }

  canonicalJson(data: unknown): string { return JSON.stringify(this.canonicalize(data)); }

  calculateHash(block: HashInput): string {
    // Keep blocks created before the metadata upgrade verifiable.
    const isLegacyBlock = block.productName === undefined
      && block.actorId === undefined
      && block.actorUsername === undefined
      && block.actorRole === undefined
      && block.merkleRoot === undefined
      && block.powDifficulty === undefined;
    const timestamp = new Date(block.timestamp).toISOString();
    if (isLegacyBlock) {
      const payload = `${block.index}${block.previousHash}${timestamp}${block.batchCode}${block.stage}${this.canonicalJson(block.data)}${block.nonce}`;
      return crypto.createHash('sha256').update(payload).digest('hex');
    }

    const payload = this.canonicalJson({
      index: block.index,
      previousHash: block.previousHash,
      timestamp,
      batchCode: block.batchCode,
      productName: block.productName,
      stage: block.stage,
      data: block.data,
      nonce: block.nonce,
      actorId: block.actorId,
      actorUsername: block.actorUsername,
      actorRole: block.actorRole,
      merkleRoot: block.merkleRoot,
      powDifficulty: block.powDifficulty,
    });
    return crypto.createHash('sha256').update(payload).digest('hex');
  }

  mineBlock(block: Omit<BlockLike, 'hash'>): BlockLike {
    const startedAt = Date.now();
    const prepared = { ...block, merkleRoot: block.merkleRoot || merkleRoot([block.data]), powDifficulty: block.powDifficulty ?? this.difficulty };
    let nonce = 0;
    let hash = this.calculateHash({ ...prepared, nonce });
    const prefix = '0'.repeat(this.difficulty);
    while (!hash.startsWith(prefix)) { nonce += 1; hash = this.calculateHash({ ...prepared, nonce }); }
    const signed = signHash(hash);
    return { ...prepared, nonce, hash, signature: signed.signature, signerPublicKey: signed.publicKey, miningDurationMs: Date.now() - startedAt, nonceAttempts: nonce + 1 };
  }

  createBlock(index: number, batchCode: string, productName: string, stage: Stage, data: BlockData, actor: { id: string; username: string; role: Role }, previousHash = '0'): BlockLike {
    return this.mineBlock({
      index,
      timestamp: new Date().toISOString(),
      batchCode,
      productName,
      stage,
      data,
      previousHash,
      nonce: 0,
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
    });
  }

  verifyChain(blocks: BlockLike[]): VerificationResult {
    const ordered = [...blocks].sort((a, b) => a.index - b.index);
    for (let i = 0; i < ordered.length; i += 1) {
      const block = ordered[i];
      const recalculated = this.calculateHash(block);
      if (recalculated !== block.hash) return { isValid: false, invalidBlockIndex: block.index, reason: 'Hash của block không khớp dữ liệu.' };
      if (this.verifyBlockSignature(block) === false) {
        return { isValid: false, invalidBlockIndex: block.index, reason: 'Chữ ký số của block không hợp lệ.' };
      }
      if (i === 0) {
        if (block.index !== 0 || block.previousHash !== '0') return { isValid: false, invalidBlockIndex: block.index, reason: 'Block khởi tạo không hợp lệ.' };
      } else {
        const previous = ordered[i - 1];
        if (block.index !== previous.index + 1 || block.previousHash !== previous.hash) return { isValid: false, invalidBlockIndex: block.index, reason: 'Liên kết previousHash không hợp lệ.' };
      }
    }
    return { isValid: true };
  }

  verifyBlockSignature(block: Pick<BlockLike, 'hash' | 'signature' | 'signerPublicKey'>): boolean | undefined {
    if (!block.signature && !block.signerPublicKey) return undefined;
    return !!block.signature && !!block.signerPublicKey && verifySignature(block.hash, block.signature, block.signerPublicKey);
  }

  getMerkleProof(data: BlockData): { root: string; proof: MerkleProofItem[]; verified: boolean } {
    const transactions = [data];
    const root = merkleRoot(transactions);
    const proof = merkleProof(transactions, 0);
    return { root, proof, verified: verifyMerkleProof(data, proof, root) };
  }
}

export const blockchainService = new BlockchainService();
