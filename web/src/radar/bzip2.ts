// Minimal bzip2 decompressor for Level 3 radar products, checked against each
// block's CRC. Follows the reference decoder (bzip2's decompress.c): Huffman/MTF
// stage, inverse Burrows–Wheeler transform, then the final run-length decode.
// Written here because the small npm packages either need Node's Buffer or
// mis-decode the first byte of these files.

const BLOCK_MAGIC_HI = 0x314159;
const BLOCK_MAGIC_LO = 0x265359;
const END_MAGIC_HI = 0x177245;
const END_MAGIC_LO = 0x385090;
const MAX_CODE_LEN = 20;
const GROUP_SIZE = 50;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i << 24;
    for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    t[i] = c >>> 0;
  }
  return t;
})();

class Bits {
  private buf = 0;
  private count = 0;
  private data: Uint8Array;
  pos = 0;
  constructor(data: Uint8Array) {
    this.data = data;
  }
  /** read up to 24 bits, most significant first */
  read(n: number): number {
    while (this.count < n) {
      this.buf = (this.buf << 8) | (this.data[this.pos++] ?? 0);
      this.count += 8;
    }
    this.count -= n;
    return (this.buf >>> this.count) & ((1 << n) - 1);
  }
  bit() {
    return this.read(1);
  }
}

export function bunzip2(data: Uint8Array, sizeHint = 0): Uint8Array {
  if (data[0] !== 0x42 || data[1] !== 0x5a || data[2] !== 0x68) throw new Error('Not bzip2 data');
  const level = data[3] - 0x30;
  if (level < 1 || level > 9) throw new Error('Bad bzip2 block size');
  const blockMax = level * 100_000;

  const bits = new Bits(data);
  bits.read(16);
  bits.read(16); // "BZh9"

  let out = new Uint8Array(sizeHint || blockMax);
  let outLen = 0;
  const ensure = (extra: number) => {
    if (outLen + extra <= out.length) return;
    const grown = new Uint8Array(Math.max(out.length * 2, outLen + extra));
    grown.set(out.subarray(0, outLen));
    out = grown;
  };

  const tt = new Uint32Array(blockMax);
  const block = new Uint8Array(blockMax);

  for (;;) {
    const hi = bits.read(24);
    const lo = bits.read(24);
    if (hi === END_MAGIC_HI && lo === END_MAGIC_LO) break;
    if (hi !== BLOCK_MAGIC_HI || lo !== BLOCK_MAGIC_LO) throw new Error('Bad bzip2 block header');
    const expectedCrc = ((bits.read(16) << 16) | bits.read(16)) >>> 0;
    if (bits.bit()) throw new Error('Randomized bzip2 blocks are not supported');
    const origPtr = bits.read(24);

    // symbols in use
    const seqToUnseq = new Uint8Array(256);
    let nInUse = 0;
    const used16 = bits.read(16);
    for (let i = 0; i < 16; i++) {
      if (used16 & (0x8000 >> i)) {
        const used = bits.read(16);
        for (let j = 0; j < 16; j++) if (used & (0x8000 >> j)) seqToUnseq[nInUse++] = i * 16 + j;
      }
    }
    if (!nInUse) throw new Error('Empty bzip2 symbol map');
    const alphaSize = nInUse + 2;
    const EOB = nInUse + 1;

    // Huffman tables and selectors
    const nGroups = bits.read(3);
    if (nGroups < 2 || nGroups > 6) throw new Error('Bad bzip2 group count');
    const nSelectors = bits.read(15);
    if (!nSelectors) throw new Error('No bzip2 selectors');
    const mtfGroups = [0, 1, 2, 3, 4, 5].slice(0, nGroups);
    const selectors = new Uint8Array(nSelectors);
    for (let i = 0; i < nSelectors; i++) {
      let j = 0;
      while (bits.bit()) if (++j >= nGroups) throw new Error('Bad bzip2 selector');
      const v = mtfGroups[j];
      mtfGroups.splice(j, 1);
      mtfGroups.unshift(v);
      selectors[i] = v;
    }

    const limits: Int32Array[] = [];
    const bases: Int32Array[] = [];
    const perms: Int32Array[] = [];
    const minLens: number[] = [];
    for (let t = 0; t < nGroups; t++) {
      const len = new Uint8Array(alphaSize);
      let curr = bits.read(5);
      for (let s = 0; s < alphaSize; s++) {
        for (;;) {
          if (curr < 1 || curr > MAX_CODE_LEN) throw new Error('Bad bzip2 code length');
          if (!bits.bit()) break;
          curr += bits.bit() ? -1 : 1;
        }
        len[s] = curr;
      }
      let minLen = 32;
      let maxLen = 0;
      for (const l of len) {
        if (l < minLen) minLen = l;
        if (l > maxLen) maxLen = l;
      }
      // canonical decode tables (hbCreateDecodeTables)
      const perm = new Int32Array(alphaSize);
      let pp = 0;
      for (let l = minLen; l <= maxLen; l++) for (let s = 0; s < alphaSize; s++) if (len[s] === l) perm[pp++] = s;
      const base = new Int32Array(MAX_CODE_LEN + 2);
      const limit = new Int32Array(MAX_CODE_LEN + 1);
      for (let s = 0; s < alphaSize; s++) base[len[s] + 1]++;
      for (let i = 1; i < base.length; i++) base[i] += base[i - 1];
      let vec = 0;
      for (let i = minLen; i <= maxLen; i++) {
        vec += base[i + 1] - base[i];
        limit[i] = vec - 1;
        vec <<= 1;
      }
      for (let i = minLen + 1; i <= maxLen; i++) base[i] = ((limit[i - 1] + 1) << 1) - base[i];
      limits.push(limit);
      bases.push(base);
      perms.push(perm);
      minLens.push(minLen);
    }

    // MTF / run-length symbols into tt (low byte = output symbol)
    const mtf = new Uint8Array(256);
    for (let i = 0; i < 256; i++) mtf[i] = i;
    const counts = new Int32Array(256);
    let n = 0;
    let groupPos = 0;
    let groupIndex = -1;
    let limit = limits[0];
    let base = bases[0];
    let perm = perms[0];
    let minLen = minLens[0];
    let runLength = 0;
    let runWeight = 1;
    for (;;) {
      if (groupPos === 0) {
        groupIndex++;
        if (groupIndex >= nSelectors) throw new Error('bzip2 selectors ran out');
        const g = selectors[groupIndex];
        limit = limits[g];
        base = bases[g];
        perm = perms[g];
        minLen = minLens[g];
        groupPos = GROUP_SIZE;
      }
      groupPos--;
      let zn = minLen;
      let zvec = bits.read(zn);
      while (zvec > limit[zn]) {
        if (++zn > MAX_CODE_LEN) throw new Error('Bad bzip2 Huffman code');
        zvec = (zvec << 1) | bits.bit();
      }
      const sym = perm[zvec - base[zn]];

      if (sym <= 1) {
        // RUNA / RUNB: bijective base-2 run length of the front symbol
        runLength += (sym + 1) * runWeight;
        runWeight <<= 1;
        continue;
      }
      if (runLength) {
        const uc = seqToUnseq[mtf[0]];
        if (n + runLength > blockMax) throw new Error('bzip2 block overflow');
        counts[uc] += runLength;
        tt.fill(uc, n, n + runLength);
        n += runLength;
        runLength = 0;
        runWeight = 1;
      }
      if (sym === EOB) break;
      // move-to-front
      const idx = sym - 1;
      const v = mtf[idx];
      mtf.copyWithin(1, 0, idx);
      mtf[0] = v;
      const uc = seqToUnseq[v];
      if (n >= blockMax) throw new Error('bzip2 block overflow');
      counts[uc]++;
      tt[n++] = uc;
    }
    if (origPtr >= n) throw new Error('Bad bzip2 origin pointer');

    // inverse BWT: link each position to the next in the original order
    let sum = 0;
    for (let c = 0; c < 256; c++) {
      const k = counts[c];
      counts[c] = sum;
      sum += k;
    }
    for (let i = 0; i < n; i++) {
      const c = tt[i] & 0xff;
      tt[counts[c]] |= i << 8;
      counts[c]++;
    }
    let p = tt[origPtr] >>> 8;
    for (let k = 0; k < n; k++) {
      const v = tt[p];
      block[k] = v & 0xff;
      p = v >>> 8;
    }

    // final run-length decode: four equal bytes are followed by a repeat count
    let crc = 0xffffffff;
    let last = -1;
    let run = 0;
    for (let i = 0; i < n; i++) {
      const c = block[i];
      ensure(1);
      out[outLen++] = c;
      crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ c) & 0xff]) >>> 0;
      if (c === last) {
        if (++run === 4 && i + 1 < n) {
          const repeat = block[++i];
          ensure(repeat);
          for (let r = 0; r < repeat; r++) {
            out[outLen++] = c;
            crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ c) & 0xff]) >>> 0;
          }
          last = -1;
          run = 0;
        }
      } else {
        last = c;
        run = 1;
      }
    }
    if ((~crc >>> 0) !== expectedCrc) throw new Error('bzip2 block CRC mismatch');
    tt.fill(0, 0, n);
  }
  return out.subarray(0, outLen);
}
