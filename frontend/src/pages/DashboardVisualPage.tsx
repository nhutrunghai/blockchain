import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  Sprout,
  Package,
  Wheat,
  Zap,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Download,
  ExternalLink,
  Leaf,
  Link2,
  PackageCheck,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import { api } from '../api';
import { useAuth } from '../auth';
import StageTimeline from '../components/StageTimeline';
import { AuditPanel } from '../components/ReportExtras';
import CreateBatchModal from '../components/CreateBatchModal';
import { AuditLog, Batch, DataMap, Stage, TraceResponse } from '../types';

function statusOf(batch: Batch) {
  return batch.recalled ? 'Đã thu hồi' : batch.blocks?.length === 4 ? 'Hoàn thành' : 'Đang cập nhật';
}

const stages: Stage[] = ['GIEO_TRONG', 'THU_HOACH', 'DONG_GOI', 'PHAN_PHOI'];
const stageNames: Record<Stage, string> = {
  GIEO_TRONG: 'Gieo trồng',
  THU_HOACH: 'Thu hoạch',
  DONG_GOI: 'Đóng gói',
  PHAN_PHOI: 'Phân phối',
};
const stageIcons: Record<Stage, typeof Leaf> = {
  GIEO_TRONG: Leaf,
  THU_HOACH: PackageCheck,
  DONG_GOI: Boxes,
  PHAN_PHOI: Truck,
};
const nextStage: Partial<Record<number, Stage>> = { 1: 'THU_HOACH', 2: 'DONG_GOI', 3: 'PHAN_PHOI' };
const stageFields: Record<Stage, string[]> = {
  GIEO_TRONG: ['Giống cây', 'Mã vùng trồng', 'Tên trang trại', 'Ngày xuống giống', 'Chứng nhận VietGAP'],
  THU_HOACH: [
    'Ngày thu hoạch',
    'Sản lượng (kg)',
    'Kết quả kiểm nghiệm dư lượng thuốc BVTV',
    'Tên đơn vị thu hoạch',
  ],
  DONG_GOI: ['Cơ sở đóng gói', 'Quy cách đóng gói', 'Ngày đóng gói', 'Hạn sử dụng', 'Nhiệt độ kho lạnh'],
  PHAN_PHOI: ['Đơn vị vận chuyển', 'Biển số xe', 'Nhiệt độ vận chuyển trung bình', 'Siêu thị/Điểm bán lên kệ'],
};

function StageFields({
  stage,
  value,
  setValue,
}: {
  stage: Stage;
  value: DataMap;
  setValue: (value: DataMap) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {stageFields[stage].map((field) => {
        const isDate = field.includes('Ngày') || field.includes('Hạn sử dụng');
        const isNumber = field.includes('(kg)') || field.includes('Nhiệt độ');
        return (
          <label key={field} className="text-sm font-medium text-slate-600">
            {field}
            <input
              required
              className="field mt-1"
              type={isDate ? 'date' : isNumber ? 'number' : 'text'}
              value={String(value[field] || '')}
              onChange={(event) => setValue({ ...value, [field]: event.target.value })}
            />
          </label>
        );
      })}
    </div>
  );
}

function StageFieldsWithSelect({
  stage,
  value,
  setValue,
}: {
  stage: Stage;
  value: DataMap;
  setValue: (value: DataMap) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {stageFields[stage].map((field, fieldIndex) => {
        const isDate = field.includes('NgÃ y') || field.includes('Háº¡n sá»­ dá»¥ng');
        const isNumber = field.includes('(kg)') || field.includes('Nhiá»‡t Ä‘á»™');
        const isInspectionResult = stage === 'THU_HOACH' && fieldIndex === 2;
        const inputType =
          (stage === 'GIEO_TRONG' && fieldIndex === 3) ||
          (stage === 'THU_HOACH' && fieldIndex === 0) ||
          (stage === 'DONG_GOI' && (fieldIndex === 2 || fieldIndex === 3))
            ? 'date'
            : (stage === 'THU_HOACH' && fieldIndex === 1) ||
                (stage === 'DONG_GOI' && fieldIndex === 4) ||
                (stage === 'PHAN_PHOI' && fieldIndex === 2)
              ? 'number'
              : isDate
                ? 'date'
                : isNumber
                  ? 'number'
                  : 'text';
        return (
          <label key={field} className="text-sm font-medium text-slate-600">
            {field}
            {isInspectionResult ? (
              <select
                required
                className="field mt-1"
                value={String(value[field] || '')}
                onChange={(event) => setValue({ ...value, [field]: event.target.value })}
              >
                <option value="">Chọn kết quả</option>
                <option value="Đạt">Đạt</option>
                <option value="Không đạt">Không đạt</option>
              </select>
            ) : (
              <input
                required
                className="field mt-1"
                type={inputType}
                value={String(value[field] || '')}
                onChange={(event) => setValue({ ...value, [field]: event.target.value })}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

function audit(action: string, code: string) {
  const items = JSON.parse(localStorage.getItem('agri_audit') || '[]');
  items.unshift({ action, batchCode: code, time: new Date().toISOString() });
  localStorage.setItem('agri_audit', JSON.stringify(items.slice(0, 100)));
}

export default function DashboardVisualPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [qr, setQr] = useState<Batch | null>(null);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<Batch | null>(null);
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [stageData, setStageData] = useState<DataMap>({});
  const [savingStage, setSavingStage] = useState(false);
  const [recalling, setRecalling] = useState(false);
  const [showRecallDialog, setShowRecallDialog] = useState(false);
  const [recallReason, setRecallReason] = useState('Phát hiện vấn đề cần kiểm tra');
  const [handoverBusy, setHandoverBusy] = useState(false);
  const [handoverRecipient, setHandoverRecipient] = useState('');

  useEffect(() => {
    if (!user) return;
    api
      .batches()
      .then(items => { setBatches(items); setReady(true); })
      .catch((reason) => setError((reason as Error).message));
  }, [user]);

  const load = () =>
    api
      .batches()
      .then(setBatches)
      .catch((reason) => setError((reason as Error).message));
  const filtered = useMemo(
    () =>
      batches.filter(
        (batch) =>
          `${batch.batchCode} ${batch.productName}`.toLowerCase().includes(query.toLowerCase()) &&
          (status === 'ALL' || statusOf(batch) === status) &&
          (stage === 'ALL' || batch.blocks?.slice(-1)[0]?.stage === stage)
      ),
    [batches, query, stage, status]
  );
  const visible = filtered.slice((page - 1) * 6, page * 6);
  const pages = Math.max(1, Math.ceil(filtered.length / 6));
  const totalBlocks = batches.reduce((sum, batch) => sum + (batch.blocks?.length || 0), 0);
  const onChainStages = batches.reduce(
    (sum, batch) => sum + (batch.blocks?.filter((block) => !!block.onChainTxHash).length || 0),
    0
  );
  const onChainBatches = batches.filter((batch) => batch.blocks?.some((block) => !!block.onChainTxHash)).length;
  const failedAnchors = batches.reduce(
    (sum, batch) => sum + (batch.blocks?.filter((block) => !!block.onChainError).length || 0),
    0
  );
  const complete = batches.filter(batch => statusOf(batch) === 'Hoàn thành').length;
  const counts = stages.map(
    (item) => batches.filter(batch => batch.blocks?.slice(-1)[0]?.stage === item).length
  );
  const featured = selected || visible[0] || batches[0];
  const next = selected && !selected.recalled ? nextStage[selected.blocks?.length || 0] : undefined;
  const canAdd =
    !!next &&
    ((user?.role === 'FARMER' && next === 'THU_HOACH') ||
      (user?.role === 'PACKAGER' && next === 'DONG_GOI') ||
      (user?.role === 'LOGISTICS' && next === 'PHAN_PHOI'));

  if (!user) return null;

  const openBatch = (batch: Batch, actions = false) => {
    if (savingStage) return;
    setSelected(batch);
    if (selected?._id !== batch._id) setStageData({});
    requestAnimationFrame(() => document.getElementById(actions ? 'batch-actions' : 'batch-detail')?.scrollIntoView());
    audit('Xem chi tiết', batch.batchCode);
  };

  const addStage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !next) return;
    setSavingStage(true);
    setError('');
    try {
      await api.addBlock(selected.batchCode, next, stageData);
      const updated = await api.batches();
      setBatches(updated);
      setPage(1);
      setSelected(updated.find((batch) => batch._id === selected._id) || null);
      setStageData({});
      setMessage(`Đã thêm chặng ${stageNames[next]}.`);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSavingStage(false);
    }
  };

  const recallSelectedBatch = async () => {
    if (!selected || user.role !== 'ADMIN' || selected.recalled) return;
    setRecalling(true);
    setError('');
    try {
      await api.recallBatch(
        selected.batchCode,
        recallReason.trim() || 'Thu hồi theo yêu cầu quản trị'
      );
      const updated = await api.batches();
      setBatches(updated);
      setSelected(updated.find((batch) => batch._id === selected._id) || null);
      setMessage(`Đã thu hồi lô ${selected.batchCode}.`);
      audit('Thu hồi lô', selected.batchCode);
      setShowRecallDialog(false);
    } catch (reasonError) {
      setError((reasonError as Error).message);
    } finally {
      setRecalling(false);
    }
  };

  const proposeSelectedHandover = async () => {
    const recipient = handoverRecipient || nextHolder;
    if (!selected || !recipient) return;
    setHandoverBusy(true);
    setError('');
    try {
      await api.proposeHandover(selected.batchCode, recipient);
      const updated = await api.batches();
      setBatches(updated);
      setSelected(updated.find((batch) => batch._id === selected._id) || null);
      setMessage(`Đã đề nghị bàn giao lô ${selected.batchCode} cho ${recipient}.`);
      audit('Đề nghị bàn giao', selected.batchCode);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setHandoverBusy(false);
    }
  };

  const acceptSelectedHandover = async () => {
    if (!selected) return;
    setHandoverBusy(true);
    setError('');
    try {
      await api.acceptHandover(selected.batchCode);
      const updated = await api.batches();
      setBatches(updated);
      setSelected(updated.find((batch) => batch._id === selected._id) || null);
      setMessage(`Đã xác nhận nhận bàn giao lô ${selected.batchCode}.`);
      audit('Xác nhận bàn giao', selected.batchCode);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setHandoverBusy(false);
    }
  };

  const nextHolder = user?.role === 'FARMER' ? 'packager' : user?.role === 'PACKAGER' ? 'logistics' : '';
  const isCurrentHolder = !!selected?.handover?.currentHolderAddress &&
    !!user?.walletAddress &&
    selected.handover.currentHolderAddress.toLowerCase() === user.walletAddress.toLowerCase();
  const canProposeHandover = !!selected?.handover?.enabled &&
    !selected.recalled &&
    isCurrentHolder &&
    !selected.handover.pendingHolder &&
    !!nextHolder &&
    ((user?.role === 'FARMER' && (selected.blocks?.length || 0) >= 2) ||
      (user?.role === 'PACKAGER' && (selected.blocks?.length || 0) >= 3));
  const canAcceptHandover = !!selected?.handover?.pendingHolder &&
    selected.handover.pendingHolder.toLowerCase() === user?.username.toLowerCase();

  const exportCsv = () => {
    const csv = `\uFEFFMã lô,Sản phẩm,Số chặng,On-chain stages,Trạng thái\n${filtered
      .map((batch) => {
        const count = batch.blocks?.length || 0;
        const anchored = batch.blocks?.filter((block) => !!block.onChainTxHash).length || 0;
        return `${batch.batchCode},"${batch.productName}",${count},${anchored},${
          statusOf(batch)
        }`;
      })
      .join('\n')}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'agritrace-dashboard.csv';
    link.click();
    audit('Xuất CSV', 'Tất cả');
  };

  return (
    <>
      <div className="dashboard-page space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="dashboard-eyebrow">AGRITRACE OPERATIONS · BLOCKCHAIN TRACEABILITY</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#111b2e]">Dashboard chuỗi cung ứng</h1>
            <span className={`dashboard-status ${error || failedAnchors || !ready ? 'dashboard-verified-pill-warn' : ''}`}>
              {error || failedAnchors ? 'Có lỗi cần kiểm tra' : ready ? '● Đã kết nối API' : 'Chưa kết nối API'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý, giám sát tiến độ lô hàng và xác thực bằng chứng on-chain trên Blockchain.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportCsv} className="dashboard-action">
            <Download size={14} /> Xuất CSV
          </button>
          <button onClick={() => window.print()} className="dashboard-action">
            <Printer size={14} /> In / PDF
          </button>
          {user.role === 'FARMER' && (
            <button
              onClick={() => setShowCreate(true)}
              className="green-button inline-flex min-h-10 items-center gap-2 px-3 text-xs"
            >
              <Plus size={14} /> Tạo lô hàng mới
            </button>
          )}
        </div>
      </header>

      {(message || error) && (
        <div className={`dashboard-alert ${error ? 'dashboard-alert-error' : ''}`} role="status">
          {error ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
          <span>{error || message}</span>
          <button
            onClick={() => {
              setError('');
              setMessage('');
            }}
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {featured && <FeaturedBatch key={featured.batchCode} batch={featured} onOpen={() => setQr(featured)} />}
      {qr && <QrDialog batch={qr} close={() => setQr(null)} />}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Tổng số lô hàng"
          value={`${batches.length} lô`}
          note={`${complete} lô hoàn thành, ${batches.filter(b => statusOf(b) === 'Đang cập nhật').length} lô đang cập nhật`}
          icon={<Boxes size={17} />}
        />
        <Metric
          label="Lô hoàn tất 4 chặng"
          value={`${complete} lô`}
          note={`${batches.length ? Math.round((complete / batches.length) * 100) : 0}% tổng số lô hàng`}
          icon={<CheckCircle2 size={17} />}
          tone="green"
        />
        <Metric
          label="Stage đã neo On-chain"
          value={`${onChainStages}/${totalBlocks || 0}`}
          note={`${onChainStages} giao dịch thành công trên Hardhat`}
          icon={<Link2 size={17} />}
          tone="green"
        />
        <Metric
          label="Lỗi neo Blockchain"
          value={failedAnchors}
          note={failedAnchors ? 'Có bản ghi cần kiểm tra lại' : ready ? 'Không ghi nhận lỗi neo' : 'Chưa có dữ liệu'}
          icon={<ShieldCheck size={17} />}
          tone={failedAnchors ? 'amber' : 'green'}
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_25.4%]">
        <div className="min-w-0 space-y-4">
          <SupplyProgress counts={counts} onChainStages={onChainStages} />
          <BatchTable
            batches={batches}
            visible={visible}
            filteredCount={filtered.length}
            query={query}
            stage={stage}
            status={status}
            setStatus={value => { setStatus(value); setPage(1); }}
            showQr={setQr}
            pages={pages}
            page={page}
            setQuery={(value) => {
              setQuery(value);
              setPage(1);
            }}
            setStage={(value) => {
              setStage(value);
              setPage(1);
            }}
            setPage={setPage}
            openBatch={openBatch}
            onChainBatches={onChainBatches}
          />
        </div>
        <aside className="min-w-0 space-y-4">
          <OnChainSummary batches={batches} onChainStages={onChainStages} failedAnchors={failedAnchors} />
          {user.role === 'ADMIN' ? <RecentAudit batches={batches} /> : <AuditPanel key={selected?._id} />}
        </aside>
      </div>

      {selected && (
        <section id="batch-detail" className="soft-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase text-emerald-700">Chi tiết lô hàng</p>
              <h2 className="mt-1 text-xl font-bold">
                {selected.batchCode} · {selected.productName}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to={`/trace/${encodeURIComponent(selected.batchCode)}`}
                className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline"
              >
                Mở trang truy xuất <ExternalLink size={15} />
              </Link>
              {user.role === 'ADMIN' && !selected.recalled && (
                <button
                  type="button"
                  onClick={() => {
                    setRecallReason('Phát hiện vấn đề cần kiểm tra');
                    setShowRecallDialog(true);
                  }}
                  disabled={recalling}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <AlertTriangle size={15} />
                  {recalling ? 'Đang thu hồi...' : 'Thu hồi lô'}
                </button>
              )}
              <button
                onClick={() => setSelected(null)}
                className="inline-flex min-h-10 items-center gap-1 text-sm text-slate-400 hover:text-slate-700"
              >
                <X size={16} /> Đóng
              </button>
            </div>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_180px]">
            <StageTimeline blocks={selected.blocks || []} recalled={selected.recalled} />
            <div className="rounded-xl border p-3 text-center">
              <QRCodeCanvas value={`${window.location.origin}/trace/${encodeURIComponent(selected.batchCode)}`} size={140} />
              <p className="mt-2 text-xs text-slate-400">Quét để truy xuất</p>
            </div>
          </div>
          {selected.handover?.enabled && (
            <section className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900">Bàn giao trách nhiệm trên Blockchain</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Đang giữ lô: <strong>{selected.handover.currentHolder || 'Chưa xác định'}</strong>
                    {selected.handover.pendingHolder && <> · Chờ xác nhận: <strong>{selected.handover.pendingHolder}</strong></>}
                  </p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-700">Smart Contract</span>
              </div>
              {canProposeHandover && (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="min-w-56 flex-1 text-sm font-medium text-slate-700">
                    Bàn giao cho
                    <select
                      className="field mt-1"
                      value={handoverRecipient || nextHolder}
                      onChange={(event) => setHandoverRecipient(event.target.value)}
                    >
                      <option value="packager">packager · Đóng gói</option>
                      <option value="logistics">logistics · Phân phối</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void proposeSelectedHandover()}
                    disabled={handoverBusy}
                    className="green-button min-h-10 disabled:opacity-60"
                  >
                    {handoverBusy ? 'Đang gửi...' : 'Đề nghị bàn giao'}
                  </button>
                </div>
              )}
              {canAcceptHandover && (
                <button
                  type="button"
                  onClick={() => void acceptSelectedHandover()}
                  disabled={handoverBusy}
                  className="green-button mt-3 min-h-10 disabled:opacity-60"
                >
                  {handoverBusy ? 'Đang xác nhận...' : 'Xác nhận nhận bàn giao'}
                </button>
              )}
              {!canProposeHandover && !canAcceptHandover && !selected.handover.pendingHolder &&
                ((user.role === 'FARMER' && (selected.blocks?.length || 0) < 2) ||
                  (user.role === 'PACKAGER' && (selected.blocks?.length || 0) < 3)) && (
                  <p className="mt-3 text-sm text-slate-600">
                    Chưa thể bàn giao: cần hoàn tất chặng {user.role === 'FARMER' ? 'Thu hoạch' : 'Đóng gói'} trước.
                  </p>
                )}
              {!canProposeHandover && !canAcceptHandover && selected.handover.pendingHolder && (
                <p className="mt-3 text-sm text-slate-600">
                  Đang chờ tài khoản <strong>{selected.handover.pendingHolder}</strong> xác nhận bằng ví Blockchain.
                </p>
              )}
            </section>
          )}
          <div id="batch-actions">
          {next &&
            (canAdd ? (
              <form onSubmit={addStage} className="mt-5 border-t pt-5">
                <h3 className="mb-3 font-semibold">Thêm chặng tiếp theo: {stageNames[next]}</h3>
                <StageFieldsWithSelect stage={next} value={stageData} setValue={setStageData} />
                <button disabled={savingStage} className="green-button mt-4 disabled:opacity-60">
                  {savingStage ? 'Đang lưu...' : 'Lưu chặng tiếp theo'}
                </button>
              </form>
            ) : (
              <p className="mt-5 border-t pt-5 text-sm text-slate-500">
                Chặng tiếp theo ({stageNames[next]}) được cập nhật bởi vai trò khác.
              </p>
            ))}
          </div>
        </section>
      )}
      {showCreate && (
        <CreateBatchModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setMessage('Đã tạo lô mới và ghi nhận chặng đầu tiên.');
            void load();
          }}
        />
      )}
      </div>
      {showRecallDialog && selected && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recall-dialog-title"
        >
          <section className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <div className="flex items-center gap-2 text-red-600">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-wide">Quản trị lô hàng</span>
                </div>
                <h2 id="recall-dialog-title" className="mt-2 text-lg font-bold text-slate-900">
                  Thu hồi lô {selected.batchCode}
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Lô hàng sẽ được đánh dấu đã thu hồi và khóa các cập nhật chặng tiếp theo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRecallDialog(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                aria-label="Đóng cửa sổ thu hồi"
              >
                <X size={18} />
              </button>
            </header>
            <div className="px-5 py-5 sm:px-6">
              <label htmlFor="recall-reason" className="text-sm font-semibold text-slate-800">
                Lý do thu hồi <span className="text-red-600">*</span>
              </label>
              <textarea
                id="recall-reason"
                value={recallReason}
                onChange={(event) => setRecallReason(event.target.value)}
                rows={4}
                autoFocus
                className="mt-2 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-100"
                placeholder="Ví dụ: Phát hiện kết quả kiểm nghiệm không đạt..."
              />
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Lý do này sẽ được lưu cùng sự kiện thu hồi để phục vụ tra cứu và kiểm toán.
              </p>
            </div>
            <footer className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setShowRecallDialog(false)}
                disabled={recalling}
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void recallSelectedBatch()}
                disabled={recalling || !recallReason.trim()}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <AlertTriangle size={16} aria-hidden="true" />
                {recalling ? 'Đang thu hồi...' : 'Xác nhận thu hồi'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}

function RecentAudit({batches}: {batches: Batch[]}) {
  const [logs,setLogs] = useState<AuditLog[]>([]);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.auditLogs().then(data => {
      if (active) { setLogs(data.logs.slice(-4).reverse()); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => {active = false;};
  }, [batches]);
  const labels: Record<string,string> = {CREATE_BATCH:'khởi tạo lô', ADD_BLOCK:'cập nhật chặng', TAMPER_BLOCK:'sửa dữ liệu', RESTORE_BLOCK:'khôi phục'};
  return <section className="soft-card space-y-2 p-5 text-xs">
    <h2><Link className="mb-3 flex items-center gap-2 text-base font-semibold hover:underline" to="/audit-logs"><History size={17} className="text-emerald-700"/>Lịch sử thao tác & Audit Log</Link></h2>
    {failed ? 'Không tải được nhật ký.' : logs.length ? logs.map(log => <p key={log._id}>
      <time title={new Date(log.timestamp).toLocaleString('vi-VN')}>{new Date(log.timestamp).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</time>: {log.actorUsername} {labels[log.action] || log.action} {log.batchCode}
    </p>) : 'Chưa có thao tác.'}
  </section>;
}

function QrDialog({batch, close}: {batch: Batch; close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const path = `/trace/${encodeURIComponent(batch.batchCode)}`;
  function download() {
    const image = dialog.current?.querySelector('canvas');
    if (!image) return;
    const a = document.createElement('a');
    a.href = image.toDataURL();
    a.download = `${batch.batchCode}.png`;
    a.click();
  }
  return <dialog ref={dialog} onClose={close} aria-labelledby="qr-title" className="rounded-lg p-5 shadow-xl backdrop:bg-slate-900/50">
    <header className="flex items-center justify-between gap-3"><h2 id="qr-title" className="font-bold">{batch.batchCode}</h2>
      <button aria-label="Đóng mã QR" onClick={close} className="p-2"><X size={18}/></button>
    </header>
    <QRCodeCanvas value={window.location.origin+path} size={512} marginSize={4} style={{width:'16rem',maxWidth:'100%',height:'auto',margin:'auto'}}/>
    <div className="flex flex-wrap justify-center gap-2"><Link className="dashboard-action" to={path}>Truy xuất <ArrowUpRight size={14}/></Link>
      <button className="dashboard-action" onClick={download}><Download size={14}/>Tải QR</button></div>
  </dialog>;
}

function FeaturedBatch({ batch, onOpen }: { batch: Batch; onOpen: () => void }) {
  const blockCount = batch.blocks?.length || 0;
  const last = batch.blocks?.[blockCount - 1];
  const [trace,setTrace] = useState<TraceResponse | null>();
  useEffect(() => {
    let active = true;
    setTrace(undefined);
    api.trace(batch.batchCode).then(data => { if (active) setTrace(data); }).catch(() => { if (active) setTrace(null); });
    return () => { active = false; };
  }, [batch]);
  const short = (value?: string) => value ? `${value.slice(0,7)}…${value.slice(-5)}` : 'Chưa có';
  const valid = trace?.verification.isValid && blockCount > 0;
  const path = `/trace/${encodeURIComponent(batch.batchCode)}`;
  return (
    <section className="dashboard-featured">
      <div className="flex items-center gap-3">
        <button className="dashboard-featured-qr" onClick={onOpen} aria-label={`Xem QR ${batch.batchCode}`}>
          <QRCodeCanvas value={window.location.origin+path} size={68} />
        </button>
      <div className="dashboard-featured-col">
        <h2>
          {batch.batchCode} · {batch.productName}
        </h2>
        <p className="dashboard-kicker mt-1">QR TRUY XUẤT SẢN PHẨM</p>
        <p>Trang truy xuất công khai dành cho khách hàng</p>
      </div>
      </div>
      <div className="dashboard-featured-col dashboard-featured-divider">
        <p><Boxes size={14} className="mr-2 inline text-emerald-700"/>Mã lô hiện tại</p>
        <strong>
          {batch.batchCode} · {blockCount}/4 Chặng hoàn thành ·{' '}
          {last?.onChainBlockNumber != null ? `Block #${last.onChainBlockNumber}` : 'Chưa neo chặng cuối'}
        </strong>
        <p>
          Smart Contract: {short(trace?.onChain?.contractAddress)}
        </p>
        <Link to={path} className="dashboard-outline-link"><ArrowUpRight size={13} /> Mở trang truy xuất công khai</Link>
      </div>
      <div className="dashboard-featured-col dashboard-featured-divider">
        <p><ShieldCheck size={14} className="mr-2 inline text-emerald-700"/>Trạng thái chuỗi</p>
        <strong className={valid && !batch.recalled ? '' : '!text-amber-800'}>
          {batch.recalled ? 'Đã thu hồi' : trace === undefined ? 'Đang kiểm tra…' : !trace || !last ? 'Chưa xác minh' : valid ? 'Chuỗi nội bộ toàn vẹn' : 'Phát hiện sai lệch'}
        </strong>
        <p>On-chain: {trace?.onChain?.isValid ? 'Đã xác minh' : 'Chưa xác minh đầy đủ'}</p>
        <p>Merkle Root: {short(last?.merkleRoot)}</p>
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  note,
  icon,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  note: string;
  icon: JSX.Element;
  tone?: 'default' | 'green' | 'amber';
}) {
  return (
    <article className="dashboard-metric">
      <div className="flex items-center justify-between gap-2">
        <p>{label}</p>
        <span className={tone === 'amber' ? 'dashboard-icon dashboard-icon-amber' : 'dashboard-icon'}>{icon}</span>
      </div>
      <strong className={tone === 'green' ? 'text-emerald-800' : tone === 'amber' ? 'text-amber-800' : ''}>
        {value}
      </strong>
      <small>{note}</small>
    </article>
  );
}

function SupplyProgress({ counts, onChainStages }: { counts: number[]; onChainStages: number }) {
  return (
    <section className="soft-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">
          Tiến độ các chặng chuỗi cung ứng{' '}
          <span className="font-normal text-slate-500">(Supply Chain Stages)</span>
        </h2>
        <span className="dashboard-verified-pill">
          <Zap size={13} /> {onChainStages} chặng đã neo on-chain
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-y-6 md:grid-cols-4">
        {stages.map((stage, index) => {
          const Icon = [Sprout, Wheat, Package, Truck][index];
          return (
            <div key={stage} className="dashboard-stage-flow">
              <span className={`dashboard-stage-icon ${['dashboard-stage-icon-0','dashboard-stage-icon-1','dashboard-stage-icon-2','dashboard-stage-icon-3'][index]}`}>
                <Icon size={19} />
              </span>
              <div>
                <strong>
                  {index + 1}. {stageNames[stage]}
                </strong>
                <p>
                  {counts[index]} lô{' '}
                  {stage === 'GIEO_TRONG'
                    ? 'đang gieo trồng'
                    : stage === 'THU_HOACH'
                    ? 'thu hoạch'
                    : stage === 'DONG_GOI'
                    ? 'đóng gói'
                    : 'phân phối'}{' '}
                  {counts[index] > 0 && <CheckCircle2 size={12} />}
                </p>
              </div>
              {index < stages.length - 1 && <span className="dashboard-stage-connector" />}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BatchTable({
  showQr, status, setStatus,
  batches,
  visible,
  filteredCount,
  query,
  stage,
  pages,
  page,
  setQuery,
  setStage,
  setPage,
  openBatch,
  onChainBatches,
}: {
  showQr: (batch: Batch) => void;
  status: string;
  setStatus: (value:string) => void;
  batches: Batch[];
  visible: Batch[];
  filteredCount: number;
  query: string;
  stage: string;
  pages: number;
  page: number;
  setQuery: (value: string) => void;
  setStage: (value: string) => void;
  setPage: (value: number) => void;
  openBatch: (batch: Batch, actions?:boolean) => void;
  onChainBatches: number;
}) {
  return (
    <section className="soft-card overflow-hidden">
      <div className="border-b px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Danh sách lô sản phẩm</h2>
          <span className="text-xs text-slate-500">
            On-chain: {onChainBatches}/{batches.length} lô
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Tìm mã lô hoặc tên sản phẩm</span>
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="field pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm mã lô hoặc tên sản phẩm..."
            />
          </label>
          <select
            aria-label="Lọc theo chặng"
            className="field w-auto"
            value={stage}
            onChange={(event) => setStage(event.target.value)}
          >
            <option value="ALL">Tất cả chặng</option>
            {stages.map((item) => (
              <option key={item} value={item}>
                {stageNames[item]}
              </option>
            ))}
          </select>
          <select aria-label="Lọc theo trạng thái" className="field w-auto" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="ALL">Trạng thái: Tất cả</option>
            <option>Đang cập nhật</option><option>Hoàn thành</option><option>Đã thu hồi</option>
          </select>
          <button
            onClick={() => {
              setQuery('');
              setStage('ALL');
              setStatus('ALL');
              setPage(1);
            }}
            className="dashboard-filter-clear"
          >
            <X size={14} /> Xóa lọc
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Mã lô</th>
              <th>Sản phẩm</th>
              <th>Tiến độ</th>
              <th>On-chain</th>
              <th>Trạng thái</th>
              <th>Khách hàng</th>
              <th className="pr-5">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((batch) => {
              const count = batch.blocks?.length || 0;
              const anchored = batch.blocks?.filter((block) => !!block.onChainTxHash).length || 0;
              return (
                <tr key={batch._id} className="border-t hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <button
                      onClick={() => openBatch(batch)}
                      className="font-bold text-emerald-800 hover:underline"
                    >
                      {batch.batchCode}
                    </button>
                  </td>
                  <td className="py-3">{batch.productName}</td>
                  <td className="py-3">
                    <div className="dashboard-progress">
                      <span style={{ width: `${(count / stages.length) * 100}%` }} />
                    </div>
                    <small>
                      {count}/{stages.length} chặng
                    </small>
                  </td>
                  <td className="py-3">
                    <span className={anchored && anchored === count ? 'dashboard-onchain-badge' : 'text-slate-600'}>
                      {anchored}/{count || 0}
                    </span>
                  </td>
                  <td className="py-3">
                    <span
                      className={`dashboard-table-status ${
                        batch.recalled ? '!bg-red-50 !text-red-700' : count === stages.length ? '' : 'dashboard-table-status-warn'
                      }`}
                    >
                      {statusOf(batch)}
                    </span>
                  </td>
                  <td><button className="inline-flex min-h-8 items-center gap-1 hover:text-emerald-700" onClick={() => showQr(batch)}><ExternalLink size={13}/> Xem QR</button></td>
                  <td className="pr-5">
                    <div className="flex gap-1.5">
                      <button onClick={() => openBatch(batch)} className="dashboard-table-action">
                        Chi tiết
                      </button>
                      <button onClick={() => openBatch(batch,true)} className="dashboard-table-action">Thao tác</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && <p className="p-8 text-center text-sm text-slate-400">Không có lô phù hợp.</p>}
      </div>
      <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-slate-500">
        <span>
          Hiển thị {visible.length ? (page-1)*6+1 : 0} - {(page-1)*6+visible.length} trong {filteredCount} kết quả · Trang {page}/{pages}
        </span>
        <div className="flex gap-1">
          {pages > 1 && Array.from({ length: Math.min(pages, 3) }, (_, index) => index + Math.max(0,Math.min(page-2,pages-3))).map(index => (
            <button
              key={index}
              onClick={() => setPage(index + 1)}
              className={`h-8 min-w-8 rounded ${
                page === index + 1 ? 'bg-emerald-50 font-bold text-emerald-800' : 'hover:bg-slate-100'
              }`}
            >
              {index + 1}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function OnChainSummary({
  batches,
  onChainStages,
  failedAnchors,
}: {
  batches: Batch[];
  onChainStages: number;
  failedAnchors: number;
}) {
  const transactionBlocks = batches.flatMap((batch) =>
    (batch.blocks || []).filter((block) => block.onChainTxHash)
  );
  return (
    <section className="soft-card p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck size={18} className="text-emerald-700"/>
        <h2 className="font-semibold">Bằng chứng On-chain</h2>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <SummaryValue label="Stage đã neo" value={onChainStages} />
        <SummaryValue label="Transaction" value={transactionBlocks.length} />
        <SummaryValue label="Lỗi ghi nhận" value={failedAnchors} danger={failedAnchors > 0} />
      </div>
      <div className="mt-5 border-t pt-4">
        <p className="dashboard-kicker">GIAO DỊCH GẦN NHẤT</p>
        <div className="mt-3 space-y-2">
          {transactionBlocks
            .sort((a,b) => Date.parse(b.timestamp)-Date.parse(a.timestamp))
            .slice(0,2)
            .map((block) => (
              <Link
                key={`${block.batchCode}-${block.index}`}
                to={`/trace/${encodeURIComponent(block.batchCode)}`}
                className="block rounded-lg border bg-slate-50 p-2 hover:border-emerald-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    {block.batchCode} · {block.onChainBlockNumber != null ? `Block #${block.onChainBlockNumber}` : `Chặng ${block.index+1}`}
                  </span>
                  <ExternalLink size={13} className="text-slate-400" />
                </div>
                <p className="mt-1 truncate font-mono text-[10px] text-slate-500">{block.onChainTxHash}</p>
              </Link>
            ))}
          {!transactionBlocks.length && <p className="text-xs text-slate-400">Chưa có transaction on-chain.</p>}
        </div>
      </div>
    </section>
  );
}

function SummaryValue({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className={`rounded-lg border px-1 py-2 text-center ${danger ? 'border-red-200 bg-red-50' : 'bg-slate-50'}`}>
      <p className="text-[10px] text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${danger ? 'text-red-700' : 'text-emerald-700'}`}>{value}</p>
    </div>
  );
}
