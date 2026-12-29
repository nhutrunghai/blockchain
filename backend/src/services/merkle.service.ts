import crypto from 'crypto';

export interface MerkleProofItem { hash: string; position: 'left' | 'right'; }

function hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function canonicalTransaction(transaction: unknown): string {
  const canonicalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (value && typeof value === 'object') return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((result, key) => {
      result[key] = canonicalize((value as Record<string, unknown>)[key]);
      return result;
    }, {});
    return value;
  };
  return JSON.stringify(canonicalize(transaction));
}

export function transactionHash(transaction: unknown): string {
  return hash(canonicalTransaction(transaction));
}

export function merkleRoot(transactions: unknown[]): string {
  if (!transactions.length) return hash('');
  let level = transactions.map(transactionHash);
  while (level.length > 1) {
    const next: string[] = [];
    for (let index = 0; index < level.length; index += 2) {
      const left = level[index];
      const right = level[index + 1] || left;
      next.push(hash(left + right));
    }
    level = next;
  }
  return level[0];
}

export function merkleProof(transactions: unknown[], transactionIndex: number): MerkleProofItem[] {
  if (transactionIndex < 0 || transactionIndex >= transactions.length) throw new Error('Transaction index không hợp lệ.');
  const proof: MerkleProofItem[] = [];
  let index = transactionIndex;
  let level = transactions.map(transactionHash);
  while (level.length > 1) {
    const isRight = index % 2 === 1;
    const siblingIndex = isRight ? index - 1 : index + 1;
    proof.push({ hash: level[siblingIndex] || level[index], position: isRight ? 'left' : 'right' });
    const next: string[] = [];
    for (let cursor = 0; cursor < level.length; cursor += 2) next.push(hash(level[cursor] + (level[cursor + 1] || level[cursor])));
    index = Math.floor(index / 2);
    level = next;
  }
  return proof;
}

export function verifyMerkleProof(transaction: unknown, proof: MerkleProofItem[], root: string): boolean {
  let current = transactionHash(transaction);
  for (const item of proof) current = item.position === 'left' ? hash(item.hash + current) : hash(current + item.hash);
  return current === root;
}
