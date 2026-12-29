import mongoose from 'mongoose';
import { env } from '../config/env';
import { Batch } from '../models/batch.model';
import { Block } from '../models/block.model';
import { blockchainService } from '../services/blockchain.service';
import { BlockData, Stage } from '../types';

const batchCode = 'CAFE-001';

const stageData: Array<{ stage: Stage; data: BlockData }> = [
  {
    stage: 'THU_HOACH',
    data: {
      'Ngày thu hoạch': '2026-10-20',
      'Sản lượng (kg)': 980,
      'Kết quả kiểm nghiệm dư lượng thuốc BVTV': 'Đạt',
      'Tên đơn vị thu hoạch': 'Hợp tác xã Cà phê Cao Nguyên',
    },
  },
  {
    stage: 'DONG_GOI',
    data: {
      'Cơ sở đóng gói': 'Nhà máy Rang xay Cao Nguyên',
      'Quy cách đóng gói': 'Túi kraft van một chiều 500g',
      'Ngày đóng gói': '2026-11-05',
      'Hạn sử dụng': '2027-11-05',
      'Nhiệt độ kho lạnh': 22,
    },
  },
  {
    stage: 'PHAN_PHOI',
    data: {
      'Đơn vị vận chuyển': 'Logistics Nông sản Việt',
      'Biển số xe': '49C-001.26',
      'Nhiệt độ vận chuyển trung bình': 24,
      'Siêu thị/Điểm bán lên kệ': 'Siêu thị Nông sản Sạch Đà Lạt',
    },
  },
];

async function completeCafe(): Promise<void> {
  await mongoose.connect(env.mongoUri);
  const batch = await Batch.findOne({ batchCode }).lean();
  if (!batch) throw new Error(`Không tìm thấy lô ${batchCode}.`);

  const firstBlock = await Block.findOne({ batchCode, index: 0 }).lean();
  if (!firstBlock) throw new Error(`Lô ${batchCode} chưa có Block 0.`);

  await Block.deleteMany({ batchCode, index: { $gt: 0 } });
  let previousHash = firstBlock.hash;
  const blocks = stageData.map((item, offset) => {
    const block = blockchainService.createBlock(offset + 1, batchCode, batch.productName, item.stage, item.data, { id: 'seed-script', username: 'admin', role: 'ADMIN' }, previousHash);
    previousHash = block.hash;
    return block;
  });
  await Block.insertMany(blocks);

  console.log(`Completed ${batchCode}: ${blocks.length} blocks added.`);
  await mongoose.disconnect();
}

completeCafe().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
