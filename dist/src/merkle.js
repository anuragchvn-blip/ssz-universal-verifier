"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeRootFromChunks = computeRootFromChunks;
const hash_js_1 = require("./hash.js");
/* V2: Optimized incremental merkleizer with reduced allocations */
function computeRootFromChunks(chunkGen, mixinLength) {
    const stack = [];
    const heights = [];
    for (const item of chunkGen) {
        if ('error' in item)
            return item;
        pushAndMerge(stack, heights, item, 0);
    }
    if (stack.length === 0) {
        const zeroHash = new Uint8Array(32);
        return mixinLength !== undefined ? { root: mixinLengthRoot(zeroHash, mixinLength) } : { root: zeroHash };
    }
    while (stack.length > 1) {
        const right = stack.pop(), rh = heights.pop();
        const left = stack.pop(), lh = heights.pop();
        pushAndMerge(stack, heights, (0, hash_js_1.hashParent)(left, right), Math.max(lh, rh) + 1);
    }
    return { root: mixinLength !== undefined ? mixinLengthRoot(stack[0], mixinLength) : stack[0] };
}
function pushAndMerge(stack, heights, hash, h) {
    stack.push(hash);
    heights.push(h);
    while (stack.length >= 2 && heights[heights.length - 1] === heights[heights.length - 2]) {
        const right = stack.pop(), rh = heights.pop();
        const left = stack.pop();
        heights.pop();
        const parent = (0, hash_js_1.hashParent)(left, right);
        stack.push(parent);
        heights.push(rh + 1);
    }
}
function mixinLengthRoot(root, length) {
    const lengthBuf = new Uint8Array(32);
    lengthBuf[0] = length & 0xff;
    lengthBuf[1] = (length >>> 8) & 0xff;
    lengthBuf[2] = (length >>> 16) & 0xff;
    lengthBuf[3] = (length >>> 24) & 0xff;
    return (0, hash_js_1.hashParent)(root, lengthBuf);
}
//# sourceMappingURL=merkle.js.map