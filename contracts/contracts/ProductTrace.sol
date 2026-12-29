// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract ProductTrace {
    enum Role { ADMIN, FARMER, PACKAGER, LOGISTICS }

    struct Participant {
        bool active;
        string username;
        Role role;
    }

    struct StageRecord {
        string stage;
        bytes32 dataHash;
        string actor;
        address actorAddress;
        uint256 timestamp;
    }

    struct BatchRecord {
        bool exists;
        bool recalled;
        string productName;
        string currentHolder;
        address currentHolderAddress;
        uint256 createdAt;
        StageRecord[] stages;
        string pending;
        address pendingAddress;
    }

    address public immutable operator;
    mapping(address => Participant) private participants;
    mapping(bytes32 => BatchRecord) private batches;

    event ParticipantRegistered(address indexed account, string username, Role role);
    event ParticipantDisabled(address indexed account);
    event BatchCreated(bytes32 indexed batchId, string batchCode, string productName, bytes32 dataHash, string actor, address actorAddress);
    event StageAdded(bytes32 indexed batchId, string batchCode, string stage, bytes32 dataHash, string actor, address actorAddress, uint256 timestamp);
    event HandoverProposed(bytes32 indexed batchId, string batchCode, string fromHolder, address fromAddress, string toHolder, address toAddress);
    event HandoverAccepted(bytes32 indexed batchId, string batchCode, string holder, address holderAddress);
    event BatchRecalled(bytes32 indexed batchId, string batchCode, string actor, address actorAddress, string reason);

    modifier onlyOperator() {
        require(msg.sender == operator, "Only operator can write");
        _;
    }

    modifier onlyActiveParticipant() {
        require(participants[msg.sender].active, "Participant is not active");
        _;
    }

    modifier onlyRole(Role requiredRole) {
        require(participants[msg.sender].active, "Participant is not active");
        require(participants[msg.sender].role == requiredRole, "Participant role is not authorized");
        _;
    }

    modifier onlyAdminOrActive() {
        require(participants[msg.sender].active, "Participant is not active");
        require(participants[msg.sender].role == Role.ADMIN, "Only admin can perform this action");
        _;
    }

    constructor() {
        operator = msg.sender;
        participants[msg.sender] = Participant(true, "admin", Role.ADMIN);
        emit ParticipantRegistered(msg.sender, "admin", Role.ADMIN);
    }

    function _id(string calldata batchCode) internal pure returns (bytes32) {
        return keccak256(bytes(batchCode));
    }

    function _active(bytes32 batchId) private view returns (BatchRecord storage batch) {
        batch = batches[batchId];
        require(batch.exists, "Batch does not exist");
        require(!batch.recalled, "Batch is recalled");
    }

    function registerParticipant(address account, string calldata username, Role role) external onlyOperator {
        require(account != address(0), "Invalid participant address");
        require(bytes(username).length != 0, "Empty username");
        participants[account] = Participant(true, username, role);
        emit ParticipantRegistered(account, username, role);
    }

    function disableParticipant(address account) external onlyOperator {
        require(participants[account].active, "Participant is not active");
        participants[account].active = false;
        emit ParticipantDisabled(account);
    }

    function getParticipant(address account) external view returns (bool active, string memory username, Role role) {
        Participant storage participant = participants[account];
        return (participant.active, participant.username, participant.role);
    }

    function pendingHolder(string calldata batchCode) external view returns (string memory) {
        return batches[_id(batchCode)].pending;
    }

    function createBatch(
        string calldata batchCode,
        string calldata productName,
        bytes32 dataHash,
        string calldata actor
    ) external onlyRole(Role.FARMER) {
        bytes32 batchId = _id(batchCode);
        require(!batches[batchId].exists, "Batch already exists");
        require(bytes(actor).length != 0, "Empty actor");
        BatchRecord storage batch = batches[batchId];
        batch.exists = true;
        batch.productName = productName;
        batch.currentHolder = actor;
        batch.currentHolderAddress = msg.sender;
        batch.createdAt = block.timestamp;
        batch.stages.push(StageRecord("GIEO_TRONG", dataHash, actor, msg.sender, block.timestamp));
        emit BatchCreated(batchId, batchCode, productName, dataHash, actor, msg.sender);
    }

    function addStage(
        string calldata batchCode,
        string calldata stage,
        bytes32 dataHash,
        string calldata actor
    ) external onlyActiveParticipant {
        bytes32 batchId = _id(batchCode);
        BatchRecord storage batch = _active(batchId);
        uint256 index = batch.stages.length;
        require(index < 4, "All stages completed");
        bytes32 expected = index == 1 ? keccak256("THU_HOACH")
            : index == 2 ? keccak256("DONG_GOI")
            : keccak256("PHAN_PHOI");
        require(keccak256(bytes(stage)) == expected, "Invalid stage order");
        Role requiredRole = index == 1 ? Role.FARMER
            : index == 2 ? Role.PACKAGER
            : Role.LOGISTICS;
        require(participants[msg.sender].role == Role.ADMIN || participants[msg.sender].role == requiredRole,
            "Participant role is not authorized");
        require(bytes(actor).length != 0, "Empty actor");
        batch.stages.push(StageRecord(stage, dataHash, actor, msg.sender, block.timestamp));
        if (participants[msg.sender].role != Role.ADMIN) {
            batch.currentHolder = participants[msg.sender].username;
            batch.currentHolderAddress = msg.sender;
        }
        emit StageAdded(batchId, batchCode, stage, dataHash, actor, msg.sender, block.timestamp);
    }

    function proposeHandover(string calldata batchCode, address toHolder) external onlyActiveParticipant {
        bytes32 batchId = _id(batchCode);
        BatchRecord storage batch = _active(batchId);
        require(bytes(batch.pending).length == 0, "Handover pending");
        require(msg.sender == batch.currentHolderAddress || participants[msg.sender].role == Role.ADMIN,
            "Not current holder");
        require(toHolder != address(0), "Empty recipient");
        require(toHolder != msg.sender, "Self handover");
        require(participants[toHolder].active, "Recipient is not active");
        if (participants[msg.sender].role == Role.FARMER) {
            require(batch.stages.length >= 2, "Harvest stage required");
            require(participants[toHolder].role == Role.PACKAGER, "Invalid handover recipient");
        } else if (participants[msg.sender].role == Role.PACKAGER) {
            require(batch.stages.length >= 3, "Packaging stage required");
            require(participants[toHolder].role == Role.LOGISTICS, "Invalid handover recipient");
        }
        batch.pending = participants[toHolder].username;
        batch.pendingAddress = toHolder;
        emit HandoverProposed(batchId, batchCode, batch.currentHolder, msg.sender, participants[toHolder].username, toHolder);
    }

    function acceptHandover(string calldata batchCode) external onlyActiveParticipant {
        bytes32 batchId = _id(batchCode);
        BatchRecord storage batch = _active(batchId);
        require(batch.pendingAddress != address(0), "No pending handover");
        require(msg.sender == batch.pendingAddress, "Wrong recipient");
        batch.currentHolder = participants[msg.sender].username;
        batch.currentHolderAddress = msg.sender;
        delete batch.pending;
        delete batch.pendingAddress;
        emit HandoverAccepted(batchId, batchCode, participants[msg.sender].username, msg.sender);
    }

    function recallBatch(string calldata batchCode, string calldata actor, string calldata reason) external onlyAdminOrActive {
        bytes32 batchId = _id(batchCode);
        BatchRecord storage batch = _active(batchId);
        require(bytes(actor).length != 0, "Empty actor");
        batch.recalled = true;
        delete batch.pending;
        delete batch.pendingAddress;
        emit BatchRecalled(batchId, batchCode, actor, msg.sender, reason);
    }

    function verifyStageHash(string calldata batchCode, uint256 index, bytes32 expectedHash) external view returns (bool) {
        bytes32 batchId = _id(batchCode);
        BatchRecord storage batch = batches[batchId];
        return batch.exists && index < batch.stages.length && batch.stages[index].dataHash == expectedHash;
    }

    function getBatch(string calldata batchCode) external view returns (
        bool exists,
        bool recalled,
        string memory productName,
        string memory currentHolder,
        address currentHolderAddress,
        uint256 createdAt,
        uint256 stageCount
    ) {
        BatchRecord storage batch = batches[_id(batchCode)];
        return (batch.exists, batch.recalled, batch.productName, batch.currentHolder, batch.currentHolderAddress, batch.createdAt, batch.stages.length);
    }

    function getStage(string calldata batchCode, uint256 index) external view returns (
        string memory stage,
        bytes32 dataHash,
        string memory actor,
        address actorAddress,
        uint256 timestamp
    ) {
        StageRecord storage record = batches[_id(batchCode)].stages[index];
        return (record.stage, record.dataHash, record.actor, record.actorAddress, record.timestamp);
    }
}
