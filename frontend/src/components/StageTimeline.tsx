import { Block, Stage } from '../types';

const labels: Record<Stage, string> = {
  GIEO_TRONG: 'Gieo trồng',
  THU_HOACH: 'Thu hoạch',
  DONG_GOI: 'Đóng gói',
  PHAN_PHOI: 'Phân phối',
};

function shortAddress(value?: string): string {
  return value ? `${value.slice(0, 8)}...${value.slice(-6)}` : 'N/A';
}

export default function StageTimeline({ blocks, recalled = false }: { blocks: Block[]; recalled?: boolean }) {
  return <div className="space-y-4">
    {recalled && <div role="status" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">Lô hàng đã bị thu hồi. Hệ thống khóa cập nhật các chặng tiếp theo.</div>}
    {(['GIEO_TRONG', 'THU_HOACH', 'DONG_GOI', 'PHAN_PHOI'] as Stage[]).map((stage, i) => {
      const block = blocks.find((item) => item.stage === stage);
      return <div key={stage} className="relative flex gap-4">
        <div className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${block ? 'bg-[#16834b] text-white' : 'bg-slate-200 text-slate-400'}`}>{i + 1}</div>
        <div className="flex-1 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-semibold text-[#172033]">{labels[stage]}</h3>
            <span className="text-xs text-slate-400">{block ? new Date(block.timestamp).toLocaleString('vi-VN') : 'Chưa cập nhật'}</span>
          </div>
          {block ? <>
            <p className="mt-3 text-xs text-slate-500">Người ghi: <b>{block.actorUsername || 'N/A'}</b> · {block.actorRole || 'N/A'} · Ví: <span className="font-mono">{shortAddress(block.walletAddress)}</span></p>
            <pre className="mt-3 overflow-auto whitespace-pre-wrap text-xs leading-5 text-slate-600">{JSON.stringify(block.data, null, 2)}</pre>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-[11px]">
              <span className="rounded-full bg-[#eef8f2] px-2 py-1 font-semibold text-[#16834b]">Hash nội bộ: {block.hash.slice(0, 12)}...</span>
              {block.onChainStatus === 'CONFIRMED' && <span className="rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700">Đã xác nhận on-chain</span>}
              {block.onChainStatus === 'FAILED' && <span className="rounded-full bg-red-50 px-2 py-1 font-semibold text-red-700">On-chain thất bại</span>}
              {(!block.onChainStatus || block.onChainStatus === 'DISABLED') && <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-500">Chưa neo Smart Contract</span>}
              {block.onChainStatus === 'PENDING' && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">Đang chờ xác nhận</span>}
            </div>
            {block.onChainTxHash && <p className="mt-2 break-all text-xs text-slate-500">Transaction: <span className="font-mono">{block.onChainTxHash}</span>{block.onChainBlockNumber ? ` · Block #${block.onChainBlockNumber}` : ''}</p>}
            {block.onChainError && <p className="mt-2 text-xs text-amber-700">On-chain chưa ghi được: {block.onChainError}</p>}
          </> : <p className="mt-2 text-sm text-slate-400">Chặng này chưa có dữ liệu.</p>}
        </div>
      </div>;
    })}
  </div>;
}
