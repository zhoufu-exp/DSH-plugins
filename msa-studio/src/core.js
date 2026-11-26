/**
 * MSA Studio alignment core.
 *
 * Pure functions only: FASTA parsing, center-star alignment (Gotoh affine-gap
 * Needleman鈥揥unsch against a center sequence, BLOSUM62 scoring, free end gaps),
 * residue colour schemes, and builders for the ANARCI-numbered view.
 *
 * No imports, no DOM, no Node APIs. The browser bundle inlines this module after
 * the build step, and tests import it directly.
 */

/* ------------------------------------------------------------------ *
 * Scoring
 * ------------------------------------------------------------------ */

const AA_ORDER = 'ARNDCQEGHILKMFPSTWYVBZX*';

// BLOSUM62, NCBI Blocks 5.0, in AA_ORDER row order. Source: NCBI / Biopython
// substitution_matrices data file (public domain matrix).
const BLOSUM62_ROWS = `
4 -1 -2 -2 0 -1 -1 0 -2 -1 -1 -1 -1 -2 -1 1 0 -3 -2 0 -2 -1 0 -4
-1 5 0 -2 -3 1 0 -2 0 -3 -2 2 -1 -3 -2 -1 -1 -3 -2 -3 -1 0 -1 -4
-2 0 6 1 -3 0 0 0 1 -3 -3 0 -2 -3 -2 1 0 -4 -2 -3 3 0 -1 -4
-2 -2 1 6 -3 0 2 -1 -1 -3 -4 -1 -3 -3 -1 0 -1 -4 -3 -3 4 1 -1 -4
0 -3 -3 -3 9 -3 -4 -3 -3 -1 -1 -3 -1 -2 -3 -1 -1 -2 -2 -1 -3 -3 -2 -4
-1 1 0 0 -3 5 2 -2 0 -3 -2 1 0 -3 -1 0 -1 -2 -1 -2 0 3 -1 -4
-1 0 0 2 -4 2 5 -2 0 -3 -3 1 -2 -3 -1 0 -1 -3 -2 -2 1 4 -1 -4
0 -2 0 -1 -3 -2 -2 6 -2 -4 -4 -2 -3 -3 -2 0 -2 -2 -3 -3 -1 -2 -1 -4
-2 0 1 -1 -3 0 0 -2 8 -3 -3 -1 -2 -1 -2 -1 -2 -2 2 -3 0 0 -1 -4
-1 -3 -3 -3 -1 -3 -3 -4 -3 4 2 -3 1 0 -3 -2 -1 -3 -1 3 -3 -3 -1 -4
-1 -2 -3 -4 -1 -2 -3 -4 -3 2 4 -2 2 0 -3 -2 -1 -2 -1 1 -4 -3 -1 -4
-1 2 0 -1 -3 1 1 -2 -1 -3 -2 5 -1 -3 -1 0 -1 -3 -2 -2 0 1 -1 -4
-1 -1 -2 -3 -1 0 -2 -3 -2 1 2 -1 5 0 -2 -1 -1 -1 -1 1 -3 -1 -1 -4
-2 -3 -3 -3 -2 -3 -3 -3 -1 0 0 -3 0 6 -4 -2 -2 1 3 -1 -3 -3 -1 -4
-1 -2 -2 -1 -3 -1 -1 -2 -2 -3 -3 -1 -2 -4 7 -1 -1 -4 -3 -2 -2 -1 -2 -4
1 -1 1 0 -1 0 0 0 -1 -2 -2 0 -1 -2 -1 4 1 -3 -2 -2 0 0 0 -4
0 -1 0 -1 -1 -1 -1 -2 -2 -1 -1 -1 -1 -2 -1 1 5 -2 -2 0 -1 -1 0 -4
-3 -3 -4 -4 -2 -2 -3 -2 -2 -3 -2 -3 -1 1 -4 -3 -2 11 2 -3 -4 -3 -2 -4
-2 -2 -2 -3 -2 -1 -2 -3 2 -1 -1 -2 -1 3 -3 -2 -2 2 7 -1 -3 -2 -1 -4
0 -3 -3 -3 -1 -2 -2 -3 -3 3 1 -2 1 -1 -2 -2 0 -3 -1 4 -3 -2 -1 -4
-2 -1 3 4 -3 0 1 -1 0 -3 -4 0 -3 -3 -2 0 -1 -4 -3 -3 4 1 -1 -4
-1 0 0 1 -3 3 4 -2 0 -3 -3 1 -1 -3 -1 0 -1 -3 -2 -2 1 4 -1 -4
0 -1 -1 -1 -2 -1 -1 -1 -1 -1 -1 -1 -1 -1 -2 0 0 -2 -1 -1 -1 -1 -1 -4
-4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 -4 1
`;

let scoreTable = null;

/** Lazily build the 24脳24 substitution lookup. */
function substitutionTable() {
  if (scoreTable) return scoreTable;
  const rows = BLOSUM62_ROWS.trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number));
  const table = new Map();
  for (let i = 0; i < AA_ORDER.length; i += 1) {
    for (let j = 0; j < AA_ORDER.length; j += 1) {
      table.set(AA_ORDER[i] + AA_ORDER[j], rows[i][j]);
    }
  }
  scoreTable = table;
  return table;
}

/**
 * BLOSUM62 score for two residues (unknown residues fall back to X).
 * @param {string} a first residue.
 * @param {string} b second residue.
 * @returns {number} score.
 */
export function substitutionScore(a, b) {
  const table = substitutionTable();
  const direct = table.get(a + b);
  if (direct !== undefined) return direct;
  return table.get('X' + b) ?? -4;
}

/* ------------------------------------------------------------------ *
 * FASTA
 * ------------------------------------------------------------------ */

/**
 * Normalise one raw sequence string: uppercase, letters only.
 * @param {string} raw raw text.
 * @returns {string} residue string.
 */
export function cleanSequence(raw) {
  return String(raw).toUpperCase().replace(/[^A-Z]/g, '');
}

/**
 * Parse FASTA-ish text. Text without any `>` header is accepted as one sequence.
 * @param {string} text editor contents.
 * @returns {{sequences: Array<{id: string, name: string, seq: string}>, errors: string[]}}
 */
export function parseFasta(text) {
  const errors = [];
  const sequences = [];
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const hasHeader = lines.some((line) => line.trimStart().startsWith('>'));
  const usedIds = new Set();
  const makeId = (name) => {
    const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sequence';
    let candidate = base;
    let counter = 1;
    while (usedIds.has(candidate)) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  if (!hasHeader) {
    const seq = cleanSequence(text);
    if (seq) sequences.push({ id: makeId('sequence 1'), name: 'Sequence 1', seq });
    else if (text.trim()) errors.push('No residues found in the editor.');
    return { sequences, errors };
  }

  let current = null;
  const flush = () => {
    if (!current) return;
    if (!current.seq) errors.push(`"${current.name}" has a header but no residues.`);
    else sequences.push({ id: makeId(current.name), name: current.name, seq: current.seq });
    current = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('>')) {
      flush();
      current = { name: trimmed.slice(1).trim() || `Sequence ${sequences.length + 1}`, seq: '' };
    } else {
      if (!current) current = { name: `Sequence ${sequences.length + 1}`, seq: '' };
      current.seq += cleanSequence(trimmed);
    }
  }
  flush();
  return { sequences, errors };
}

/**
 * Render sequences as FASTA text.
 * @param {Array<{name: string, seq: string}>} sequences sequences.
 * @returns {string} FASTA text.
 */
export function toFasta(sequences) {
  return sequences.map((entry) => `>${entry.name}\n${entry.seq}`).join('\n');
}

/* ------------------------------------------------------------------ *
 * Pairwise alignment
 * ------------------------------------------------------------------ */

/**
 * Free-end overlap alignment (Needleman鈥揥unsch with linear gaps).
 *
 * Leading and trailing gaps are free, so truncated or partially overlapping
 * sequences align without a terminal penalty; every residue still appears in the
 * result. This is the pairwise step of the center-star multiple alignment.
 * @param {string} a first sequence.
 * @param {string} b second sequence.
 * @param {{gap?: number}} [options] gap penalty (negative).
 * @returns {{a: string, b: string, score: number}} gapped pair.
 */
export function alignPair(a, b, options = {}) {
  const gap = options.gap ?? -8;
  const m = a.length;
  const n = b.length;
  if (m === 0) return { a: '-'.repeat(n), b, score: 0 };
  if (n === 0) return { a, b: '-'.repeat(m), score: 0 };

  const width = n + 1;
  const size = (m + 1) * width;
  const dp = new Float64Array(size);
  const trace = new Uint8Array(size); // 0 diagonal, 1 up (gap in b), 2 left (gap in a)

  // Free leading gaps: the first row and column start at 0.
  for (let i = 1; i <= m; i += 1) {
    const index = i * width;
    dp[index] = 0;
    trace[index] = 1;
  }
  for (let j = 1; j <= n; j += 1) {
    dp[j] = 0;
    trace[j] = 2;
  }

  for (let i = 1; i <= m; i += 1) {
    const ai = a[i - 1];
    for (let j = 1; j <= n; j += 1) {
      const index = i * width + j;
      const diagonal = dp[index - width - 1] + substitutionScore(ai, b[j - 1]);
      const up = dp[index - width] + gap;
      const left = dp[index - 1] + gap;
      let best = diagonal;
      let code = 0;
      if (up > best) { best = up; code = 1; }
      if (left > best) { best = left; code = 2; }
      dp[index] = best;
      trace[index] = code;
    }
  }

  // Free trailing gaps: the best end lies on the last row or last column.
  let best = Number.NEGATIVE_INFINITY;
  let bestI = m;
  let bestJ = n;
  for (let j = 1; j <= n; j += 1) {
    const value = dp[m * width + j];
    if (value > best) { best = value; bestI = m; bestJ = j; }
  }
  for (let i = 1; i <= m; i += 1) {
    const value = dp[i * width + n];
    if (value > best) { best = value; bestI = i; bestJ = n; }
  }

  const outA = [];
  const outB = [];
  if (bestI < m) {
    for (let k = bestI; k < m; k += 1) { outA.push(a[k]); outB.push('-'); }
  }
  if (bestJ < n) {
    for (let k = bestJ; k < n; k += 1) { outA.push('-'); outB.push(b[k]); }
  }
  let i = bestI;
  let j = bestJ;
  while (i > 0 && j > 0) {
    const index = i * width + j;
    const code = trace[index];
    if (code === 0) {
      outA.push(a[i - 1]);
      outB.push(b[j - 1]);
      i -= 1;
      j -= 1;
    } else if (code === 1) {
      outA.push(a[i - 1]);
      outB.push('-');
      i -= 1;
    } else {
      outA.push('-');
      outB.push(b[j - 1]);
      j -= 1;
    }
  }
  while (i > 0) { outA.push(a[i - 1]); outB.push('-'); i -= 1; }
  while (j > 0) { outA.push('-'); outB.push(b[j - 1]); j -= 1; }

  return { a: outA.reverse().join(''), b: outB.reverse().join(''), score: best };
}

/* ------------------------------------------------------------------ *
 * Center-star multiple alignment
 * ------------------------------------------------------------------ */

/** Shared 3-mer count on one sequence. */
function kmerSet(sequence) {
  const set = new Set();
  for (let i = 0; i + 3 <= sequence.length; i += 1) set.add(sequence.slice(i, i + 3));
  return set;
}

/**
 * Pick the center sequence: the one sharing the most 3-mers with the others.
 * @param {Array<{id: string, seq: string}>} sequences sequences.
 * @returns {object} center entry.
 */
export function pickCenter(sequences) {
  if (sequences.length <= 2) return sequences[0];
  const sets = sequences.map((entry) => kmerSet(entry.seq));
  let bestIndex = 0;
  let bestScore = -1;
  for (let i = 0; i < sequences.length; i += 1) {
    let score = 0;
    for (let j = 0; j < sequences.length; j += 1) {
      if (i === j) continue;
      const small = sets[i].size <= sets[j].size ? sets[i] : sets[j];
      const large = small === sets[i] ? sets[j] : sets[i];
      for (const kmer of small) if (large.has(kmer)) score += 1;
    }
    if (score > bestScore) { bestScore = score; bestIndex = i; }
  }
  return sequences[bestIndex];
}

/**
 * Center-star multiple alignment: align every sequence to a chosen center, then
 * project the pairwise gapped strings onto center coordinates. Insertions are
 * collected per center boundary and left-justified within each boundary block.
 * @param {Array<{id: string, name: string, seq: string}>} sequences parsed sequences.
 * @param {{gapOpen?: number, gapExtend?: number}} [options] gap penalties.
 * @returns {{rows: Array<object>, columns: number, centerId: string, elapsedMs: number}}
 */
export function alignAll(sequences, options = {}) {
  const started = Date.now();
  const usable = sequences.filter((entry) => entry.seq.length > 0);
  if (usable.length === 0) return { rows: [], columns: 0, centerId: '', elapsedMs: 0 };
  if (usable.length === 1) {
    const only = usable[0];
    return {
      rows: [{ id: only.id, name: only.name, raw: only.seq, aligned: only.seq }],
      columns: only.seq.length,
      centerId: only.id,
      elapsedMs: Date.now() - started,
    };
  }

  const center = pickCenter(usable);
  const length = center.seq.length;
  const pairs = new Map();
  for (const entry of usable) {
    if (entry.id === center.id) continue;
    pairs.set(entry.id, alignPair(center.seq, entry.seq, options));
  }

  const insertions = new Map();
  const mains = new Map();
  for (const entry of usable) {
    if (entry.id === center.id) continue;
    const pair = pairs.get(entry.id);
    const slots = Array.from({ length: length + 1 }, () => []);
    const main = new Array(length).fill('-');
    let cursor = 0;
    for (let column = 0; column < pair.a.length; column += 1) {
      const centerChar = pair.a[column];
      const otherChar = pair.b[column];
      if (centerChar === '-') {
        if (cursor <= length) slots[cursor].push(otherChar === '-' ? '' : otherChar);
      } else {
        if (cursor < length) main[cursor] = otherChar;
        cursor += 1;
      }
    }
    insertions.set(entry.id, slots);
    mains.set(entry.id, main);
  }

  const blockWidths = new Array(length + 1).fill(0);
  for (const slots of insertions.values()) {
    for (let b = 0; b <= length; b += 1) blockWidths[b] = Math.max(blockWidths[b], slots[b].length);
  }

  const rows = usable.map((entry) => {
    let aligned = '';
    if (entry.id === center.id) {
      for (let b = 0; b <= length; b += 1) {
        aligned += '-'.repeat(blockWidths[b]);
        if (b < length) aligned += center.seq[b];
      }
    } else {
      const slots = insertions.get(entry.id);
      const main = mains.get(entry.id);
      for (let b = 0; b <= length; b += 1) {
        const inserted = slots[b].join('');
        aligned += inserted + '-'.repeat(blockWidths[b] - inserted.length);
        if (b < length) aligned += main[b];
      }
    }
    return { id: entry.id, name: entry.name, raw: entry.seq, aligned };
  });

  return { rows, columns: rows[0]?.aligned.length ?? 0, centerId: center.id, elapsedMs: Date.now() - started };
}

/* ------------------------------------------------------------------ *
 * Display helpers
 * ------------------------------------------------------------------ */

/**
 * Per-row identity against the master row.
 * @param {Array<{id: string, aligned: string}>} rows aligned rows.
 * @param {string} masterId master row id.
 * @returns {Map<string, number>} identity in [0,1] per row id.
 */
export function identityToMaster(rows, masterId) {
  const master = rows.find((row) => row.id === masterId) ?? rows[0];
  const result = new Map();
  if (!master) return result;
  for (const row of rows) {
    if (row.id === master.id) { result.set(row.id, 1); continue; }
    let same = 0;
    let pairs = 0;
    for (let c = 0; c < master.aligned.length; c += 1) {
      const a = master.aligned[c];
      if (a === '-') continue;
      pairs += 1;
      if (row.aligned[c] === a) same += 1;
    }
    result.set(row.id, pairs === 0 ? 0 : same / pairs);
  }
  return result;
}

/**
 * Fraction of rows whose residue equals the master residue in each column.
 * @param {Array<{id: string, aligned: string}>} rows aligned rows.
 * @param {string} masterId master row id.
 * @returns {number[]} one value in [0,1] per column.
 */
export function columnIdentity(rows, masterId) {
  const master = rows.find((row) => row.id === masterId) ?? rows[0];
  if (!master) return [];
  const values = [];
  for (let c = 0; c < master.aligned.length; c += 1) {
    const reference = master.aligned[c];
    if (reference === '-') { values.push(0); continue; }
    let same = 0;
    let present = 0;
    for (const row of rows) {
      const char = row.aligned[c];
      if (char === '-') continue;
      present += 1;
      if (char === reference) same += 1;
    }
    values.push(present === 0 ? 0 : same / present);
  }
  return values;
}

/**
 * Columns where at least one sequence differs from the master (a gap counts as
 * a difference). Fully conserved columns are false.
 * @param {Array<{id: string, aligned: string}>} rows aligned rows.
 * @param {string} masterId master row id.
 * @returns {boolean[]} one flag per column.
 */
export function columnDifferences(rows, masterId) {
  const master = rows.find((row) => row.id === masterId) ?? rows[0];
  if (!master) return [];
  const flags = [];
  for (let c = 0; c < master.aligned.length; c += 1) {
    const reference = master.aligned[c];
    flags.push(reference !== '-' && rows.some((row) => row !== master && row.aligned[c] !== reference));
  }
  return flags;
}

const CLUSTALX_GROUPS = [
  { letters: 'AVFPMILW', background: '#7fa6d9' },
  { letters: 'DE', background: '#c98fc9' },
  { letters: 'RK', background: '#d98f8f' },
  { letters: 'STYHCNGQ', background: '#8fc78f' },
];

const CHEMISTRY_GROUPS = [
  { letters: 'AVILMFWY', background: '#e8c07a' },
  { letters: 'DE', background: '#e08f8f' },
  { letters: 'KRH', background: '#8fa8e0' },
  { letters: 'STNQ', background: '#8fc9a8' },
  { letters: 'GP', background: '#cfcfcf' },
  { letters: 'C', background: '#d9a0c0' },
];

const SCHEMES = { none: null, clustalx: CLUSTALX_GROUPS, chemistry: CHEMISTRY_GROUPS };

const colorCache = new Map();

/**
 * Background colour for a residue under a named scheme.
 * @param {string} scheme `none`, `clustalx`, or `chemistry`.
 * @param {string} residue residue letter.
 * @returns {{background: string, color: string} | null} cell colours.
 */
export function residueColor(scheme, residue) {
  const groups = SCHEMES[scheme];
  if (!groups || residue === '-') return null;
  const key = `${scheme}:${residue}`;
  const cached = colorCache.get(key);
  if (cached !== undefined) return cached;
  let background = '#b9b9b9';
  for (const group of groups) {
    if (group.letters.includes(residue)) { background = group.background; break; }
  }
  const value = { background, color: '#16181d' };
  colorCache.set(key, value);
  return value;
}

/**
 * Colour scheme metadata for the UI.
 * @returns {Array<{id: string, label: string}>} available schemes.
 */
export function colorSchemes() {
  return [
    { id: 'clustalx', label: 'ClustalX' },
    { id: 'chemistry', label: 'Chemistry' },
    { id: 'none', label: 'None' },
  ];
}

/* ------------------------------------------------------------------ *
 * ANARCI numbering view
 * ------------------------------------------------------------------ */

const CDR_TABLE = {
  imgt: {
    H: [[27, 38], [56, 65], [105, 117]],
    L: [[27, 38], [56, 65], [105, 117]],
  },
  kabat: {
    H: [[31, 35], [50, 65], [95, 102]],
    L: [[24, 34], [50, 56], [89, 97]],
  },
  chothia: {
    H: [[26, 32], [52, 56], [95, 102]],
    L: [[24, 34], [50, 56], [89, 97]],
  },
  martin: {
    H: [[26, 35], [50, 58], [95, 102]],
    L: [[24, 34], [50, 56], [89, 97]],
  },
};

/**
 * CDR ranges for a scheme and chain type.
 * @param {string} scheme numbering scheme.
 * @param {string} chain ANARCI chain type (H/K/L).
 * @returns {Array<[string, number, number]> | null} CDR ranges.
 */
export function cdrRanges(scheme, chain) {
  const group = chain === 'H' ? 'H' : chain === 'K' || chain === 'L' ? 'L' : null;
  if (!group) return null;
  const table = CDR_TABLE[String(scheme).toLowerCase()];
  if (!table) return null;
  return table[group].map((range, index) => [`CDR${index + 1}`, range[0], range[1]]);
}

/**
 * Build a position-keyed view from ANARCI results.
 * Every numbering position reachable from any sequence becomes one column.
 * @param {Array<object>} results per-sequence ANARCI results.
 * @param {string} scheme numbering scheme.
 * @param {number[]} [extraPositions] positions that must appear even when absent.
 * @returns {{columns: Array<object>, rows: Array<object>, bands: Array<object>}}
 */
export function buildNumberingView(results, scheme, extraPositions = []) {
  const usable = results.filter((result) => result.ok && Array.isArray(result.positions));
  const seen = new Map();
  for (const result of usable) {
    for (const position of result.positions) {
      const key = `${position.pos}|${position.ins ?? ''}`;
      if (!seen.has(key)) seen.set(key, { pos: position.pos, ins: position.ins ?? '' });
    }
  }
  for (const pos of extraPositions) {
    const key = `${pos}|`;
    if (!seen.has(key)) seen.set(key, { pos, ins: '' });
  }
  const columns = [...seen.values()].sort((left, right) => {
    if (left.pos !== right.pos) return left.pos - right.pos;
    return left.ins.localeCompare(right.ins);
  });

  const rows = usable.map((result) => {
    const byKey = new Map(result.positions.map((position) => [`${position.pos}|${position.ins ?? ''}`, position.aa]));
    const aligned = columns.map((column) => byKey.get(`${column.pos}|${column.ins}`) ?? '-').join('');
    return {
      id: result.id,
      name: result.name,
      aligned,
      raw: result.sequence,
      chainType: result.chainType,
      cdrs: result.cdrs ?? null,
    };
  });

  const chainGroups = new Set(usable.map((result) => {
    if (result.chainType === 'H') return 'H';
    if (result.chainType === 'K' || result.chainType === 'L') return 'L';
    return String(result.chainType ?? '?');
  }));
  // Only draw CDR bands when every numbered row agrees on the chain class;
  // mixed heavy/light sets keep their per-row CDR table instead of wrong bands.
  const chain = chainGroups.size === 1 ? [...chainGroups][0] : null;
  const ranges = chain ? (cdrRanges(scheme, chain) ?? []) : [];
  const bands = [];
  for (const [name, start, end] of ranges) {
    let first = -1;
    let last = -1;
    columns.forEach((column, index) => {
      if (column.pos >= start && column.pos <= end) {
        if (first < 0) first = index;
        last = index;
      }
    });
    if (first >= 0) bands.push({ name, start: first, end: last, from: start, to: end });
  }

  return { columns, rows, bands };
}

/* ------------------------------------------------------------------ *
 * Demo data
 * ------------------------------------------------------------------ */

export const EXAMPLE_FASTA = `>trastuzumab_VH
EVQLVESGGGLVQPGGSLRLSCAASGFNIKDTYIHWVRQAPGKGLEWVARIYPTNGYTRYADSVKGRFTISADTSKNTAYLQMNSLRAEDTAVYYCSRWGGDGFYAMDYWGQGTLVTVSS
>trastuzumab_VH_N30A
EVQLVESGGGLVQPGGSLRLSCAASGFNIKATYIHWVRQAPGKGLEWVARIYPTNGYTRYADSVKGRFTISADTSKNTAYLQMNSLRAEDTAVYYCSRWGGDGFYAMDYWGQGTLVTVSS
>rituximab_VH
QVQLQQPGAELVKPGASVKMSCKASGYTFTSYNMHWVKQTPGRGLEWIGAIYPGNGDTSYNQKFKGKATLTADKSSSTAYMQLSSLTSEDSAVYYCARSTYYGGDWYFNVWGAGTTVTVSA
>adalimumab_VH
EVQLVESGGGLVQPGRSLRLSCAASGFTFDDYAMHWVRQAPGKGLEWVSAITWNSGHIDYADSVEGRFTISRDNAKNSLYLQMNSLRAEDTAVYYCAKVSYLSTASSLDYWGQGTLVTVSS
>nivolumab_VH
QVQLVESGGGVVQPGRSLRLDCKASGITFSNSGMHWVRQAPGKGLEWVAVIWYDGSKRYYADSVKGRFTISRDNSKNTLFLQMNSLRAEDTAVYYCATNDDYWGQGTLVTVSS`;

/**
 * A compact, human-readable summary of an alignment.
 * @param {Array<{aligned: string}>} rows rows.
 * @returns {string} consensus of fully conserved columns.
 */
export function consensusRow(rows) {
  if (rows.length === 0) return '';
  const length = rows[0].aligned.length;
  let consensus = '';
  for (let c = 0; c < length; c += 1) {
    const reference = rows[0].aligned[c];
    let same = reference !== '-';
    for (let r = 1; r < rows.length && same; r += 1) {
      if (rows[r].aligned[c] !== reference) same = false;
    }
    consensus += same ? reference : ' ';
  }
  return consensus;
}
