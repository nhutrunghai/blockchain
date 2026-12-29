import { expect } from 'chai';
import { ethers } from 'hardhat';

describe('ProductTrace wallet roles', () => {
  async function setup() {
    const [admin, farmer, packager, logistics, stranger] = await ethers.getSigners();
    const contract = await (await ethers.getContractFactory('ProductTrace')).deploy();
    await contract.waitForDeployment();
    await contract.registerParticipant(farmer.address, 'farmer', 1);
    await contract.registerParticipant(packager.address, 'packager', 2);
    await contract.registerParticipant(logistics.address, 'logistics', 3);
    return { contract, admin, farmer, packager, logistics, stranger };
  }

  const hash = (value: string) => ethers.keccak256(ethers.toUtf8Bytes(value));

  async function create(contract: any, farmer: any, code = 'LOT-001') {
    await contract.connect(farmer).createBatch(code, 'Arabica', hash(`${code}-seed`), 'farmer');
  }

  it('registers the deployer as admin and other role wallets', async () => {
    const { contract, admin, farmer, packager, logistics } = await setup();
    expect((await contract.getParticipant(admin.address)).role).to.equal(0n);
    expect((await contract.getParticipant(farmer.address)).role).to.equal(1n);
    expect((await contract.getParticipant(packager.address)).role).to.equal(2n);
    expect((await contract.getParticipant(logistics.address)).role).to.equal(3n);
  });

  it('rejects writes from an unregistered wallet', async () => {
    const { contract, stranger } = await setup();
    await expect(contract.connect(stranger).createBatch('LOT-X', 'X', hash('x'), 'stranger'))
      .to.be.revertedWith('Participant is not active');
  });

  it('allows only farmer to create a batch', async () => {
    const { contract, farmer, packager } = await setup();
    await create(contract, farmer);
    await expect(contract.connect(packager).createBatch('LOT-X', 'X', hash('x'), 'packager'))
      .to.be.revertedWith('Participant role is not authorized');
  });

  it('creates the first stage and stores the farmer wallet', async () => {
    const { contract, farmer } = await setup();
    await create(contract, farmer);
    const batch = await contract.getBatch('LOT-001');
    const stage = await contract.getStage('LOT-001', 0);
    expect(batch.exists).to.equal(true);
    expect(batch.stageCount).to.equal(1n);
    expect(batch.currentHolderAddress).to.equal(farmer.address);
    expect(stage.actorAddress).to.equal(farmer.address);
  });

  it('verifies the first stage hash', async () => {
    const { contract, farmer } = await setup();
    await create(contract, farmer);
    expect(await contract.verifyStageHash('LOT-001', 0, hash('LOT-001-seed'))).to.equal(true);
    expect(await contract.verifyStageHash('LOT-001', 0, hash('wrong'))).to.equal(false);
  });

  it('rejects duplicate batch codes', async () => {
    const { contract, farmer } = await setup();
    await create(contract, farmer);
    await expect(create(contract, farmer)).to.be.revertedWith('Batch already exists');
  });

  it('enforces stage order and role for harvesting', async () => {
    const { contract, farmer, packager } = await setup();
    await create(contract, farmer);
    await expect(contract.connect(packager).addStage('LOT-001', 'THU_HOACH', hash('x'), 'packager'))
      .to.be.revertedWith('Participant role is not authorized');
    await expect(contract.connect(farmer).addStage('LOT-001', 'DONG_GOI', hash('x'), 'farmer'))
      .to.be.revertedWith('Invalid stage order');
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('harvest'), 'farmer');
  });

  it('allows packager to add packaging stage', async () => {
    const { contract, farmer, packager } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('harvest'), 'farmer');
    await contract.connect(packager).addStage('LOT-001', 'DONG_GOI', hash('package'), 'packager');
    expect((await contract.getBatch('LOT-001')).stageCount).to.equal(3n);
  });

  it('allows logistics to add distribution stage', async () => {
    const { contract, farmer, packager, logistics } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('harvest'), 'farmer');
    await contract.connect(packager).addStage('LOT-001', 'DONG_GOI', hash('package'), 'packager');
    await contract.connect(logistics).addStage('LOT-001', 'PHAN_PHOI', hash('distribution'), 'logistics');
    expect((await contract.getBatch('LOT-001')).stageCount).to.equal(4n);
  });

  it('rejects a fifth stage', async () => {
    const { contract, farmer, packager, logistics } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('h'), 'farmer');
    await contract.connect(packager).addStage('LOT-001', 'DONG_GOI', hash('p'), 'packager');
    await contract.connect(logistics).addStage('LOT-001', 'PHAN_PHOI', hash('d'), 'logistics');
    await expect(contract.connect(logistics).addStage('LOT-001', 'PHAN_PHOI', hash('again'), 'logistics'))
      .to.be.revertedWith('All stages completed');
  });

  it('allows admin to add an emergency stage but records admin wallet', async () => {
    const { contract, admin, farmer } = await setup();
    await create(contract, farmer);
    await contract.connect(admin).addStage('LOT-001', 'THU_HOACH', hash('h'), 'admin');
    expect((await contract.getStage('LOT-001', 1)).actorAddress).to.equal(admin.address);
  });

  it('proposes and accepts handover with the intended wallet', async () => {
    const { contract, farmer, packager } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('h'), 'farmer');
    await contract.connect(farmer).proposeHandover('LOT-001', packager.address);
    await expect(contract.connect(farmer).acceptHandover('LOT-001')).to.be.revertedWith('Wrong recipient');
    await contract.connect(packager).acceptHandover('LOT-001');
    expect((await contract.getBatch('LOT-001')).currentHolderAddress).to.equal(packager.address);
  });

  it('rejects handover to an inactive wallet', async () => {
    const { contract, farmer, packager } = await setup();
    await contract.disableParticipant(packager.address);
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('h'), 'farmer');
    await expect(contract.connect(farmer).proposeHandover('LOT-001', packager.address))
      .to.be.revertedWith('Recipient is not active');
  });

  it('rejects self handover and duplicate pending handover', async () => {
    const { contract, farmer, packager, logistics } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('h'), 'farmer');
    await expect(contract.connect(farmer).proposeHandover('LOT-001', farmer.address))
      .to.be.revertedWith('Self handover');
    await contract.connect(farmer).proposeHandover('LOT-001', packager.address);
    await expect(contract.connect(farmer).proposeHandover('LOT-001', logistics.address))
      .to.be.revertedWith('Handover pending');
  });

  it('rejects actions for an unknown batch', async () => {
    const { contract, farmer, packager } = await setup();
    await expect(contract.connect(farmer).addStage('MISSING', 'THU_HOACH', hash('x'), 'farmer'))
      .to.be.revertedWith('Batch does not exist');
    await expect(contract.connect(farmer).proposeHandover('MISSING', packager.address))
      .to.be.revertedWith('Batch does not exist');
  });

  it('allows admin to recall a batch', async () => {
    const { contract, admin, farmer } = await setup();
    await create(contract, farmer);
    await contract.connect(admin).recallBatch('LOT-001', 'admin', 'quality issue');
    expect((await contract.getBatch('LOT-001')).recalled).to.equal(true);
  });

  it('rejects recall by non-admin', async () => {
    const { contract, farmer } = await setup();
    await create(contract, farmer);
    await expect(contract.connect(farmer).recallBatch('LOT-001', 'farmer', 'bad'))
      .to.be.revertedWith('Only admin can perform this action');
  });

  it('rejects all writes after recall', async () => {
    const { contract, admin, farmer } = await setup();
    await create(contract, farmer);
    await contract.connect(admin).recallBatch('LOT-001', 'admin', 'quality issue');
    await expect(contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('x'), 'farmer'))
      .to.be.revertedWith('Batch is recalled');
  });

  it('disables a participant', async () => {
    const { contract, farmer } = await setup();
    await contract.disableParticipant(farmer.address);
    await expect(contract.connect(farmer).createBatch('LOT-X', 'X', hash('x'), 'farmer'))
      .to.be.revertedWith('Participant is not active');
  });

  it('moves the current holder to the role that records each stage', async () => {
    const { contract, farmer, packager, logistics } = await setup();
    await create(contract, farmer);
    await contract.connect(farmer).addStage('LOT-001', 'THU_HOACH', hash('h'), 'farmer');
    expect((await contract.getBatch('LOT-001')).currentHolderAddress).to.equal(farmer.address);
    await contract.connect(packager).addStage('LOT-001', 'DONG_GOI', hash('p'), 'packager');
    expect((await contract.getBatch('LOT-001')).currentHolderAddress).to.equal(packager.address);
    await contract.connect(logistics).addStage('LOT-001', 'PHAN_PHOI', hash('d'), 'logistics');
    expect((await contract.getBatch('LOT-001')).currentHolderAddress).to.equal(logistics.address);
  });
});
