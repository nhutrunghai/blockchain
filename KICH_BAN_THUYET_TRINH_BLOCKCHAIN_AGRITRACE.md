# Kịch bản thuyết trình phần Blockchain của AgriTrace

> **Mục tiêu:** Giải thích hệ thống triển khai Blockchain như thế nào, người dùng xác thực sản phẩm ra sao, role ghi dữ liệu thế nào và Admin thu hồi lô hàng ra sao.

## 1. Mở đầu phần Blockchain

Trong AgriTrace, Blockchain được dùng để tạo một lớp bằng chứng độc lập cho dữ liệu truy xuất nguồn gốc.

MongoDB vẫn lưu dữ liệu chi tiết để hệ thống hoạt động nhanh. Blockchain không lưu toàn bộ mô tả dài của sản phẩm mà lưu các thông tin quan trọng để kiểm chứng:

- Hash dữ liệu từng giai đoạn.
- Giai đoạn sản phẩm.
- Actor ghi dữ liệu.
- Địa chỉ ví của actor.
- Thời gian ghi.
- Trạng thái bàn giao.
- Trạng thái thu hồi.

Có thể tóm tắt:

```text
MongoDB lưu dữ liệu chi tiết
Blockchain lưu bằng chứng hash và luật xác thực
```

## 2. Blockchain được triển khai trong dự án như thế nào?

AgriTrace sử dụng Smart Contract Solidity `ProductTrace.sol`, chạy trên mạng EVM local do Hardhat cung cấp.

```text
Backend
    ↓ ethers.js
Hardhat JSON-RPC
    ↓
EVM thực thi Smart Contract
    ↓
ProductTrace.sol
```

Các thành phần chính:

- **Solidity:** ngôn ngữ viết Smart Contract.
- **ProductTrace.sol:** nơi định nghĩa luật nghiệp vụ.
- **Hardhat Node:** Blockchain local dùng để chạy thử.
- **ethers.js:** thư viện giúp Backend kết nối và gửi transaction.
- **Wallet:** dùng private key để ký transaction.
- **MongoDB:** lưu dữ liệu nghiệp vụ và bằng chứng transaction.

Hardhat Node hiện chạy local tại:

```text
http://localhost:8545
```

Đây là Blockchain local một node, chưa phải Ethereum public và chưa phải mạng Blockchain phân tán nhiều tổ chức.

## 3. Ví và participant

Mỗi role trong bản demo được gán một ví Blockchain:

```text
ADMIN     → Hardhat Account #0
FARMER    → Hardhat Account #1
PACKAGER  → Hardhat Account #2
LOGISTICS → Hardhat Account #3
```

Quy trình tạo địa chỉ ví:

```text
Private key
    ↓
Public key
    ↓
Wallet address
```

MongoDB lưu `walletAddress` để hiển thị và đối chiếu. Private key chỉ nằm trong biến môi trường của Backend, không lưu trong MongoDB và không gửi lên Smart Contract.

Khi deploy contract, địa chỉ các ví được đăng ký thành participant:

```text
wallet address → username → role → active
```

Smart Contract sử dụng mapping participant để biết một địa chỉ ví thuộc role nào.

## 4. Transaction được tạo và ký như thế nào?

Transaction là một gói lệnh có cấu trúc gửi đến Smart Contract, không chỉ là một đoạn text.

Ví dụ Backend muốn ghi chặng thu hoạch:

```solidity
addStage(
    "TEST-001",
    "THU_HOACH",
    dataHash,
    "farmer"
)
```

Ethers.js tạo transaction gồm:

```text
to: địa chỉ ProductTrace.sol
data: lời gọi addStage đã ABI encode
nonce: số thứ tự giao dịch của ví
chainId: mã mạng Hardhat
gasLimit: giới hạn gas
```

Sau đó private key của Farmer ký transaction bằng ECDSA. Transaction đã ký có thêm chữ ký `r`, `s`, `v`.

```text
Transaction chưa ký
    ↓ private key ký
Transaction đã ký
    ↓ gửi đến Hardhat
Hardhat xác minh chữ ký
    ↓
msg.sender = địa chỉ ví người ký
```

Private key không được gửi lên Smart Contract.

## 5. Quy trình role thêm dữ liệu

Ví dụ Farmer muốn thêm chặng `THU_HOACH`.

### Bước 1: Role yêu cầu ghi dữ liệu

Frontend gửi lên Backend:

```text
JWT
batchCode
stage
data
```

Private key không được gửi từ Frontend.

### Bước 2: Backend kiểm tra quyền

Backend kiểm tra:

1. JWT có hợp lệ không.
2. Role có được gọi API không.
3. Người dùng có được phân công cho lô đó không.
4. Lô có tồn tại không.
5. Lô đã bị thu hồi chưa.
6. Dữ liệu có hợp lệ không.
7. Stage có đúng thứ tự không.
8. Role có phù hợp với stage không.

Luật thông thường:

```text
FARMER    → THU_HOACH
PACKAGER  → DONG_GOI
LOGISTICS → PHAN_PHOI
```

### Bước 3: Tạo block nội bộ

Backend tạo block trong MongoDB gồm:

```text
index
timestamp
batchCode
stage
data
previousHash
nonce
hash SHA-256
actor
role
signature RSA
```

`previousHash` được lấy từ hash của block trước. Nonce được tìm bằng Proof of Work để tạo hash phù hợp với độ khó.

Block nội bộ được ký bằng RSA. Chữ ký RSA này dùng để bảo vệ chuỗi block MongoDB, không phải chữ ký ví Ethereum.

### Bước 4: Tạo hash dữ liệu để neo on-chain

Backend lấy dữ liệu chi tiết và tính:

```text
dataHash = Keccak-256(data)
```

Smart Contract chỉ lưu `dataHash`, không lưu toàn bộ dữ liệu mô tả dài.

### Bước 5: Ký và gửi transaction

Backend chọn private key theo role:

```text
FARMER_PRIVATE_KEY
PACKAGER_PRIVATE_KEY
LOGISTICS_PRIVATE_KEY
```

Sau đó gọi:

```solidity
addStage(batchCode, stage, dataHash, actor)
```

Ethers.js dùng private key để ký transaction. Hardhat kiểm tra chữ ký, khôi phục địa chỉ ví và gán địa chỉ đó cho:

```solidity
msg.sender
```

### Bước 6: Smart Contract kiểm tra lần cuối

Smart Contract tiếp tục kiểm tra độc lập:

- Ví có được đăng ký không.
- Participant có đang active không.
- Ví có đúng role không.
- Lô có tồn tại không.
- Lô có bị thu hồi không.
- Stage có đúng thứ tự không.
- Actor có hợp lệ không.

Nếu hợp lệ, contract ghi:

```text
stage
dataHash
actor
actorAddress = msg.sender
timestamp
```

Nếu không hợp lệ, transaction bị revert và không ghi dữ liệu on-chain.

### Bước 7: Lưu bằng chứng giao dịch

Backend nhận kết quả và lưu vào block MongoDB:

```text
onChainTxHash
onChainBlockNumber
onChainDataHash
walletAddress
onChainStatus
```

Trạng thái thường là:

```text
CONFIRMED: transaction đã được xác nhận
FAILED: transaction thất bại
DISABLED: Smart Contract chưa được cấu hình
```

## 6. Quy trình bàn giao Blockchain

Bàn giao giúp xác định bên nào đang giữ lô hàng.

### Farmer bàn giao cho Packager

1. Farmer hoàn thành chặng thu hoạch.
2. Farmer gọi `proposeHandover()`.
3. Contract kiểm tra Farmer có đang là người giữ lô không.
4. Contract kiểm tra đã hoàn thành thu hoạch chưa.
5. Contract kiểm tra người nhận có role `PACKAGER` không.
6. Contract lưu người nhận vào `pendingHolder`.
7. Packager gọi `acceptHandover()`.
8. Contract kiểm tra đúng địa chỉ người nhận.
9. Contract cập nhật `currentHolder` sang Packager.

### Packager bàn giao cho Logistics

Luồng tương tự, nhưng phải hoàn thành đóng gói và người nhận phải có role `LOGISTICS`.

Trạng thái được lưu trên contract:

```text
currentHolder: bên đang giữ lô
pendingHolder: bên đang chờ xác nhận
```

## 7. Quy trình người dùng xác thực sản phẩm

Người dùng không cần đăng nhập và không cần ví Blockchain.

### Bước 1: Người dùng quét QR

QR chứa đường dẫn hoặc mã lô, ví dụ:

```text
/trace/TEST-001
```

QR không phải Blockchain. QR chỉ giúp mở đúng trang tra cứu.

### Bước 2: Backend lấy dữ liệu nội bộ

Backend lấy batch và các block của mã lô từ MongoDB.

### Bước 3: Kiểm tra chuỗi block nội bộ

Backend:

1. Tính lại hash SHA-256 từ dữ liệu hiện tại.
2. So sánh với hash đã lưu trong block.
3. Kiểm tra `previousHash` của từng block.
4. Kiểm tra chữ ký RSA.

Mục đích là phát hiện MongoDB bị sửa, block bị xóa, block bị chèn sai hoặc chuỗi bị đứt.

### Bước 4: Kiểm tra dữ liệu on-chain

Backend tính lại:

```text
Keccak-256(data MongoDB)
```

Sau đó gọi hàm đọc của Smart Contract:

```solidity
verifyStageHash(batchCode, index, expectedHash)
```

Contract so sánh hash hiện tại với `dataHash` đã lưu on-chain.

### Bước 5: Hiển thị kết quả

Frontend hiển thị:

- Hành trình sản phẩm.
- Actor và role.
- Wallet address.
- Transaction hash.
- Block number.
- Smart Contract address.
- Trạng thái xác minh.
- Chặng hiện tại.
- Bên đang giữ lô.
- Trạng thái bàn giao.

Nếu hash không khớp, hệ thống hiển thị cảnh báo dữ liệu có sai lệch.

## 8. Admin thu hồi lô hàng

Thu hồi dùng khi sản phẩm có vấn đề như:

- Không đạt kiểm nghiệm.
- Phát hiện thông tin sai.
- Có nguy cơ ảnh hưởng người tiêu dùng.
- Cần dừng lưu thông lô hàng.

### Quy trình thu hồi

1. Admin đăng nhập.
2. Admin chọn lô hàng.
3. Admin nhập lý do thu hồi.
4. Backend kiểm tra JWT và role `ADMIN`.
5. Backend gọi:

```solidity
recallBatch(batchCode, actor, reason)
```

6. Backend dùng private key Admin để ký transaction.
7. Hardhat xác minh chữ ký và gán `msg.sender`.
8. Smart Contract kiểm tra Admin có active và đúng role không.
9. Contract đặt:

```text
recalled = true
```

10. Contract xóa trạng thái bàn giao đang chờ.
11. Backend lưu transaction hash, block number, ví Admin và lý do.

### Sau khi thu hồi

Smart Contract không cho phép:

- Thêm stage mới.
- Bàn giao tiếp.
- Tiếp tục cập nhật lô như bình thường.

Website công khai hiển thị cảnh báo:

```text
Lô hàng đã bị thu hồi
Không còn được xác nhận để tiếp tục lưu thông
```

Điểm quan trọng: thu hồi không xóa lịch sử cũ. Nó thêm một sự kiện thu hồi để mọi người biết lô đã bị dừng và ai thực hiện thao tác đó.

## 9. Các loại hash và chữ ký

| Thành phần | Mục đích |
|---|---|
| Hash block SHA-256 | Kiểm tra toàn bộ block nội bộ |
| `previousHash` | Liên kết các block |
| RSA signature | Bảo vệ block MongoDB |
| `dataHash` Keccak-256 | Bằng chứng dữ liệu lưu trên Smart Contract |
| Transaction signature ECDSA | Xác thực người gửi transaction |
| Transaction hash | Mã định danh transaction |
| Wallet address | Địa chỉ nhận diện người ký |

Không được nhầm:

```text
Wallet address không phải chữ ký.
Private key dùng để ký.
Wallet address được suy ra từ private key.
Transaction hash là mã định danh của transaction.
```

## 10. Câu trả lời tổng quát khi thầy hỏi

> Trong AgriTrace, Backend tạo block nội bộ để lưu lịch sử và kiểm tra tính toàn vẹn bằng SHA-256, `previousHash`, Proof of Work và chữ ký RSA. Sau đó Backend tính Keccak-256 của dữ liệu và gửi hash đó lên Smart Contract. Transaction được ký bằng private key của role tương ứng. Hardhat kiểm tra chữ ký, suy ra địa chỉ ví và gán địa chỉ đó cho `msg.sender`. Smart Contract kiểm tra role, thứ tự giai đoạn, trạng thái lô và ghi bằng chứng on-chain. Khi người dùng quét QR, Backend lấy dữ liệu từ MongoDB, kiểm tra chuỗi nội bộ và đối chiếu hash với Smart Contract để phát hiện sai lệch.

## 11. Giới hạn cần chủ động nói

- Hardhat là Blockchain local một node.
- Dự án chưa phải Ethereum public.
- Backend đang giữ private key trong môi trường demo.
- Người dùng cuối chưa tự ký bằng MetaMask.
- MongoDB vẫn lưu dữ liệu chi tiết ngoài Blockchain.
- Blockchain chứng minh dữ liệu chưa bị thay đổi sau khi ghi, không tự chứng minh dữ liệu ngoài đời ban đầu là đúng.

## 12. Các file nên mở khi thuyết trình

```text
src/contracts/contracts/ProductTrace.sol
src/contracts/scripts/deploy.ts
src/backend/src/services/blockchain-anchor.service.ts
src/backend/src/services/blockchain.service.ts
src/backend/src/services/crypto.service.ts
src/backend/src/controllers/batch.controller.ts
src/frontend/src/pages/DashboardVisualPage.tsx
src/frontend/src/pages/TraceReportPage.tsx
```

File quan trọng nhất:

```text
ProductTrace.sol
```

Vì đây là nơi thể hiện rõ nhất các luật Blockchain: participant, role, `msg.sender`, thêm stage, bàn giao và thu hồi.
