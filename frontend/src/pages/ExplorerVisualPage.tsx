import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Search, ShieldAlert, X } from 'lucide-react';
import { api } from '../api';
import { Batch, Block } from '../types';

const stageNames: Record<string, string> = {
  GIEO_TRONG: 'Gieo trồng',
  THU_HOACH: 'Thu hoạch',
  DONG_GOI: 'Đóng gói',
  PHAN_PHOI: 'Phân phối',
};

export default function ExplorerVisualPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selected, setSelected] = useState<Batch | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [tamperBlock, setTamperBlock] = useState<Block | null>(null);
  const [tamperText, setTamperText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const items = await api.batches();
      setBatches(items);
      setSelected((current) => items.find((item) => item._id === current?._id) || current || items[0] || null);
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(
    () => batches.filter((batch) => `${batch.batchCode} ${batch.productName}`.toLowerCase().includes(query.toLowerCase())),
    [batches, query],
  );
  const invalid = selected?.blocks?.some((block) => (block.recalculatedHash || block.hash) !== block.hash) || false;

  const openTamper = (block: Block) => {
    setError('');
    setTamperBlock(block);
    setTamperText(JSON.stringify({ ...block.data, tampered: true }, null, 2));
  };

  const submitTamper = async () => {
    if (!tamperBlock) return;
    let data: Record<string, unknown>;
    try {
      const parsed = JSON.parse(tamperText) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Dữ liệu phải là JSON object.');
      data = parsed as Record<string, unknown>;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'JSON không hợp lệ.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await api.tamper(tamperBlock._id, data);
      setTamperBlock(null);
      await load();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const restore = async (block: Block) => {
    try {
      await api.restore(block._id);
      await load();
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  return <div className="space-y-5">
    <header>
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#16834b]">Verification workspace</p>
      <h1 className="mt-1 text-2xl font-bold text-[#111b2e]">Blockchain Explorer</h1>
      <p className="mt-1 text-sm text-slate-500">So sánh hash trước và sau khi dữ liệu block bị thay đổi.</p>
    </header>
    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertTriangle size={18} aria-hidden="true" /><span>{error}</span></div>}
    <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
      <aside className="soft-card overflow-hidden">
        <div className="border-b p-4"><h2 className="font-bold">Danh sách lô</h2><label className="relative mt-3 block"><span className="sr-only">Tìm mã lô</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input className="field pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm mã lô..." /></label></div>
        <div className="max-h-[590px] overflow-auto p-2">{filtered.map((batch) => <button key={batch._id} onClick={() => setSelected(batch)} className={`mb-1 w-full rounded-lg border-l-4 p-3 text-left transition ${selected?._id === batch._id ? 'border-[#16834b] bg-[#effaf3]' : 'border-transparent hover:bg-slate-50'}`}><b className="text-sm text-[#176e42]">{batch.batchCode}</b><span className="mt-1 block text-xs text-slate-500">{batch.productName}</span></button>)}</div>
      </aside>
      <main className="soft-card p-5">{selected ? <><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs text-slate-400">Đang kiểm tra:</p><h2 className="text-xl font-bold text-[#172033]">{selected.batchCode}</h2><p className="mt-1 text-sm text-slate-500">{selected.productName} · {selected.blocks?.length || 0} chặng đã xác thực</p></div><div className="flex flex-wrap gap-2">{invalid && selected.blocks?.find((block) => block.originalData) && <button onClick={() => void restore(selected.blocks!.find((block) => block.originalData)!)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold hover:bg-slate-50"><RotateCcw size={14} aria-hidden="true" /> Khôi phục dữ liệu gốc</button>}</div></div><div className={`mt-5 rounded-xl border p-4 ${invalid ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}><p className={`flex items-center gap-2 text-sm font-bold ${invalid ? 'text-red-700' : 'text-emerald-700'}`}>{invalid ? <ShieldAlert size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}{invalid ? 'Phát hiện sai lệch hash' : 'Chuỗi blockchain hợp lệ'}</p><p className="mt-1 text-xs text-slate-600">{invalid ? 'Hash hiện tại không khớp với hash gốc do dữ liệu đã bị can thiệp.' : 'Tất cả block đang khớp với dữ liệu đã ghi nhận.'}</p></div><div className="mt-5 space-y-4">{selected.blocks?.map((block) => <HashCompare key={block._id} block={block} onTamper={openTamper} onRestore={restore} />)}</div></> : <div className="py-20 text-center text-slate-400">Chọn một lô để xem Blockchain.</div>}</main>
    </div>
    {tamperBlock && <TamperModal block={tamperBlock} value={tamperText} saving={saving} onChange={setTamperText} onClose={() => setTamperBlock(null)} onSubmit={() => void submitTamper()} />}
  </div>;
}

function HashCompare({ block, onTamper, onRestore }: { block: Block; onTamper: (block: Block) => void; onRestore: (block: Block) => void }) {
  const after = block.recalculatedHash || block.hash;
  const changed = after !== block.hash;
  return <article className={`rounded-xl border p-4 ${changed ? 'border-red-200' : 'border-slate-200'}`}><div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-bold text-[#172033]">Block #{block.index} · {stageNames[block.stage]}</h3><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${changed ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{changed ? 'Sai lệch hash' : 'Hợp lệ'}</span></div><div className="grid gap-4 md:grid-cols-2"><HashBox label="Hash gốc trước khi sửa" value={block.originalHash || block.hash} bad={changed} /><HashBox label="Hash tính lại sau chỉnh sửa" value={after} bad={changed} /></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs"><span className="text-slate-400">Timestamp: {new Date(block.timestamp).toLocaleString('vi-VN')}</span><div className="flex gap-3"><button onClick={() => onTamper(block)} className="font-semibold text-red-600 hover:underline">Sửa dữ liệu</button>{block.originalData && <button onClick={() => onRestore(block)} className="font-semibold text-[#16834b] hover:underline">Khôi phục</button>}</div></div></article>;
}

function HashBox({ label, value, bad }: { label: string; value: string; bad: boolean }) {
  return <div><p className="mb-1 text-xs font-semibold text-slate-500">{label}</p><p className={`break-all rounded-lg border p-3 font-mono text-[10px] ${bad ? 'border-red-200 bg-red-50 text-red-700' : 'bg-slate-50 text-slate-600'}`}>{value}</p></div>;
}

function TamperModal({ block, value, saving, onChange, onClose, onSubmit }: { block: Block; value: string; saving: boolean; onChange: (value: string) => void; onClose: () => void; onSubmit: () => void }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="tamper-title"><div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl"><div className="flex items-start justify-between border-b px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-red-600">Demo security test</p><h2 id="tamper-title" className="mt-1 text-lg font-bold text-[#172033]">Mô phỏng sửa dữ liệu Block #{block.index}</h2><p className="mt-1 text-sm text-slate-500">Thay đổi JSON để kiểm tra khả năng phát hiện sai lệch hash.</p></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Đóng cửa sổ"><X size={20} /></button></div><div className="p-5"><label htmlFor="tamper-json" className="text-sm font-semibold text-slate-700">Dữ liệu giả mạo</label><textarea id="tamper-json" value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} className="mt-2 min-h-64 w-full resize-y rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-sm leading-6 text-emerald-300 outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100" /><p className="mt-2 text-xs text-slate-500">Yêu cầu: JSON object hợp lệ. Dữ liệu này chỉ phục vụ mô phỏng tấn công trong môi trường demo.</p></div><div className="flex justify-end gap-3 border-t bg-slate-50 px-5 py-4"><button onClick={onClose} className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Hủy</button><button onClick={onSubmit} disabled={saving} className="min-h-10 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Đang lưu...' : 'Xác nhận mô phỏng'}</button></div></div></div>;
}
