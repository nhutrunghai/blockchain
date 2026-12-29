import { Response } from 'express';
import { AuthRequest } from '../types';
import { Block } from '../models/block.model';
import { env } from '../config/env';
import { blockchainService } from '../services/blockchain.service';
import { transactionHash } from '../services/merkle.service';

const round = (value: number): number => Math.round(value * 100) / 100;

export async function miningAnalytics(_req: AuthRequest, res: Response): Promise<void> {
  const blocks = await Block.find({}).sort({ timestamp: -1 }).limit(1000).lean();
  const measured = blocks.filter((block) => typeof block.nonceAttempts === 'number' && typeof block.miningDurationMs === 'number');
  const totalAttempts = measured.reduce((sum, block) => sum + (block.nonceAttempts || 0), 0);
  const totalDuration = measured.reduce((sum, block) => sum + (block.miningDurationMs || 0), 0);
  const difficultyCounts = measured.reduce<Record<string, number>>((result, block) => {
    const difficulty = String(block.powDifficulty ?? env.powDifficulty);
    result[difficulty] = (result[difficulty] || 0) + 1;
    return result;
  }, {});
  res.json({
    summary: {
      totalBlocks: blocks.length,
      measuredBlocks: measured.length,
      totalNonceAttempts: totalAttempts,
      averageNonceAttempts: measured.length ? round(totalAttempts / measured.length) : 0,
      totalMiningDurationMs: totalDuration,
      averageMiningDurationMs: measured.length ? round(totalDuration / measured.length) : 0,
      averageHashRate: totalDuration ? round(totalAttempts / (totalDuration / 1000)) : 0,
      difficulties: difficultyCounts,
    },
    recent: blocks.slice(0, 20).map((block) => ({
      batchCode: block.batchCode,
      index: block.index,
      hash: block.hash,
      nonce: block.nonce,
      nonceAttempts: block.nonceAttempts ?? (block.nonce + 1),
      miningDurationMs: block.miningDurationMs ?? null,
      difficulty: block.powDifficulty ?? env.powDifficulty,
      timestamp: block.timestamp,
    })),
  });
}

export async function blockchainHealth(_req: AuthRequest, res: Response): Promise<void> {
  const blocks = await Block.find({}).sort({ batchCode: 1, index: 1 }).lean();
  const grouped = new Map<string, typeof blocks>();
  for (const block of blocks) grouped.set(block.batchCode, [...(grouped.get(block.batchCode) || []), block]);
  const blockChecks = blocks.map((block) => {
    const hashValid = blockchainService.calculateHash(block) === block.hash;
    const merkle = blockchainService.getMerkleProof(block.data);
    const merkleValid = !block.merkleRoot || block.merkleRoot === merkle.root;
    const signatureValid = blockchainService.verifyBlockSignature(block) !== false;
    return { batchCode: block.batchCode, index: block.index, hashValid, merkleValid, signatureValid, valid: hashValid && merkleValid && signatureValid };
  });
  const chains = Array.from(grouped.entries()).map(([batchCode, chain]) => {
    const verification = blockchainService.verifyChain(chain);
    return { batchCode, blockCount: chain.length, isValid: verification.isValid, invalidBlockIndex: verification.invalidBlockIndex, reason: verification.reason };
  });
  const invalidBlocks = blockChecks.filter((block) => !block.valid);
  res.json({
    checkedAt: new Date().toISOString(),
    summary: {
      totalBatches: chains.length,
      totalBlocks: blocks.length,
      validChains: chains.filter((chain) => chain.isValid).length,
      invalidChains: chains.filter((chain) => !chain.isValid).length,
      validBlocks: blockChecks.filter((block) => block.valid).length,
      invalidBlocks: invalidBlocks.length,
      signedBlocks: blocks.filter((block) => !!block.signature && !!block.signerPublicKey).length,
      validMerkleRoots: blockChecks.filter((block) => block.merkleValid).length,
    },
    chains,
    invalidBlocks,
  });
}

export async function verifyTransaction(req: AuthRequest, res: Response): Promise<void> {
  const batchCode = typeof req.query.batchCode === 'string' ? req.query.batchCode.toUpperCase() : undefined;
  const requestedIndex = typeof req.query.blockIndex === 'string' ? Number(req.query.blockIndex) : undefined;
  const requestedHash = typeof req.query.hash === 'string' ? req.query.hash : undefined;
  if (!batchCode && requestedIndex === undefined && !requestedHash) {
    res.status(400).json({ message: 'Cần batchCode + blockIndex hoặc hash.' });
    return;
  }
  if (requestedIndex !== undefined && !Number.isInteger(requestedIndex)) {
    res.status(400).json({ message: 'blockIndex không hợp lệ.' });
    return;
  }
  let block = requestedHash ? await Block.findOne({ hash: requestedHash }).lean() : null;
  if (!block && batchCode && requestedIndex !== undefined) block = await Block.findOne({ batchCode, index: requestedIndex }).lean();
  if (!block && requestedHash) {
    const candidates = await Block.find({}).lean();
    block = candidates.find((candidate) => transactionHash(candidate.data) === requestedHash) || null;
  }
  if (!block) { res.status(404).json({ message: 'Không tìm thấy transaction hoặc block.' }); return; }

  const currentMerkle = blockchainService.getMerkleProof(block.data);
  const storedMerkleRoot = block.merkleRoot || currentMerkle.root;
  const hashValid = blockchainService.calculateHash(block) === block.hash;
  const merkleValid = currentMerkle.verified && storedMerkleRoot === currentMerkle.root;
  const signatureValid = blockchainService.verifyBlockSignature(block);
  const chainBlocks = await Block.find({ batchCode: block.batchCode }).sort({ index: 1 }).lean();
  const chainVerification = blockchainService.verifyChain(chainBlocks);
  res.json({
    batchCode: block.batchCode,
    blockIndex: block.index,
    transaction: block.data,
    transactionHash: transactionHash(block.data),
    blockHash: block.hash,
    recalculatedBlockHash: blockchainService.calculateHash(block),
    hashValid,
    merkleRoot: storedMerkleRoot,
    merkleProof: currentMerkle.proof,
    merkleValid,
    signature: block.signature || null,
    signerPublicKey: block.signerPublicKey || null,
    signaturePresent: !!block.signature && !!block.signerPublicKey,
    signatureValid: signatureValid !== false,
    chainVerification,
    valid: hashValid && merkleValid && signatureValid !== false && chainVerification.isValid,
  });
}
