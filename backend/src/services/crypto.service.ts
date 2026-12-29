import crypto from 'crypto';
import { env } from '../config/env';

let fallbackKeys: { privateKey: crypto.KeyObject; publicKey: string } | undefined;

function getKeyPair(): { privateKey: crypto.KeyObject; publicKey: string } {
  if (env.signaturePrivateKey) {
    const privateKey = crypto.createPrivateKey(env.signaturePrivateKey);
    const publicKey = env.signaturePublicKey || crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString();
    return { privateKey, publicKey };
  }
  if (!fallbackKeys) {
    const generated = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    fallbackKeys = { privateKey: crypto.createPrivateKey(generated.privateKey), publicKey: generated.publicKey };
  }
  return fallbackKeys;
}

export function signHash(hash: string): { signature: string; publicKey: string } {
  const keys = getKeyPair();
  const signature = crypto.sign('RSA-SHA256', Buffer.from(hash), keys.privateKey).toString('base64');
  return { signature, publicKey: keys.publicKey };
}

export function verifySignature(hash: string, signature: string, publicKey: string): boolean {
  try {
    return crypto.verify('RSA-SHA256', Buffer.from(hash), publicKey, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}
