/**
 * Antibody database core: normalization, input parsing, record validation and
 * exact-match duplicate comparison.
 *
 * Everything here is a pure function with no Node or DOM dependency, so the
 * same rules run on the Host, in the panel build and in `node --test`.
 */

/** The 20 standard amino acids. */
export const STANDARD_AA = 'ACDEFGHIKLMNPQRSTVWY';
/** Residues this plugin keeps but flags: B/Z ambiguity, X any, J/U/O rare. */
export const AMBIGUOUS_AA = 'BXZJUO';
/** Nucleotide letters, including the ambiguity codes. */
export const NT_LETTERS = 'ACGTUNRYKMSWBDHV';

const AA_SET = new Set((STANDARD_AA + AMBIGUOUS_AA).split(''));
const NT_SET = new Set(NT_LETTERS.split(''));
const AMBIGUOUS_SET = new Set(AMBIGUOUS_AA.split(''));

const HEAVY_LABELS = new Set(['H', 'HC', 'HEAVY', 'HEAVYCHAIN', 'VH', 'VHH', 'IGH']);
const LIGHT_LABELS = new Set(['L', 'LC', 'LIGHT', 'LIGHTCHAIN', 'VL', 'KAPPA', 'LAMBDA', 'IGK', 'IGL']);
const EXTRA_LABELS = new Set(['M', 'N']);
const CHAIN_LABEL_RE = /^[A-Za-z][A-Za-z0-9]{0,7}$/;

/** Canonical label order used by layouts and keys. */
const LABEL_ORDER = ['H', 'L', 'M', 'N'];

/** Default ingestion limits; the plugin config overrides them. */
export const DEFAULT_LIMITS = {
  minLength: 60,
  maxLength: 3000,
  minNtLength: 180,
  maxNtLength: 9000,
  maxAmbiguous: 0.1,
};

/**
 * Map a chain suffix from a header or table column to a canonical chain label.
 * Heavy variants collapse to `H`, light variants to `L`, so the same antibody
 * typed as `VH`/`VL` in one file and `H`/`L` in another dedupes together.
 * @param {string} raw chain suffix as written.
 * @returns {string|null} canonical label, or null when it is not a chain word.
 */
export function classifyChainLabel(raw) {
  const token = String(raw ?? '').trim().toUpperCase().replace(/[\s_-]+/g, '');
  if (!token || !CHAIN_LABEL_RE.test(token)) return null;
  if (HEAVY_LABELS.has(token)) return 'H';
  if (LIGHT_LABELS.has(token)) return 'L';
  if (EXTRA_LABELS.has(token)) return token;
  return null;
}

/**
 * Sort chain labels for layouts and dedup keys.
 * @param {string[]} labels chain labels.
 * @returns {string[]} a new sorted array.
 */
export function sortLabels(labels) {
  return [...labels].sort((a, b) => {
    const ia = LABEL_ORDER.indexOf(a);
    const ib = LABEL_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

/**
 * Normalize one raw sequence: uppercase, drop whitespace and separators, strip
 * trailing stop markers, and report what was removed.
 * @param {string} raw user-supplied sequence.
 * @returns {{seq: string, unknown: string[], stops: number, stripped: number}} normalized form.
 */
export function normalizeSequence(raw) {
  const compact = String(raw ?? '').replace(/\s+/g, '').toUpperCase();
  let seq = '';
  let stops = 0;
  let stripped = 0;
  let sawContentAfterStop = false;
  const unknown = new Set();
  for (const ch of compact) {
    if (ch === '*') {
      stops += 1;
      if (seq.length > 0) sawContentAfterStop = false;
      continue;
    }
    if (/[0-9._\-:]/.test(ch)) {
      stripped += 1;
      continue;
    }
    if (AA_SET.has(ch)) {
      seq += ch;
      if (stops > 0) sawContentAfterStop = true;
      continue;
    }
    unknown.add(ch);
  }
  return {
    seq,
    unknown: [...unknown],
    stops,
    stripped,
    internalStop: sawContentAfterStop,
  };
}

/**
 * Decide whether a normalized sequence is protein or nucleotide. Nucleotide
 * input must consist only of nucleotide letters and be long enough that an
 * all-ACGT protein is not plausible.
 * @param {string} seq normalized sequence.
 * @param {number} [minNtLength] nucleotide length threshold.
 * @returns {'aa'|'nt'} sequence type.
 */
export function detectSeqType(seq, minNtLength = DEFAULT_LIMITS.minNtLength) {
  if (!seq) return 'aa';
  if (seq.length < minNtLength) return 'aa';
  for (const ch of seq) if (!NT_SET.has(ch)) return 'aa';
  return 'nt';
}

/* ------------------------------------------------------------------ *
 * Header and input parsing
 * ------------------------------------------------------------------ */

/**
 * Split a FASTA header into a name, an optional chain label and a description.
 * Chain suffixes are recognized after a separator (`.`, `_`, `-`, `|`, `:`), as
 * the second whitespace token, or as a trailing `_H` style suffix.
 * @param {string} header header text without the leading `>`.
 * @returns {{name: string, chain: string|null, description: string}} parsed parts.
 */
export function splitHeader(header) {
  const trimmed = String(header ?? '').trim();
  if (!trimmed) return { name: '', chain: null, description: '' };
  const [head = '', ...rest] = trimmed.split(/\s+/);
  const description = rest.join(' ').trim();
  const second = rest[0] ? classifyChainLabel(rest[0]) : null;
  const separated = /^(.*?)[._\-|:]([A-Za-z][A-Za-z0-9]{0,4})$/.exec(head);
  if (separated) {
    const chain = classifyChainLabel(separated[2]);
    if (chain) return { name: separated[1], chain, description: description.replace(/^[A-Za-z][A-Za-z0-9]{0,4}\s*/, '').trim() };
  }
  if (second) return { name: head, chain: second, description: rest.slice(1).join(' ').trim() };
  return { name: head, chain: null, description };
}

/**
 * Parse FASTA text into entries.
 * @param {string} text FASTA text.
 * @returns {{entries: object[], issues: object[]}} parsed entries and problems.
 */
export function parseFasta(text) {
  const entries = [];
  const issues = [];
  let current = null;
  const lines = String(text ?? '').split(/\r?\n/);
  lines.forEach((line, lineIndex) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('>')) {
      if (current) entries.push(current);
      const split = splitHeader(trimmed.slice(1));
      current = {
        name: split.name,
        chain: split.chain,
        description: split.description,
        chunks: [],
        line: lineIndex + 1,
      };
      return;
    }
    if (!current) {
      issues.push({ code: 'stray-line', line: lineIndex + 1, message: 'A sequence line appears before any FASTA header.' });
      return;
    }
    current.chunks.push(trimmed);
  });
  if (current) entries.push(current);
  for (const entry of entries) {
    entry.sequence = entry.chunks.join('');
    delete entry.chunks;
  }
  if (entries.length === 0) issues.push({ code: 'no-fasta-entry', message: 'No FASTA header starting with ">" was found.' });
  return { entries, issues };
}

/**
 * Split delimited text into records of fields. Double-quoted fields may span
 * physical lines and may contain the delimiter, so one row can wrap across
 * several lines (the form Excel writes for a cell with a line break).
 * @param {string} text raw table text.
 * @param {string} delimiter single delimiter character.
 * @returns {string[][]} one array of fields per logical record.
 */
function splitRecords(text, delimiter) {
  const records = [];
  let fields = [];
  let value = '';
  let quoted = false;
  let atFieldStart = true;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (quoted) {
      if (ch === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += ch;
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      quoted = true;
      atFieldStart = false;
      continue;
    }
    if (ch === delimiter) {
      fields.push(value);
      value = '';
      atFieldStart = true;
      continue;
    }
    if (ch === '\n') {
      fields.push(value);
      records.push(fields);
      fields = [];
      value = '';
      atFieldStart = true;
      continue;
    }
    if (ch === '\r') continue;
    value += ch;
    atFieldStart = false;
  }
  if (value !== '' || fields.length > 0) {
    fields.push(value);
    records.push(fields);
  }
  return records;
}

const NAME_COLUMNS = new Set(['name', 'id', 'clone', 'antibody', 'ab', 'construct', '名称', '编号', '抗体', '克隆', '抗体名称', '构建体']);
const HEAVY_COLUMNS = new Set(['h', 'hc', 'vh', 'heavy', 'heavy_chain', 'heavychain', 'vh_aa', '重链', 'vh序列']);
const LIGHT_COLUMNS = new Set(['l', 'lc', 'vl', 'light', 'light_chain', 'lightchain', 'vl_aa', '轻链', 'vl序列']);
/** Third and fourth chain columns, the H/L/M/N convention used by the sibling tools. */
const M_COLUMNS = new Set(['m', 'chain_m', 'chainm', '重链2']);
const N_COLUMNS = new Set(['n', 'chain_n', 'chainn', '轻链2']);
const SEQUENCE_COLUMNS = new Set(['sequence', 'seq', 'aa', 'protein', '序列', '氨基酸序列', '序列(氨基酸)']);
const NOTES_COLUMNS = new Set(['note', 'notes', 'comment', 'comments', 'description', '备注', '说明']);
const TAGS_COLUMNS = new Set(['tag', 'tags', '标签', '注释']);
const SOURCE_COLUMNS = new Set(['source', 'batch', 'project', '来源', '批次', '项目']);

/** Normalize a table header cell for column matching. */
function headerKey(cell) {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Parse a delimited table (TSV or CSV) with a header row. One logical row is
 * one antibody; a quoted field may wrap across lines, so cells with embedded
 * newlines parse as a single value. The heavy and light columns become chains.
 * @param {string} text table text.
 * @returns {{entries: object[], issues: object[], recognized: boolean}} parsed entries.
 */
export function parseTable(text) {
  const source = String(text ?? '');
  const firstLine = source.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  if (!firstLine) return { entries: [], issues: [], recognized: false };
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const delimiter = tabs > 0 && tabs >= commas ? '\t' : ',';
  const records = splitRecords(source, delimiter).filter((fields) => fields.some((field) => field.trim() !== ''));
  if (records.length === 0) return { entries: [], issues: [], recognized: false };
  const header = records[0].map(headerKey);
  const index = (set) => header.findIndex((cell) => set.has(cell));
  const nameAt = index(NAME_COLUMNS);
  const heavyAt = index(HEAVY_COLUMNS);
  const lightAt = index(LIGHT_COLUMNS);
  const mAt = index(M_COLUMNS);
  const nAt = index(N_COLUMNS);
  const sequenceAt = index(SEQUENCE_COLUMNS);
  const notesAt = index(NOTES_COLUMNS);
  const tagsAt = index(TAGS_COLUMNS);
  const sourceAt = index(SOURCE_COLUMNS);
  const recognized = heavyAt >= 0 || lightAt >= 0 || mAt >= 0 || nAt >= 0 || sequenceAt >= 0;
  if (!recognized) return { entries: [], issues: [], recognized: false };
  const entries = [];
  const issues = [];
  for (let row = 1; row < records.length; row += 1) {
    const fields = records[row];
    if (fields.every((field) => field.trim() === '')) continue;
    const rawName = (headersOf(fields, nameAt) ?? '').trim();
    const name = rawName || `Row ${row + 1}`;
    const chains = [];
    if (heavyAt >= 0 && String(fields[heavyAt] ?? '').trim()) chains.push({ label: 'H', sequence: fields[heavyAt] });
    if (lightAt >= 0 && String(fields[lightAt] ?? '').trim()) chains.push({ label: 'L', sequence: fields[lightAt] });
    if (mAt >= 0 && String(fields[mAt] ?? '').trim()) chains.push({ label: 'M', sequence: fields[mAt] });
    if (nAt >= 0 && String(fields[nAt] ?? '').trim()) chains.push({ label: 'N', sequence: fields[nAt] });
    if (chains.length === 0 && sequenceAt >= 0 && String(fields[sequenceAt] ?? '').trim()) {
      chains.push({ label: 'H', sequence: fields[sequenceAt] });
    }
    const tags = tagsAt >= 0
      ? String(fields[tagsAt] ?? '').split(/[;,|]/).map((tag) => tag.trim()).filter(Boolean)
      : [];
    entries.push({
      name,
      chain: null,
      description: '',
      chains,
      notes: notesAt >= 0 ? String(fields[notesAt] ?? '') : '',
      tags,
      source: sourceAt >= 0 ? String(fields[sourceAt] ?? '').trim() : '',
      line: row + 1,
    });
  }
  return { entries, issues, recognized: true };
}

/** Read one field by index without throwing. */
function headersOf(fields, index) {
  return index >= 0 ? fields[index] : undefined;
}

/**
 * Parse plain sequence lines: every non-empty line that looks like a sequence
 * becomes one single-chain record named `Line N`.
 * @param {string} text raw text.
 * @returns {{entries: object[], issues: object[]}} parsed entries.
 */
export function parseRaw(text) {
  const entries = [];
  const issues = [];
  String(text ?? '').split(/\r?\n/).forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (/\s/.test(trimmed)) {
      issues.push({ code: 'raw-line-spaces', line: index + 1, message: 'A raw line contains spaces and was ignored.' });
      return;
    }
    if (!/^[A-Za-z]+$/.test(trimmed.replace(/\*+$/, ''))) {
      issues.push({ code: 'raw-line-invalid', line: index + 1, message: 'A raw line is not a sequence and was ignored.' });
      return;
    }
    entries.push({ name: `Line ${index + 1}`, chain: 'H', description: '', sequence: trimmed, line: index + 1 });
  });
  if (entries.length === 0) issues.push({ code: 'no-sequence', message: 'No sequence line was found.' });
  return { entries, issues };
}

/**
 * Detect the input format and parse it.
 * @param {string} text raw input.
 * @param {string} [format] `fasta`, `table` or `raw`; omitted auto-detects.
 * @returns {{format: string, entries: object[], issues: object[]}} parse result.
 */
export function parseInput(text, format) {
  const source = String(text ?? '');
  if (!source.trim()) return { format: 'empty', entries: [], issues: [{ code: 'empty-input', message: 'The input is empty.' }] };
  if (format === 'table') {
    const table = parseTable(source);
    return { format: 'table', ...table, issues: table.recognized ? table.issues : [...table.issues, { code: 'table-header', message: 'No recognized column (H/L/VH/VL/sequence) was found in the first row.' }] };
  }
  if (format === 'fasta') return { format: 'fasta', ...parseFasta(source) };
  if (format === 'raw') return { format: 'raw', ...parseRaw(source) };
  if (/^\s*>/m.test(source)) return { format: 'fasta', ...parseFasta(source) };
  if (/^\s*[[{]/.test(source)) return { format: 'json', entries: [], issues: [{ code: 'json-input', message: 'JSON input is imported through the database, not as raw sequences.' }] };
  const table = parseTable(source);
  if (table.recognized) return { format: 'table', ...table };
  const firstLine = source.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  if (firstLine.includes('\t') || (firstLine.match(/,/g) ?? []).length >= 2) {
    return {
      format: 'table',
      entries: [],
      recognized: false,
      issues: [...table.issues, { code: 'table-header', message: 'No recognized column (H/L/VH/VL/sequence) was found in the first row.' }],
    };
  }
  return { format: 'raw', ...parseRaw(source) };
}

/**
 * Group parsed entries into antibody records: entries sharing a name and
 * carrying complementary chains become one record.
 * @param {object[]} entries parsed entries.
 * @returns {{groups: object[], issues: object[]}} grouped candidates.
 */
export function groupEntries(entries) {
  const groups = new Map();
  const issues = [];
  for (const entry of entries) {
    if (Array.isArray(entry.chains)) {
      if (!groups.has(entry.name)) groups.set(entry.name, { name: entry.name, chains: [], notes: entry.notes ?? '', tags: entry.tags ?? [], source: entry.source ?? '', line: entry.line });
      const group = groups.get(entry.name);
      for (const chain of entry.chains) {
        const label = chain.label || 'H';
        if (group.chains.some((existing) => existing.label === label)) {
          issues.push({ code: 'duplicate-chain', line: entry.line, name: entry.name, chain: label, message: `Record "${entry.name}" repeats the ${label} chain; the row was skipped.` });
          continue;
        }
        group.chains.push({ label, sequence: chain.sequence });
      }
      if (entry.notes && !group.notes) group.notes = entry.notes;
      continue;
    }
    if (!groups.has(entry.name)) groups.set(entry.name, { name: entry.name, chains: [], notes: '', tags: [], source: '', line: entry.line });
    const group = groups.get(entry.name);
    const label = entry.chain || 'H';
    if (group.chains.some((existing) => existing.label === label)) {
      issues.push({ code: 'duplicate-chain', line: entry.line, name: entry.name, chain: label, message: `Record "${entry.name}" repeats the ${label} chain; the header was skipped.` });
      continue;
    }
    group.chains.push({ label, sequence: entry.sequence ?? '' });
  }
  return { groups: [...groups.values()], issues };
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

/** Record one problem and keep the report flat. */
function problem(list, code, message, detail) {
  list.push({ code, message, ...(detail ?? {}) });
}

/**
 * Exact-match key of one record: its chain sequences sorted lexicographically
 * and joined. Chain labels are human annotations, so they never participate,
 * and neither does the order the chains were supplied in.
 * @param {string[]} sequences normalized chain sequences.
 * @returns {string} canonical key.
 */
export function exactKey(sequences) {
  return sequences.map((seq) => String(seq)).sort().join('|');
}

/**
 * Validate and normalize one grouped record.
 * @param {{name: string, chains: {label: string, sequence: string}[], notes?: string, tags?: string[], source?: string}} group grouped record.
 * @param {object} [options] limits.
 * @returns {{ok: boolean, record?: object, problems: object[], warnings: object[]}} outcome.
 */
export function analyzeRecord(group, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...options };
  const problems = [];
  const warnings = [];
  const chains = [];
  if (!Array.isArray(group.chains) || group.chains.length === 0) {
    problem(problems, 'no-chain', 'The record has no sequence.');
    return { ok: false, problems, warnings };
  }

  let seqType = null;
  for (const chain of group.chains) {
    const label = chain.label || 'H';
    const normalized = normalizeSequence(chain.sequence);
    if (!normalized.seq) {
      problem(problems, 'empty-sequence', `The ${label} chain is empty.`, { chain: label });
      continue;
    }
    if (normalized.unknown.length > 0) {
      problem(problems, 'invalid-characters', `The ${label} chain contains characters outside the amino-acid alphabet: ${normalized.unknown.join(' ')}.`, { chain: label });
      continue;
    }
    if (normalized.internalStop) {
      problem(problems, 'internal-stop', `The ${label} chain contains a stop (*) before the end of the sequence.`, { chain: label });
      continue;
    }
    const type = detectSeqType(normalized.seq, limits.minNtLength);
    if (seqType && type !== seqType) {
      problem(problems, 'mixed-types', 'This record mixes nucleotide and amino-acid chains.');
      continue;
    }
    seqType = type;
    const minimum = type === 'nt' ? limits.minNtLength : limits.minLength;
    if (normalized.seq.length < minimum) {
      problem(problems, 'too-short', `The ${label} chain has ${normalized.seq.length} residues; the minimum is ${minimum}.`, { chain: label, length: normalized.seq.length, minimum });
      continue;
    }
    const ambiguous = [...normalized.seq].filter((ch) => AMBIGUOUS_SET.has(ch)).length;
    if (ambiguous / normalized.seq.length > limits.maxAmbiguous) {
      warnings.push({
        code: 'ambiguous-heavy',
        message: `The ${label} chain has ${ambiguous} ambiguous residues.`,
        chain: label,
        count: ambiguous,
        percent: Math.round((ambiguous / normalized.seq.length) * 100),
      });
    }
    if (normalized.stops > 0) warnings.push({ code: 'stop-stripped', message: `The ${label} chain ended with a stop (*) which was removed.`, chain: label });
    chains.push({ label, seq: normalized.seq, length: normalized.seq.length });
  }

  if (problems.length > 0) return { ok: false, problems, warnings };

  const totalLength = chains.reduce((sum, chain) => sum + chain.length, 0);
  const maximum = seqType === 'nt' ? limits.maxNtLength : limits.maxLength;
  if (totalLength > maximum) {
    problem(problems, 'too-long', `The record has ${totalLength} residues; the maximum is ${maximum}.`, { length: totalLength, maximum });
    return { ok: false, problems, warnings };
  }

  // Chain labels are sorted for display; the exact-match key ignores labels
  // entirely and uses the sequence set only.
  const ordered = sortLabels(chains.map((chain) => chain.label))
    .map((label) => chains.find((chain) => chain.label === label));
  const layout = ordered.map((chain) => chain.label).join('+');
  const key = exactKey(ordered.map((chain) => chain.seq));

  return {
    ok: true,
    problems,
    warnings,
    record: {
      name: String(group.name ?? '').trim() || 'Untitled',
      layout,
      chains: ordered.map((chain) => ({
        label: chain.label,
        seq: chain.seq,
        length: chain.length,
      })),
      seqType,
      totalLength,
      key,
      notes: String(group.notes ?? '').trim(),
      tags: [...new Set((group.tags ?? []).map((tag) => String(tag).trim()).filter(Boolean))],
      source: String(group.source ?? '').trim(),
    },
  };
}

/* ------------------------------------------------------------------ *
 * Localized messages
 * ------------------------------------------------------------------ */

/** User-facing text for every problem, warning and parse issue code. */
const MESSAGES = {
  en: {
    'no-chain': 'The record has no sequence.',
    'empty-sequence': 'The {chain} chain is empty.',
    'invalid-characters': 'The {chain} chain contains characters outside the amino-acid alphabet: {chars}.',
    'internal-stop': 'The {chain} chain has a stop (*) before its end.',
    'mixed-types': 'This record mixes nucleotide and amino-acid chains.',
    'too-short': 'The {chain} chain has {length} residues; the minimum is {minimum}.',
    'too-long': 'The record has {length} residues; the maximum is {maximum}.',
    'ambiguous-heavy': 'The {chain} chain has {count} ambiguous residues ({percent}%).',
    'stop-stripped': 'The {chain} chain ended with a stop (*) which was removed.',
    'stray-line': 'A sequence line appears before any FASTA header.',
    'no-fasta-entry': 'No FASTA header starting with ">" was found.',
    'duplicate-chain': 'Record "{name}" repeats a chain; the repeated header was skipped.',
    'table-header': 'No recognized column (H/L/VH/VL/sequence) was found in the first row.',
    'raw-line-spaces': 'A raw line contains spaces and was ignored.',
    'raw-line-invalid': 'A raw line is not a sequence and was ignored.',
    'no-sequence': 'No sequence line was found.',
    'empty-input': 'The input is empty.',
    'json-input': 'JSON input is imported through the database, not as raw sequences.',
  },
  zh: {
    'no-chain': '这条记录没有序列。',
    'empty-sequence': '{chain} 链为空。',
    'invalid-characters': '{chain} 链含有氨基酸字母表以外的字符：{chars}。',
    'internal-stop': '{chain} 链在序列中间出现终止符（*）。',
    'mixed-types': '同一条记录里混有核苷酸链和氨基酸链。',
    'too-short': '{chain} 链只有 {length} 个残基，少于下限 {minimum}。',
    'too-long': '整条记录 {length} 个残基，超过上限 {maximum}。',
    'ambiguous-heavy': '{chain} 链有 {count} 个模糊残基（{percent}%）。',
    'stop-stripped': '{chain} 链末尾的终止符（*）已去除。',
    'stray-line': '有一行序列出现在任何 FASTA 标题之前。',
    'no-fasta-entry': '没有找到以 ">" 开头的 FASTA 标题。',
    'duplicate-chain': '记录「{name}」重复出现同一种链，重复的标题已跳过。',
    'table-header': '首行没有识别到 H/L/VH/VL/序列 列。',
    'raw-line-spaces': '有一行纯序列含空格，已忽略。',
    'raw-line-invalid': '有一行不是序列，已忽略。',
    'no-sequence': '没有找到序列行。',
    'empty-input': '输入为空。',
    'json-input': 'JSON 输入应从数据库导入，不能当作原始序列。',
  },
};

/**
 * Render one problem, warning or parse issue in the user's language.
 * @param {{code?: string, message?: string, [key: string]: unknown}} entry reported item.
 * @param {'en'|'zh'} [lang] display language.
 * @returns {string} display text with its parameters filled in.
 */
export function problemText(entry, lang = 'en') {
  const dictionary = MESSAGES[lang] ?? MESSAGES.en;
  const template = dictionary[entry?.code] ?? MESSAGES.en[entry?.code] ?? entry?.message ?? '';
  return String(template).replace(/\{(\w+)\}/g, (match, key) => (entry[key] === undefined ? match : String(entry[key])));
}

/* ------------------------------------------------------------------ *
 * Duplicate comparison
 * ------------------------------------------------------------------ */

/**
 * Build the exact-match index over stored records. One record per `key`; the
 * key is the sorted chain-label/sequence list, so chain order never matters.
 * @param {object[]} records stored records.
 * @returns {{byKey: Map<string, object>}} index.
 */
export function buildIndex(records) {
  const byKey = new Map();
  for (const record of records) {
    if (!byKey.has(record.key)) byKey.set(record.key, record);
  }
  return { byKey };
}

/**
 * Decide whether one candidate is an exact duplicate.
 *
 * Matching is exact by design: one different residue is a different record, and
 * no similarity is computed. A key already accepted earlier in the same paste is
 * reported as an in-paste duplicate even when the database also holds it, so one
 * paste can only merge a stored record once.
 * @param {object} candidate candidate record.
 * @param {{index: {byKey: Map<string, object>}}} database stored-record index.
 * @param {{seenKeys?: Map<string, number>}} [options] keys accepted earlier in this paste.
 * @returns {{status: 'duplicate'|'new', existingId: string|null, existingName: string|null, inBatch?: true}} status.
 */
export function compareCandidate(candidate, database, options = {}) {
  const exact = database.index.byKey.get(candidate.key);
  if (options.seenKeys?.has(candidate.key)) {
    return {
      status: 'duplicate',
      existingId: exact?.id ?? null,
      existingName: exact?.name ?? null,
      inBatch: true,
    };
  }
  if (exact) {
    return { status: 'duplicate', existingId: exact.id, existingName: exact.name };
  }
  return { status: 'new', existingId: null, existingName: null };
}