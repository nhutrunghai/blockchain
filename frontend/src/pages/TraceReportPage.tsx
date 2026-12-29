import { FormEvent, useEffect, useState } from 'react';
import { Camera, CheckCircle2, Database, Hash, Leaf, Link2, PackageCheck, Search, Server, ShieldAlert, ShieldCheck, Truck, WalletCards, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api';
import QrScanner from '../components/QrScanner';
import QrImageUpload from '../components/QrImageUpload';
import StageTimeline from '../components/StageTimeline';
import { PublicBatch, Stage, TraceResponse } from '../types';

const stages: Array<{ key: Stage; title: string; en: string; image: string; details: string[]; icon: typeof Leaf }> = [
  {
    key: 'GIEO_TRONG',
    title: 'GIEO TRỒNG',
    en: 'Seeding & Cultivation',
    image: '/trace-assets/item-1.webp',
    icon: Leaf,
    details: ['Giống: Bưởi da xanh', 'Mã vùng: VN-01', 'Trang trại: HTX Nông nghiệp Khánh Hòa', 'Ngày xuống giống: 12/09/2025', 'Chứng nhận: VietGAP 6S 2025-VG-04'],
  },
  {
    key: 'THU_HOACH',
    title: 'THU HOẠCH',
    en: 'Harvesting',
    image: '/trace-assets/item-2.webp',
    icon: PackageCheck,
    details: ['Ngày thu hoạch: 20/02/2026', 'Sản lượng: 2.500 kg', 'Kiểm nghiệm thuốc BVTV: Đạt chuẩn (0% dư lượng)', 'Đơn vị thu hoạch: HTX Khánh Hòa'],
  },
  {
    key: 'DONG_GOI',
    title: 'ĐÓNG GÓI',
    en: 'Packaging & Cold Storage',
    image: '/trace-assets/item-3.webp',
    icon: Database,
    details: ['Cơ sở: Nhà máy Agripack Bến Tre', 'Quy cách: Thùng 12kg 20em', 'Ngày đóng gói: 21/02/2026', 'HSD: 25/03/2026', 'Nhiệt độ kho: 14°C'],
  },
  {
    key: 'PHAN_PHOI',
    title: 'PHÂN PHỐI',
    en: 'Distribution & Retail',
    image: '/trace-assets/item-4.webp',
    icon: Truck,
    details: ['Đơn vị vận chuyển: AgriLogistics', 'Biển số xe: 63C-128.45', 'Nhiệt độ vận chuyển: 12°C', 'Điểm bán: Siêu thị WinMart Hà Nội'],
  },
];

const recentCodes = ['TEST-001', 'AGRI-BDX-2026', 'RAU-VIETGAP-04', 'CAM-VINH-92'];

const stageLabels: Record<Stage, string> = {
  GIEO_TRONG: 'Gieo trồng',
  THU_HOACH: 'Thu hoạch',
  DONG_GOI: 'Đóng gói',
  PHAN_PHOI: 'Phân phối',
};

export default function TraceReportPage() {
  const { batchCode } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(batchCode || '');
  const [result, setResult] = useState<TraceResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [scan, setScan] = useState(false);

  useEffect(() => {
    if (!batchCode) {
      setCode('');
      setResult(null);
      setError('');
      return;
    }

    let active = true;
    setCode(batchCode);
    setLoading(true);
    setError('');
    api.trace(batchCode)
      .then((data) => { if (active) setResult(data); })
      .catch((reason) => { if (active) { setResult(null); setError((reason as Error).message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [batchCode]);

  function search(value = code) {
    const next = value.trim();
    if (!next) {
      setError('Vui lòng nhập mã lô sản phẩm.');
      return;
    }
    if (next === batchCode) {
      setLoading(true);
      api.trace(next)
        .then((data) => { setResult(data); setError(''); })
        .catch((reason) => setError((reason as Error).message))
        .finally(() => setLoading(false));
    } else {
      navigate(`/trace/${encodeURIComponent(next)}`);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    search();
  };
  return <div className="trace-rebuild">
    <section className="trace-rebuild-banner" style={{ backgroundImage: "url('/trace-assets/banner.webp')" }}>
      <div className="trace-rebuild-banner-copy">
        <span><Leaf size={14} aria-hidden="true" /> CÔNG NGHỆ BLOCKCHAIN MINH BẠCH NÔNG SẢN VIỆT</span>
        <h1>Truy xuất hành trình nông sản<br />từ nông trại đến bàn ăn</h1>
        <p>Quét mã QR hoặc nhập mã lô sản phẩm để kiểm chứng dữ liệu gieo trồng, thu hoạch, đóng gói và vận chuyển được phân bổ trên Blockchain.</p>
      </div>
    </section>

    <section className="trace-rebuild-search">
      <form onSubmit={submit}>
        <label>
          <span className="sr-only">Mã lô sản phẩm</span>
          <Search size={17} aria-hidden="true" />
          <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Nhập mã lô sản phẩm..." />
        </label>
        <button type="submit" disabled={loading}><Search size={16} aria-hidden="true" /> {loading ? 'Đang tra cứu...' : 'Tra cứu'}</button>
        <button type="button" className="trace-rebuild-camera" onClick={() => setScan(true)}><Camera size={16} aria-hidden="true" /> Quét bằng camera</button>
        <QrImageUpload onScan={(value) => search(value.split('/').pop() || value)} />
      </form>
      <div className="trace-rebuild-recent"><span>Mã lô tra cứu gần đây:</span>{recentCodes.map((item) => <button key={item} type="button" onClick={() => { setCode(item); search(item); }}>{item}</button>)}</div>
    </section>

    {scan && <div className="trace-rebuild-scanner"><div><b>Quét mã QR</b><button type="button" onClick={() => setScan(false)} aria-label="Đóng quét QR"><X size={18} /></button></div><QrScanner onClose={() => setScan(false)} onScan={(value) => { setScan(false); search(value.split('/').pop() || value); }} /></div>}
    {error && <div role="alert" className="trace-rebuild-error">{error}</div>}
    {result?.batch.recalled && (
      <div role="alert" className="mx-auto mt-5 flex w-full max-w-7xl items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-red-800 shadow-sm">
        <ShieldAlert size={22} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
        <div>
          <strong className="block text-base font-bold">Lô hàng đã bị thu hồi</strong>
          <p className="mt-1 text-sm leading-6">
            Sản phẩm này không còn được xác nhận để tiếp tục lưu thông. Vui lòng không sử dụng thông tin Blockchain để coi đây là lô hàng hợp lệ.
          </p>
        </div>
      </div>
    )}

    {!batchCode && !result ? <EmptyTraceState onSearch={(value) => search(value)} /> : <>
      {result && <CurrentTraceStatus result={result} />}
      <main className="trace-rebuild-main">
      <section className="trace-rebuild-trace">
        <header>
          <div>
            <p>HÀNH TRÌNH 4 GIAI ĐOẠN ĐÃ ĐƯỢC XÁC THỰC</p>
            <h2>(LÔ HÀNG: {result?.batch.batchCode} - {result?.batch.productName})</h2>
          </div>
          <span className={result?.batch.recalled ? 'trace-rebuild-live !border-red-200 !bg-red-50 !text-red-700' : 'trace-rebuild-live'}><i /> {result?.batch.recalled ? 'Đã thu hồi' : 'Blockchain Ledger'}</span>
        </header>
        <div className="trace-rebuild-cards">
          {stages.map((stage, index) => <StageCard key={stage.key} stage={stage} index={index} result={result} />)}
        </div>
      </section>
      <VerificationSidebar result={result} />
      </main>
    </>}

    {result && <TraceResult result={result} />}
  </div>;
}

function CurrentTraceStatus({ result }: { result: TraceResponse }) {
  const latestBlock = result.blocks[result.blocks.length - 1];
  const handover = result.handover;
  const handoverStatus = handover?.pendingHolder
    ? `Đang chờ ${handover.pendingHolder} xác nhận`
    : handover?.currentHolder
      ? 'Đã xác nhận'
      : 'Chưa bàn giao';

  return <section className="trace-current-status" aria-label="Trạng thái hiện tại của lô hàng">
    <div>
      <span>Chặng hiện tại</span>
      <strong>{latestBlock ? stageLabels[latestBlock.stage] : 'Chưa có dữ liệu'}</strong>
    </div>
    <div>
      <span>Đang giữ lô</span>
      <strong>{handover?.currentHolder || latestBlock?.actorUsername || 'Chưa xác định'}</strong>
    </div>
    <div>
      <span>Bàn giao</span>
      <strong className={handover?.pendingHolder ? 'is-pending' : 'is-confirmed'}>{handoverStatus}</strong>
    </div>
  </section>;
}

function StageCard({ stage, index, result }: { stage: typeof stages[number]; index: number; result: TraceResponse | null }) {
  const block = result?.blocks.find((item) => item.stage === stage.key);
  const mismatch = !!block && result?.verification.invalidBlockIndex === block.index;
  const details = block ? Object.entries(block.data).map(([key, value]) => `${key}: ${String(value)}`) : ['Chặng này chưa có dữ liệu.'];
  return <article className="trace-rebuild-card">
    <img src={stage.image} alt={`Hình ảnh giai đoạn ${stage.title.toLowerCase()}`} />
    <div className="trace-rebuild-card-content">
      <small>Giai đoạn {index + 1}: <em>{stage.en}</em></small>
      <h3>{stage.title}</h3>
      <div className="trace-rebuild-details">{details.map((detail) => <p key={detail}>{detail}</p>)}</div>
      {block && <BlockchainEvidence block={block} mismatch={mismatch} />}
    </div>
  </article>;
}

function shorten(value?: string, start = 10, end = 8) {
  return value ? `${value.slice(0, start)}...${value.slice(-end)}` : 'Chưa ghi nhận';
}

function EvidenceValue({ value }: { value?: string }) {
  return value
    ? <span title={value} className="trace-evidence-mono">{shorten(value)}</span>
    : <span className="trace-evidence-empty">Chưa ghi nhận</span>;
}

function BlockchainEvidence({ block, mismatch }: { block: TraceResponse['blocks'][number]; mismatch: boolean }) {
  const [isEvidenceOpen, setIsEvidenceOpen] = useState(false);
  const confirmed = block.onChainStatus === 'CONFIRMED';

  useEffect(() => {
    if (!isEvidenceOpen) return;

    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsEvidenceOpen(false);
    };

    document.addEventListener('keydown', closeWithEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', closeWithEscape);
      document.body.style.overflow = '';
    };
  }, [isEvidenceOpen]);

  return <div className="trace-blockchain-evidence">
    <div className="trace-evidence-header">
      <span className={mismatch ? 'trace-rebuild-badge trace-rebuild-badge-error' : 'trace-rebuild-badge'}>
        {mismatch ? <ShieldAlert size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}
        {mismatch ? 'Phát hiện sai lệch' : confirmed ? 'Đã xác nhận on-chain' : 'Chưa neo Smart Contract'}
      </span>
      <span className="trace-evidence-block">Block mạng: {block.onChainBlockNumber ?? '—'}</span>
    </div>
    <div className="trace-evidence-actor">
      <WalletCards size={15} aria-hidden="true" />
      <span>Người ghi: <b>{block.actorUsername || 'N/A'}</b> · {block.actorRole || 'N/A'}</span>
      <span className="trace-evidence-divider" aria-hidden="true" />
      <span>Ví ký: <EvidenceValue value={block.walletAddress} /></span>
    </div>
    <div className="trace-evidence-grid">
      <div><span>Data hash</span><EvidenceValue value={block.onChainDataHash || block.hash} /></div>
      <div><span>Transaction hash</span><EvidenceValue value={block.onChainTxHash} /></div>
    </div>
    <button type="button" className="trace-evidence-open" onClick={() => setIsEvidenceOpen(true)}>
      <Hash size={13} aria-hidden="true" /> Xem chi tiết bằng chứng
    </button>
    {isEvidenceOpen && <EvidenceModal block={block} onClose={() => setIsEvidenceOpen(false)} />}
  </div>;
}

function EvidenceModal({
  block,
  onClose,
}: {
  block: TraceResponse['blocks'][number];
  onClose: () => void;
}) {
  const signatureLabel = block.signatureValid === false
    ? 'Không hợp lệ'
    : block.signature
      ? 'Hợp lệ'
      : 'Chưa có';

  return <div
    className="trace-evidence-modal-backdrop"
    role="presentation"
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}
  >
    <section className="trace-evidence-modal" role="dialog" aria-modal="true" aria-labelledby="trace-evidence-modal-title">
      <header className="trace-evidence-modal-header">
        <div>
          <span className="trace-evidence-modal-kicker"><ShieldCheck size={15} aria-hidden="true" /> Blockchain Evidence</span>
          <h2 id="trace-evidence-modal-title">Chi tiết bằng chứng giao dịch</h2>
          <p>Thông tin được ghi nhận cho giai đoạn <b>{block.stage}</b>.</p>
        </div>
        <button type="button" className="trace-evidence-modal-close" onClick={onClose} aria-label="Đóng chi tiết">
          <X size={19} aria-hidden="true" />
        </button>
      </header>

      <div className="trace-evidence-modal-status">
        <span className="trace-rebuild-badge">
          <CheckCircle2 size={14} aria-hidden="true" /> {block.onChainStatus || 'PENDING'}
        </span>
        <span className="trace-evidence-modal-block">Block mạng #{block.onChainBlockNumber ?? '—'}</span>
      </div>

      <div className="trace-evidence-modal-grid">
        <EvidenceModalField label="Người ghi" value={block.actorUsername || 'N/A'} />
        <EvidenceModalField label="Vai trò" value={block.actorRole || 'N/A'} />
        <EvidenceModalField label="Ví ký giao dịch" value={block.walletAddress} mono />
        <EvidenceModalField label="Transaction hash" value={block.onChainTxHash} mono />
        <EvidenceModalField label="Data hash on-chain" value={block.onChainDataHash || block.hash} mono />
        <EvidenceModalField label="Hash nội bộ MongoDB" value={block.hash} mono />
        <EvidenceModalField label="Previous hash" value={block.previousHash} mono />
        <EvidenceModalField
          label="Chữ ký số"
          value={signatureLabel}
          valueClass={block.signatureValid === false ? 'text-red-700' : 'text-emerald-700'}
        />
      </div>

      <footer className="trace-evidence-modal-footer">
        <span><Link2 size={14} aria-hidden="true" /> Smart Contract đã ghi nhận bằng chứng này trên Blockchain.</span>
        <button type="button" className="trace-evidence-modal-done" onClick={onClose}>Đóng</button>
      </footer>
    </section>
  </div>;
}

function EvidenceModalField({
  label,
  value,
  mono = false,
  valueClass = '',
}: {
  label: string;
  value?: string;
  mono?: boolean;
  valueClass?: string;
}) {
  return <div className="trace-evidence-modal-field">
    <span>{label}</span>
    <strong className={`${mono ? 'font-mono break-all' : 'break-words'} ${valueClass}`}>
      {value || 'Chưa ghi nhận'}
    </strong>
  </div>;
}

function VerificationSidebar({ result }: { result: TraceResponse | null }) {
  const batchCode = result?.batch.batchCode || '';
  const qrValue = `${window.location.origin}/trace/${encodeURIComponent(batchCode)}`;
  const blocks = result?.blocks || [];
  const confirmed = blocks.filter((block) => block.onChainStatus === 'CONFIRMED').length;
  const contractAddress = result?.onChain?.contractAddress;
  return <aside className="trace-rebuild-sidebar">
    <header><div><p>CHỨNG THỰC BẢO MẬT BLOCKCHAIN</p><small>BLOCKCHAIN INTEGRITY VERIFICATION</small></div><ShieldCheck size={20} aria-hidden="true" /></header>
    <div className="trace-rebuild-certificate">
      <strong className={result?.batch.recalled ? 'text-red-700' : 'text-emerald-700'}>
        {result?.batch.recalled ? 'Đã thu hồi - không lưu thông' : 'Đã xác thực'}
      </strong>
      <QRCodeSVG value={qrValue} size={148} marginSize={4} title={`QR truy xuất ${batchCode}`} />
      <b>QR truy xuất {batchCode}</b>
      <small>Batch ID: {batchCode}</small>
      <small>Người tạo dữ liệu: WinMart Hà Nội</small>
    </div>
     <div className="trace-rebuild-ledger">
       <h3>Blockchain Ledger</h3>
       {result?.batch.recalled && <p className="!border-red-100 !bg-red-50 !text-red-700"><ShieldAlert size={14} /> Trạng thái lô: <b>Đã thu hồi</b></p>}
      <p><Link2 size={14} /> Smart Contract</p><code>{contractAddress ? shorten(contractAddress, 12, 10) : 'Chưa cấu hình'}</code>
      <p><ShieldCheck size={14} /> Kiểm tra chuỗi <b className={result?.verification.isValid ? 'text-emerald-700' : 'text-red-700'}>{result?.verification.isValid ? 'Hợp lệ' : 'Có sai lệch'}</b></p>
      <p><Database size={14} /> Giao dịch đã neo <b>{confirmed}/{blocks.length || 0}</b></p>
      {blocks.map((block) => <span key={block._id}><span>{block.stage} · Block #{block.onChainBlockNumber ?? '—'}</span><CheckCircle2 size={13} className={block.onChainStatus === 'CONFIRMED' ? 'text-emerald-600' : 'text-slate-300'} /></span>)}
      <p><Server size={14} /> Network <b>Hardhat Local</b></p>
      <small>Địa chỉ ví, transaction hash và block number lấy từ kết quả API thực tế.</small>
    </div>
    {result?.batch.recalled && (
      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <div className="flex items-center gap-2 font-bold">
          <ShieldAlert size={16} aria-hidden="true" /> Bằng chứng thu hồi
        </div>
        <div className="mt-3 space-y-2">
          <p><span className="font-medium text-red-700">Người thực hiện:</span> {result.batch.recalledBy || 'Admin'}</p>
          <p><span className="font-medium text-red-700">Ví ký:</span> <code className="break-all">{result.batch.recallWalletAddress || 'Chưa lưu'}</code></p>
          <p><span className="font-medium text-red-700">Transaction:</span> <code className="break-all">{result.batch.recallTxHash || 'Chưa lưu'}</code></p>
          <p><span className="font-medium text-red-700">Block:</span> #{result.batch.recallBlockNumber ?? 'Chưa lưu'}</p>
          <p><span className="font-medium text-red-700">Lý do:</span> {result.batch.recallReason || 'Chưa lưu lý do thu hồi'}</p>
          {result.batch.recalledAt && <p><span className="font-medium text-red-700">Thời gian:</span> {new Date(result.batch.recalledAt).toLocaleString('vi-VN')}</p>}
        </div>
      </div>
    )}
  </aside>;
}

function EmptyTraceState({ onSearch }: { onSearch: (value: string) => void }) {
  const guides = [
    ['Bước 1: Quét QR hoặc Nhập mã', 'Tìm mã trên tem nhãn nông sản, nhập mã lô hoặc bấm nút camera để quét nhanh.'],
    ['Bước 2: Hành trình 4 chặng', 'Xem đầy đủ lộ trình Gieo trồng → Thu hoạch → Đóng gói → Phân phối.'],
    ['Bước 3: Xác thực Blockchain', 'Kiểm tra mã hash, Merkle proof và các block được lưu bất biến trên Smart Contract.'],
    ['Bước 4: Minh bạch dữ liệu', 'Phát hiện ngay nếu dữ liệu bị can thiệp, đảm bảo tính toàn vẹn và chuẩn VietGAP.'],
  ];
  const recent = [
    ['TEST-001', 'Bưởi da xanh VietGAP', 'Đã hoàn thành 4 chặng'],
    ['AGRI-BDX-2026', 'Dưa lưới hữu cơ', 'Đang vận chuyển'],
    ['CAM-VINH-92', 'Cam Vinh VietGAP', 'Đã phân phối'],
  ];
  return <section className="trace-empty-home">
    <header>
      <p>HƯỚNG DẪN TRUY XUẤT NGUỒN GỐC NÔNG SẢN</p>
      <h2>(VUI LÒNG NHẬP MÃ LÔ HOẶC QUÉT MÃ QR ĐỂ BẮT ĐẦU)</h2>
    </header>
    <div className="trace-empty-message">
      <strong>⌕ Chưa có lô hàng nào được tra cứu</strong>
      <span>Vui lòng nhập mã lô sản phẩm vào ô tìm kiếm ở trên hoặc sử dụng camera quét mã QR trên nhãn mác để kiểm chứng hành trình nông sản.</span>
    </div>
    <div className="trace-guide-grid">{guides.map(([title, description]) => <article key={title}><div className="trace-guide-placeholder" aria-hidden="true" /><div><b>{title}</b><p>{description}</p></div></article>)}</div>
    <div className="trace-empty-lower">
      <section>
        <h3>LÔ HÀNG ĐƯỢC TRA CỨU GẦN ĐÂY</h3>
        <div className="trace-recent-lots">{recent.map(([code, name, status]) => <article key={code}><div className="trace-lot-placeholder" aria-hidden="true" /><div><b>{code} - {name}</b><small>● {status}</small><button type="button" onClick={() => onSearch(code)}>Tra cứu nhanh →</button></div></article>)}</div>
      </section>
      <aside className="trace-qr-promo">
        <h3>QUÉT MÃ QR TRÊN SẢN PHẨM</h3>
        <button type="button" onClick={() => document.querySelector<HTMLButtonElement>('.trace-rebuild-camera')?.click()}><Camera size={15} /> MỞ CAMERA QUÉT NGAY</button>
        <p>Hệ thống hỗ trợ quét trực tiếp qua camera điện thoại hoặc webcam máy tính.</p>
      </aside>
    </div>
  </section>;
}

function TraceResult({ result }: { result: TraceResponse }) {
  const valid = result.blocks.length > 0 && result.verification.isValid;
  return <section className="trace-rebuild-result">
    <span className={valid ? 'trace-rebuild-valid' : 'trace-rebuild-invalid'}>{valid ? <CheckCircle2 size={15} /> : <ShieldAlert size={15} />} {valid ? 'Dữ liệu xác thực nguyên bản trên Blockchain' : result.verification.reason || 'Dữ liệu có sai lệch'}</span>
    <details><summary>Xem chi tiết từng chặng</summary><StageTimeline blocks={result.blocks} /></details>
  </section>;
}
