// CommonJS require on purpose: an import here makes Node detect the module
// type and reparse this file as ESM, which costs startup CPU on every run
// for no benefit. Plain JavaScript also needs no type stripping work.
const { readFileSync, writeFileSync, readdirSync, mkdirSync } =
  require('node:fs');

// Top-10 word frequency in one pass. The file is read as latin1, so each
// character code is exactly one input byte and string order on these
// lowercase words is byte-lexicographic order, prefix word first.
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = readdirSync(inDir);
let inName = '';
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith('.in')) { inName = names[i]; break; }
}
const text = readFileSync(inDir + '/' + inName, 'latin1');
const n = text.length;

// Count in a Map keyed by the word itself. That keeps the word
// "constructor" an ordinary key (a plain object would miscount it) and
// means crafted hash collisions can never merge two different words:
// the engine compares the actual strings, never a hash alone. Long
// words become sliced strings over the input, so counting a word with
// thousands of letters copies nothing.
const counts = new Map();
let i = 0;
while (i < n) {
  let c = text.charCodeAt(i);
  if (c < 97 || c > 122) { i++; continue; } // whitespace: space, tab, LF, CR
  const start = i;
  do {
    i++;
    c = i < n ? text.charCodeAt(i) : 0;
  } while (c >= 97 && c <= 122);
  const word = text.substring(start, i);
  const prev = counts.get(word);
  counts.set(word, prev === undefined ? 1 : prev + 1);
}

// Select the best ten without sorting every distinct word. topW/topC are
// parallel arrays kept sorted best-first: count descending, and for equal
// counts the lexicographically smaller word first. A candidate is usually
// rejected by one count comparison against the current tenth place; only
// a tie on count needs the word comparison, and only a word that truly
// enters the ten pays for the insertion shift. This makes the result
// deterministic regardless of the order words first appeared in.
const topW = [];
const topC = [];
// The tenth place, cached in locals: with tens of thousands of distinct
// words almost every candidate dies on this threshold check, so it should
// not pay for repeated array indexing. Refreshed after each insertion
// that leaves the ten full; the threshold only ever rises (or its word
// only ever shrinks), which is what makes one pass enough.
let tenthCnt = -1;
let tenthWord = '';
for (const entry of counts) {
  const word = entry[0];
  const cnt = entry[1];
  if (topW.length === 10) {
    if (cnt < tenthCnt) continue;
    if (cnt === tenthCnt && word > tenthWord) continue;
  }
  let pos = topW.length;
  while (pos > 0) {
    const pc = topC[pos - 1];
    if (pc > cnt) break;
    if (pc === cnt && topW[pos - 1] < word) break;
    pos--;
  }
  topW.splice(pos, 0, word);
  topC.splice(pos, 0, cnt);
  if (topW.length > 10) { topW.length = 10; topC.length = 10; }
  if (topW.length === 10) {
    tenthCnt = topC[9];
    tenthWord = topW[9];
  }
}

let out = '';
for (let k = 0; k < topW.length; k++) {
  out += topW[k] + ' ' + topC[k] + '\n';
}
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + '/' + inName.slice(0, -3) + '.out', out);
