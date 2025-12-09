"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SszError = exports.TypeKind = void 0;
exports.sszStreamRootFromSlice = sszStreamRootFromSlice;
exports.sszStreamRootFromReader = sszStreamRootFromReader;
exports.sszBatchVerify = sszBatchVerify;
const types_js_1 = require("./types.js");
Object.defineProperty(exports, "TypeKind", { enumerable: true, get: function () { return types_js_1.TypeKind; } });
Object.defineProperty(exports, "SszError", { enumerable: true, get: function () { return types_js_1.SszError; } });
const sszParser_js_1 = require("./sszParser.js");
const chunker_js_1 = require("./chunker.js");
const merkle_js_1 = require("./merkle.js");
function sszStreamRootFromSlice(td, bytes) {
    const parsed = (0, sszParser_js_1.parseToRanges)(td, bytes);
    if (parsed.error !== types_js_1.SszError.None)
        return { error: parsed.error, msg: parsed.msg };
    const chunkGen = (0, chunker_js_1.streamChunksFromSlice)(bytes, parsed.ranges);
    let mixinLength = undefined;
    if (td.kind === types_js_1.TypeKind.List) {
        mixinLength = parsed.ranges.length;
    }
    else if (td.kind === types_js_1.TypeKind.Bitlist && bytes.length > 0) {
        const lastByte = bytes[bytes.length - 1];
        let bitLen = (bytes.length - 1) * 8;
        let sentinel = lastByte;
        while (sentinel > 1) {
            bitLen++;
            sentinel >>= 1;
        }
        mixinLength = bitLen;
    }
    return (0, merkle_js_1.computeRootFromChunks)(chunkGen, mixinLength);
}
function sszStreamRootFromReader(td, reader) {
    const chunks = [];
    const buf = new Uint8Array(16384);
    let totalLen = 0;
    while (true) {
        const n = reader(buf);
        if (n === 0)
            break;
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
function sszBatchVerify(items) {
    return items.map((item, index) => {
        const result = sszStreamRootFromSlice(item.td, item.bytes);
        if ('error' in result)
            return { index, success: false, error: result.error, msg: result.msg };
        const match = result.root.length === item.expectedRoot.length &&
            result.root.every((v, i) => v === item.expectedRoot[i]);
        return { index, success: match };
    });
}
//# sourceMappingURL=index.js.map