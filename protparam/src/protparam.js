/**
 * ProtParam core — sequence cleaning, FASTA/TSV parsing and the three
 * physicochemical metrics shown by the panel.
 *
 * The calculation follows Biopython's Bio.SeqUtils.ProtParam 1.88:
 *   - molecular weight: sum of IUPAC average free-amino-acid masses minus
 *     (n - 1) water molecules, i.e. residue masses plus one terminal water;
 *   - theoretical pI: Bjellqvist pK constants, bisection on the net charge,
 *     including the N-/C-terminal pK overrides and the same 4.05–12 bracket;
 *   - Abs: two A280 values for a 0.1 % (1 g/L) solution — Reduced assumes
 *     every cysteine is reduced (5500·Trp + 1490·Tyr); Non-Reduced assumes
 *     every cysteine is in a cystine (adds 125 per disulfide bond, i.e.
 *     125·floor(total Cys / 2)).
 *
 * A multi-chain molecule keeps each chain as its own polypeptide: masses add,
 * while pI solves the pH at which the summed net charge of all chains is zero,
 * so every chain contributes its own termini.
 *
 * Browser and Node share this file directly; scripts/build.mjs inlines it into
 * client.js.  Keep it dependency-free and free of `export default`.
 */

export const COLUMNS = [
  'ID',
  'Num_AA',
  'MW',
  'PI',
  'Abs (Non-Reduced)',
  'Abs (Reduced)',
];

export const STANDARD_AA = 'ACDEFGHIKLMNPQRSTVWY';
export const WEIGHT_AA = `${STANDARD_AA}UO`;

/** IUPAC average free-amino-acid masses, as used by Biopython 1.88. */
export const PROTEIN_WEIGHTS = Object.freeze({
  A: 89.0932,
  C: 121.1582,
  D: 133.1027,
  E: 147.1293,
  F: 165.1891,
  G: 75.0666,
  H: 155.1546,
  I: 131.1729,
  K: 146.1876,
  L: 131.1729,
  M: 149.2113,
  N: 132.1179,
  O: 255.3134,
  P: 115.1305,
  Q: 146.1445,
  R: 174.201,
  S: 105.0926,
  T: 119.1192,
  U: 168.0532,
  V: 117.1463,
  W: 204.2252,
  Y: 181.1885,
});

export const WATER_MASS = 18.0153;

const POSITIVE_PKS = { Nterm: 7.5, K: 10.0, R: 12.0, H: 5.98 };
const NEGATIVE_PKS = { Cterm: 3.55, D: 4.05, E: 4.45, C: 9.0, Y: 10.0 };
const NTERM_PKS = { A: 7.59, M: 7.0, S: 6.93, P: 8.36, T: 6.82, V: 7.44, E: 7.7 };
const CTERM_PKS = { D: 4.55, E: 4.75 };
const POSITIVE_CHAINS = ['K', 'R', 'H'];
const NEGATIVE_CHAINS = ['D', 'E', 'C', 'Y'];

const PI_START = 7.775;
const PI_LOW = 4.05;
const PI_HIGH = 12;
const PI_TOLERANCE = 0.0001;

const ID_HEADERS = [
  'id',
  'molecule',
  'moleculeid',
  'molid',
  'proteinid',
  'accession',
  'entry',
  'uniprot',
  'uniprotid',
  'targetid',
  'constructid',
  'variantid',
  'name',
  'sample',
  'clone',
  '分子',
  '分子id',
  '分子编号',
  '蛋白编号',
  '蛋白id',
  '靶点编号',
  '构建体编号',
  '编号',
  '名称',
  '样本',
  '克隆',
];
const CHAIN_HEADERS = [
  'chain',
  'chainid',
  'chainname',
  'chaintype',
  '链',
  '链id',
  '链编号',
  '链名',
  '链类型',
];
const COMMENT_HEADERS = [
  'comment',
  'comments',
  'note',
  'notes',
  'description',
  'desc',
  'remark',
  'remarks',
  '注释',
  '备注',
  '说明',
  '描述',
];
const CHAIN_LETTERS = ['H', 'L', 'M', 'N'];
const SEQUENCE_HEADERS = [
  'sequence',
  'seq',
  'proteinsequence',
  'aasequence',
  'chainsequence',
  '序列',
  '氨基酸序列',
  '链序列',
  '蛋白序列',
];

/* ------------------------------------------------------------------ *
 * Sequence cleaning
 * ------------------------------------------------------------------ */

/**
 * Uppercase a pasted sequence and separate letters from characters that are
 * safe to drop.  Letters outside the supported alphabet are reported instead
 * of silently changing the molecule.
 * @param {string} raw pasted sequence text.
 * @returns {{sequence: string, invalid: string[], removed: {stop: number, gap: number, digit: number, other: number}}} cleaned sequence.
 */
export function cleanSequence(raw) {
  let sequence = '';
  const removed = { stop: 0, gap: 0, digit: 0, other: 0 };
  for (const character of String(raw ?? '')) {
    if (/\s/.test(character)) continue;
    const upper = character.toUpperCase();
    if (upper >= 'A' && upper <= 'Z') {
      sequence += upper;
      continue;
    }
    if (character === '*') {
      removed.stop += 1;
      continue;
    }
    if (character === '-' || character === '.') {
      removed.gap += 1;
      continue;
    }
    if (character >= '0' && character <= '9') {
      removed.digit += 1;
      continue;
    }
    removed.other += 1;
  }
  const invalid = [];
  for (const letter of sequence) {
    if (!WEIGHT_AA.includes(letter) && !invalid.includes(letter)) invalid.push(letter);
  }
  return { sequence, invalid, removed };
}

function cleanSummary(removed, source) {
  const parts = [];
  if (removed.stop) parts.push(`${removed.stop} stop codon(s)`);
  if (removed.gap) parts.push(`${removed.gap} gap character(s)`);
  if (removed.digit) parts.push(`${removed.digit} digit(s)`);
  if (removed.other) parts.push(`${removed.other} other character(s)`);
  if (parts.length === 0) return null;
  return warning(
    'info',
    'cleaned',
    `${source}: removed ${parts.join(', ')} from the sequence text.`,
    { source, ...removed },
  );
}

function warning(level, code, message, params = {}) {
  return { level, code, message, params };
}

function unique(values) {
  return [...new Set(values)];
}

/* ------------------------------------------------------------------ *
 * FASTA
 * ------------------------------------------------------------------ */

/**
 * Parse FASTA records.  Every record is one molecule (one chain).
 * @param {string} text FASTA text.
 * @returns {{records: object[], warnings: object[]}} records and notes.
 */
export function parseFasta(text) {
  const warnings = [];
  const records = [];
  const removed = { stop: 0, gap: 0, digit: 0, other: 0 };
  let current = null;
  let stray = 0;
  let missingIds = [];

  const finish = () => {
    if (!current) return;
    const cleaned = cleanSequence(current.parts.join(''));
    for (const key of Object.keys(removed)) removed[key] += cleaned.removed[key];
    const record = {
      index: records.length,
      id: current.id,
      description: current.description,
      line: current.line,
      sequence: cleaned.sequence,
      invalid: cleaned.invalid,
      error: null,
    };
    if (record.sequence.length === 0) {
      record.error = { code: 'empty-sequence', params: { id: record.id } };
      warnings.push(warning('warn', 'empty-sequence', `Record ${record.id} has no sequence.`, { id: record.id }));
    } else if (record.invalid.length > 0) {
      record.error = { code: 'invalid-residues', params: { id: record.id, letters: record.invalid.join(' ') } };
      warnings.push(warning(
        'warn',
        'invalid-residues',
        `${record.id} contains unsupported residue letter(s): ${record.invalid.join(' ')}.`,
        { id: record.id, letters: record.invalid.join(' ') },
      ));
    }
    records.push(record);
    current = null;
  };

  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim().length === 0) continue;
    if (line.trimStart().startsWith(';')) continue;
    if (line.trimStart().startsWith('#')) continue;
    if (line.trimStart().startsWith('>')) {
      finish();
      const header = line.trimStart().slice(1).trim();
      const match = header.match(/^(\S+)(?:\s+(.*))?$/);
      let id = match ? match[1] : '';
      const description = match?.[2] ?? '';
      if (!id) {
        id = `Sequence ${records.length + 1}`;
        missingIds.push(index + 1);
      }
      current = { id, description, line: index + 1, parts: [] };
      continue;
    }
    if (!current) {
      stray += 1;
      continue;
    }
    const hash = line.indexOf('#');
    const sequenceLine = hash >= 0 ? line.slice(0, hash) : line;
    if (sequenceLine.trim().length === 0) continue;
    current.parts.push(sequenceLine);
  }
  finish();

  if (stray > 0) {
    warnings.unshift(warning(
      'info',
      'stray-lines',
      `${stray} sequence line(s) before the first header were ignored.`,
      { count: stray },
    ));
  }
  if (missingIds.length > 0) {
    warnings.unshift(warning(
      'warn',
      'missing-id',
      `${missingIds.length} FASTA header(s) had no ID and were named automatically.`,
      { count: missingIds.length },
    ));
  }
  const duplicateIds = unique(
    records.map((record) => record.id).filter((id, index, list) => list.indexOf(id) !== index),
  );
  if (duplicateIds.length > 0) {
    warnings.push(warning(
      'warn',
      'duplicate-ids',
      `Repeated FASTA IDs: ${duplicateIds.slice(0, 8).join(', ')}.`,
      { ids: duplicateIds.slice(0, 8).join(', ') },
    ));
  }
  const summary = cleanSummary(removed, 'FASTA');
  if (summary) warnings.push(summary);

  return { records, warnings };
}

/* ------------------------------------------------------------------ *
 * TSV
 * ------------------------------------------------------------------ */

function normalizeHeader(cell) {
  return String(cell ?? '').trim().toLowerCase().replace(/[\s_\-().]/g, '');
}

function classifyHeader(cell) {
  const normalized = normalizeHeader(cell);
  if (!normalized) return null;
  if (ID_HEADERS.includes(normalized)) return 'id';
  if (SEQUENCE_HEADERS.includes(normalized)) return 'sequence';
  if (COMMENT_HEADERS.includes(normalized)) return 'comment';
  if (CHAIN_HEADERS.includes(normalized)) return 'chain';
  const upper = normalized.toUpperCase();
  if (CHAIN_LETTERS.includes(upper)) return upper;
  return null;
}

function looksLikeSequence(cell) {
  const text = String(cell ?? '').trim();
  if (!text) return false;
  if (!/^[A-Za-z*.\-]+$/.test(text)) return false;
  return text.replace(/[*.\-]/g, '').length >= 3;
}

function guessSequenceColumn(rows, width) {
  let best = -1;
  let bestScore = 0;
  for (let column = 1; column < width; column += 1) {
    let valid = 0;
    let letters = 0;
    let sampled = 0;
    for (const row of rows.slice(0, 40)) {
      const cell = row.cells[column];
      if (cell === undefined) continue;
      sampled += 1;
      if (looksLikeSequence(cell)) {
        valid += 1;
        letters += String(cell).trim().replace(/[*.\-]/g, '').length;
      }
    }
    if (sampled === 0) continue;
    const ratio = valid / sampled;
    if (ratio < 0.6) continue;
    const mean = letters / Math.max(1, valid);
    const score = ratio * Math.sqrt(mean);
    if (score > bestScore) {
      best = column;
      bestScore = score;
    }
  }
  return best >= 0 ? best : width - 1;
}

function detectWideHeaderless(rows, width) {
  const first = rows[0].cells;
  const build = (hasComment) => {
    const idIndex = hasComment ? 1 : 0;
    const start = hasComment ? 2 : 1;
    const chainColumns = CHAIN_LETTERS.map((name, offset) => ({ index: start + offset, name }));
    if (chainColumns[chainColumns.length - 1].index >= width) return null;
    const id = String(first[idIndex] ?? '').trim();
    if (!id || looksLikeSequence(id)) return null;
    const filled = chainColumns.filter((column) => looksLikeSequence(first[column.index])).length;
    if (filled === 0) return null;
    return {
      idIndex,
      commentIndex: hasComment ? 0 : -1,
      chainColumns,
      ignored: Math.max(0, width - (hasComment ? 6 : 5)),
    };
  };
  if (width >= 6) {
    const wide = build(true);
    if (wide) return wide;
  }
  if (width === 5) {
    const wide = build(false);
    if (wide) return wide;
  }
  return null;
}

/**
 * Parse tab-separated rows.  The preferred wide layout is one molecule per
 * row with Comment / ID / H / L / M / N columns; the ID / Chain / Sequence
 * long form is still accepted.
 * @param {string} text TSV text.
 * @returns {{molecules: object[], warnings: object[], fatal: boolean}} molecules and notes.
 */
export function parseTsv(text) {
  const warnings = [];
  const rows = [];
  const removed = { stop: 0, gap: 0, digit: 0, other: 0 };

  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim().length === 0) continue;
    if (line.trimStart().startsWith('#')) continue;
    rows.push({ line: index + 1, cells: line.split('\t') });
  }
  if (rows.length === 0) return { molecules: [], warnings, fatal: false };

  let mode = 'long';
  let idIndex = -1;
  let chainIndex = -1;
  let sequenceIndex = -1;
  let commentIndex = -1;
  let chainColumns = [];

  const kinds = rows[0].cells.map(classifyHeader);
  const hasHeader = kinds.some((kind) => kind !== null);
  if (hasHeader) {
    idIndex = kinds.indexOf('id');
    sequenceIndex = kinds.indexOf('sequence');
    commentIndex = kinds.indexOf('comment');
    const specific = [];
    kinds.forEach((kind, index) => {
      if (CHAIN_LETTERS.includes(kind)) specific.push({ index, name: kind });
    });
    if (sequenceIndex >= 0) {
      if (idIndex < 0) {
        warnings.push(warning(
          'error',
          'header-missing-columns',
          'The TSV header needs Comment / ID / H / L / M / N columns (or ID / Chain / Sequence).',
        ));
        return { molecules: [], warnings, fatal: true };
      }
      chainIndex = kinds.indexOf('chain');
      if (chainIndex < 0 && specific.length === 1) chainIndex = specific[0].index;
      rows.shift();
    } else if (idIndex >= 0 && specific.length > 0) {
      mode = 'wide';
      chainColumns = specific;
      rows.shift();
    } else {
      warnings.push(warning(
        'error',
        'header-missing-columns',
        'The TSV header needs Comment / ID / H / L / M / N columns (or ID / Chain / Sequence).',
      ));
      return { molecules: [], warnings, fatal: true };
    }
  } else {
    const width = rows.reduce((widest, row) => Math.max(widest, row.cells.length), 0);
    if (width < 2) {
      warnings.push(warning(
        'error',
        'too-few-columns',
        'Each TSV row needs at least an ID and a sequence; the wide layout is Comment / ID / H / L / M / N.',
      ));
      return { molecules: [], warnings, fatal: true };
    }
    const wide = detectWideHeaderless(rows, width);
    if (wide) {
      mode = 'wide';
      idIndex = wide.idIndex;
      commentIndex = wide.commentIndex;
      chainColumns = wide.chainColumns;
      if (wide.ignored > 0) {
        warnings.push(warning(
          'info',
          'extra-columns',
          `${wide.ignored} extra column(s) per TSV row were ignored.`,
          { count: wide.ignored },
        ));
      }
    } else {
      idIndex = 0;
      sequenceIndex = guessSequenceColumn(rows, width);
      chainIndex = width >= 3 && sequenceIndex !== 1 ? 1 : -1;
      const ignored = width - 2 - (chainIndex >= 0 ? 1 : 0);
      if (ignored > 0) {
        warnings.push(warning(
          'info',
          'extra-columns',
          `${ignored} extra column(s) per TSV row were ignored.`,
          { count: ignored },
        ));
      }
    }
  }

  if (rows.length === 0) return { molecules: [], warnings, fatal: false };

  const molecules = [];
  const byId = new Map();
  const emptyIds = [];
  const emptySequences = [];
  const emptyChainCells = [];
  const duplicateChains = [];
  const repeatedMolecules = [];
  let missingCells = 0;

  const ensureMolecule = (id, comment) => {
    let molecule = byId.get(id);
    if (!molecule) {
      molecule = {
        index: molecules.length,
        id,
        comment: comment ?? '',
        chains: [],
        names: new Set(),
      };
      molecules.push(molecule);
      byId.set(id, molecule);
    } else if (!molecule.comment && comment) {
      molecule.comment = comment;
    }
    return molecule;
  };

  const addChain = (molecule, name, cleaned, line) => {
    if (name) {
      if (molecule.names.has(name)) duplicateChains.push(`${molecule.id}/${name}`);
      molecule.names.add(name);
    }
    molecule.chains.push({
      name,
      line,
      sequence: cleaned.sequence,
      invalid: cleaned.invalid,
    });
    if (cleaned.invalid.length > 0) {
      warnings.push(warning(
        'warn',
        'invalid-residues',
        `${molecule.id}${name ? `/${name}` : ''} contains unsupported residue letter(s): ${cleaned.invalid.join(' ')}.`,
        { id: molecule.id, chain: name, letters: cleaned.invalid.join(' ') },
      ));
    }
  };

  for (const row of rows) {
    const id = String(row.cells[idIndex] ?? '').trim();
    if (!id) {
      emptyIds.push(row.line);
      continue;
    }

    if (mode === 'wide') {
      const comment = commentIndex >= 0 ? String(row.cells[commentIndex] ?? '').trim() : '';
      if (byId.has(id)) repeatedMolecules.push(id);
      const molecule = ensureMolecule(id, comment);
      for (const column of chainColumns) {
        const raw = row.cells[column.index];
        if (raw === undefined || String(raw).trim() === '') continue;
        const cleaned = cleanSequence(raw);
        for (const key of Object.keys(removed)) removed[key] += cleaned.removed[key];
        if (cleaned.sequence.length === 0) {
          emptyChainCells.push({ id, chain: column.name, line: row.line });
          continue;
        }
        addChain(molecule, column.name, cleaned, row.line);
      }
      continue;
    }

    const rawSequence = row.cells[sequenceIndex];
    if (rawSequence === undefined) {
      missingCells += 1;
      continue;
    }
    const chainName = chainIndex >= 0 ? String(row.cells[chainIndex] ?? '').trim() : '';
    const cleaned = cleanSequence(rawSequence);
    for (const key of Object.keys(removed)) removed[key] += cleaned.removed[key];
    if (cleaned.sequence.length === 0) {
      emptySequences.push({ id, chain: chainName, line: row.line });
      continue;
    }
    const molecule = ensureMolecule(id, '');
    addChain(molecule, chainName, cleaned, row.line);
  }

  if (emptyIds.length > 0) {
    warnings.unshift(warning(
      'warn',
      'empty-id',
      `${emptyIds.length} TSV row(s) have no ID and were skipped.`,
      { count: emptyIds.length },
    ));
  }
  if (emptySequences.length > 0) {
    const first = emptySequences[0];
    warnings.push(warning(
      'warn',
      'empty-sequence-rows',
      `${emptySequences.length} TSV row(s) have no sequence and were skipped.`,
      { count: emptySequences.length, id: first.id, chain: first.chain },
    ));
  }
  if (emptyChainCells.length > 0) {
    const first = emptyChainCells[0];
    warnings.push(warning(
      'warn',
      'empty-chain-cells',
      `${emptyChainCells.length} chain cell(s) had no residues (first: ${first.id}/${first.chain}).`,
      { count: emptyChainCells.length, id: first.id, chain: first.chain },
    ));
  }
  const noChains = molecules.filter((molecule) => molecule.chains.length === 0);
  if (noChains.length > 0) {
    warnings.push(warning(
      'warn',
      'no-chains',
      `${noChains.length} molecule row(s) have no non-empty H/L/M/N cell (first: ${noChains[0].id}).`,
      { count: noChains.length, id: noChains[0].id },
    ));
  }
  if (missingCells > 0) {
    warnings.push(warning(
      'warn',
      'missing-sequence',
      `${missingCells} TSV row(s) are missing the sequence cell and were skipped.`,
      { count: missingCells },
    ));
  }
  const uniqueRepeated = unique(repeatedMolecules);
  if (uniqueRepeated.length > 0) {
    warnings.push(warning(
      'info',
      'repeated-molecules',
      `IDs on multiple rows had their chains combined: ${uniqueRepeated.slice(0, 8).join(', ')}.`,
      { ids: uniqueRepeated.slice(0, 8).join(', ') },
    ));
  }
  if (duplicateChains.length > 0) {
    warnings.push(warning(
      'warn',
      'duplicate-chains',
      `Repeated chain names in one molecule: ${duplicateChains.slice(0, 8).join(', ')}.`,
      { ids: duplicateChains.slice(0, 8).join(', ') },
    ));
  }
  const summary = cleanSummary(removed, 'TSV');
  if (summary) warnings.push(summary);

  for (const molecule of molecules) delete molecule.names;
  return { molecules, warnings, fatal: false };
}

/* ------------------------------------------------------------------ *
 * Physicochemical metrics
 * ------------------------------------------------------------------ */

function prepareChain(sequence) {
  const counts = Object.create(null);
  let mass = 0;
  for (const letter of sequence) {
    counts[letter] = (counts[letter] ?? 0) + 1;
    mass += PROTEIN_WEIGHTS[letter];
  }
  mass -= (sequence.length - 1) * WATER_MASS;
  const nTerm = NTERM_PKS[sequence[0]] ?? POSITIVE_PKS.Nterm;
  const cTerm = CTERM_PKS[sequence[sequence.length - 1]] ?? NEGATIVE_PKS.Cterm;
  return { sequence, counts, mass, nTerm, cTerm };
}

/**
 * Net charge of one or more chains at a pH.
 * @param {object[]} chains prepared chains.
 * @param {number} pH pH.
 * @returns {number} net charge.
 */
export function chargeAtPh(chains, pH) {
  let charge = 0;
  for (const chain of chains) {
    charge += 1 / (10 ** (pH - chain.nTerm) + 1);
    for (const letter of POSITIVE_CHAINS) {
      charge += (chain.counts[letter] ?? 0) / (10 ** (pH - POSITIVE_PKS[letter]) + 1);
    }
    charge -= 1 / (10 ** (chain.cTerm - pH) + 1);
    for (const letter of NEGATIVE_CHAINS) {
      charge -= (chain.counts[letter] ?? 0) / (10 ** (NEGATIVE_PKS[letter] - pH) + 1);
    }
  }
  return charge;
}

/**
 * Bjellqvist isoelectric point, with the same bisection path and bracket as
 * Biopython's IsoelectricPoint.pi().  Multi-chain input sums the charges of
 * every chain, each with its own termini.
 * @param {object[]} chains prepared chains.
 * @returns {number} pH.
 */
export function isoelectricPoint(chains) {
  let pH = PI_START;
  let low = PI_LOW;
  let high = PI_HIGH;
  for (let guard = 0; guard < 200; guard += 1) {
    const charge = chargeAtPh(chains, pH);
    if (high - low <= PI_TOLERANCE) break;
    if (charge > 0) low = pH;
    else high = pH;
    pH = (low + high) / 2;
  }
  return pH;
}

/**
 * Compute Num_AA, MW, pI and both Abs values for one molecule.
 * @param {{name?: string, sequence: string}[]} chains chains with supported residues.
 * @returns {{numAa: number, mw: number, pi: number, absNonReduced: number, absReduced: number}} metrics.
 */
export function analyzeChains(chains) {
  const prepared = chains
    .filter((chain) => typeof chain.sequence === 'string' && chain.sequence.length > 0)
    .map((chain) => prepareChain(chain.sequence));
  const numAa = chains.reduce((sum, chain) => sum + chain.sequence.length, 0);
  let mw = 0;
  let extinctionReduced = 0;
  let cysteines = 0;
  for (const chain of prepared) {
    mw += chain.mass;
    extinctionReduced += 5500 * (chain.counts.W ?? 0) + 1490 * (chain.counts.Y ?? 0);
    cysteines += chain.counts.C ?? 0;
  }
  // Every cysteine in a cystine contributes one disulfide bond: 125 M^-1 cm^-1
  // per bond, i.e. 125 * floor(total Cys / 2) for the whole molecule.
  const extinctionNonReduced = extinctionReduced + 125 * Math.floor(cysteines / 2);
  return {
    numAa,
    mw,
    pi: isoelectricPoint(prepared),
    absNonReduced: mw > 0 ? extinctionNonReduced / mw : 0,
    absReduced: mw > 0 ? extinctionReduced / mw : 0,
  };
}

/* ------------------------------------------------------------------ *
 * Rows
 * ------------------------------------------------------------------ */

function publicChains(chains) {
  return chains.map((chain) => ({
    name: chain.name ?? '',
    length: chain.sequence.length,
    invalid: chain.invalid ?? [],
  }));
}

function makeRow(key, id, source, chains, parseError = null, comment = '') {
  const numAa = chains.reduce((sum, chain) => sum + chain.sequence.length, 0);
  const base = { key, id, source, comment, chains: publicChains(chains), numAa };
  let error = parseError ?? null;
  if (!error) {
    if (chains.length === 0) {
      error = { code: 'no-sequences', params: { id } };
    } else {
      const bad = chains.find((chain) => (chain.invalid ?? []).length > 0);
      if (bad) {
        error = {
          code: 'invalid-residues',
          params: { id, chain: bad.name ?? '', letters: bad.invalid.join(' ') },
        };
      }
    }
  }
  if (error) return { ...base, mw: null, pi: null, absNonReduced: null, absReduced: null, error };
  return { ...base, ...analyzeChains(chains), error: null };
}

/**
 * Analyze both inputs and return the table rows plus every note.
 * @param {string} fastaText FASTA text.
 * @param {string} tsvText TSV text.
 * @returns {{rows: object[], warnings: object[], stats: object}} analysis.
 */
export function analyzeAll(fastaText = '', tsvText = '') {
  const fasta = parseFasta(fastaText);
  const tsv = parseTsv(tsvText);
  const warnings = [...fasta.warnings, ...tsv.warnings];
  const rows = [];

  for (const record of fasta.records) {
    rows.push(makeRow(
      `fasta:${record.index}`,
      record.id,
      'fasta',
      [{ name: '', sequence: record.sequence, invalid: record.invalid }],
      record.error,
      record.description,
    ));
    if (record.sequence.length > 0) {
      const massOnly = unique([...record.sequence].filter((letter) => letter === 'U' || letter === 'O'));
      if (massOnly.length > 0) {
        warnings.push(warning(
          'info',
          'mass-only-residues',
          `${record.id}: ${massOnly.join(' ')} is included in MW but not in pI/Abs.`,
          { id: record.id, letters: massOnly.join(' ') },
        ));
      }
    }
  }

  for (const molecule of tsv.molecules) {
    const chains = molecule.chains.map((chain) => ({
      name: chain.name,
      sequence: chain.sequence,
      invalid: chain.invalid,
    }));
    rows.push(makeRow(
      `tsv:${molecule.index}`,
      molecule.id,
      'tsv',
      chains,
      null,
      molecule.comment,
    ));
    const massOnly = unique(
      molecule.chains.flatMap((chain) => [...chain.sequence].filter((letter) => letter === 'U' || letter === 'O')),
    );
    if (massOnly.length > 0) {
      warnings.push(warning(
        'info',
        'mass-only-residues',
        `${molecule.id}: ${massOnly.join(' ')} is included in MW but not in pI/Abs.`,
        { id: molecule.id, letters: massOnly.join(' ') },
      ));
    }
  }

  const fastaResidues = fasta.records.reduce((sum, record) => sum + record.sequence.length, 0);
  const tsvChains = tsv.molecules.reduce((sum, molecule) => sum + molecule.chains.length, 0);
  const tsvResidues = tsv.molecules.reduce(
    (sum, molecule) => sum + molecule.chains.reduce((total, chain) => total + chain.sequence.length, 0),
    0,
  );
  const stats = {
    molecules: rows.length,
    chains: rows.reduce((sum, row) => sum + row.chains.length, 0),
    residues: rows.reduce((sum, row) => sum + row.numAa, 0),
    computed: rows.filter((row) => row.error === null).length,
    bySource: {
      fasta: { molecules: fasta.records.length, chains: fasta.records.length, residues: fastaResidues },
      tsv: { molecules: tsv.molecules.length, chains: tsvChains, residues: tsvResidues },
    },
  };
  return { rows, warnings, stats };
}

/* ------------------------------------------------------------------ *
 * Export helpers
 * ------------------------------------------------------------------ */

function fixed(value, digits) {
  return value === null || value === undefined || !Number.isFinite(value) ? '' : value.toFixed(digits);
}

/**
 * Convert rows to the requested five-column TSV.
 * @param {object[]} rows analysis rows.
 * @returns {string} TSV text.
 */
export function toTsv(rows) {
  const lines = [COLUMNS.join('\t')];
  for (const row of rows) {
    const cells = [
      String(row.id).replace(/[\t\r\n]+/g, ' '),
      String(row.numAa),
      fixed(row.mw, 2),
      fixed(row.pi, 2),
      fixed(row.absNonReduced, 3),
      fixed(row.absReduced, 3),
    ];
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Convert rows to CSV (without a BOM; the UI prepends one for Excel).
 * @param {object[]} rows analysis rows.
 * @returns {string} CSV text.
 */
export function toCsv(rows) {
  const lines = [COLUMNS.join(',')];
  for (const row of rows) {
    lines.push([
      row.id,
      row.numAa,
      fixed(row.mw, 2),
      fixed(row.pi, 2),
      fixed(row.absNonReduced, 3),
      fixed(row.absReduced, 3),
    ].map(csvCell).join(','));
  }
  return lines.join('\r\n');
}
