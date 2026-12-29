import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Wallet } from 'ethers';
import { env } from '../config/env';
import { Batch } from '../models/batch.model';
import { Block } from '../models/block.model';
import { User } from '../models/user.model';
import { blockchainService } from '../services/blockchain.service';
import { blockchainAnchorService } from '../services/blockchain-anchor.service';
import { BlockData, Role, Stage } from '../types';

const accounts = [
  { username: 'admin', password: 'Admin@123', role: 'ADMIN' as const, key: env.blockchainPrivateKeys.ADMIN },
  { username: 'farmer', password: 'Farmer@123', role: 'FARMER' as const, key: env.blockchainPrivateKeys.FARMER },
  { username: 'packager', password: 'Packager@123', role: 'PACKAGER' as const, key: env.blockchainPrivateKeys.PACKAGER },
  { username: 'logistics', password: 'Logistics@123', role: 'LOGISTICS' as const, key: env.blockchainPrivateKeys.LOGISTICS },
];

const demoBatchCode = 'DEMO-2026-001';
const demoProductName = 'Bưởi da xanh VietGAP';

const demoStages: Array<{ stage: Stage; role: Role; username: string; data: BlockData }> = [
  {
    stage: 'GIEO_TRONG',
    role: 'FARMER',
    username: 'farmer',
    data: {
      'Giống cây': 'Bưởi da xanh',
      'Mã vùng trồng': 'VN-BT-001',
      'Tên trang trại': 'Trang trại Bến Tre VietGAP',
      'Ngày xuống giống': '2026-01-15',
      'Chứng nhận VietGAP': 'VietGAP-BT-2026-001',
    },
  },
  {
    stage: 'THU_HOACH',
    role: 'FARMER',
    username: 'farmer',
    data: {
      'Ngày thu hoạch': '2026-08-20',
      'Sản lượng (kg)': 1250,
      'Kết quả kiểm nghiệm dư lượng thuốc BVTV': 'Đạt',
      'Tên đơn vị thu hoạch': 'Hợp tác xã Bưởi Bến Tre',
    },
  },
  {
    stage: 'DONG_GOI',
    role: 'PACKAGER',
    username: 'packager',
    data: {
      'Cơ sở đóng gói': 'Nhà máy Agripack Bến Tre',
      'Quy cách đóng gói': 'Thùng carton 5kg',
      'Ngày đóng gói': '2026-08-22',
      'Hạn sử dụng': '2026-09-22',
      'Nhiệt độ kho lạnh': 6,
    },
  },
  {
    stage: 'PHAN_PHOI',
    role: 'LOGISTICS',
    username: 'logistics',
    data: {
      'Đơn vị vận chuyển': 'AgriLogistics Việt Nam',
      'Biển số xe': '71C-202.26',
      'Nhiệt độ vận chuyển trung bình': 8,
      'Siêu thị/Điểm bán lên kệ': 'WinMart Hà Nội',
    },
  },
];

async function seedDemoBatch(): Promise<void> {
  // Tao du lieu mau 4 stage va ghi ca vao MongoDB lan Smart Contract.
  let existing = await Batch.findOne({ batchCode: demoBatchCode }).lean();
  let existingBlocks = await Block.find({ batchCode: demoBatchCode }).sort({ index: 1 }).lean();
  if (existing && existingBlocks.length === demoStages.length && existingBlocks.every((block) => block.onChainStatus === 'CONFIRMED')) {
    if (!blockchainAnchorService.enabled) {
      console.log(`Demo batch already seeded: ${demoBatchCode}`);
      return;
    }
    const existingOnChainState = await blockchainAnchorService.getHandoverState(demoBatchCode);
    if (existingOnChainState.exists) {
      console.log(`Demo batch already seeded: ${demoBatchCode}`);
      return;
    }
    console.log(`Demo batch exists in MongoDB but not on Smart Contract; rebuilding ${demoBatchCode}.`);
    await Block.deleteMany({ batchCode: demoBatchCode });
    await Batch.deleteOne({ batchCode: demoBatchCode });
    existing = null;
    existingBlocks = [];
  }
  if (existing || existingBlocks.length > 0) {
    throw new Error(`Demo batch ${demoBatchCode} exists but is incomplete. Remove it before reseeding.`);
  }
  if (!blockchainAnchorService.enabled) {
    throw new Error('Smart Contract is not configured; demo batch was not seeded.');
  }
  const onChainState = await blockchainAnchorService.getHandoverState(demoBatchCode);
  if (onChainState.exists) {
    throw new Error(`Demo batch ${demoBatchCode} already exists on Smart Contract but not in MongoDB.`);
  }

  const farmer = await User.findOne({ username: 'farmer', role: 'FARMER' }).lean();
  const packager = await User.findOne({ username: 'packager', role: 'PACKAGER' }).lean();
  const logistics = await User.findOne({ username: 'logistics', role: 'LOGISTICS' }).lean();
  if (!farmer || !packager || !logistics) throw new Error('Demo batch requires farmer, packager and logistics accounts.');

  const assignments: Record<Role, string> = {
    ADMIN: '',
    FARMER: farmer._id.toString(),
    PACKAGER: packager._id.toString(),
    LOGISTICS: logistics._id.toString(),
  };
  let previousHash = '0';
  const blocks = [];

  // Moi stage duoc ghi on-chain truoc, sau do luu transaction evidence vao MongoDB.
  for (const [index, item] of demoStages.entries()) {
    const block = blockchainService.createBlock(
      index,
      demoBatchCode,
      demoProductName,
      item.stage,
      item.data,
      { id: assignments[item.role], username: item.username, role: item.role },
      previousHash,
    );
    const anchor = index === 0
      ? await blockchainAnchorService.createBatch(demoBatchCode, demoProductName, item.data, item.username, item.role)
      : await blockchainAnchorService.addStage(demoBatchCode, item.stage, item.data, item.username, item.role);
    if (anchor.status !== 'CONFIRMED' || !anchor.txHash || anchor.blockNumber === undefined) {
      throw new Error(`Could not anchor ${item.stage} for ${demoBatchCode}: ${anchor.error || anchor.status}`);
    }
    previousHash = block.hash;
    blocks.push({
      ...block,
      walletAddress: anchor.walletAddress,
      onChainTxHash: anchor.txHash,
      onChainBlockNumber: anchor.blockNumber,
      onChainDataHash: blockchainAnchorService.hashData(item.data),
      onChainStatus: anchor.status,
    });
  }

  await Batch.create({
    batchCode: demoBatchCode,
    productName: demoProductName,
    category: 'Hoa quả',
    owner: 'Hợp tác xã Bưởi Bến Tre',
    standard: 'VietGAP',
    farmerId: farmer._id.toString(),
    packagerId: packager._id.toString(),
    logisticsId: logistics._id.toString(),
  });
  await Block.insertMany(blocks);
  console.log(`Demo batch seeded on-chain: ${demoBatchCode}, ${blocks.length} blocks.`);
}

async function seed(): Promise<void> {
  // Tao tai khoan demo, gan wallet va khoi tao du lieu mau khi chay he thong.
  await mongoose.connect(env.mongoUri);
  for (const account of accounts) {
    await User.findOneAndUpdate(
      { username: account.username },
      {
        username: account.username,
        passwordHash: await bcrypt.hash(account.password, 10),
        role: account.role,
        ...(account.key ? { walletAddress: new Wallet(account.key).address } : {}),
      },
      { upsert: true, new: true },
    );
  }
  const packager = await User.findOne({ username: 'packager', role: 'PACKAGER' }).lean();
  const logistics = await User.findOne({ username: 'logistics', role: 'LOGISTICS' }).lean();
  if (packager) {
    await Batch.updateMany(
      { packagerId: { $exists: false } },
      { $set: { packagerId: packager._id.toString() } },
    );
  }
  if (logistics) {
    await Batch.updateMany(
      { logisticsId: { $exists: false } },
      { $set: { logisticsId: logistics._id.toString() } },
    );
  }
  await seedDemoBatch();
  const seededUsers = await User.find({ username: { $in: accounts.map((account) => account.username) } })
    .select({ _id: 1, username: 1, role: 1, walletAddress: 1 })
    .sort({ username: 1 })
    .lean();
  console.log('Seed completed:', seededUsers);
  await mongoose.disconnect();
}

seed().catch(async (error) => { console.error(error); await mongoose.disconnect(); process.exit(1); });
