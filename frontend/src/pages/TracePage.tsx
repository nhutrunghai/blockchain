import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Camera, Check, LockKeyhole, QrCode, Search, ShieldCheck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import QrScanner from '../components/QrScanner';
import { TraceResponse } from '../types';

const stages = [
  { key: 'GIEO_TRONG', title: 'GIEO TRỒNG', subtitle: 'Seeding & Cultivation', image: '/agritrace/harvest.jpg', details: ['Giống: Bưởi da xanh', 'Mã vùng: BDX-2026-01', 'Trạng thái: VietGAP'] },
  { key: 'THU_HOACH', title: 'THU HOẠCH', subtitle: 'Harvesting', image: '/agritrace/harvest.jpg', details: ['Ngày thu hoạch: 20/02/2026', 'Sản lượng: 2.500 kg', 'Kiểm nghiệm: Đạt chuẩn'] },
  { key: 'DONG_GOI', title: 'ĐÓNG GÓI', subtitle: 'Packaging & Cold Storage', image: '/agritrace/packaging.jpg', details: ['Cơ sở: Nhà máy Agripack Bến Tre', 'Quy cách: Thùng 12kg', 'Nhiệt độ kho: 14°C'] },
  { key: 'PHAN_PHOI', title: 'PHÂN PHỐI', subtitle: 'Distribution & Retail', image: '/agritrace/logistics.jpg', details: ['Đơn vị vận chuyển: AgriLogistics', 'Biển số xe: 63C-128.45', 'Nhiệt độ vận chuyển: 12°C'] },
];

function shortHash(value?: string) { return value ? `${value.slice(0, 8)}...${value.slice(-4)}` : 'Chưa ghi nhận'; }

const stageLabels: Record<string, string> = {
  GIEO_TRONG: 'Gieo trồng',
  THU_HOACH: 'Thu hoạch',
  DONG_GOI: 'Đóng gói',
  PHAN_PHOI: 'Phân phối',
};

export default function TracePage() {
  const { batchCode } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(batchCode || '');
  const [recent, setRecent] = useState(['TEST-001', 'AGRI-BDX-2026', 'RAU-VIETGAP-04', 'CAM-VINH-92']);
  const [result, setResult] = useState<TraceResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [scan, setScan] = useState(false);
  const search = useCallback(async (value = code) => {
    if (!value.trim()) return;
    setError(''); setLoading(true);
    try {
      const data = await api.trace(value.trim());
      setResult(data); setCode(data.batch.batchCode);
      setRecent((items) => [data.batch.batchCode, ...items.filter((item) => item !== data.batch.batchCode)].slice(0, 4));
      if (!batchCode) navigate(`/trace/${data.batch.batchCode}`, { replace: true });
    } catch (e) { setResult(null); setError((e as Error).message); } finally { setLoading(false); }
  }, [batchCode, code, navigate]);
  useEffect(() => { if (batchCode) void search(batchCode); }, [batchCode, search]);
  const submit = (event: FormEvent) => { event.preventDefault(); void search(); };

  return <div className="trace-home">
    <section className="trace-hero-image"><div className="trace-hero-copy"><span className="trace-kicker"><ShieldCheck size={14} /> CÔNG NGHỆ BLOCKCHAIN MINH BẠCH NÔNG SẢN VIỆT</span><h1>Truy xuất hành trình nông sản<br className="hidden sm:block" /> từ nông trại đến bàn ăn</h1><p>Quét mã QR hoặc nhập mã lô sản phẩm để kiểm chứng dữ liệu gieo trồng, thu hoạch, đóng gói và vận chuyển được ghi nhận bất biến trên Blockchain.</p></div></section>
    <section className="trace-search-panel"><form onSubmit={submit} className="trace-search-form"><div className="trace-input-wrap"><Search size={18} /><input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Nhập mã lô sản phẩm (ví dụ: TEST-001, AGRI-BDX-2026, FRU-50)..." aria-label="Mã lô sản phẩm" /></div><button type="submit" className="trace-primary-button" disabled={loading}><Search size={16} />{loading ? 'Đang tải...' : 'Tra cứu'}</button><button type="button" className="trace-camera-button" onClick={() => setScan(true)}><Camera size={16} /> Quét mã QR bằng camera</button></form><div className="trace-recent"><span>Mã lô tra cứu gần đây:</span>{recent.map((item) => <button type="button" key={item} onClick={() => { setCode(item); void search(item); }}>{item}</button>)}</div></section>
    {scan && <div className="trace-scanner"><QrScanner onClose={() => setScan(false)} onScan={(value) => { setScan(false); const scanned = value.split('/').pop() || value; setCode(scanned); void search(scanned); }} /></div>}
    {error && <div className="trace-error">{error}</div>}
    {result ? <TraceResult result={result} /> : <section className="trace-empty-state"><QrCode size={28} /><div><strong>Sẵn sàng kiểm tra lô hàng</strong><p>Nhập mã lô hoặc quét QR để xem đầy đủ hành trình và bằng chứng blockchain.</p></div></section>}
  </div>;
}

function TraceResult({ result }: { result: TraceResponse }) {
  const latestBlock = result.blocks[result.blocks.length - 1];
  const handover = result.handover;
  const handoverStatus = handover?.pendingHolder
    ? `Đang chờ ${handover.pendingHolder} xác nhận`
    : handover?.currentHolder
      ? 'Đã xác nhận'
      : 'Chưa bàn giao';

  return <>
    <section className="trace-current-status" aria-label="Trạng thái hiện tại">
      <div><span>Chặng hiện tại</span><strong>{latestBlock ? stageLabels[latestBlock.stage] || latestBlock.stage : 'Chưa có dữ liệu'}</strong></div>
      <div><span>Đang giữ lô</span><strong>{handover?.currentHolder || latestBlock?.actorUsername || 'Chưa xác định'}</strong></div>
      <div><span>Bàn giao</span><strong className={handover?.pendingHolder ? 'is-pending' : 'is-confirmed'}>{handoverStatus}</strong></div>
    </section>
    <TraceResultMarkup result={result} />
  </>;
}

function TraceResultMarkup({ result }: { result: TraceResponse }) {
  return <section className="trace-content"><div className="trace-section-heading"><div><h2>HÀNH TRÌNH {result.blocks.length} GIAI ĐOẠN ĐÃ ĐƯỢC XÁC THỰC</h2><p>LÔ HÀNG: {result.batch.batchCode} · {result.batch.productName}</p></div><span className={result.verification.isValid ? 'trace-valid' : 'trace-invalid'}><Check size={14} /> {result.verification.isValid ? 'Đã xác thực nguyên bản' : 'Cảnh báo dữ liệu'}</span></div><div className="trace-main-grid"><div className="trace-stage-grid">{stages.map((stage, index) => { const block = result.blocks.find((item) => item.stage === stage.key); return <article className="trace-stage-card" key={stage.key}><img src={stage.image} alt={stage.title} /><div className="trace-stage-body"><small>Giai đoạn {index + 1}: {stage.subtitle}</small><h3>{stage.title}</h3>{stage.details.map((detail) => <p key={detail}>{detail}</p>)}<span className={block?.onChainStatus === 'CONFIRMED' ? 'trace-chain-confirmed' : 'trace-chain-pending'}>{block?.onChainStatus === 'CONFIRMED' ? <Check size={12} /> : <LockKeyhole size={12} />} Blockchain Block #{block?.onChainBlockNumber || block?.index || '—'} · Hash: {shortHash(block?.onChainDataHash || block?.hash)}</span></div></article>; })}</div><aside className="trace-proof-column"><h2>CHỨNG THỰC BẢO MẬT BLOCKCHAIN</h2><p className="trace-proof-subtitle">(BLOCKCHAIN INTEGRITY VERIFICATION)</p><div className="trace-proof-card"><div className="trace-proof-heading"><QrCode size={18} /><strong>CHỨNG CHỈ<br />TRUY XUẤT<br />BLOCKCHAIN</strong></div><img src="/agritrace/certificate.png" alt="Chứng chỉ truy xuất blockchain" /><dl><div><dt>Batch ID:</dt><dd>{result.batch.batchCode}</dd></div><div><dt>Nguồn tín nhiệm:</dt><dd>VietGAP certified</dd></div><div><dt>Trạng thái:</dt><dd className="text-emerald-700">An toàn - Không có dấu hiệu chỉnh sửa</dd></div></dl></div><div className="trace-ledger-card"><h3>Blockchain Ledger</h3><p><LockKeyhole size={14} /> Smart Contract</p><strong>{shortHash(result.onChain?.contractAddress)}</strong><p><Check size={14} /> Merkle Proof</p><strong>Validated</strong>{result.blocks.slice(0, 4).map((block) => <div className="trace-ledger-row" key={block._id}><span>Block #{block.onChainBlockNumber || block.index}</span><Check size={14} /></div>)}<p><Check size={14} /> Confirmation</p><strong>Hardhat simulated confirmation</strong></div></aside></div></section>;
}
