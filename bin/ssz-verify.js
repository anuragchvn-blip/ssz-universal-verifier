#!/usr/bin/env node
const fs = require('fs');
const { sszStreamRootFromSlice } = require('../dist/src/index.js');

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help')) {
  console.log('SSZ Universal Verifier v2.0.0');
  console.log('\nUsage: ssz-verify --file <path> --type <type.json> [--expected <root>] [--verbose]');
  console.log('\nOptions:');
  console.log('  --file <path>        Input SSZ file');
  console.log('  --type <type.json>   Type descriptor JSON');
  console.log('  --expected <root>    Expected root hash (hex)');
  console.log('  --verbose            Show detailed output');
  process.exit(0);
}

let filePath = '', typePath = '', expectedRoot = '', verbose = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--file') filePath = args[i + 1];
  if (args[i] === '--type') typePath = args[i + 1];
  if (args[i] === '--expected') expectedRoot = args[i + 1];
  if (args[i] === '--verbose') verbose = true;
}

if (!filePath || !typePath) {
  console.error('Error: --file and --type are required');
  process.exit(1);
}

try {
  const start = Date.now();
  const fileBuf = fs.readFileSync(filePath);
  const typeJson = JSON.parse(fs.readFileSync(typePath, 'utf8'));
  
  if (verbose) console.log(`Processing ${filePath} (${fileBuf.length} bytes)...`);
  
  const result = sszStreamRootFromSlice(typeJson, new Uint8Array(fileBuf));
  
  if ('root' in result) {
    const rootHex = Buffer.from(result.root).toString('hex');
    if (expectedRoot) {
      const match = rootHex === expectedRoot.replace('0x', '');
      console.log(match ? '✓ PASS' : '✗ FAIL');
      if (verbose || !match) console.log(`Computed: ${rootHex}`);
      if (verbose || !match) console.log(`Expected: ${expectedRoot}`);
      process.exit(match ? 0 : 1);
    } else {
      console.log(rootHex);
      if (verbose) console.log(`Time: ${Date.now() - start}ms`);
      process.exit(0);
    }
  } else {
    console.error(`Error ${result.error}: ${result.msg}`);
    process.exit(1);
  }
} catch (e) {
  console.error('Error:', e.message);
  process.exit(1);
}
