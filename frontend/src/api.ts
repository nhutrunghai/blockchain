import { AuditLogsResponse, Batch, BlockchainHealthResponse, DataMap, MiningAnalyticsResponse, PublicBatch, Stage, TraceResponse, User, VerificationResponse } from './types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('agri_token');
  const response = await fetch(`${API_URL}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || 'Có lỗi xảy ra.');
  return body as T;
}
export const api = {
  login: (username: string, password: string) => request<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  trace: (code: string) => request<TraceResponse>(`/public/trace/${encodeURIComponent(code)}`),
  publicBatches: () => request<PublicBatch[]>('/public/batches'),
  batches: () => request<Batch[]>('/batches'),
  createBatch: (batchCode: string, productName: string, data: DataMap, packagerUsername?: string, logisticsUsername?: string) => request<{ batch: Batch; block: unknown }>('/batches', { method: 'POST', body: JSON.stringify({ batchCode, productName, data, ...(packagerUsername ? { packagerUsername } : {}), ...(logisticsUsername ? { logisticsUsername } : {}) }) }),
  addBlock: (batchCode: string, stage: Stage, data: DataMap) => request<{ block: unknown }>(`/batches/${encodeURIComponent(batchCode)}/blocks`, { method: 'POST', body: JSON.stringify({ stage, data }) }),
  recallBatch: (batchCode: string, reason: string) => request<{ onChain: unknown }>(`/batches/${encodeURIComponent(batchCode)}/recall`, { method: 'POST', body: JSON.stringify({ reason }) }),
  proposeHandover: (batchCode: string, toHolder: string) => request<{ onChain: unknown }>(`/batches/${encodeURIComponent(batchCode)}/handover`, { method: 'POST', body: JSON.stringify({ toHolder }) }),
  acceptHandover: (batchCode: string) => request<{ onChain: unknown }>(`/batches/${encodeURIComponent(batchCode)}/handover/accept`, { method: 'POST' }),
  tamper: (id: string, data: DataMap) => request<{ block: unknown }>(`/demo/tamper/${id}`, { method: 'PATCH', body: JSON.stringify({ data }) }),
  restore: (id: string) => request<{ block: unknown }>(`/demo/restore/${id}`, { method: 'PATCH' }),
  auditLogs: () => request<AuditLogsResponse>('/audit-logs'),
  merkleProof: (batchCode: string, index: number) => request<{ merkleRoot: string; proof: { hash: string; position: 'left' | 'right' }[]; verified: boolean }>(`/public/trace/${encodeURIComponent(batchCode)}/blocks/${index}/merkle-proof`),
  miningAnalytics: () => request<MiningAnalyticsResponse>('/blockchain/mining-analytics'),
  blockchainHealth: () => request<BlockchainHealthResponse>('/blockchain/health'),
  verifyTransaction: (params: { batchCode?: string; blockIndex?: string; hash?: string }) => request<VerificationResponse>(`/public/verify-transaction?${new URLSearchParams(Object.entries(params).filter(([, value]) => value))}`),
};
