#!/usr/bin/env node
const fs = require('fs');
const { sszStreamRootFromSlice, TypeKind } = require('../dist/src/index.js');

const args = process.argv.slice(2);
if (args.length < 2 || args.includes('--help')) {
  console.log('Usage: ssz-benchmark --file <path> --type <type.json> [--iterations <n>]');
  process.exit(args.includes('--help') ? 0 : 1);
}

let filePath = '', typePath = '', iterations = 1000;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--file') filePath = args[i + 1];
  if (args[i] === '--type') typePath = args[i + 1];
  if (args[i] === '--iterations') iterations = parseInt(args[i + 1]);
}

try {
  const bytes = new Uint8Array(fs.readFileSync(filePath));
  const td = JSON.parse(fs.readFileSync(typePath, 'utf8'));
  
  // Warmup
  for (let i = 0; i < 10; i++) sszStreamRootFromSlice(td, bytes);

  const start = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    const result = sszStreamRootFromSlice(td, bytes);
    if ('error' in result) throw new Error(`Verification failed: ${result.msg}`);
  }
  const end = process.hrtime.bigint();

  const totalMs = Number(end - start) / 1_000_000;
  const perOp = totalMs / iterations;
  const throughput = (bytes.length * iterations) / (totalMs / 1000) / (1024 * 1024);

  console.log(`File: ${filePath} (${bytes.length} bytes)`);
  console.log(`Iterations: ${iterations}`);
  console.log(`Total time: ${totalMs.toFixed(2)} ms`);
  console.log(`Per operation: ${perOp.toFixed(4)} ms`);
  console.log(`Throughput: ${throughput.toFixed(2)} MB/s`);
  console.log(`Ops/sec: ${(1000 / perOp).toFixed(0)}`);
} catch (e) {
  console.error('Error:', e.message);
  process.exit(1);
}
