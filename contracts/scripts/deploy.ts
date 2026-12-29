import { ethers } from 'hardhat';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

async function main() {
  const factory = await ethers.getContractFactory('ProductTrace');
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();
  const signers = await ethers.getSigners();
  const participants = [
    { signer: signers[0], username: 'admin', role: 0 },
    { signer: signers[1], username: 'farmer', role: 1 },
    { signer: signers[2], username: 'packager', role: 2 },
    { signer: signers[3], username: 'logistics', role: 3 },
  ];
  for (const participant of participants.slice(1)) {
    const transaction = await contract.registerParticipant(
      participant.signer.address,
      participant.username,
      participant.role,
    );
    await transaction.wait();
  }
  const output = {
    address,
    chainId: 31337,
    rpcUrl: 'http://127.0.0.1:8545',
    abi: JSON.parse(factory.interface.formatJson()),
    participants: await Promise.all(participants.map(async ({ signer, username, role }) => ({
      username,
      role,
      address: signer.address,
    }))),
  };
  writeFileSync(join(__dirname, '..', 'deployment.local.json'), `${JSON.stringify(output, null, 2)}\n`);
  console.log(`ProductTrace deployed at ${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
