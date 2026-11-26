/**
 * Constant-region annotation core.
 *
 * Pure functions only: the browser panel, the Node tests and the build script
 * import this module. A query chain is aligned locally to each reference
 * constant region (IgG1 heavy, kappa, lambda); every aligned reference position
 * carries an EU number, so a different residue is reported as `N297G` and a
 * reference residue missing from the query as `K447del`.
 */

/** Scoring used by the local alignment. */
const MATCH = 2;
const MISMATCH = -1;
const GAP = -3;

/** A hit below these bounds is not reported as a constant region. */
export const MIN_COVERAGE = 25;
export const MIN_IDENTITY = 0.55;
/** Below this identity the panel asks the user to confirm the parent sequence. */
export const GOOD_IDENTITY = 0.85;

/** k-mer length used to skip unrelated reference sequences before aligning. */
const K = 4;
const MIN_MOTIF_OVERLAP = 0.22;

/** Known constant-region kinds and the domain layout of each. */
export const KINDS = {
  heavy: {
    id: 'heavy',
    chain: 'H',
    defaultStart: 118,
    domains: [
      { start: 118, end: 215, label: 'CH1' },
      { start: 216, end: 230, label: 'Hinge' },
      { start: 231, end: 340, label: 'CH2' },
      { start: 341, end: 447, label: 'CH3' },
    ],
  },
  kappa: {
    id: 'kappa',
    chain: 'κ',
    defaultStart: 108,
    domains: [{ start: 108, end: 214, label: 'CL' }],
  },
  lambda: {
    id: 'lambda',
    chain: 'λ',
    defaultStart: 108,
    domains: [{ start: 108, end: 213, label: 'CL' }],
  },
};

/**
 * EU numbers of a heavy-chain constant region, optionally skipping positions the
 * isotype does not have (IgG4 lacks 221–223, so its hinge runs 216–220 then
 * 224–230 and the field's "S228P" keeps its number).
 * @param {{gaps?: Array<[number, number]>}} [options] skipped EU ranges.
 * @returns {number[]} one EU number per residue.
 */
function heavyNumbering(options = {}) {
  const gaps = options.gaps ?? [];
  const numbers = [];
  for (let eu = 118; eu <= 447; eu += 1) {
    if (gaps.some(([from, to]) => eu >= from && eu <= to)) continue;
    numbers.push(eu);
  }
  return numbers;
}

/** Contiguous EU numbers for a light-chain constant region. */
function lightNumbering(length, start = 108) {
  return Array.from({ length }, (_, index) => start + index);
}

/** Parent sequences the panel starts with; users can edit every field. */
export const DEFAULT_REFERENCES = [
  {
    id: 'igg1',
    label: 'IgG1-WT',
    kind: 'heavy',
    euStart: 118,
    seq:
      'ASTKGPSVFPLAPSSKSTSGGTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSS' +
      'GLYSLSSVVTVPSSSLGTQTYICNVNHKPSNTKVDKKVEPKSCDKTHTCPPCPAPELLGG' +
      'PSVFLFPPKPKDTLMISRTPEVTCVVVDVSHEDPEVKFNWYVDGVEVHNAKTKPREEQYN' +
      'STYRVVSVLTVLHQDWLNGKEYKCKVSNKALPAPIEKTISKAKGQPREPQVYTLPPSRDE' +
      'LTKNQVSLTCLVKGFYPSDIAVEWESNGQPENNYKTTPPVLDSDGSFFLYSKLTVDKSRW' +
      'QQGNVFSCSVMHEALHNHYTQKSLSLSPGK',
    numbering: heavyNumbering(),
  },
  {
    id: 'igg4',
    label: 'Human_IGG4_HC',
    kind: 'heavy',
    euStart: 118,
    seq:
      'ASTKGPSVFPLAPCSRSTSESTAALGCLVKDYFPEPVTVSWNSGALTSGVHTFPAVLQSS' +
      'GLYSLSSVVTVPSSSLGTKTYTCNVDHKPSNTKVDKRVESKYGPPCPSCPAPEFLGGPSV' +
      'FLFPPKPKDTLMISRTPEVTCVVVDVSQEDPEVQFNWYVDGVEVHNAKTKPREEQFNSTY' +
      'RVVSVLTVLHQDWLNGKEYKCKVSNKGLPSSIEKTISKAKGQPREPQVYTLPPSQEEMTK' +
      'NQVSLTCLVKGFYPSDIAVEWESNGQPENNYKTTPPVLDSDGSFFLYSRLTVDKSRWQEG' +
      'NVFSCSVMHEALHNHYTQKSLSLSLGK',
    numbering: heavyNumbering({ gaps: [[221, 223]] }),
  },
  {
    id: 'kappa',
    label: 'Human_Kappa_LC',
    kind: 'kappa',
    euStart: 108,
    seq:
      'RTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQD' +
      'SKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC',
    numbering: lightNumbering(107),
  },
  {
    id: 'lambda',
    label: 'Human_lambda_LC',
    kind: 'lambda',
    euStart: 108,
    seq:
      'GQPKAAPSVTLFPPSSEELQANKATLVCLISDFYPGAVTVAWKADSSPVKAGVETTTPSK' +
      'QSNNKYAASSYLSLTPEQWKSHRSYSCQVTHEGSTVEKTVAPTECS',
    numbering: lightNumbering(106),
  },
];

/** Amino acids a constant region may contain. */
const STANDARD = new Set('ACDEFGHIKLMNPQRSTVWY'.split(''));
const AMBIGUOUS = new Set(['B', 'Z', 'J', 'X', 'U', 'O']);

/**
 * Uppercase a raw sequence and drop everything that is not a residue.
 * @param {string} raw pasted text.
 * @returns {{sequence: string, removed: string[], ambiguous: string[]}} cleaned value and the
 *   characters that were dropped or kept as ambiguous residues.
 */
export function cleanSequence(raw) {
  const removed = new Set();
  let text = String(raw ?? '').toUpperCase();
  let out = '';
  for (const char of text) {
    if (/[A-Z]/.test(char)) {
      out += char;
    } else if (!/\s/.test(char)) {
      removed.add(char);
    }
  }
  const ambiguous = new Set();
  for (const char of out) {
    if (!STANDARD.has(char)) ambiguous.add(char);
  }
  return {
    sequence: out,
    removed: [...removed],
    ambiguous: [...ambiguous].filter((char) => AMBIGUOUS.has(char)),
  };
}

/**
 * Work out one EU number per residue for a reference whose numbering is not
 * given explicitly. The sequence is aligned to the built-in parents (which carry
 * their own numbering), so an isotype with a shorter hinge keeps the standard EU
 * frame instead of shifting every downstream position.
 * @param {string} sequence reference sequence.
 * @param {number} fallbackStart first EU number when no parent matches.
 * @returns {number[]} one EU number per residue.
 */
export function deriveNumbering(sequence, fallbackStart = 118) {
  const contiguous = Array.from({ length: sequence.length }, (_, index) => fallbackStart + index);
  if (sequence.length < 20) return contiguous;

  let best = null;
  for (const template of DEFAULT_REFERENCES) {
    if (!Array.isArray(template.numbering) || !template.seq) continue;
    if (!sharesMotifs(template.seq, sequence)) continue;
    const alignment = localAlign(template.seq, sequence);
    if (!alignment) continue;
    let covered = 0;
    let matches = 0;
    for (const [refIndex, queryIndex] of alignment.pairs) {
      if (refIndex < 0 || queryIndex < 0) continue;
      covered += 1;
      if (template.seq[refIndex] === sequence[queryIndex]) matches += 1;
    }
    if (covered === 0) continue;
    const identity = matches / covered;
    const coverage = covered / template.seq.length;
    if (coverage < 0.5 || identity < 0.6) continue;
    const score = identity * coverage;
    if (!best || score > best.score) best = { score, alignment, template };
  }
  if (!best) return contiguous;

  const numbers = new Array(sequence.length).fill(null);
  let last = fallbackStart;
  for (const [refIndex, queryIndex] of best.alignment.pairs) {
    if (queryIndex < 0) continue;
    if (refIndex >= 0) {
      last = best.template.numbering[refIndex];
      numbers[queryIndex] = last;
    } else {
      // An insertion relative to the parent reuses the preceding position.
      numbers[queryIndex] = last;
    }
  }
  for (let index = 0; index < numbers.length; index += 1) {
    if (numbers[index] === null) {
      numbers[index] = index > 0 ? numbers[index - 1] + 1 : fallbackStart;
    }
  }
  return numbers;
}

/**
 * Normalise one reference row; an empty sequence disables that reference.
 * @param {object} entry user reference.
 * @param {number} index position in the list.
 * @returns {object} usable reference.
 */
export function normalizeReference(entry, index = 0) {
  const kind = KINDS[entry?.kind] ? entry.kind : 'heavy';
  const meta = KINDS[kind];
  const { sequence } = cleanSequence(entry?.seq ?? '');
  const start = Number(entry?.euStart);
  const requestedStart = Number.isFinite(start) && start > 0 ? Math.round(start) : null;

  const explicit = Array.isArray(entry?.numbering)
    && entry.numbering.length === sequence.length
    && entry.numbering.every((value) => Number.isFinite(value))
    ? entry.numbering.map((value) => Math.round(value))
    : null;
  let numbering = explicit ?? (sequence.length > 0
    ? deriveNumbering(sequence, requestedStart ?? meta.defaultStart)
    : []);

  // Typing a first EU number re-bases the whole reference by a constant offset.
  if (requestedStart !== null && numbering.length > 0 && numbering[0] !== requestedStart) {
    const delta = requestedStart - numbering[0];
    numbering = numbering.map((value) => value + delta);
  }

  return {
    id: String(entry?.id ?? `ref-${index}`),
    label: String(entry?.label ?? '').trim() || `Reference ${index + 1}`,
    kind,
    seq: sequence,
    euStart: numbering.length > 0 ? numbering[0] : (requestedStart ?? meta.defaultStart),
    numbering,
  };
}

/**
 * Normalise a whole reference list, filling in defaults for missing entries.
 * @param {Array|undefined} list user references.
 * @returns {Array} three usable references in default order plus any extra.
 */
export function normalizeReferences(list) {
  const source = Array.isArray(list) && list.length > 0 ? list : DEFAULT_REFERENCES;
  const used = new Set();
  const out = [];
  for (let index = 0; index < source.length; index += 1) {
    const entry = source[index];
    const id = String(entry?.id ?? '');
    if (id && used.has(id)) continue;
    if (id) used.add(id);
    out.push(normalizeReference(entry, index));
  }
  return out;
}

/**
 * Parse one FASTA text into records.
 *
 * Lines starting with `>` open a record; blank lines and `#` comments are
 * ignored; sequence lines are concatenated. A header chain suffix such as
 * `EX001_H` or `EX001.H` sets the chain label.
 * @param {string} text FASTA text.
 * @returns {Array<{id: string, header: string, comment: string, chain: string|null,
 *   sequence: string, ambiguous: string[], removed: string[]}>} records.
 */
export function parseFasta(text) {
  const blocks = [];
  let current = null;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith(';')) continue;
    if (line.startsWith('>')) {
      current = { header: line.slice(1).trim(), lines: [] };
      blocks.push(current);
      continue;
    }
    if (!current) {
      current = { header: '', lines: [] };
      blocks.push(current);
    }
    current.lines.push(line);
  }
  return blocks.map((block, index) => {
    const header = block.header;
    const [firstToken, ...rest] = header.split(/\s+/);
    const id = (firstToken || `seq${index + 1}`).trim();
    const comment = rest.join(' ').trim();
    const chain = chainFromHeader(id) ?? chainFromHeader(header);
    const { sequence, removed, ambiguous } = cleanSequence(block.lines.join(''));
    return {
      id: id || `seq${index + 1}`,
      header,
      comment,
      chain,
      sequence,
      ambiguous,
      removed,
    };
  });
}

/** Chain aliases used in headers and column names. */
const CHAIN_ALIASES = new Map([
  ['H', 'H'], ['HC', 'H'], ['HEAVY', 'H'], ['IGHG', 'H'], ['重链', 'H'], ['VH', 'H'],
  ['L', 'L'], ['LC', 'L'], ['LIGHT', 'L'], ['轻链', 'L'], ['VL', 'L'],
  ['K', 'κ'], ['KC', 'κ'], ['KAPPA', 'κ'], ['Κ', 'κ'],
  ['LAM', 'λ'], ['LAMBDA', 'λ'], ['Λ', 'λ'],
  ['M', 'M'], ['N', 'N'],
]);

/**
 * Chain label from a column name or FASTA header suffix.
 * @param {string} text header or column name.
 * @returns {string|null} chain label.
 */
export function chainFromHeader(text) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  const upper = value.toUpperCase();
  if (CHAIN_ALIASES.has(upper)) return CHAIN_ALIASES.get(upper);
  const suffix = upper.match(/[._\-|:/]([A-Z]{1,4}|\d{1,2}[A-Z]?)$/);
  if (suffix) {
    const tail = suffix[1];
    if (CHAIN_ALIASES.has(tail)) return CHAIN_ALIASES.get(tail);
    if (CHAIN_ALIASES.has(`LAM${tail}`)) return CHAIN_ALIASES.get(`LAM${tail}`);
  }
  return null;
}

/**
 * Whether two sequences share enough short motifs to be worth aligning.
 * @param {string} reference reference sequence.
 * @param {string} query query sequence.
 * @returns {boolean} whether the alignment should run.
 */
export function sharesMotifs(reference, query) {
  if (query.length < 40 || reference.length < 40) return true;
  const set = new Set();
  for (let index = 0; index + K <= reference.length; index += 1) {
    set.add(reference.slice(index, index + K));
  }
  let total = 0;
  let hits = 0;
  for (let index = 0; index + K <= query.length; index += 1) {
    total += 1;
    if (set.has(query.slice(index, index + K))) hits += 1;
  }
  return total > 0 && hits / total >= MIN_MOTIF_OVERLAP;
}

/**
 * Smith-Waterman local alignment of a reference against a query.
 *
 * The reference is laid out on rows so the returned pair list reads
 * `[referenceIndex, queryIndex]`, with -1 standing for a gap.
 * @param {string} reference reference sequence.
 * @param {string} query query sequence.
 * @returns {{score: number, pairs: Array<[number, number]>, refStart: number,
 *   refEnd: number, qStart: number, qEnd: number}|null} alignment or null.
 */
export function localAlign(reference, query) {
  const n = reference.length;
  const m = query.length;
  if (n === 0 || m === 0) return null;
  const width = m + 1;
  const score = new Int32Array((n + 1) * width);
  const from = new Uint8Array((n + 1) * width);
  let best = 0;
  let bestI = 0;
  let bestJ = 0;

  for (let i = 1; i <= n; i += 1) {
    const residue = reference[i - 1];
    const row = i * width;
    const previous = (i - 1) * width;
    for (let j = 1; j <= m; j += 1) {
      const diagonal = score[previous + j - 1] + (residue === query[j - 1] ? MATCH : MISMATCH);
      const up = score[previous + j] + GAP;
      const left = score[row + j - 1] + GAP;
      let value = diagonal;
      let direction = 1;
      if (up > value) {
        value = up;
        direction = 2;
      }
      if (left > value) {
        value = left;
        direction = 3;
      }
      if (value < 0) {
        value = 0;
        direction = 0;
      }
      score[row + j] = value;
      from[row + j] = direction;
      if (value > best) {
        best = value;
        bestI = i;
        bestJ = j;
      }
    }
  }

  if (best <= 0) return null;

  const pairs = [];
  let i = bestI;
  let j = bestJ;
  while (i > 0 && j > 0) {
    const direction = from[i * width + j];
    if (direction === 0) break;
    if (direction === 1) {
      pairs.push([i - 1, j - 1]);
      i -= 1;
      j -= 1;
    } else if (direction === 2) {
      pairs.push([i - 1, -1]);
      i -= 1;
    } else {
      pairs.push([-1, j - 1]);
      j -= 1;
    }
  }
  pairs.reverse();
  if (pairs.length === 0) return null;
  return {
    score: best,
    pairs,
    refStart: i,
    refEnd: bestI - 1,
    qStart: j,
    qEnd: bestJ - 1,
  };
}

/**
 * Describe one alignment as mutations and coverage.
 * @param {object} alignment result of `localAlign`.
 * @param {object} reference reference entry.
 * @param {string} sequence query sequence.
 * @returns {object} hit description.
 */
export function describeAlignment(alignment, reference, sequence) {
  const meta = KINDS[reference.kind] ?? KINDS.heavy;
  const euOf = (index) => (
    Array.isArray(reference.numbering) && Number.isFinite(reference.numbering[index])
      ? reference.numbering[index]
      : reference.euStart + index
  );
  const mutations = [];
  const deletions = [];
  const insertions = [];
  let matches = 0;
  let referencePositions = 0;

  for (const [refIndex, queryIndex] of alignment.pairs) {
    if (refIndex >= 0 && queryIndex >= 0) {
      referencePositions += 1;
      if (reference.seq[refIndex] === sequence[queryIndex]) {
        matches += 1;
      } else {
        mutations.push({ eu: euOf(refIndex), wt: reference.seq[refIndex], mut: sequence[queryIndex] });
      }
    } else if (refIndex >= 0) {
      referencePositions += 1;
      deletions.push({ eu: euOf(refIndex), wt: reference.seq[refIndex] });
    } else if (queryIndex >= 0) {
      insertions.push({
        after: alignment.refStart > 0 ? euOf(alignment.refStart - 1) : euOf(0) - 1,
        residues: sequence[queryIndex],
      });
    }
  }

  // A query that ends where the reference continues is a truncation, most often
  // the C-terminal lysine of a heavy chain (`K447del`). Short tails only: a long
  // uncovered tail is a partial constant region, reported through coverage.
  if (alignment.qEnd === sequence.length - 1 && alignment.refEnd < reference.seq.length - 1) {
    const tail = reference.seq.length - 1 - alignment.refEnd;
    if (tail <= 4) {
      for (let index = alignment.refEnd + 1; index < reference.seq.length; index += 1) {
        deletions.push({ eu: euOf(index), wt: reference.seq[index], terminal: true });
      }
    }
  }

  mutations.sort((a, b) => a.eu - b.eu);
  deletions.sort((a, b) => a.eu - b.eu);
  const euStart = euOf(alignment.refStart);
  const euEnd = euOf(alignment.refEnd);
  const domains = meta.domains
    .filter((domain) => domain.start <= euEnd && domain.end >= euStart)
    .map((domain) => domain.label);
  const aligned = alignment.pairs.length;
  const identity = aligned > 0 ? matches / aligned : 0;

  return {
    refId: reference.id,
    refLabel: reference.label,
    kind: reference.kind,
    chain: meta.chain,
    refLength: reference.seq.length,
    euStart,
    euEnd,
    domains,
    aaCoverage: referencePositions,
    fullCoverage: referencePositions >= reference.seq.length - 3,
    identity,
    matches,
    score: alignment.score,
    mutations,
    deletions,
    insertions,
    refStart: alignment.refStart,
    refEnd: alignment.refEnd,
    qStart: alignment.qStart,
    qEnd: alignment.qEnd,
  };
}

/**
 * Suggest the EU number of a reference sequence's first residue by aligning it
 * to a canonical reference of the same kind (for example an Fc-only paste).
 * @param {string} sequence candidate reference sequence.
 * @param {object} canonical reference with known numbering.
 * @returns {number|null} suggested first EU number, or null when unsure.
 */
export function suggestStart(sequence, canonical) {
  const { sequence: query } = cleanSequence(sequence);
  const { sequence: reference } = cleanSequence(canonical?.seq ?? '');
  if (query.length < 20 || reference.length < 20) return null;
  const alignment = localAlign(reference, query);
  if (!alignment) return null;
  let covered = 0;
  let matches = 0;
  for (const [refIndex, queryIndex] of alignment.pairs) {
    if (refIndex < 0 || queryIndex < 0) continue;
    covered += 1;
    if (reference[refIndex] === query[queryIndex]) matches += 1;
  }
  if (covered < reference.length * 0.6 || matches / Math.max(1, covered) < 0.9) return null;
  const first = alignment.pairs.find(([refIndex]) => refIndex >= 0);
  if (!first) return null;
  const numbers = Array.isArray(canonical?.numbering) ? canonical.numbering : [];
  const value = numbers[first[0]];
  return Number.isFinite(value) ? value : (canonical.euStart ?? 118) + first[0];
}

/**
 * Annotate one chain against every reference.
 * @param {string} rawSequence chain sequence (cleaned inside).
 * @param {Array} references normalised references.
 * @returns {{sequence: string, ambiguous: string[], removed: string[], hits: Array,
 *   primary: object|null, alternatives: Array}} hits sorted by score.
 */
export function annotateSequence(rawSequence, references) {
  const { sequence, removed, ambiguous } = cleanSequence(rawSequence);
  const refs = Array.isArray(references) && references.length > 0
    ? references
    : normalizeReferences(DEFAULT_REFERENCES);
  const hits = [];
  for (const reference of refs) {
    if (!reference.seq || reference.seq.length < 10) continue;
    if (!sharesMotifs(reference.seq, sequence)) continue;
    const alignment = localAlign(reference.seq, sequence);
    if (!alignment) continue;
    const hit = describeAlignment(alignment, reference, sequence);
    if (hit.aaCoverage < MIN_COVERAGE || hit.identity < MIN_IDENTITY) continue;
    hits.push(hit);
  }
  hits.sort((a, b) => b.score - a.score || b.aaCoverage - a.aaCoverage);
  return {
    sequence,
    removed,
    ambiguous,
    hits,
    primary: hits[0] ?? null,
    alternatives: hits.slice(1),
  };
}

/* ------------------------------------------------------------------ *
 * Formatting
 * ------------------------------------------------------------------ */

/**
 * Write one substitution or deletion in EU notation.
 * @param {{eu: number, wt: string, mut?: string|null, terminal?: boolean}} entry mutation.
 * @returns {string} `N297G` or `K447del`.
 */
export function formatMutation(entry) {
  if (!entry) return '';
  if (entry.mut) return `${entry.wt}${entry.eu}${entry.mut}`;
  return `${entry.wt}${entry.eu}del`;
}

/**
 * One line of mutations, in ascending EU order.
 * @param {Array} mutations substitutions and deletions.
 * @param {number} [limit] keep at most this many entries.
 * @returns {{text: string, hidden: number}} rendered text.
 */
export function formatMutations(mutations, limit = 0) {
  const list = Array.isArray(mutations) ? mutations : [];
  if (list.length === 0) return { text: '', hidden: 0 };
  const shown = limit > 0 ? list.slice(0, limit) : list;
  return {
    text: shown.map(formatMutation).join(', '),
    hidden: list.length - shown.length,
  };
}

/**
 * Merge per-chain annotations into one cell, the format used by the design sheet.
 *
 * A chain that matched no constant region writes the caller's `unmatched` token
 * instead of an em dash: “—” means “identical to the parent”, so an unannotated
 * chain must not look wild-type.
 * @param {Array<{chain: string, mutations: Array, annotated?: boolean}>} chains chains in order.
 * @param {{unmatched?: string}} [options] token used for a chain without a hit.
 * @returns {string} `H: N297G, T366W | L: —`.
 */
export function mergeChains(chains, options = {}) {
  const unmatched = options.unmatched ?? '?';
  return (chains ?? [])
    .map((chain) => {
      if (chain.annotated === false) return `${chain.chain}: ${unmatched}`;
      const mutations = Array.isArray(chain.mutations) ? chain.mutations : [];
      return `${chain.chain}: ${mutations.length > 0 ? mutations.map(formatMutation).join(', ') : '—'}`;
    })
    .join(' | ');
}
