import { FormEvent, useState } from 'react';
import { api } from '../api';
import { DataMap } from '../types';

export default function CreateBatchModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [code, setCode] = useState('');
  const [product, setProduct] = useState('');
  const [data, setData] = useState<DataMap>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fields = ['Giống cây', 'Mã vùng trồng', 'Tên trang trại', 'Ngày xuống giống', 'Chứng nhận VietGAP'];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createBatch(code, product, data);
      onCreated();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#16834b]">Block 0 · Gieo trồng</p>
            <h2 className="mt-1 text-xl font-bold text-[#172033]">Tạo lô sản phẩm mới</h2>
            <p className="mt-1 text-sm text-slate-500">Nông dân khởi tạo lô; hệ thống tự gán tài khoản đại diện cho các công đoạn tiếp theo.</p>
          </div>
          <button onClick={onClose} className="text-2xl leading-none text-slate-400">×</button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-600">
              Mã lô
              <input className="field mt-1" required placeholder="DEMO-2026-051" value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <label className="text-sm font-medium text-slate-600">
              Tên sản phẩm
              <input className="field mt-1" required placeholder="Cà phê Arabica" value={product} onChange={(e) => setProduct(e.target.value)} />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field} className="text-sm font-medium text-slate-600">
                {field}
                <input
                  className="field mt-1"
                  required
                  type={field.includes('Ngày') ? 'date' : 'text'}
                  value={String(data[field] || '')}
                  onChange={(e) => setData({ ...data, [field]: e.target.value })}
                />
              </label>
            ))}
          </div>

          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 border-t pt-4">
            <button type="button" onClick={onClose} className="rounded-lg border px-4 py-2 text-sm">Hủy</button>
            <button disabled={saving} className="green-button disabled:opacity-60">
              {saving ? 'Đang tạo...' : 'Tạo lô & ghi Block 0'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
