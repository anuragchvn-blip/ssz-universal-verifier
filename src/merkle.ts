import { hashLeaf, hashParent } from './hash.js';
import { SszError } from './types.js';

/* V2: Optimized incremental merkleizer with reduced allocations */

export function computeRootFromChunks(
  chunkGen: Generator<Uint8Array | { error: SszError; msg: string }>,
  mixinLength?: number
): { root: Uint8Array } | { error: SszError; msg: string } {
  const stack: Uint8Array[] = [];
  const heights: number[] = [];

  for (const item of chunkGen) {
    if ('error' in item) return item;
    pushAndMerge(stack, heights, item, 0);
  }

  if (stack.length === 0) {
    const zeroHash = new Uint8Array(32);
    return mixinLength !== undefined ? { root: mixinLengthRoot(zeroHash, mixinLength) } : { root: zeroHash };
  }

  while (stack.length > 1) {
    const right = stack.pop()!, rh = heights.pop()!;
    const left = stack.pop()!, lh = heights.pop()!;
    pushAndMerge(stack, heights, hashParent(left, right), Math.max(lh, rh) + 1);
  }

  return { root: mixinLength !== undefined ? mixinLengthRoot(stack[0], mixinLength) : stack[0] };
}

function pushAndMerge(stack: Uint8Array[], heights: number[], hash: Uint8Array, h: number): void {
  stack.push(hash);
  heights.push(h);
  while (stack.length >= 2 && heights[heights.length - 1] === heights[heights.length - 2]) {
    const right = stack.pop()!, rh = heights.pop()!;
    const left = stack.pop()!; heights.pop();
    const parent = hashParent(left, right);
    stack.push(parent);
    heights.push(rh + 1);
  }
}

function mixinLengthRoot(root: Uint8Array, length: number): Uint8Array {
  const lengthBuf = new Uint8Array(32);
  lengthBuf[0] = length & 0xff;
  lengthBuf[1] = (length >>> 8) & 0xff;
  lengthBuf[2] = (length >>> 16) & 0xff;
  lengthBuf[3] = (length >>> 24) & 0xff;
  return hashParent(root, lengthBuf);
}
