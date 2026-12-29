import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { app } from './app';
import { env } from './config/env';
import { User } from './models/user.model';
import { Batch } from './models/batch.model';
import { Block } from './models/block.model';
import { AuthUser } from './types';
import { blockchainAnchorService } from './services/blockchain-anchor.service';
import { blockchainService } from './services/blockchain.service';

type JsonBody = Record<string, unknown>;

async function requestJson(path: string, init: RequestInit = {}): Promise<{ status: number; body: JsonBody }> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, init);
    return { status: response.status, body: await response.json() as JsonBody };
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function authHeaders(user: AuthUser): HeadersInit {
  const token = jwt.sign(user, env.jwtSecret, {
    algorithm: 'HS256',
    audience: env.jwtAudience,
    issuer: env.jwtIssuer,
    expiresIn: '5m',
  });
  return { Authorization: `Bearer ${token}` };
}

function jsonInit(body: JsonBody, headers: HeadersInit = {}): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) };
}

test('health endpoint is public', async () => {
  const response = await requestJson('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('public trace never verifies an unanchored batch even with RPC enabled', async (t) => {
  const batchCode = 'LOT-001';
  const block = blockchainService.createBlock(0, batchCode, 'Rice', 'GIEO_TRONG', { seed: 'Rice' },
    { id: '1', username: 'admin', role: 'ADMIN' });
  t.mock.getter(blockchainAnchorService, 'enabled', () => true);
  t.mock.method(Batch, 'findOne', () => ({ lean: async () => ({ batchCode }) }));
  t.mock.method(Block, 'find', () => ({ sort: () => ({ lean: async () => [block] }) }));
  const response = await requestJson(`/api/public/trace/${batchCode}`);
  assert.equal(response.status, 200);
  assert.equal((response.body.onChain as JsonBody).isValid, false);
});

test('login returns a JWT with the expected user', async () => {
  const originalFindOne = (User as any).findOne;
  const passwordHash = await bcrypt.hash('secret-password', 4);
  (User as any).findOne = async () => ({
    id: 'farmer-1',
    username: 'farmer',
    role: 'FARMER',
    walletAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    passwordHash,
  });
  try {
    const response = await requestJson('/api/auth/login', jsonInit({ username: 'farmer', password: 'secret-password' }));
    assert.equal(response.status, 200);
    assert.equal((response.body.user as JsonBody).role, 'FARMER');
    assert.equal((response.body.user as JsonBody).walletAddress, '0x70997970C51812dc3A010C7d01b50e0d17dc79C8');
    assert.equal(typeof response.body.token, 'string');
  } finally {
    (User as any).findOne = originalFindOne;
  }
});

test('batch listing requires authentication', async () => {
  const response = await requestJson('/api/batches');
  assert.equal(response.status, 401);
});

test('farmer batch listing is scoped to the authenticated farmer', async () => {
  const originalBatchFind = (Batch as any).find;
  const originalBlockFind = (Block as any).find;
  let observedFilter: unknown;
  (Batch as any).find = (filter: unknown) => {
    observedFilter = filter;
    return { sort: () => ({ lean: async () => [{ _id: 'batch-1', batchCode: 'LOT-001', farmerId: 'farmer-1' }] }) };
  };
  (Block as any).find = () => ({ sort: () => ({ lean: async () => [] }) });
  try {
    const response = await requestJson('/api/batches', { headers: authHeaders({ id: 'farmer-1', username: 'farmer', role: 'FARMER' }) });
    assert.equal(response.status, 200);
    assert.deepEqual(observedFilter, { farmerId: 'farmer-1' });
    assert.equal((response.body as unknown as JsonBody[]).length, 1);
  } finally {
    (Batch as any).find = originalBatchFind;
    (Block as any).find = originalBlockFind;
  }
});

test('farmer cannot update a batch owned by another farmer', async () => {
  const originalFindOne = (Batch as any).findOne;
  (Batch as any).findOne = async () => ({ farmerId: 'farmer-2' });
  try {
    const response = await requestJson(
      '/api/batches/LOT-001/blocks',
      jsonInit({ stage: 'INVALID', data: {} }, authHeaders({ id: 'farmer-1', username: 'farmer', role: 'FARMER' })),
    );
    assert.equal(response.status, 403);
  } finally {
    (Batch as any).findOne = originalFindOne;
  }
});

test('logistics cannot update a batch that is not assigned to that account', async () => {
  const originalFindOne = (Batch as any).findOne;
  (Batch as any).findOne = async () => ({ farmerId: 'farmer-1', logisticsId: 'logistics-2' });
  try {
    const response = await requestJson(
      '/api/batches/LOT-001/blocks',
      jsonInit({ stage: 'DONG_GOI', data: { 'Cơ sở đóng gói': 'Kho A', 'Quy cách đóng gói': 'Hộp', 'Ngày đóng gói': '2026-01-01', 'Hạn sử dụng': '2026-02-01', 'Nhiệt độ kho lạnh': 4 } }, authHeaders({ id: 'logistics-1', username: 'logistics', role: 'LOGISTICS' })),
    );
    assert.equal(response.status, 403);
  } finally {
    (Batch as any).findOne = originalFindOne;
  }
});

test('JWT with the wrong audience is rejected', async () => {
  const token = jwt.sign({ id: 'admin-1', username: 'admin', role: 'ADMIN' }, env.jwtSecret, {
    algorithm: 'HS256', issuer: env.jwtIssuer, audience: 'wrong-client', expiresIn: '5m',
  });
  const response = await requestJson('/api/batches', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 401);
});

test('batch API rejects prototype-pollution keys', async () => {
  const response = await requestJson(
    '/api/batches',
    jsonInit(
      {
        batchCode: 'LOT-001',
        productName: 'Tomato',
        data: JSON.parse('{"__proto__":{"polluted":true}}'),
      },
      authHeaders({ id: 'farmer-1', username: 'farmer', role: 'FARMER' }),
    ),
  );
  assert.equal(response.status, 400);
});

test('batch API rejects a non-string logistics username', async () => {
  const response = await requestJson(
    '/api/batches',
    jsonInit(
      {
        batchCode: 'LOT-002',
        productName: 'Tomato',
        logisticsUsername: { nested: true },
        data: {
          'Giống cây': 'Cà chua bi',
          'Mã vùng trồng': 'VN-LD-001',
          'Tên trang trại': 'Trang trại A',
          'Ngày xuống giống': '2026-01-01',
          'Chứng nhận VietGAP': 'VG-001',
        },
      },
      authHeaders({ id: 'farmer-1', username: 'farmer', role: 'FARMER' }),
    ),
  );
  assert.equal(response.status, 400);
});
