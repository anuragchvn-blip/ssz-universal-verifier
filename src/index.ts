import { TypeDesc, TypeKind, SszError } from './types.js';
import { parseToRanges } from './sszParser.js';
import { streamChunksFromSlice, streamChunksFromReader } from './chunker.js';
import { computeRootFromChunks } from './merkle.js';

export type { TypeDesc };
export { TypeKind, SszError };

export function sszStreamRootFromSlice(
  td: TypeDesc,
  bytes: Uint8Array
): { root: Uint8Array } | { error: SszError; msg: string } {
  const parsed = parseToRanges(td, bytes);
  if (parsed.error !== SszError.None) return { error: parsed.error, msg: parsed.msg };

  const chunkGen = streamChunksFromSlice(bytes, parsed.ranges);
  let mixinLength: number | undefined = undefined;

  if (td.kind === TypeKind.List) {
    mixinLength = parsed.ranges.length;
  } else if (td.kind === TypeKind.Bitlist && bytes.length > 0) {
    const lastByte = bytes[bytes.length - 1];
    let bitLen = (bytes.length - 1) * 8;
    let sentinel = lastByte;
    while (sentinel > 1) {
      bitLen++;
      sentinel >>= 1;
    }
    mixinLength = bitLen;
  }

  return computeRootFromChunks(chunkGen, mixinLength);
}

export function sszStreamRootFromReader(
  td: TypeDesc,
  reader: (buf: Uint8Array) => number
): { root: Uint8Array } | { error: SszError; msg: string } {
  const chunks: Uint8Array[] = [];
  const buf = new Uint8Array(16384);
  let totalLen = 0;

  while (true) {
    const n = reader(buf);
    if (n === 0) break;
    chunks.push(buf.slice(0, n));
    totalLen += n;
  }

  const allBytes = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    allBytes.set(chunk, offset);
    offset += chunk.length;
  }

  return sszStreamRootFromSlice(td, allBytes);
}

// V2: Batch verification for multiple inputs
export function sszBatchVerify(
  items: Array<{ td: TypeDesc; bytes: Uint8Array; expectedRoot: Uint8Array }>
): Array<{ index: number; success: boolean; error?: SszError; msg?: string }> {
  return items.map((item, index) => {
    const result = sszStreamRootFromSlice(item.td, item.bytes);
    if ('error' in result) return { index, success: false, error: result.error, msg: result.msg };
    const match = result.root.length === item.expectedRoot.length && 
                  result.root.every((v, i) => v === item.expectedRoot[i]);
    return { index, success: match };
  });
}
