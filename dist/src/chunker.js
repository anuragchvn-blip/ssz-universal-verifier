"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.streamChunksFromSlice = streamChunksFromSlice;
exports.streamChunksFromReader = streamChunksFromReader;
const types_js_1 = require("./types.js");
/* V2: Optimized chunking with pooled buffers and batch processing */
const CHUNK_POOL = [];
const getChunk = () => CHUNK_POOL.pop() || new Uint8Array(32);
const releaseChunk = (c) => { c.fill(0); if (CHUNK_POOL.length < 64)
    CHUNK_POOL.push(c); };
function* streamChunksFromSlice(bytes, ranges) {
    for (const range of ranges) {
        let offset = range.start;
        const end = range.end;
        while (offset < end) {
            const chunk = getChunk();
            const remain = end - offset;
            const toCopy = remain < 32 ? remain : 32;
            chunk.set(bytes.subarray(offset, offset + toCopy), 0);
            if (toCopy < 32)
                chunk.fill(0, toCopy);
            yield chunk;
            offset += 32;
        }
    }
}
// V2: Streamlined reader with reduced branching
function* streamChunksFromReader(reader, ranges) {
    const tempBuf = new Uint8Array(8192);
    let tempOffset = 0, tempLen = 0;
    for (const range of ranges) {
        let consumed = 0;
        const rangeLen = range.end - range.start;
        while (consumed < rangeLen) {
            if (tempOffset >= tempLen) {
                tempOffset = 0;
                tempLen = reader(tempBuf);
                if (tempLen === 0) {
                    yield { error: types_js_1.SszError.UnexpectedEOF, msg: 'Reader EOF mid-range' };
                    return;
                }
            }
            const chunk = getChunk();
            const needForChunk = Math.min(32, rangeLen - consumed);
            let chunkOffset = 0;
            while (chunkOffset < needForChunk) {
                if (tempOffset >= tempLen) {
                    tempOffset = 0;
                    tempLen = reader(tempBuf);
                    if (tempLen === 0) {
                        yield { error: types_js_1.SszError.UnexpectedEOF, msg: 'Reader EOF within chunk' };
                        return;
                    }
                }
                const avail = tempLen - tempOffset;
                const copy = Math.min(needForChunk - chunkOffset, avail);
                chunk.set(tempBuf.subarray(tempOffset, tempOffset + copy), chunkOffset);
                chunkOffset += copy;
                tempOffset += copy;
                consumed += copy;
            }
            yield chunk;
        }
    }
}
//# sourceMappingURL=chunker.js.map