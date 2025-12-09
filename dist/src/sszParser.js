"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseToRanges = parseToRanges;
const types_js_1 = require("./types.js");
/* Canonical parsing: container offsets, bitlist validation, strict checks */
function parseToRanges(td, bytes) {
    // V2: Fast path for Basic types
    if (td.kind === types_js_1.TypeKind.Basic) {
        const sz = td.fixedSize;
        if (sz === undefined)
            return { ranges: [], error: types_js_1.SszError.UnsupportedType, msg: 'Basic type missing fixedSize' };
        if (sz === 0 || bytes.length === sz)
            return { ranges: [{ start: 0, end: bytes.length }], error: types_js_1.SszError.None, msg: '' };
        return { ranges: [], error: types_js_1.SszError.NonCanonical, msg: 'Basic type length mismatch' };
    }
    // V2: Optimized Bitlist with branchless padding check
    if (td.kind === types_js_1.TypeKind.Bitlist) {
        if (bytes.length === 0)
            return { ranges: [], error: types_js_1.SszError.NonCanonical, msg: 'Bitlist empty' };
        const lastByte = bytes[bytes.length - 1];
        if (lastByte === 0)
            return { ranges: [], error: types_js_1.SszError.BitlistPadding, msg: 'Bitlist sentinel missing' };
        const bitLen = (bytes.length - 1) * 8 + (31 - Math.clz32(lastByte));
        const paddingBits = bytes.length * 8 - bitLen - 1;
        if (paddingBits >= 31)
            return { ranges: [], error: types_js_1.SszError.BitlistPadding, msg: 'Bitlist padding overflow' };
        if ((lastByte & ((1 << paddingBits) - 1)) !== 0)
            return { ranges: [], error: types_js_1.SszError.BitlistPadding, msg: 'Bitlist padding non-zero' };
        return { ranges: [{ start: 0, end: bytes.length }], error: types_js_1.SszError.None, msg: '' };
    }
    // V2: Optimized List/Vector with pre-allocated ranges
    if (td.kind === types_js_1.TypeKind.List || td.kind === types_js_1.TypeKind.Vector) {
        if (!td.elementType)
            return { ranges: [], error: types_js_1.SszError.UnsupportedType, msg: 'List/Vector missing elementType' };
        const eleFixed = td.elementType.fixedSize;
        if (eleFixed && eleFixed > 0) {
            if (bytes.length % eleFixed !== 0)
                return { ranges: [], error: types_js_1.SszError.NonCanonical, msg: 'List fixed-size element misalignment' };
            const count = bytes.length / eleFixed;
            const ranges = new Array(count);
            for (let i = 0, pos = 0; i < count; i++, pos += eleFixed) {
                ranges[i] = { start: pos, end: pos + eleFixed };
            }
            return { ranges, error: types_js_1.SszError.None, msg: '' };
        }
        return parseVariableList(bytes);
    }
    // V2: Streamlined Container parsing
    if (td.kind === types_js_1.TypeKind.Container) {
        if (!td.fieldTypes || td.fieldTypes.length === 0)
            return { ranges: [{ start: 0, end: bytes.length }], error: types_js_1.SszError.None, msg: '' };
        let varCount = 0, totalFixedSize = 0;
        const fixedFields = new Array(td.fieldTypes.length);
        for (let i = 0; i < td.fieldTypes.length; i++) {
            const sz = td.fieldTypes[i].fixedSize;
            fixedFields[i] = sz !== undefined && sz > 0;
            if (fixedFields[i])
                totalFixedSize += sz;
            else {
                totalFixedSize += 4;
                varCount++;
            }
        }
        if (varCount === 0) {
            if (bytes.length !== totalFixedSize)
                return { ranges: [], error: types_js_1.SszError.MalformedHeader, msg: 'Container length mismatch' };
            const ranges = new Array(td.fieldTypes.length);
            for (let i = 0, offset = 0; i < td.fieldTypes.length; i++) {
                const size = td.fieldTypes[i].fixedSize;
                ranges[i] = { start: offset, end: offset + size };
                offset += size;
            }
            return { ranges, error: types_js_1.SszError.None, msg: '' };
        }
        return parseVariableContainer(td, bytes, fixedFields, totalFixedSize);
    }
    return { ranges: [], error: types_js_1.SszError.UnsupportedType, msg: 'Unknown TypeKind' };
}
// V2: Single-pass variable list parsing
function parseVariableList(bytes) {
    if (bytes.length < 4)
        return { ranges: [], error: types_js_1.SszError.MalformedHeader, msg: 'Variable list too short for offsets' };
    let i = 0, prev = -1;
    const offsets = [];
    while (i + 4 <= bytes.length) {
        const off = (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;
        if (off < i + 4)
            break;
        if (off <= prev)
            return { ranges: [], error: types_js_1.SszError.BadOffset, msg: 'Offsets not strictly increasing' };
        offsets.push(off);
        prev = off;
        i += 4;
    }
    if (offsets.length === 0)
        return { ranges: [], error: types_js_1.SszError.MalformedHeader, msg: 'No offsets found' };
    if (offsets[0] !== offsets.length * 4)
        return { ranges: [], error: types_js_1.SszError.BadOffset, msg: 'Offset table misalignment' };
    if (offsets[offsets.length - 1] !== bytes.length)
        return offsets[offsets.length - 1] > bytes.length ? { ranges: [], error: types_js_1.SszError.LengthOverflow, msg: 'Offset beyond buffer' } : { ranges: [], error: types_js_1.SszError.NonCanonical, msg: 'Trailing bytes in list' };
    const ranges = new Array(offsets.length);
    for (let j = 0; j < offsets.length; j++) {
        ranges[j] = { start: offsets[j], end: j + 1 < offsets.length ? offsets[j + 1] : bytes.length };
    }
    return { ranges, error: types_js_1.SszError.None, msg: '' };
}
// V2: Optimized variable container with single-pass offset extraction and validation
function parseVariableContainer(td, bytes, fixedFields, headerSize) {
    if (bytes.length < headerSize)
        return { ranges: [], error: types_js_1.SszError.MalformedHeader, msg: 'Container too short' };
    const offsets = [];
    let byteOffset = 0, prev = headerSize - 1;
    for (let i = 0; i < fixedFields.length; i++) {
        if (fixedFields[i]) {
            byteOffset += td.fieldTypes[i].fixedSize;
        }
        else {
            const off = (bytes[byteOffset] | (bytes[byteOffset + 1] << 8) | (bytes[byteOffset + 2] << 16) | (bytes[byteOffset + 3] << 24)) >>> 0;
            if (off <= prev)
                return { ranges: [], error: off < headerSize ? types_js_1.SszError.BadOffset : types_js_1.SszError.BadOffset, msg: off < headerSize ? 'Offset points into header' : 'Offsets not strictly increasing' };
            if (off > bytes.length)
                return { ranges: [], error: types_js_1.SszError.LengthOverflow, msg: 'Offset beyond buffer' };
            offsets.push(off);
            prev = off;
            byteOffset += 4;
        }
    }
    const ranges = new Array(fixedFields.length);
    let fixedOff = 0, varIdx = 0;
    for (let i = 0; i < fixedFields.length; i++) {
        if (fixedFields[i]) {
            const size = td.fieldTypes[i].fixedSize;
            ranges[i] = { start: fixedOff, end: fixedOff + size };
            fixedOff += size;
        }
        else {
            fixedOff += 4;
            ranges[i] = { start: offsets[varIdx], end: varIdx + 1 < offsets.length ? offsets[varIdx + 1] : bytes.length };
            varIdx++;
        }
    }
    return { ranges, error: types_js_1.SszError.None, msg: '' };
}
//# sourceMappingURL=sszParser.js.map