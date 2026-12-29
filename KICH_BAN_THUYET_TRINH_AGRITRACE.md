# Kịch bản thuyết trình đề tài AgriTrace

> **Đề tài:** Xây dựng hệ thống truy xuất nguồn gốc nông sản ứng dụng Blockchain  
> **Thời lượng gợi ý:** 10-15 phút  
> **Cách sử dụng:** Phần nội dung trình bày là lời nói chính. Phần "Show code" là vị trí mở trong VS Code khi cần chứng minh kỹ thuật.

## 1. Mở đầu: Lý do chọn đề tài

Trong chuỗi cung ứng nông sản, dữ liệu đi qua nhiều bên: nông dân, đơn vị đóng gói, đơn vị vận chuyển và điểm bán. Người tiêu dùng có thể xem thông tin sản phẩm nhưng khó biết dữ liệu đó có bị sửa sau khi nhập hay không, ai đã ghi dữ liệu và sản phẩm hiện đang ở giai đoạn nào.

Nhóm chọn đề tài vì:

1. Truy xuất nguồn gốc là bài toán thực tế.
2. Blockchain phù hợp để tạo nhật ký có thể kiểm chứng.
3. Đề tài minh họa được block, hash, `previousHash`, Proof of Work, Merkle Proof, chữ ký số, ví Blockchain, phân quyền và Smart Contract.

QR chỉ là phương tiện mở đúng mã lô. Giá trị chính của hệ thống là kiểm tra tính toàn vẹn và nguồn gốc của dữ liệu.

## 2. Tổng quan hệ thống

AgriTrace cho phép người dùng nhập mã lô hoặc quét QR để xem hành trình sản phẩm qua bốn giai đoạn:

1. **Gieo trồng:** giống cây, vùng trồng, trang trại, chứng nhận.
2. **Thu hoạch:** ngày thu hoạch, sản lượng, kiểm nghiệm.
3. **Đóng gói:** cơ sở đóng gói, quy cách, hạn sử dụng, nhiệt độ kho.
4. **Phân phối:** đơn vị vận chuyển, biển số xe, nhiệt độ vận chuyển, điểm bán.

Kiến trúc gồm:

```text
Người dùng
    ↓
Frontend React/Vite
    ↓
Backend Express API
    ├── MongoDB: dữ liệu nghiệp vụ và block nội bộ
    └── Blockchain Anchor Service
            ↓ ethers.js
        Hardhat Local Node
            ↓
        ProductTrace.sol
```

**Điểm cần giải thích chính:** MongoDB và Blockchain không phải cùng một nơi lưu dữ liệu.

- MongoDB lưu thông tin chi tiết để hệ thống truy vấn nhanh.
- Chuỗi block nội bộ lưu hash, `previousHash`, nonce, Merkle Root và chữ ký.
- Smart Contract trên Hardhat lưu bằng chứng on-chain như `dataHash`, stage, actor, ví và thời gian.

## 3. Luồng người dùng tra cứu

1. Người dùng mở trang **Truy xuất**.
2. Nhập mã lô, ví dụ `TEST-001`, hoặc quét QR.
3. Frontend gọi `GET /api/public/trace/:batchCode`.
4. Backend lấy batch và các block từ MongoDB.
5. Backend tính lại hash, kiểm tra chữ ký, `previousHash`, Merkle Proof và dữ liệu on-chain.
6. Frontend hiển thị:
   - Hành trình bốn giai đoạn.
   - Người ghi, role và ví Blockchain.
   - Transaction hash, block number và Smart Contract.
   - Chặng hiện tại.
   - Bên đang giữ lô.
   - Trạng thái bàn giao.

**Show code**

- `src/frontend/src/pages/TraceReportPage.tsx`: màn hình truy xuất thực tế theo route `/trace`.
- `src/frontend/src/api.ts`: các hàm gọi API của frontend.
- `src/backend/src/routes/public.routes.ts`.
- `src/backend/src/controllers/batch.controller.ts`, hàm `traceBatch`.

**Câu giải thích nên dùng:**

> Frontend chỉ hiển thị kết quả. Backend mới là nơi lấy dữ liệu, tính lại hash và đối chiếu với Smart Contract để đưa ra kết quả xác minh.

## 4. Đăng nhập và phân quyền

Người dùng đăng nhập bằng username và password. Backend kiểm tra password bằng bcrypt, tạo JWT gồm `id`, `username`, `role` và `walletAddress`.

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `Admin@123` | Quản trị viên |
| `farmer` | `Farmer@123` | Nông hộ |
| `packager` | `Packager@123` | Đơn vị đóng gói |
| `logistics` | `Logistics@123` | Đơn vị vận chuyển |

Quyền được kiểm tra ở cả hai lớp:

- Frontend ẩn hoặc hiện chức năng theo role.
- Backend dùng middleware `authenticate()` và `authorize()` để chặn request trái quyền.
- Smart Contract tiếp tục kiểm tra `msg.sender` và role của ví.

**Show code**

- `src/backend/src/controllers/auth.controller.ts`
- `src/backend/src/middleware/auth.middleware.ts`
- `src/backend/src/routes/batch.routes.ts`
- `src/backend/src/scripts/seed.ts`

## 5. Luồng tạo lô và thêm giai đoạn

### 5.1. Tạo lô

1. Farmer đăng nhập.
2. Farmer nhập mã lô, tên sản phẩm và dữ liệu gieo trồng.
3. Backend kiểm tra dữ liệu bắt buộc và mã lô trùng.
4. Blockchain Service tạo block đầu tiên với stage `GIEO_TRONG`.
5. Block được lưu vào MongoDB.
6. Nếu Smart Contract được cấu hình, backend gọi `createBatch(...)`.
7. Kết quả neo on-chain được lưu gồm transaction hash, block number, contract address, wallet address và trạng thái `CONFIRMED`, `FAILED` hoặc `DISABLED`.

### 5.2. Thêm giai đoạn

| Giai đoạn | Role chính |
|---|---|
| Gieo trồng và tạo lô | `FARMER` |
| Thu hoạch | `FARMER` |
| Đóng gói | `PACKAGER` |
| Phân phối | `LOGISTICS` |
| Thu hồi | `ADMIN` |

Khi thêm giai đoạn:

1. Backend kiểm tra người dùng có đúng role không.
2. Backend kiểm tra đúng thứ tự giai đoạn.
3. Blockchain Service lấy hash của block trước làm `previousHash`.
4. Hệ thống tính nonce bằng Proof of Work, tạo hash và chữ ký block.
5. Block được lưu vào MongoDB.
6. Backend gọi `addStage(...)` bằng ví tương ứng.
7. Frontend hiển thị actor, role, wallet, hash và trạng thái on-chain.

**Lưu ý:** Admin có thể được Smart Contract cho phép ghi giai đoạn trong trường hợp quản trị khẩn cấp, nhưng luồng nghiệp vụ bình thường vẫn do Farmer, Packager và Logistics thực hiện.

## 6. Luồng bàn giao sản phẩm

Đây là chức năng giúp hệ thống thể hiện rõ bên nào đang giữ lô hàng.

### 6.1. Farmer bàn giao cho Packager

1. Farmer hoàn thành giai đoạn thu hoạch.
2. Farmer chọn người nhận và gửi đề nghị bàn giao.
3. Smart Contract kiểm tra:
   - Farmer có đang là người giữ lô không.
   - Giai đoạn thu hoạch đã hoàn thành chưa.
   - Người nhận có role `PACKAGER` không.
4. Contract lưu người nhận ở trạng thái `pendingHolder`.
5. Packager đăng nhập và bấm **Xác nhận nhận bàn giao**.
6. Smart Contract cập nhật `currentHolder` sang Packager.

### 6.2. Packager bàn giao cho Logistics

Luồng tương tự, nhưng chỉ được thực hiện sau khi hoàn thành đóng gói và người nhận phải có role `LOGISTICS`.

Sau khi xác nhận, người dùng công khai có thể xem:

- Chặng hiện tại.
- Bên đang giữ lô.
- Đang chờ ai xác nhận hoặc đã xác nhận.

**Show code**

- `src/frontend/src/pages/DashboardVisualPage.tsx`
- `src/frontend/src/api.ts`
- `src/backend/src/controllers/batch.controller.ts`
- `src/backend/src/services/blockchain-anchor.service.ts`
- `src/contracts/contracts/ProductTrace.sol`, hàm `proposeHandover()` và `acceptHandover()`

## 7. Blockchain trong dự án

### 7.1. Block là gì?

Trong dự án, một block là bản ghi của một giai đoạn trong một lô hàng. Block gồm:

- `index`
- `timestamp`
- `batchCode`
- `stage`
- `data`
- `previousHash`
- `nonce`
- `hash`
- `actorUsername`, `actorRole`
- `merkleRoot`
- `signature`, `signerPublicKey`

Block sau lưu `previousHash` trỏ tới hash của block trước. Nếu dữ liệu block cũ bị sửa, hash tính lại sẽ khác và liên kết chuỗi bị phát hiện sai.

### 7.2. Hash và Proof of Work

Hash là dấu vân tay của dữ liệu, không phải dữ liệu gốc. Dự án dùng SHA-256 cho chuỗi block nội bộ. Proof of Work thử nonce từ 0 cho đến khi hash đạt số lượng ký tự `0` yêu cầu. Độ khó mặc định hiện tại là 3.

> Nonce không đại diện cho một thông tin nghiệp vụ. Nó là kết quả của quá trình tìm kiếm tính toán khi tạo block.

### 7.3. Merkle Root

Dự án có triển khai Merkle Root và Merkle Proof để minh họa cách chứng minh dữ liệu thuộc về một gốc Merkle. Ở phiên bản hiện tại, mỗi block đang tạo cây từ một dữ liệu chính nên proof còn đơn giản, không nên trình bày như một mạng Ethereum đầy đủ giao dịch.

### 7.4. Chữ ký số

Block nội bộ được ký bằng RSA thông qua `crypto.service.ts`. Chữ ký này dùng để kiểm tra block có bị thay đổi sau khi tạo hay không.

Chữ ký RSA khác với chữ ký giao dịch Ethereum:

- RSA: bảo vệ block nội bộ.
- Private key Ethereum: ký giao dịch gọi Smart Contract.

## 8. Smart Contract và Hardhat

`ProductTrace.sol` là tập hợp các luật được triển khai trên mạng EVM local do Hardhat cung cấp.

Contract lưu:

- Mã lô và tên sản phẩm.
- Hash dữ liệu từng giai đoạn.
- Stage.
- Actor và địa chỉ ví.
- Thời gian ghi.
- Người đang giữ lô.
- Người đang chờ nhận bàn giao.
- Trạng thái thu hồi.

Contract không lưu toàn bộ mô tả dài của sản phẩm. Dữ liệu chi tiết vẫn nằm trong MongoDB; contract lưu bằng chứng hash và các thông tin xác thực chính.

Các luật chính:

- Chỉ participant active mới được ghi.
- Farmer tạo lô.
- Farmer ghi thu hoạch.
- Packager ghi đóng gói.
- Logistics ghi phân phối.
- Chỉ Admin được thu hồi.
- Không được ghi sai thứ tự giai đoạn.
- Không được ghi tiếp sau khi lô bị thu hồi.
- Chỉ đúng bên nhận mới được xác nhận bàn giao.

### 8.1. Ví theo role

```text
ADMIN     -> Hardhat Account #0
FARMER    -> Hardhat Account #1
PACKAGER  -> Hardhat Account #2
LOGISTICS -> Hardhat Account #3
```

Trong bản demo, backend giữ private key local trong biến môi trường và chọn ví theo role. Đây chưa phải mô hình người dùng tự giữ ví như MetaMask, nhưng mỗi role vẫn dùng một địa chỉ ví riêng và Smart Contract kiểm tra `msg.sender`.

### 8.2. Backend gọi contract

`blockchain-anchor.service.ts` thực hiện:

1. Nhận role từ request đã xác thực.
2. Lấy private key của role từ biến môi trường.
3. Tạo `Wallet` kết nối với Hardhat provider.
4. Kết nối wallet với contract bằng `contract.connect(wallet)`.
5. Gọi `createBatch`, `addStage`, `proposeHandover`, `acceptHandover` hoặc `recallBatch`.
6. Chờ transaction được xác nhận.
7. Trả về transaction hash, block number, contract address, wallet address và status.

**Câu trả lời nên dùng khi bị hỏi:**

> Trong bản demo, backend quản lý các private key local để thuận tiện trình diễn. Trong hệ thống thực tế có thể chuyển sang MetaMask hoặc cơ chế ký giao dịch do từng tổ chức tự quản lý.

## 9. Demo dữ liệu bị sửa

1. Mở Explorer và chọn một lô hợp lệ.
2. Dùng chức năng demo sửa dữ liệu block nhưng giữ hash cũ.
3. Backend đọc dữ liệu mới và tính lại hash.
4. Hash mới khác hash đã lưu.
5. Giao diện hiển thị cảnh báo sai lệch và chỉ ra block lỗi.
6. Khôi phục dữ liệu gốc, sau đó kiểm tra lại chuỗi.

**Cách nói chính xác:**

> Blockchain giúp phát hiện dữ liệu bị thay đổi sau khi ghi nhận trong mô hình này. Không nên nói dữ liệu tuyệt đối không thể bị sửa, vì người có quyền quản trị database vẫn có thể tác động vào dữ liệu. Điểm quan trọng là thay đổi đó bị phát hiện khi kiểm chứng.

## 10. Trình tự demo đề xuất

1. Mở `http://localhost:5173/trace`.
2. Nhập mã lô demo và cho xem hành trình.
3. Chỉ vào actor, role, wallet, hash, transaction hash và Smart Contract.
4. Đăng nhập `farmer / Farmer@123`.
5. Tạo một lô mới.
6. Farmer thêm chặng thu hoạch.
7. Farmer đề nghị bàn giao cho Packager.
8. Đăng nhập `packager / Packager@123` và xác nhận bàn giao.
9. Packager thêm chặng đóng gói.
10. Packager đề nghị bàn giao cho Logistics.
11. Đăng nhập `logistics / Logistics@123` và xác nhận bàn giao.
12. Logistics thêm chặng phân phối.
13. Mở trang truy xuất công khai để cho thấy chặng hiện tại và bên đang giữ lô.
14. Mở Explorer, Blockchain Health hoặc Transaction Verification để cho thấy bằng chứng.
15. Chuyển sang Admin để trình diễn thu hồi hoặc demo dữ liệu bị sửa.

## 11. Các file nên mở khi thuyết trình

| Mục đích | File |
|---|---|
| Giao diện truy xuất thực tế | `src/frontend/src/pages/TraceReportPage.tsx` |
| Dashboard và bàn giao | `src/frontend/src/pages/DashboardVisualPage.tsx` |
| Đăng nhập | `src/backend/src/controllers/auth.controller.ts` |
| Phân quyền API | `src/backend/src/middleware/auth.middleware.ts` và `src/backend/src/routes/batch.routes.ts` |
| Tạo block, hash, PoW | `src/backend/src/services/blockchain.service.ts` |
| Merkle Root | `src/backend/src/services/merkle.service.ts` |
| Chữ ký RSA | `src/backend/src/services/crypto.service.ts` |
| Dữ liệu block | `src/backend/src/models/block.model.ts` |
| Neo dữ liệu lên contract | `src/backend/src/services/blockchain-anchor.service.ts` |
| Luật Smart Contract | `src/contracts/contracts/ProductTrace.sol` |
| Deploy và đăng ký ví | `src/contracts/scripts/deploy.ts` |
| Test Smart Contract | `src/contracts/test/ProductTrace.ts` |
| Tạo tài khoản và dữ liệu demo | `src/backend/src/scripts/seed.ts` |

## 12. Một số câu hỏi thường gặp

**Blockchain trong dự án có phải Ethereum public không?**  
Chưa phải. Nhóm dùng Hardhat Local để mô phỏng mạng EVM và triển khai Smart Contract Solidity. Vì vậy không mất gas thật và không cần testnet.

**MongoDB và Blockchain khác nhau thế nào?**  
MongoDB lưu dữ liệu nghiệp vụ chi tiết. Blockchain lưu hash và bằng chứng xác thực. Khi MongoDB bị thay đổi, backend tính lại hash và đối chiếu để phát hiện sai lệch.

**Mỗi bên tham gia có phải là một block không?**  
Không. Farmer, Packager và Logistics là các participant có role và ví riêng. Mỗi lần một bên ghi nhận một giai đoạn, hệ thống tạo một block hoặc một bản ghi stage.

**QR có phải là Blockchain không?**  
Không. QR chỉ chứa đường dẫn hoặc mã lô. Blockchain nằm ở lớp backend, chuỗi block nội bộ và Smart Contract.

**Smart Contract có lưu toàn bộ dữ liệu sản phẩm không?**  
Không. Contract lưu hash và thông tin xác thực chính. Dữ liệu chi tiết nằm trong MongoDB để giảm chi phí và phù hợp với bản demo.

**Dự án có phải là Blockchain phân tán nhiều node không?**  
Chưa. Đây là prototype chạy trên một Hardhat Local Node. Khi triển khai thật có thể chuyển sang testnet hoặc mạng permissioned nhiều node.

## 13. Giới hạn của prototype

- Hardhat chỉ là Blockchain local, chưa phải mạng public.
- Chưa có nhiều node độc lập và cơ chế đồng thuận giữa nhiều tổ chức.
- Backend vẫn quản lý private key trong môi trường demo.
- MongoDB vẫn lưu dữ liệu nghiệp vụ chi tiết ngoài Blockchain.
- Merkle Proof hiện ở mức minh họa với một dữ liệu chính trong mỗi block.
- QR chỉ giúp truy cập nhanh, không tự tạo ra tính xác thực.

## 14. Lệnh chuẩn bị trước khi thuyết trình

```powershell
# Chạy test Smart Contract
cd D:\blockchain\blocktrain\src\contracts
npm test

# Chạy test backend
cd D:\blockchain\blocktrain\src\backend
npm test

# Build frontend
cd D:\blockchain\blocktrain\src\frontend
npm run build
```

Trước khi demo, kiểm tra frontend, backend, MongoDB và Hardhat Local Node đang chạy. Nếu contract được cấu hình đúng, các block sẽ có trạng thái `CONFIRMED`. Nếu thiếu contract address hoặc private key, block nội bộ vẫn có thể được tạo nhưng trạng thái on-chain sẽ là `DISABLED` hoặc `FAILED`.

## 15. Kết luận

AgriTrace kết hợp giao diện truy xuất, quản lý chuỗi cung ứng, phân quyền theo vai trò, ví Blockchain và cơ chế kiểm chứng dữ liệu.

Điểm cốt lõi của đề tài là:

```text
Dữ liệu chi tiết
    + Hash và liên kết block
    + Actor và role
    + Ví ký giao dịch
    + Smart Contract kiểm tra luật
    = Bằng chứng truy xuất có thể kiểm chứng
```

Phiên bản hiện tại là prototype chạy trên Hardhat Local. Hướng phát triển tiếp theo là chuyển contract lên testnet, cho từng tổ chức tự quản lý ví, triển khai nhiều node và sử dụng hệ thống lưu trữ ngoài Blockchain cho dữ liệu lớn.
