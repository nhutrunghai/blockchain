import mongoose from 'mongoose';
import { Response } from 'express';
import { AuthRequest, BlockData, Stage } from '../types';
import { Batch } from '../models/batch.model';
import { Block } from '../models/block.model';
import { User } from '../models/user.model';
import { blockchainService } from '../services/blockchain.service';
import { validateBatchInput, validateStageData, validateTamperData } from '../utils/validation';
import { recordAudit } from '../services/audit-log.service';
import { blockchainAnchorService } from '../services/blockchain-anchor.service';

const stages: Stage[] = ['GIEO_TRONG', 'THU_HOACH', 'DONG_GOI', 'PHAN_PHOI'];

function actorFromRequest(req: AuthRequest) {
  return { id: req.user!.id, username: req.user!.username, role: req.user!.role };
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: number }).code === 11000;
}

export async function listBatches(req: AuthRequest, res: Response): Promise<void> {
  const filter = req.user?.role === 'FARMER'
    ? { farmerId: req.user.id }
    : req.user?.role === 'PACKAGER'
      ? { packagerId: req.user.id }
    : req.user?.role === 'LOGISTICS'
      ? { logisticsId: req.user.id }
      : {};
  const batches = await Batch.find(filter).sort({ createdAt: -1 }).lean();
  const result = await Promise.all(batches.map(async (batch) => {
    const blocks = await Block.find({ batchCode: batch.batchCode }).sort({ index: 1 }).lean();
    const handover = await blockchainAnchorService.getHandoverState(batch.batchCode);
    return {
      ...batch,
      handover,
      blocks: blocks.map((block) => ({ ...block, recalculatedHash: blockchainService.calculateHash(block), signatureValid: blockchainService.verifyBlockSignature(block) })),
    };
  }));
  res.json(result);
}

export async function listPublicBatches(_req: AuthRequest, res: Response): Promise<void> {
  const batches = await Batch.find({}, { batchCode: 1, productName: 1, createdAt: 1 })
    .sort({ createdAt: -1 })
    .lean();
  res.json(batches);
}

export async function createBatch(req: AuthRequest, res: Response): Promise<void> {
  const { batchCode, productName, data, packagerUsername, logisticsUsername } = req.body as {
    batchCode?: string;
    productName?: string;
    data?: BlockData;
    packagerUsername?: string;
    logisticsUsername?: string;
  };
  const validation = validateBatchInput(batchCode, productName, data);
  if (!validation.valid) { res.status(400).json({ message: validation.message }); return; }
  // The prototype uses one representative account for each role. Keep accepting
  // the old optional fields for frontend compatibility, but do not let the
  // farmer choose the chain participants per batch.
  if (packagerUsername !== undefined && typeof packagerUsername !== 'string') {
    res.status(400).json({ message: 'Tên tài khoản đóng gói không hợp lệ.' });
    return;
  }
  if (logisticsUsername !== undefined && typeof logisticsUsername !== 'string') {
    res.status(400).json({ message: 'Tên tài khoản logistics không hợp lệ.' });
    return;
  }
  const code = batchCode!.trim().toUpperCase();
  const session = await mongoose.startSession();
  try {
    let batch;
    let savedBlock;
    let blockId = '';
    let batchName = productName!.trim();
    await session.withTransaction(async () => {
      if (await Batch.exists({ batchCode: code }).session(session)) throw Object.assign(new Error('Batch already exists'), { code: 11000 });
      const packager = await User.findOne({ role: 'PACKAGER' }).session(session).lean();
      if (!packager) throw Object.assign(new Error('Packager account not found'), { status: 400, accountType: 'packager' });
      const logistics = await User.findOne({ role: 'LOGISTICS' }).session(session).lean();
      if (!logistics) throw Object.assign(new Error('Logistics account not found'), { status: 400, accountType: 'logistics' });
      const actor = actorFromRequest(req);
      const name = batchName;
      const block = blockchainService.createBlock(0, code, name, 'GIEO_TRONG', data!, actor);
      batch = new Batch({
        batchCode: code,
        productName: name,
        farmerId: req.user!.id,
        packagerId: packager._id.toString(),
        logisticsId: logistics._id.toString(),
      });
      await batch.save({ session });
      [savedBlock] = await Block.create([block], { session });
      blockId = savedBlock._id.toString();
      await recordAudit({ action: 'CREATE_BATCH', actor, batchCode: code, blockId: savedBlock._id.toString(), details: { productName: name, stage: block.stage } }, session);
    });
    const anchor = await blockchainAnchorService.createBatch(code, batchName, data!, req.user!.username, req.user!.role);
    if (anchor.enabled || anchor.error || anchor.status) {
      savedBlock = await Block.findByIdAndUpdate(blockId, {
        onChainTxHash: anchor.txHash,
        onChainBlockNumber: anchor.blockNumber,
        onChainDataHash: blockchainAnchorService.hashData(data!),
        onChainStatus: anchor.status,
        walletAddress: anchor.walletAddress || req.user!.walletAddress,
        onChainError: anchor.error,
      }, { new: true }).lean();
    }
    res.status(201).json({ batch, block: savedBlock, onChain: anchor });
  } catch (error) {
    if (isDuplicateKeyError(error)) { res.status(409).json({ message: 'Mã lô đã tồn tại.' }); return; }
    if (typeof error === 'object' && error !== null && 'status' in error && (error as { status?: number }).status === 400) {
      const accountType = 'accountType' in error ? (error as { accountType?: string }).accountType : undefined;
      res.status(400).json({ message: accountType === 'packager'
        ? 'Không tìm thấy tài khoản đóng gói được phân công.'
        : 'Không tìm thấy tài khoản logistics được phân công.' });
      return;
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function addBlock(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const preflightBatch = await Batch.findOne({ batchCode: code });
  if (!preflightBatch) { res.status(404).json({ message: 'Không tìm thấy lô hàng.' }); return; }
  if (req.user!.role === 'FARMER' && preflightBatch.farmerId !== req.user!.id) {
    res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác với lô hàng này.' });
    return;
  }
  if (req.user!.role === 'LOGISTICS' && preflightBatch.logisticsId !== req.user!.id) {
    res.status(403).json({ message: 'Lô hàng chưa được phân công cho tài khoản logistics này.' });
    return;
  }
  if (req.user!.role === 'PACKAGER' && preflightBatch.packagerId !== req.user!.id) {
    res.status(403).json({ message: 'Lô hàng chưa được phân công cho tài khoản đóng gói này.' });
    return;
  }
  const { stage, data } = req.body as { stage?: Stage; data?: BlockData };
  if (!stage || !stages.includes(stage)) { res.status(400).json({ message: 'Cần stage hợp lệ.' }); return; }
  const validation = validateStageData(stage, data);
  if (!validation.valid) { res.status(400).json({ message: validation.message }); return; }
  const session = await mongoose.startSession();
  try {
    let batch;
    let savedBlock;
    let blockId = '';
    await session.withTransaction(async () => {
      const batchRecord = await Batch.findOne({ batchCode: code }).session(session);
      if (!batchRecord) throw Object.assign(new Error('Không tìm thấy lô hàng.'), { status: 404 });
      if (batchRecord.recalled) throw Object.assign(new Error('Lô hàng đã bị thu hồi, không thể thêm chặng.'), { status: 409 });
      if (req.user!.role === 'FARMER' && batchRecord.farmerId !== req.user!.id) throw Object.assign(new Error('Bạn không có quyền thực hiện thao tác với lô hàng này.'), { status: 403 });
      if (req.user!.role === 'LOGISTICS' && batchRecord.logisticsId !== req.user!.id) throw Object.assign(new Error('Lô hàng chưa được phân công cho tài khoản logistics này.'), { status: 403 });
      if (req.user!.role === 'PACKAGER' && batchRecord.packagerId !== req.user!.id) throw Object.assign(new Error('Lô hàng chưa được phân công cho tài khoản đóng gói này.'), { status: 403 });
      const blocks = await Block.find({ batchCode: code }).sort({ index: 1 }).session(session).lean();
      const expectedIndex = blocks.length;
      if (expectedIndex > 3) throw Object.assign(new Error('Lô hàng đã đủ 4 chặng.'), { status: 409 });
      if (stages[expectedIndex] !== stage) throw Object.assign(new Error('Wrong stage'), { status: 400, message: `Chặng tiếp theo phải là ${stages[expectedIndex]}.` });
      const role = req.user!.role;
      const allowed =
        (role === 'FARMER' && stage === 'THU_HOACH') ||
        (role === 'PACKAGER' && stage === 'DONG_GOI') ||
        (role === 'LOGISTICS' && stage === 'PHAN_PHOI');
      if (!allowed) throw Object.assign(new Error('Vai trò hiện tại không được cập nhật chặng này.'), { status: 403 });
      const block = blockchainService.createBlock(expectedIndex, code, batchRecord.productName, stage, data!, actorFromRequest(req), blocks[blocks.length - 1].hash);
      batch = batchRecord;
      [savedBlock] = await Block.create([block], { session });
      blockId = savedBlock._id.toString();
      await recordAudit({ action: 'ADD_BLOCK', actor: actorFromRequest(req), batchCode: code, blockId: savedBlock._id.toString(), details: { stage: block.stage, index: block.index } }, session);
    });
    const anchor = await blockchainAnchorService.addStage(code, stage, data!, req.user!.username, req.user!.role);
    if (anchor.enabled || anchor.error || anchor.status) {
      savedBlock = await Block.findByIdAndUpdate(blockId, {
        onChainTxHash: anchor.txHash,
        onChainBlockNumber: anchor.blockNumber,
        onChainDataHash: blockchainAnchorService.hashData(data!),
        onChainStatus: anchor.status,
        walletAddress: anchor.walletAddress || req.user!.walletAddress,
        onChainError: anchor.error,
      }, { new: true }).lean();
    }
    res.status(201).json({ batch, block: savedBlock, onChain: anchor });
  } catch (error) {
    if (isDuplicateKeyError(error)) { res.status(409).json({ message: 'Chặng này vừa được thêm bởi tài khoản khác.' }); return; }
    if (typeof error === 'object' && error !== null && 'status' in error) {
      const status = (error as { status?: number }).status || 500;
      const message = 'message' in error && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : status === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : status === 404 ? 'Không tìm thấy lô hàng.' : status === 409 ? 'Lô hàng đã đủ 4 chặng.' : 'Lỗi máy chủ.';
      res.status(status).json({ message });
      return;
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function traceBatch(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const batch = await Batch.findOne({ batchCode: code }, {
    _id: 0,
    batchCode: 1,
    productName: 1,
    category: 1,
    owner: 1,
    standard: 1,
    recalled: 1,
    recalledAt: 1,
    recalledBy: 1,
    recallReason: 1,
    recallWalletAddress: 1,
    recallTxHash: 1,
    recallBlockNumber: 1,
    createdAt: 1,
  }).lean();
  if (!batch) { res.status(404).json({ message: 'Không tìm thấy lô hàng.' }); return; }
  const blocks = await Block.find({ batchCode: code }).sort({ index: 1 }).lean();
  const verification = blockchainService.verifyChain(blocks);
  const onChainChecks = await Promise.all(blocks.map(async (block) => {
    if (!block.onChainTxHash || !block.onChainDataHash || block.onChainError) {
      return { enabled: false, valid: false, index: block.index, reason: 'Chưa có xác nhận ghi thành công.' };
    }
    const check = await blockchainAnchorService.verify(code, block.index, block.data);
    return { ...check, index: block.index };
  }));
  const handover = await blockchainAnchorService.getHandoverState(code);
  const recallEvidence = batch.recalled
    ? await blockchainAnchorService.getRecallEvidence(code)
    : undefined;
  res.json({
    batch: {
      ...batch,
      ...(recallEvidence ? {
        recalledAt: batch.recalledAt || recallEvidence.recalledAt,
        recalledBy: batch.recalledBy || recallEvidence.recalledBy,
        recallReason: batch.recallReason || recallEvidence.recallReason,
        recallWalletAddress: batch.recallWalletAddress || recallEvidence.recallWalletAddress,
        recallTxHash: batch.recallTxHash || recallEvidence.recallTxHash,
        recallBlockNumber: batch.recallBlockNumber || recallEvidence.recallBlockNumber,
      } : {}),
    },
    blocks: blocks.map((block) => ({
      index: block.index,
      timestamp: block.timestamp,
      batchCode: block.batchCode,
      productName: block.productName,
      stage: block.stage,
      data: block.data,
      previousHash: block.previousHash,
      nonce: block.nonce,
      hash: block.hash,
      merkleRoot: block.merkleRoot || blockchainService.getMerkleProof(block.data).root,
      signature: block.signature,
      signerPublicKey: block.signerPublicKey,
      signatureValid: blockchainService.verifyBlockSignature(block),
      merkleProof: blockchainService.getMerkleProof(block.data).proof,
      actorUsername: block.actorUsername,
      actorRole: block.actorRole,
      walletAddress: block.walletAddress,
      recalculatedHash: blockchainService.calculateHash(block),
      onChainTxHash: block.onChainTxHash,
      onChainBlockNumber: block.onChainBlockNumber,
      onChainDataHash: block.onChainDataHash,
      onChainStatus: block.onChainStatus,
      onChainError: block.onChainError ? 'Chưa xác nhận được giao dịch.' : undefined,
    })),
    verification,
    onChain: {
      enabled: blockchainAnchorService.enabled,
      contractAddress: blockchainAnchorService.address,
      isValid: blockchainAnchorService.enabled && blocks.length > 0 &&
        onChainChecks.every((check) => check.enabled && check.valid),
      checks: onChainChecks,
    },
    handover,
  });
}

export async function proposeHandover(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const toHolder = String(req.body?.toHolder || '').trim();
  if (!toHolder) { res.status(400).json({ message: 'Cần người nhận bàn giao.' }); return; }
  const blockCount = await Block.countDocuments({ batchCode: code });
  const requiredBlocks = req.user!.role === 'FARMER' ? 2 : req.user!.role === 'PACKAGER' ? 3 : 4;
  if (blockCount < requiredBlocks) {
    res.status(409).json({
      message: req.user!.role === 'FARMER'
        ? 'Cần hoàn tất chặng Thu hoạch trước khi bàn giao cho bên đóng gói.'
        : 'Cần hoàn tất chặng Đóng gói trước khi bàn giao cho bên phân phối.',
    });
    return;
  }
  const recipient = await User.findOne({ username: toHolder.toLowerCase() }).lean();
  if (!recipient?.walletAddress) { res.status(400).json({ message: 'Tài khoản nhận chưa được gán ví blockchain.' }); return; }
  const result = await blockchainAnchorService.proposeHandover(code, recipient.walletAddress, req.user!.role);
  res.json({ onChain: result });
}

export async function acceptHandover(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const result = await blockchainAnchorService.acceptHandover(code, req.user!.role);
  res.json({ onChain: result });
}

export async function recallBatch(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const reason = String(req.body?.reason || 'Thu hồi theo yêu cầu quản trị').trim();
  const result = await blockchainAnchorService.recall(code, req.user!.username, reason, req.user!.role);
  if (result.error || result.status === 'FAILED') {
    res.status(409).json({
      message: result.error || 'Không thể ghi sự kiện thu hồi lên Smart Contract.',
      onChain: result,
    });
    return;
  }
  await Batch.findOneAndUpdate({ batchCode: code }, {
    recalled: true,
    recalledAt: new Date(),
    recalledBy: req.user!.username,
    recallReason: reason,
    recallWalletAddress: result.walletAddress,
    recallTxHash: result.txHash,
    recallBlockNumber: result.blockNumber,
  });
  res.json({ onChain: result });
}

export async function getMerkleProof(req: AuthRequest, res: Response): Promise<void> {
  const code = String(req.params.batchCode).toUpperCase();
  const index = Number(req.params.index);
  if (!Number.isInteger(index)) { res.status(400).json({ message: 'Block index không hợp lệ.' }); return; }
  const block = await Block.findOne({ batchCode: code, index }).lean();
  if (!block) { res.status(404).json({ message: 'Không tìm thấy block.' }); return; }
  const proof = blockchainService.getMerkleProof(block.data);
  const root = block.merkleRoot || proof.root;
  res.json({ batchCode: code, blockIndex: index, transaction: block.data, merkleRoot: root, proof: proof.proof, verified: proof.verified && root === proof.root });
}

export async function tamperBlock(req: AuthRequest, res: Response): Promise<void> {
  const { data } = req.body as { data?: BlockData };
  const validation = validateTamperData(data);
  if (!validation.valid) { res.status(400).json({ message: validation.message }); return; }
  const existing = await Block.findById(req.params.blockId).lean();
  if (!existing) { res.status(404).json({ message: 'Không tìm thấy block.' }); return; }
  const block = await Block.findByIdAndUpdate(req.params.blockId, { data, originalHash: existing.originalHash || existing.hash, originalData: existing.originalData || existing.data, tamperedAt: new Date() }, { new: true }).lean();
  if (!block) { res.status(404).json({ message: 'Không tìm thấy block.' }); return; }
  await recordAudit({ action: 'TAMPER_BLOCK', actor: actorFromRequest(req), batchCode: block.batchCode, blockId: block._id.toString(), details: { originalHash: existing.originalHash || existing.hash } });
  res.json({ message: 'Đã sửa dữ liệu mà không tính lại hash.', block });
}

export async function restoreBlock(req: AuthRequest, res: Response): Promise<void> {
  const block = await Block.findById(req.params.blockId).lean();
  if (!block?.originalData) { res.status(400).json({ message: 'Block này chưa có dữ liệu gốc để khôi phục.' }); return; }
  const restored = await Block.findByIdAndUpdate(req.params.blockId, { data: block.originalData, $unset: { originalHash: 1, originalData: 1, tamperedAt: 1 } }, { new: true }).lean();
  if (restored) await recordAudit({ action: 'RESTORE_BLOCK', actor: actorFromRequest(req), batchCode: restored.batchCode, blockId: restored._id.toString(), details: { restored: true } });
  res.json({ message: 'Đã khôi phục dữ liệu gốc.', block: restored });
}
