import { Contract, JsonRpcProvider, Wallet, ethers } from 'ethers';
import { existsSync, readFileSync } from 'node:fs';
import { env } from '../config/env';
import { BlockData, Role, Stage } from '../types';

const abi = [
  'function createBatch(string,string,bytes32,string)',
  'function addStage(string,string,bytes32,string)',
  'function proposeHandover(string,address)',
  'function acceptHandover(string)',
  'function recallBatch(string,string,string)',
  'function verifyStageHash(string,uint256,bytes32) view returns (bool)',
  'function getBatch(string) view returns (bool,bool,string,string,address,uint256,uint256)',
  'function pendingHolder(string) view returns (string)',
  'event BatchRecalled(bytes32 indexed batchId,string batchCode,string actor,address actorAddress,string reason)',
];

export interface AnchorResult {
  enabled: boolean;
  txHash?: string;
  blockNumber?: number;
  contractAddress?: string;
  walletAddress?: string;
  status?: 'CONFIRMED' | 'FAILED' | 'DISABLED';
  error?: string;
}

export interface AnchorVerification {
  enabled: boolean;
  valid: boolean;
  reason?: string;
  contractAddress?: string;
}

export interface HandoverState {
  enabled: boolean;
  exists: boolean;
  recalled: boolean;
  currentHolder?: string;
  currentHolderAddress?: string;
  pendingHolder?: string;
  contractAddress?: string;
}

export interface RecallEvidence {
  recalledBy: string;
  recallReason: string;
  recallWalletAddress: string;
  recallTxHash: string;
  recallBlockNumber: number;
  recalledAt?: Date;
}

function sortObject(value: unknown): unknown {
  // Sap xep key de cung mot du lieu luon tao ra cung mot hash.
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = sortObject((value as Record<string, unknown>)[key]);
      return result;
    }, {});
  }
  return value;
}

function dataHash(data: BlockData): string {
  // Tao hash keccak256 tu du lieu chi tiet cua mot stage.
  return ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(sortObject(data))));
}

class BlockchainAnchorService {
  private readonly provider?: JsonRpcProvider;
  private readonly contract?: Contract;
  private readonly contractAddress?: string;
  private readonly privateKeys = new Map<Role, string>();

  constructor() {
    // Khoi tao ket noi blockchain va map private key theo tung role.
    if (!env.blockchainRpcUrl) return;
    this.provider = new JsonRpcProvider(env.blockchainRpcUrl);
    const deploymentAddress = this.readDeploymentAddress();
    this.contractAddress = deploymentAddress ?? env.blockchainContractAddress;
    if (!this.contractAddress) return;
    this.contract = new Contract(this.contractAddress, abi, this.provider);
    (Object.keys(env.blockchainPrivateKeys) as Role[]).forEach((role) => {
      const key = env.blockchainPrivateKeys[role];
      if (key) this.privateKeys.set(role, key);
    });
  }

  private readDeploymentAddress(): string | undefined {
    // Uu tien dia chi contract vua deploy trong deployment.local.json.
    try {
      if (!existsSync(env.blockchainDeploymentFile)) return undefined;
      const deployment = JSON.parse(readFileSync(env.blockchainDeploymentFile, 'utf8')) as { address?: unknown };
      return typeof deployment.address === 'string' && /^0x[a-fA-F0-9]{40}$/.test(deployment.address)
        ? deployment.address
        : undefined;
    } catch {
      return undefined;
    }
  }

  // Cho biet backend da ket noi duoc toi Smart Contract hay chua.
  get enabled(): boolean { return !!this.contract; }

  // Tra ve dia chi Smart Contract dang duoc backend su dung.
  get address(): string | undefined { return this.contractAddress; }

  // Cho controller dung chung cach tao hash voi blockchain.
  hashData(data: BlockData): string { return dataHash(data); }

  // Tra ve dia chi cong khai cua vi thuoc role, khong tra private key.
  walletAddress(role: Role): string | undefined {
    const key = this.privateKeys.get(role);
    return key ? new Wallet(key).address : undefined;
  }

  private async write(role: Role, action: (contract: Contract, nonce: number) => Promise<{ wait: () => Promise<{ blockNumber: number; status: number | null } | null>; hash: string }>): Promise<AnchorResult> {
    // Ham dung chung de chon vi, ky transaction, cho mining va tra bang chung.
    if (!this.contract) return { enabled: false, status: 'DISABLED' };
    const privateKey = this.privateKeys.get(role);
    if (!privateKey) return { enabled: true, status: 'FAILED', contractAddress: this.contractAddress, error: `Chưa cấu hình ví blockchain cho role ${role}.` };
    const wallet = new Wallet(privateKey, this.provider);
    try {
      if (!await this.contract.getDeployedCode()) throw new Error('Contract not deployed');
      const nonce = Number.parseInt(
        await this.provider!.send('eth_getTransactionCount', [wallet.address, 'pending']),
        16,
      );
      const transaction = await action(this.contract.connect(wallet) as Contract, nonce);
      const receipt = await transaction.wait();
      if (receipt?.status !== 1) throw new Error('Transaction not confirmed');
      return { enabled: true, status: 'CONFIRMED', txHash: transaction.hash, blockNumber: receipt.blockNumber, contractAddress: this.contractAddress, walletAddress: wallet.address };
    } catch (error) {
      console.warn('[blockchain-anchor]', error instanceof Error ? error.message : 'transaction failed');
      return { enabled: true, status: 'FAILED', contractAddress: this.contractAddress, walletAddress: wallet.address, error: 'Không xác nhận được giao dịch Smart Contract.' };
    }
  }

  createBatch(batchCode: string, productName: string, data: BlockData, actor: string, role: Role): Promise<AnchorResult> {
    // Ghi lo moi va stage GIEO_TRONG bang vi Farmer.
    return this.write(role, (contract, nonce) => contract.createBatch(batchCode, productName, dataHash(data), actor, { nonce }));
  }

  addStage(batchCode: string, stage: Stage, data: BlockData, actor: string, role: Role): Promise<AnchorResult> {
    // Ghi stage tiep theo bang vi cua role tuong ung.
    return this.write(role, (contract, nonce) => contract.addStage(batchCode, stage, dataHash(data), actor, { nonce }));
  }

  proposeHandover(batchCode: string, toHolderAddress: string, role: Role): Promise<AnchorResult> {
    // Gui de xuat ban giao tu ben dang giu sang ben tiep theo.
    return this.write(role, (contract, nonce) => contract.proposeHandover(batchCode, toHolderAddress, { nonce }));
  }

  acceptHandover(batchCode: string, role: Role): Promise<AnchorResult> {
    // Ben nhan ky transaction de xac nhan hoan tat ban giao.
    return this.write(role, (contract, nonce) => contract.acceptHandover(batchCode, { nonce }));
  }

  async getHandoverState(batchCode: string): Promise<HandoverState> {
    // Doc trang thai lo va thong tin ban giao tu blockchain.
    if (!this.contract) return { enabled: false, exists: false, recalled: false };
    try {
      const batch = await this.contract.getBatch(batchCode);
      const pendingHolder = await this.contract.pendingHolder(batchCode);
      return {
        enabled: true,
        exists: Boolean(batch[0]),
        recalled: Boolean(batch[1]),
        currentHolder: String(batch[3] || ''),
        currentHolderAddress: String(batch[4] || ''),
        pendingHolder: String(pendingHolder || ''),
        contractAddress: this.contractAddress,
      };
    } catch {
      return { enabled: true, exists: false, recalled: false, contractAddress: this.contractAddress };
    }
  }

  recall(batchCode: string, actor: string, reason: string, role: Role): Promise<AnchorResult> {
    // Gui giao dich thu hoi lo; thong thuong chi Admin duoc phep goi.
    return this.write(role, (contract, nonce) => contract.recallBatch(batchCode, actor, reason, { nonce }));
  }

  async getRecallEvidence(batchCode: string): Promise<RecallEvidence | undefined> {
    // Doc event BatchRecalled de lay bang chung thu hoi.
    if (!this.contract) return undefined;
    try {
      const batchId = ethers.keccak256(ethers.toUtf8Bytes(batchCode));
      const logs = await this.contract.queryFilter(this.contract.filters.BatchRecalled(batchId), 0, 'latest');
      const log = logs.at(-1) as unknown as {
        args?: readonly unknown[];
        transactionHash?: string;
        blockNumber?: number;
      } | undefined;
      if (!log?.args) return undefined;
      const block = log.blockNumber === undefined ? null : await this.provider?.getBlock(log.blockNumber);
      return {
        recalledBy: String(log.args[2] || ''),
        recallWalletAddress: String(log.args[3] || ''),
        recallReason: String(log.args[4] || ''),
        recallTxHash: String(log.transactionHash || ''),
        recallBlockNumber: Number(log.blockNumber || 0),
        recalledAt: block?.timestamp ? new Date(block.timestamp * 1000) : undefined,
      };
    } catch {
      return undefined;
    }
  }

  // Hash lai du lieu hien tai va so sanh voi hash tren Smart Contract.
  async verify(batchCode: string, index: number, data: BlockData): Promise<AnchorVerification> {
    if (!this.contract) return { enabled: false, valid: false, reason: 'Chưa cấu hình Smart Contract local.' };
    try {
      const valid = await this.contract.verifyStageHash(batchCode, index, dataHash(data));
      return { enabled: true, valid, contractAddress: this.contractAddress, reason: valid ? undefined : 'Hash dữ liệu không khớp bản ghi on-chain.' };
    } catch {
      return { enabled: true, valid: false, contractAddress: this.contractAddress, reason: 'Không thể đọc Smart Contract.' };
    }
  }
}

export const blockchainAnchorService = new BlockchainAnchorService();
