import mongoose from 'mongoose';
import { env } from '../config/env';
import { Batch } from '../models/batch.model';
import { Block } from '../models/block.model';
import { blockchainService } from '../services/blockchain.service';
import { User } from '../models/user.model';
import { BlockData, Stage } from '../types';

const batchCode = 'CF-CD-2026-01';
let farmerId = 'demo-cafe';

const stages: Array<{ index: number; timestamp: string; stage: Stage; data: BlockData }> = [
  {
    index: 0, timestamp: '2026-01-15T08:30:00.000Z', stage: 'GIEO_TRONG',
    data: {
      actor: 'Nông trại Cà phê hữu cơ Đồi Chè (Xã Trạm Hành, TP. Đà Lạt, Lâm Đồng)',
      'Giống cây': 'Arabica Catimor thuần chủng',
      'Mã vùng trồng': 'VN-LD-0108 (Độ cao 1.550m so với mực nước biển)',
      'Phương pháp canh tác': 'Trồng xen canh cây che bóng mát, sử dụng phân bón hữu cơ vi sinh ủ từ vỏ cà phê, không dùng thuốc diệt cỏ hóa học.',
      'Chứng nhận VietGAP': 'VietGAP số VG-2026-8892',
    },
  },
  {
    index: 1, timestamp: '2026-10-20T14:15:00.000Z', stage: 'THU_HOACH',
    data: {
      actor: 'Tổ Thu hoạch & Sơ chế Hợp tác xã Cầu Đất',
      'Ngày thu hoạch': '2026-10-20',
      'Hình thức thu hoạch': 'Hái chọn lọc bằng tay, tỷ lệ quả chín đỏ đạt 98%',
      'Sản lượng (kg)': 1200,
      'Sản lượng nhân xanh (kg)': 240,
      'Phương pháp sơ chế': 'Sơ chế ướt (Washed Process) — lên men tự nhiên 24 giờ và phơi giàn trong nhà kính 14 ngày.',
      'Độ ẩm hạt nhân': '11.2%',
      'Kết quả kiểm nghiệm dư lượng thuốc BVTV': 'Đạt',
      'Kết quả chi tiết': 'Đạt chuẩn (0.00 mg/kg)',
    },
  },
  {
    index: 2, timestamp: '2026-11-05T09:45:00.000Z', stage: 'DONG_GOI',
    data: {
      actor: 'Nhà máy Rang xay Cà phê Đặc sản Lâm Đồng',
      'Chế độ rang': 'Rang vừa (Medium Roast), nhiệt độ đỉnh 208°C trong 11 phút 30 giây.',
      'Cơ sở đóng gói': 'Nhà máy Rang xay Cà phê Đặc sản Lâm Đồng',
      'Quy cách đóng gói': '400 túi giấy Kraft van 1 chiều, khối lượng tịnh 500g/túi',
      'Ngày đóng gói': '2026-11-05',
      'Ngày sản xuất': '2026-11-05',
      'Hạn sử dụng': '2027-11-05',
      'Nhiệt độ kho lạnh': 22,
      'Độ ẩm kho bảo quản': '55%',
    },
  },
  {
    index: 3, timestamp: '2026-11-12T16:20:00.000Z', stage: 'PHAN_PHOI',
    data: {
      actor: 'Công ty Vận tải Logistics Bắc Nam & Chuỗi Siêu thị Thực phẩm Sạch Hà Nội',
      'Đơn vị vận chuyển': 'Xe tải thùng kín chuyên dụng',
      'Biển số xe': '49C-286.99',
      'Tuyến vận chuyển': 'Kho Đà Lạt → Trung tâm phân phối Cầu Giấy, Hà Nội',
      'Nhiệt độ vận chuyển trung bình': 24,
      'Điều kiện vận chuyển': 'Khô ráo, chống ẩm mốc',
      'Siêu thị/Điểm bán lên kệ': 'Siêu thị Nông sản Sạch Hoàng Quốc Việt (Hà Nội)',
      'Trạng thái': 'Sẵn sàng bán lẻ',
    },
  },
];

async function seedDemoCafe(): Promise<void> {
  await mongoose.connect(env.mongoUri);
  const farmer = await User.findOne({ username: 'farmer', role: 'FARMER' }).lean();
  const logistics = await User.findOne({ username: 'logistics', role: 'LOGISTICS' }).lean();
  const packager = await User.findOne({ username: 'packager', role: 'PACKAGER' }).lean();
  if (!farmer || !logistics || !packager) throw new Error('Chưa có đủ tài khoản farmer/packager/logistics. Hãy chạy npm run seed trước.');
  farmerId = farmer._id.toString();
  const packagerId = packager._id.toString();
  const logisticsId = logistics._id.toString();
  let previousHash = '0';
  const blocks = stages.map((item) => {
    const mined = blockchainService.mineBlock({ index: item.index, timestamp: item.timestamp, batchCode, productName: 'Cà phê Hạt Rang Mộc Arabica Cầu Đất', stage: item.stage, data: item.data, previousHash, nonce: 0, actorId: farmerId, actorUsername: 'demo-cafe', actorRole: 'FARMER' });
    previousHash = mined.hash;
    return mined;
  });
  await Batch.findOneAndUpdate(
    { batchCode },
    { batchCode, productName: 'Cà phê Hạt Rang Mộc Arabica Cầu Đất', category: 'Cà phê & Đồ uống', owner: 'Hợp tác xã Nông nghiệp Cà phê Sạch Cầu Đất', standard: 'VietGAP & UTZ Certified', farmerId, packagerId, logisticsId },
    { upsert: true, new: true },
  );
  await Block.deleteMany({ batchCode });
  await Block.insertMany(blocks);
  console.log(`Demo cafe seeded: ${batchCode}, ${blocks.length} blocks, chain valid:`, blockchainService.verifyChain(blocks).isValid);
  await mongoose.disconnect();
}

seedDemoCafe().catch(async (error) => { console.error(error); await mongoose.disconnect(); process.exit(1); });
