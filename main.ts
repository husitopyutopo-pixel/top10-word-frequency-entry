// Top-10 word frequency over lowercase ASCII words.
// Words are maximal runs of bytes a-z; every other byte separates.
// Counting uses an open-addressing table keyed by the word bytes
// themselves: a slot stores where its word first occurred in the
// input buffer, and probes compare the full byte sequence, so hash
// collisions (crafted or accidental) can never merge two words and
// long words sharing a long prefix stay distinct.
// Determinism: the scan is a single left-to-right pass, ties break
// purely on count then byte order, and nothing reads the clock, a
// random source, or the network, so two runs write identical bytes.
// require() instead of import keeps Node's module loading on the
// plain CommonJS path for this single-file program.
const { readdirSync, readFileSync, writeFileSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Table capacity: a power of two comfortably above the distinct-word
// count a file of this size can hold, grown on demand if load rises.
let cap = 1 << 15;
while (cap < n / 4 && cap < 1 << 19) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Uint32Array(cap);
let hashes = new Uint32Array(cap);
let distinct = 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldCounts = counts, oldHashes = hashes;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  counts = new Uint32Array(cap);
  hashes = new Uint32Array(cap);
  for (let i = 0; i < oldStarts.length; i++) {
    if (oldStarts[i] < 0) continue;
    let slot = oldHashes[i] & mask;
    while (starts[slot] >= 0) slot = (slot + 1) & mask;
    starts[slot] = oldStarts[i];
    lens[slot] = oldLens[i];
    counts[slot] = oldCounts[i];
    hashes[slot] = oldHashes[i];
  }
}

function sameWord(slot, start, len) {
  if (lens[slot] !== len) return false;
  const s = starts[slot];
  for (let i = 0; i < len; i++) if (buf[s + i] !== buf[start + i]) return false;
  return true;
}

let i = 0;
while (i < n) {
  const b = buf[i];
  if (b < 97 || b > 122) { i++; continue; }
  const start = i;
  // Boost-style hash combine per byte; the final avalanche spreads
  // short words over the table. Equality never relies on the hash.
  let h = 0x811c9dc5;
  while (i < n) {
    const c = buf[i];
    if (c < 97 || c > 122) break;
    h ^= c + 0x9e3779b9 + ((h << 6) >>> 0) + (h >>> 2);
    h = Math.imul(h, 0x01000193);
    i++;
  }
  const len = i - start;
  h ^= len;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h >>>= 0;
  let slot = h & mask;
  for (;;) {
    if (starts[slot] < 0) {
      if ((distinct + 1) * 10 > cap * 7) {
        grow();
        slot = h & mask;
        while (starts[slot] >= 0) slot = (slot + 1) & mask;
      }
      starts[slot] = start;
      lens[slot] = len;
      counts[slot] = 1;
      hashes[slot] = h;
      distinct++;
      break;
    }
    if (hashes[slot] === h && sameWord(slot, start, len)) {
      counts[slot]++;
      break;
    }
    slot = (slot + 1) & mask;
  }
}

// Byte-lexicographic order: letter by letter, a word that begins
// another coming first (the shorter one wins the tie).
function lexCmp(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d !== 0) return d;
  }
  return l1 - l2;
}

// Keep the best ten in rank order (count descending, word ascending).
// Most distinct words lose to the current tenth place on count alone,
// so the scan stays cheap however many distinct words there are.
const topSlot = [];
for (let slot = 0; slot < cap; slot++) {
  if (starts[slot] < 0) continue;
  const c = counts[slot];
  if (topSlot.length === 10) {
    const worst = topSlot[9];
    if (c < counts[worst]) continue;
    if (c === counts[worst] &&
        lexCmp(starts[slot], lens[slot], starts[worst], lens[worst]) > 0) continue;
  }
  let pos = topSlot.length;
  while (pos > 0) {
    const other = topSlot[pos - 1];
    if (counts[other] > c) break;
    if (counts[other] === c &&
        lexCmp(starts[other], lens[other], starts[slot], lens[slot]) < 0) break;
    pos--;
  }
  topSlot.splice(pos, 0, slot);
  if (topSlot.length > 10) topSlot.length = 10;
}

let out = '';
for (const slot of topSlot) {
  out += buf.toString('latin1', starts[slot], starts[slot] + lens[slot]) +
    ' ' + counts[slot] + '\n';
}
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);
