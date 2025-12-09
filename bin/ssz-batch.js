#!/usr/bin/env node
const fs = require('fs');
const { sszBatchVerify, TypeKind } = require('../dist/src/index.js');

const args = process.argv.slice(2);
if (args.length < 1 || args[0] === '--help') {
  console.log('Usage: ssz-batch <batch-spec.json>');
  console.log('\nBatch spec format:');
  console.log('[{ "file": "data.ssz", "type": "type.json", "expectedRoot": "0x..." }, ...]');
  process.exit(args[0] === '--help' ? 0 : 1);
}

try {
  const spec = JSON.parse(fs.readFileSync(args[0], 'utf8'));
  const items = spec.map(s => ({
    td: JSON.parse(fs.readFileSync(s.type, 'utf8')),
    bytes: new Uint8Array(fs.readFileSync(s.file)),
    expectedRoot: Buffer.from(s.expectedRoot.replace('0x', ''), 'hex')
  }));

  const results = sszBatchVerify(items);
  let passed = 0, failed = 0;

  results.forEach(r => {
    if (r.success) {
      passed++;
      console.log(`✓ Item ${r.index}: PASS`);
    } else {
      failed++;
      console.log(`✗ Item ${r.index}: FAIL ${r.error ? `(${r.error}: ${r.msg})` : '(root mismatch)'}`);
    }
  });

  console.log(`\nTotal: ${results.length}, Passed: ${passed}, Failed: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
} catch (e) {
  console.error('Error:', e.message);
  process.exit(1);
}
