/**
 * Antibody TSV → FASTA core.
 *
 * The input is a delimited table (tab, comma or semicolon) whose first row may
 * be a header. One data row describes one antibody; every column except the ID
 * and description columns holds one chain sequence. Each output record is one
 * non-empty cell, and its header is the row ID, a separator (`_` or `.`) and the
 * column's chain label — `EX001_H` or `EX001.H`.
 *
 * Pure functions only: no DOM, no React, no Node APIs, so the browser bundle and
 * the unit tests share this file.
 */

/** Residues accepted without comment. */
export const CORE_RESIDUES = 'ACDEFGHIKLMNPQRSTVWY';

/** IUPAC ambiguity codes and selenocysteine/pyrrolysine, accepted without noise. */
export const AMBIGUOUS_RESIDUES = 'BZXUOJ';

/** Chain labels used when the table has no header row, one per sequence column. */
export const POSITIONAL_CHAINS = ['H', 'L', 'M', 'N', 'K'];

/** Preview length for a column sample, in residues. */
const SAMPLE_LENGTH = 28;

const CORE_SET = new Set(CORE_RESIDUES.split(''));

/** Header labels that identify the antibody ID column. */
const ID_LABELS = new Set([
  'id', '编号', '序号', '名称', 'name', 'clone', '克隆', '抗体', 'antibody',
  '抗体编号', '抗体名称', '抗体代号', 'construct', '构建体', '样品', 'sample',
  'sampleid', 'seqid', 'sequenceid', '序列编号', '序列名称', '序列号', 'cloneid',
]);

/** Header labels that identify a free-text description column. */
const COMMENT_LABELS = new Set([
  '注释', '备注', '说明', 'comment', 'comments', 'description', 'desc', 'note',
  'notes', 'remark', 'remarks', '标题', 'title',
]);

/**
 * Header synonyms for the chain letter a column holds. Each entry is
 * `[code, normalized synonyms]`; the first match wins.
 */
const CHAIN_CODES = [
  ['H', ['h', 'hc', 'vh', 'heavy', 'heavychain', 'hchain', 'heavyvariable', '重链', '重链区', '重链可变区', 'igh']],
  ['L', ['l', 'lc', 'vl', 'light', 'lightchain', 'lchain', 'lightvariable', '轻链', '轻链区', '轻链可变区']],
  ['K', ['k', 'kappa', 'κ', 'igk']],
  ['LAM', ['lambda', 'lam', 'λ', 'igl']],
  ['M', ['m', 'vm']],
  ['N', ['n', 'vn']],
  ['scFv', ['scfv']],
  ['Fab', ['fab']],
  ['Fv', ['fv']],
  ['Fc', ['fc']],
];

const CHAIN_LOOKUP = new Map();
for (const [code, synonyms] of CHAIN_CODES) {
  for (const synonym of synonyms) CHAIN_LOOKUP.set(synonym, code);
}

/**
 * Normalized spellings of a header label: whitespace, punctuation and width
 * differences are removed so `Heavy chain`, `heavy-chain` and `HEAVY CHAIN`
 * agree.
 * @param {string} label header text.
 * @returns {string[]} compact form first, then the first word.
 */
function labelVariants(label) {
  const base = String(label ?? '').normalize('NFKC').trim().toLowerCase();
  const compact = base.replace(/[\s_\-./\\()（）[\]]+/g, '');
  const firstWord = base.split(/[\s_\-./\\()（）[\]]+/).filter((part) => part.length > 0)[0] ?? '';
  return [compact, firstWord];
}

/**
 * The chain letter a header label names, when it names one.
 * @param {string} label header text.
 * @returns {string|null} canonical code such as `H`, or null.
 */
export function chainCode(label) {
  for (const variant of labelVariants(label)) {
    if (variant.length === 0) continue;
    const code = CHAIN_LOOKUP.get(variant);
    if (code !== undefined) return code;
  }
  return null;
}

/**
 * A header label reduced to a chain token: letters and digits only, capped so
 * one long column name cannot dominate the header.
 * @param {string} label header text.
 * @returns {string} token, possibly empty for a non-Latin label.
 */
function labelToken(label) {
  const text = String(label ?? '').normalize('NFKC').replace(/[^A-Za-z0-9]+/g, '');
  return text.slice(0, 16);
}

/**
 * The chain label of one sequence column: the header of a known chain
 * (`H`, `L`, …), the header's name for another column (`scFv`, `CDRH3`), or a
 * positional letter for a headerless table.
 * @param {string} label column header, or '' when the table has none.
 * @param {number} [position] zero-based index among sequence columns.
 * @returns {string} chain label without a separator.
 */
export function chainLabel(label, position = 0) {
  const code = chainCode(label);
  if (code !== null) return code;
  const token = labelToken(label);
  if (token.length > 0) return token;
  return POSITIONAL_CHAINS[position] ?? `C${position + 1}`;
}

/**
 * The separator a FASTA header uses between the antibody ID and the chain:
 * `_` for `ID_chain`, `.` for `ID.chain`.
 * @param {string} value requested separator.
 * @returns {string} `_` or `.`.
 */
export function headerSeparator(value) {
  return value === '.' ? '.' : '_';
}

/**
 * Whether a cell holds a protein sequence rather than an ID or prose.
 * Sequences are letter-only and uniformly cased; `Nirsevimab` or
 * `Example antibody` is a name, not a sequence.
 * @param {string} value cell text.
 * @returns {boolean} true for at least four letters and nothing else.
 */
export function isSequenceLike(value) {
  const text = String(value ?? '').trim();
  if (text.length < 4) return false;
  if (/[0-9]/.test(text)) return false;
  const letters = text.replace(/[\s\-.*]/g, '');
  if (!/^[A-Za-z]{4,}$/.test(letters)) return false;
  return letters === letters.toUpperCase() || letters === letters.toLowerCase();
}

/**
 * Pick the delimiter a pasted table uses: tab first, then comma, then semicolon.
 * @param {string} rawText table text.
 * @returns {string|null} one-character delimiter, or null for a single column.
 */
export function detectDelimiter(rawText) {
  const lines = String(rawText ?? '')
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim().length > 0)
    .slice(0, 8);
  if (lines.length === 0) return null;
  for (const delimiter of ['\t', ',', ';']) {
    if (lines.some((line) => line.includes(delimiter))) return delimiter;
  }
  return null;
}

/**
 * Split delimited text into trimmed cells. Quotes protect delimiters and line
 * breaks, and a doubled quote inside a quoted field is one quote.
 * @param {string} rawText table text.
 * @param {string} [delimiter] one-character delimiter.
 * @returns {string[][]} rows of cells, trailing blank rows removed.
 */
export function parseDelimited(rawText, delimiter = '\t') {
  const source = String(rawText ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && field.length === 0) {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      row.push(field);
      field = '';
      continue;
    }
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }
    if (char === '\r') continue;
    field += char;
  }
  row.push(field);
  rows.push(row);
  while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim().length === 0)) rows.pop();
  return rows.map((cells) => cells.map((cell) => cell.trim()));
}

/**
 * Whether the first row is a header. A first row made only of sequences has no
 * header; anything else is treated as one.
 * @param {string[][]} rows parsed rows.
 * @returns {boolean} true when the first row is a header.
 */
export function detectHeader(rows) {
  const first = (rows[0] ?? []).filter((cell) => cell.length > 0);
  if (first.length === 0) return true;
  if (first.length === 1) return !isSequenceLike(first[0]);
  return !first.every(isSequenceLike);
}

/** First non-empty value of one column, across the data rows. */
function firstValue(dataRows, index) {
  for (const row of dataRows) {
    const value = row[index];
    if (value !== undefined && value.trim().length > 0) return value.trim();
  }
  return null;
}

/**
 * The column that holds the antibody ID: a header such as `ID` or `编号`, else
 * the first column that mostly does not hold sequences, else none.
 * @param {string[]} header header cells (all empty when the table has none).
 * @param {string[][]} dataRows data rows.
 * @param {number} width column count.
 * @returns {number} column index, or -1 when every column holds sequences.
 */
export function detectIdIndex(header, dataRows, width) {
  for (let index = 0; index < width; index += 1) {
    const label = header[index] ?? '';
    if (label.length > 0 && labelVariants(label).some((variant) => ID_LABELS.has(variant))) return index;
  }
  for (let index = 0; index < width; index += 1) {
    const values = dataRows
      .map((row) => (row[index] ?? '').trim())
      .filter((value) => value.length > 0);
    if (values.length === 0) continue;
    const sequenceCells = values.filter(isSequenceLike).length;
    if (sequenceCells * 2 < values.length) return index;
  }
  return -1;
}

/**
 * The column that holds a description, when a header names one.
 * @param {string[]} header header cells.
 * @param {number} idIndex the ID column, which can never be the description.
 * @returns {number} column index, or -1.
 */
export function detectCommentIndex(header, idIndex) {
  for (let index = 0; index < header.length; index += 1) {
    if (index === idIndex) continue;
    const label = header[index] ?? '';
    if (label.length === 0) continue;
    if (labelVariants(label).some((variant) => COMMENT_LABELS.has(variant))) return index;
  }
  return -1;
}

/** Shorten a value for a note or a column sample. */
function shorten(value, length = SAMPLE_LENGTH) {
  const text = String(value ?? '');
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

/**
 * Stable identity of one column: its header, with an ordinal appended only when
 * the same header appears more than once so each duplicate keeps its own state.
 * @param {string[]} header header cells.
 * @param {number} index column index.
 * @returns {string} key usable in selectors and stored overrides.
 */
export function columnKey(header, index) {
  const label = header[index] ?? '';
  if (label.length === 0) return `#${index + 1}`;
  let occurrence = 0;
  for (let earlier = 0; earlier < index; earlier += 1) {
    if ((header[earlier] ?? '') === label) occurrence += 1;
  }
  return occurrence === 0 ? label : `${label}#${occurrence + 1}`;
}

/** Whether a header names a free-text description rather than a chain. */
function isDescriptionLabel(label) {
  const variants = labelVariants(label);
  return variants.some((variant) => COMMENT_LABELS.has(variant));
}

/**
 * Read pasted text into a table and say which column probably holds the ID.
 * @param {string} rawText table text.
 * @param {{hasHeader?: boolean}} [options] force the header decision.
 * @returns {object} table, detection results, and structural notes.
 */
export function analyse(rawText, options = {}) {
  const text = String(rawText ?? '');
  const warnings = [];
  if (text.trim().length === 0) {
    return {
      empty: true,
      delimiter: null,
      hasHeader: false,
      header: [],
      dataRows: [],
      width: 0,
      raggedRows: 0,
      suggestedIdIndex: -1,
      suggestedCommentIndex: -1,
      warnings,
      stats: { rows: 0, width: 0 },
    };
  }

  const delimiter = detectDelimiter(text);
  const rows = parseDelimited(text, delimiter ?? '\t');
  const hasHeader = typeof options.hasHeader === 'boolean' ? options.hasHeader : detectHeader(rows);
  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  const headerCells = hasHeader ? rows[0] ?? [] : [];
  const dataRows = (hasHeader ? rows.slice(1) : rows).map((row) => {
    if (row.length >= width) return row;
    return [...row, ...Array(width - row.length).fill('')];
  });

  const header = Array.from({ length: width }, (_, index) => (headerCells[index] ?? '').trim());
  let raggedRows = 0;
  for (const row of rows) {
    if (row.length !== width) raggedRows += 1;
  }

  const suggestedIdIndex = detectIdIndex(header, dataRows, width);
  const suggestedCommentIndex = detectCommentIndex(header, suggestedIdIndex);

  if (!hasHeader) {
    warnings.push({ level: 'info', code: 'no-header', params: {} });
  }
  if (!delimiter) {
    warnings.push({ level: 'info', code: 'single-column', params: {} });
  }
  if (raggedRows > 0) {
    warnings.push({ level: 'info', code: 'ragged-rows', params: { count: raggedRows } });
  }

  return {
    empty: false,
    delimiter,
    hasHeader,
    header,
    dataRows,
    width,
    raggedRows,
    suggestedIdIndex,
    suggestedCommentIndex,
    warnings,
    stats: { rows: dataRows.length, width },
  };
}

/**
 * Choose the sequence columns and their chain labels, given the ID and
 * description columns.
 * @param {ReturnType<typeof analyse>} table analysed table.
 * @param {{idIndex?: number, commentIndex?: number}} [options] column overrides.
 * @returns {{idIndex: number, commentIndex: number, columns: object[], skipped: object[], warnings: object[]}} shape.
 */
export function describeColumns(table, options = {}) {
  const idIndex = Number.isInteger(options.idIndex) ? options.idIndex : table.suggestedIdIndex;
  let commentIndex = Number.isInteger(options.commentIndex) ? options.commentIndex : table.suggestedCommentIndex;
  if (commentIndex === idIndex) commentIndex = -1;

  const columns = [];
  const skipped = [];
  const warnings = [];

  for (let index = 0; index < table.width; index += 1) {
    if (index === idIndex || index === commentIndex) continue;
    const label = table.header[index] ?? '';
    // A column named like a description never becomes a chain, even when its
    // text is not being appended to the headers.
    if (label.length > 0 && isDescriptionLabel(label)) continue;
    const values = table.dataRows
      .map((row) => (row[index] ?? '').trim())
      .filter((value) => value.length > 0);
    if (values.length === 0) continue;
    const sequenceValues = values.filter(isSequenceLike);
    if (sequenceValues.length === 0) {
      skipped.push({ index, label, sample: shorten(values[0], 16) });
      continue;
    }
    const cleanSample = String(sequenceValues[0]).replace(/[^A-Za-z]/g, '');
    columns.push({
      index,
      label,
      key: columnKey(table.header, index),
      chain: chainLabel(label, columns.length),
      sample: shorten(cleanSample),
      cells: sequenceValues.length,
    });
  }

  for (const entry of skipped) {
    warnings.push({
      level: 'info',
      code: 'skipped-column',
      params: { label: entry.label || `#${entry.index + 1}`, sample: entry.sample },
    });
  }
  if (columns.length === 0) {
    warnings.push({ level: 'warn', code: 'no-sequence-column', params: {} });
  }
  return { idIndex, commentIndex, columns, skipped, warnings };
}

/**
 * Clean one sequence cell: drop whitespace, stop characters and anything that is
 * not a letter, and optionally uppercase it.
 * @param {string} raw cell text.
 * @returns {{sequence: string, stopCodons: number, junk: string[]}} cleaned cell.
 */
function cleanCell(raw) {
  const text = String(raw ?? '').normalize('NFKC');
  const withoutSpace = text.replace(/[\s\u00A0\u200B]+/g, '');
  const stopCodons = (withoutSpace.match(/\*/g) ?? []).length;
  const sequence = withoutSpace.replace(/[^A-Za-z]/g, '');
  const junk = [...new Set(withoutSpace.replace(/[*]/g, '').replace(/[A-Za-z]/g, '').split(''))].filter(
    (char) => char.length > 0,
  );
  return { sequence, stopCodons, junk };
}

/**
 * Wrap one record's sequence at a fixed width.
 * @param {string} sequence residues.
 * @param {number} width characters per line; 0 leaves one line.
 * @returns {string[]} sequence lines.
 */
function wrapSequence(sequence, width) {
  if (width <= 0) return sequence.length > 0 ? [sequence] : [];
  const lines = [];
  for (let index = 0; index < sequence.length; index += width) {
    lines.push(sequence.slice(index, index + width));
  }
  return lines;
}

/**
 * Serialise FASTA records.
 * @param {{header: string, sequence: string}[]} records records.
 * @param {{width?: number}} [options] line width; 0 or less means no wrapping.
 * @returns {string} FASTA text ending with a newline, or ''.
 */
export function formatFasta(records, options = {}) {
  const width = Number.isFinite(options.width) ? Math.floor(options.width) : 60;
  const lines = [];
  for (const record of records) {
    lines.push(`>${record.header}`);
    lines.push(...wrapSequence(record.sequence, width));
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

/**
 * Build FASTA records from a table.
 * @param {ReturnType<typeof analyse>} table analysed table.
 * @param {ReturnType<typeof describeColumns>} shape the tables' columns.
 * @param {{width?: number, uppercase?: boolean, includeComment?: boolean, separator?: string}} [options] output options.
 * @returns {{text: string, records: object[], warnings: object[], stats: object}} conversion.
 */
export function buildFasta(table, shape, options = {}) {
  const width = Number.isFinite(options.width) ? Math.floor(options.width) : 60;
  const uppercase = options.uppercase !== false;
  const includeComment = options.includeComment === true;
  const separator = headerSeparator(options.separator);
  const columns = shape.columns;
  const records = [];
  const warnings = [];
  const junkChars = new Set();
  const ambiguous = new Set();
  const headers = new Map();
  let stopCodons = 0;
  let emptyCells = 0;
  let blankRows = 0;
  let missingIds = 0;
  let spacedIds = 0;
  let residues = 0;

  const duplicatedChains = [...new Set(
    columns.map((column) => column.chain).filter((chain, index, list) => list.indexOf(chain) !== index),
  )];
  if (duplicatedChains.length > 0) {
    warnings.push({ level: 'warn', code: 'chain-collision', params: { chains: duplicatedChains.join(' / ') } });
  }

  table.dataRows.forEach((row, rowIndex) => {
    const lineNumber = rowIndex + (table.hasHeader ? 2 : 1);
    const idCell = shape.idIndex >= 0 ? String(row[shape.idIndex] ?? '').trim() : '';
    const commentCell = shape.commentIndex >= 0 ? String(row[shape.commentIndex] ?? '').trim() : '';
    const cells = columns.map((column) => String(row[column.index] ?? '').trim());
    const hasAny = cells.some((cell) => cell.length > 0);
    if (!hasAny) {
      blankRows += 1;
      return;
    }
    let id = idCell.replace(/^>+/, '');
    if (id.length === 0) {
      missingIds += 1;
      id = `row${lineNumber}`;
    }
    const safeId = id.replace(/\s+/g, '_');
    if (safeId !== id) spacedIds += 1;
    const description = includeComment ? commentCell.replace(/\s+/g, ' ').trim() : '';

    columns.forEach((column, position) => {
      const cell = cells[position];
      if (cell.length === 0) {
        emptyCells += 1;
        return;
      }
      const cleaned = cleanCell(cell);
      for (const char of cleaned.junk) junkChars.add(char);
      stopCodons += cleaned.stopCodons;
      if (cleaned.sequence.length === 0) {
        emptyCells += 1;
        return;
      }
      const sequence = uppercase ? cleaned.sequence.toUpperCase() : cleaned.sequence;
      for (const residue of sequence) {
        if (CORE_SET.has(residue)) continue;
        ambiguous.add(residue);
      }
      const suffix = `${separator}${column.chain}`;
      const header = `${safeId}${suffix}${description.length > 0 ? ` ${description}` : ''}`;
      headers.set(header, (headers.get(header) ?? 0) + 1);
      records.push({
        id: safeId,
        chain: column.chain,
        suffix,
        header,
        sequence,
        line: lineNumber,
        column: column.label || `#${column.index + 1}`,
      });
      residues += sequence.length;
    });
  });

  if (blankRows > 0) warnings.push({ level: 'info', code: 'blank-rows', params: { count: blankRows } });
  if (missingIds > 0) {
    warnings.push({ level: 'warn', code: 'missing-id', params: { count: missingIds } });
  }
  if (spacedIds > 0) {
    warnings.push({ level: 'info', code: 'spaced-id', params: { count: spacedIds } });
  }
  if (emptyCells > 0) warnings.push({ level: 'info', code: 'empty-cells', params: { count: emptyCells } });
  if (stopCodons > 0) warnings.push({ level: 'info', code: 'stop-codons', params: { count: stopCodons } });
  if (junkChars.size > 0) {
    warnings.push({ level: 'info', code: 'cleaned-chars', params: { chars: [...junkChars].slice(0, 12).join(' ') } });
  }
  if (ambiguous.size > 0) {
    warnings.push({ level: 'info', code: 'ambiguous-residues', params: { chars: [...ambiguous].slice(0, 12).join(' ') } });
  }
  const repeated = [...headers.entries()].filter(([, count]) => count > 1).map(([header]) => header);
  if (repeated.length > 0) {
    warnings.push({
      level: 'warn',
      code: 'duplicate-headers',
      params: { headers: repeated.slice(0, 6).join(' / '), count: repeated.length },
    });
  }
  if (records.length === 0) warnings.push({ level: 'warn', code: 'no-records', params: {} });

  return {
    records,
    text: formatFasta(records, { width }),
    warnings,
    stats: {
      rows: table.dataRows.length,
      records: records.length,
      residues,
      columns: columns.length,
      emptyCells,
    },
  };
}
