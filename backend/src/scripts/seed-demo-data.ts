import mongoose from 'mongoose';
import { env } from '../config/env';
import { Batch } from '../models/batch.model';
import { Block } from '../models/block.model';
import { User } from '../models/user.model';
import { blockchainService } from '../services/blockchain.service';
import { BlockData, Stage } from '../types';

let farmerId = 'demo-data';

const coffee = [
  ['Cà phê Arabica Cầu Đất', 'Lâm Đồng', 'Arabica Catimor'],
  ['Cà phê Robusta Buôn Ma Thuột', 'Đắk Lắk', 'Robusta TR4'],
  ['Cà phê Arabica Sơn La', 'Sơn La', 'Arabica Typica'],
  ['Cà phê Robusta Gia Lai', 'Gia Lai', 'Robusta TRS1'],
  ['Cà phê Arabica Kon Tum', 'Kon Tum', 'Arabica Catimor'],
];

const fruit = [
  ['Xoài Cát Chu Cao Lãnh', 'Đồng Tháp', 'Xoài Cát Chu'],
  ['Thanh long ruột đỏ Bình Thuận', 'Bình Thuận', 'Thanh long ruột đỏ'],
  ['Bưởi Da Xanh Bến Tre', 'Bến Tre', 'Bưởi Da Xanh'],
  ['Chuối già Nam Mỹ', 'Đồng Nai', 'Chuối già'],
  ['Dâu tây Đà Lạt', 'Lâm Đồng', 'Dâu tây New Zealand'],
];

const stages: Stage[] = ['GIEO_TRONG', 'THU_HOACH', 'DONG_GOI', 'PHAN_PHOI'];

function buildBlocks(batchCode: string, productName: string, region: string, seed: string, index: number) {
  const baseDate = new Date(Date.UTC(2026, 0, 5 + index));
  const harvestDate = new Date(Date.UTC(2026, 7, 10 + index));
  const packageDate = new Date(Date.UTC(2026, 7, 15 + index));
  const expiryDate = new Date(Date.UTC(2026, 8, 15 + index));
  const date = (value: Date) => value.toISOString().slice(0, 10);
  const data: BlockData[] = [
    {
      actor: `Nông hộ liên kết ${region}`,
      'Giống cây': seed,
      'Mã vùng trồng': `VN-${region.slice(0, 2).toUpperCase()}-${String(1000 + index)}`,
      'Tên trang trại': `Trang trại ${productName} ${index + 1}`,
      'Ngày xuống giống': date(baseDate),
      'Chứng nhận VietGAP': `VietGAP-DEMO-${String(index + 1).padStart(3, '0')}`,
    },
    {
      actor: `Tổ thu hoạch ${region}`,
      'Ngày thu hoạch': date(harvestDate),
      'Sản lượng (kg)': 400 + index * 35,
      'Kết quả kiểm nghiệm dư lượng thuốc BVTV': 'Đạt',
      'Tên đơn vị thu hoạch': `Hợp tác xã ${region}`,
    },
    {
      actor: `Cơ sở đóng gói ${region}`,
      'Cơ sở đóng gói': `Nhà máy sơ chế ${region}`,
      'Quy cách đóng gói': productName.includes('Cà phê') ? 'Túi kraft van một chiều 500g' : 'Thùng carton 5kg có lót xốp',
      'Ngày đóng gói': date(packageDate),
      'Hạn sử dụng': date(expiryDate),
      'Nhiệt độ kho lạnh': productName.includes('Cà phê') ? 22 : 6,
    },
    {
      actor: 'Đơn vị vận chuyển demo',
      'Đơn vị vận chuyển': 'Logistics Nông sản Việt',
      'Biển số xe': `51D-${String(100 + index).padStart(3, '0')}.26`,
      'Nhiệt độ vận chuyển trung bình': productName.includes('Cà phê') ? 24 : 8,
      'Siêu thị/Điểm bán lên kệ': 'Siêu thị Nông sản Sạch Demo',
    },
  ];

  let previousHash = '0';
  return stages.map((stage, blockIndex) => {
    const timestamp = new Date(Date.UTC(2026, 0, 5 + index + blockIndex * 30, 8 + blockIndex, 0, 0)).toISOString();
    const block = blockchainService.mineBlock({
      index: blockIndex,
      timestamp,
      batchCode,
      productName,
      stage,
      data: data[blockIndex],
      previousHash,
      nonce: 0,
      actorId: farmerId,
      actorUsername: 'farmer',
      actorRole: 'FARMER',
    });
    previousHash = block.hash;
    return block;
  });
}

async function seedDemoData(): Promise<void> {
  await mongoose.connect(env.mongoUri);
  const farmer = await User.findOne({ username: 'farmer', role: 'FARMER' }).lean();
  const logistics = await User.findOne({ username: 'logistics', role: 'LOGISTICS' }).lean();
  const packager = await User.findOne({ username: 'packager', role: 'PACKAGER' }).lean();
  if (!farmer || !logistics || !packager) throw new Error('Chưa có đủ tài khoản farmer/packager/logistics. Hãy chạy npm run seed trước.');
  farmerId = farmer._id.toString();
  const packagerId = packager._id.toString();
  const logisticsId = logistics._id.toString();
  const oldBatches = await Batch.find({ farmerId }).select('batchCode').lean();
  await Block.deleteMany({ batchCode: { $in: oldBatches.map((batch) => batch.batchCode) } });
  await Batch.deleteMany({ farmerId });

  let created = 0;
  for (const [group, products] of [['COF', coffee], ['FRU', fruit]] as const) {
    for (const [productName, region, seed] of products) {
      for (let variant = 1; variant <= 5; variant += 1) {
        const index = created;
        const batchCode = `DEMO-2026-${group}-${String(created + 1).padStart(2, '0')}`;
        const fullProductName = `${productName} Lô ${variant}`;
        const blocks = buildBlocks(batchCode, fullProductName, region, seed, index);
        await Batch.create({
          batchCode,
          productName: fullProductName,
          category: group === 'COF' ? 'Cà phê' : 'Hoa quả',
          owner: `Hợp tác xã ${region}`,
          standard: 'VietGAP (du lieu demo)',
          farmerId,
          packagerId,
          logisticsId,
        });
        await Block.insertMany(blocks);
        created += 1;
      }
    }
  }

  console.log(`Demo data seeded: ${created} batches, ${created * 4} blocks.`);
  await mongoose.disconnect();
}

seedDemoData().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
