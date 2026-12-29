import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV ?? 'development';
const jwtSecret = process.env.JWT_SECRET ?? 'development-only-secret-change-me';

if (nodeEnv === 'production' && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must contain at least 32 characters in production.');
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGO_URI ?? 'mongodb://localhost:27017/agri_trace',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  jwtIssuer: process.env.JWT_ISSUER ?? 'agri-trace-api',
  jwtAudience: process.env.JWT_AUDIENCE ?? 'agri-trace-client',
  powDifficulty: Number(process.env.POW_DIFFICULTY ?? 3),
  signaturePrivateKey: process.env.SIGNATURE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  signaturePublicKey: process.env.SIGNATURE_PUBLIC_KEY?.replace(/\\n/g, '\n'),
  blockchainRpcUrl: process.env.BLOCKCHAIN_RPC_URL,
  blockchainPrivateKey: process.env.BLOCKCHAIN_PRIVATE_KEY,
  blockchainPrivateKeys: {
    ADMIN: process.env.BLOCKCHAIN_ADMIN_PRIVATE_KEY ?? process.env.BLOCKCHAIN_PRIVATE_KEY,
    FARMER: process.env.BLOCKCHAIN_FARMER_PRIVATE_KEY,
    PACKAGER: process.env.BLOCKCHAIN_PACKAGER_PRIVATE_KEY,
    LOGISTICS: process.env.BLOCKCHAIN_LOGISTICS_PRIVATE_KEY,
  },
  blockchainContractAddress: process.env.BLOCKCHAIN_CONTRACT_ADDRESS,
  blockchainDeploymentFile: process.env.BLOCKCHAIN_DEPLOYMENT_FILE ?? '/app/deployment.local.json',
};
