// Reusable EIP-191 Signed Evaluation Pool Uploader for Telegraph Protocol Season II Part 2
// Usage: TELEGRAPH_EVAL_PK=0x... node eval-pool/upload-evalpool.mjs <INTENT_ID> <JSONL_FILE> [--dry-run]
import crypto from 'node:crypto';
import fs from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';

const NODE = process.env.TELEGRAPH_NODE || 'https://devnode.telegraphprotocol.com';
const CHAIN_ID = process.env.TELEGRAPH_CHAIN_ID || '11155111';
const pk = process.env.TELEGRAPH_EVAL_PK;
const [, , intentId, filePath, flag] = process.argv;
if (!intentId || !filePath || !pk) {
  console.error('Usage: TELEGRAPH_EVAL_PK=0x... node eval-pool/upload-evalpool.mjs <INTENT_ID> <JSONL_FILE> [--dry-run]');
  process.exit(1);
}
const rawBytes = fs.readFileSync(filePath);
const account = privateKeyToAccount(pk);
const bodySha256 = crypto.createHash('sha256').update(rawBytes).digest('hex');
const nonce = crypto.randomBytes(16).toString('hex');
const message = [
  'Telegraph eval-pool submission v1',
  `intent_id: ${intentId}`,
  `body_sha256: ${bodySha256}`,
  `nonce: ${nonce}`,
  `chain_id: ${CHAIN_ID}`,
].join('\n');
const signature = await account.signMessage({ message });
if (flag === '--dry-run') {
  console.log('DRY RUN OK:', { intentId, submitter: account.address, bodySha256 });
  process.exit(0);
}
const resp = await fetch(`${NODE}/api/evalpool/submissions?intent_id=${encodeURIComponent(intentId)}&submitter=${account.address}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-ndjson', 'X-Evalpool-Signature': signature, 'X-Evalpool-Nonce': nonce },
  body: rawBytes,
});
console.log('HTTP', resp.status, await resp.text());
