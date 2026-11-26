/**
 * Input parsing and annotation pipeline.
 *
 * Turns pasted text (FASTA, a table, or one bare sequence) into molecules, runs
 * the constant-region annotator on every chain, and returns table rows plus the
 * warnings the panel lists.
 */

import {
  annotateSequence,
  chainFromHeader,
  cleanSequence,
  formatMutation,
  GOOD_IDENTITY,
  KINDS,
  mergeChains,
  MIN_COVERAGE,
  normalizeReferences,
} from './annotate.js';

/** Column names that identify the molecule ID. */
const ID_NAMES = new Set([
  'id', '编号', '名称', 'name', 'clone', '抗体', 'antibody', 'sample', '样品',
  'construct', '构建体', 'molecule', '分子', 'no', 'number', '序号', '抗体编号',
]);

/** Column names that identify a free-text note. */
const COMMENT_NAMES = new Set([
  '注释', '备注', 'comment', 'comments', 'note', 'notes', 'description', 'desc',
  '描述', '说明', 'label',
]);

const AUTO_CHAIN_ORDER = ['H', 'L', 'M', 'N', 'κ', 'λ'];

/** Maximum records and residues the panel will process in one run. */
export const MAX_RECORDS = 600;
export const MAX_RESIDUES = 4000;

/**
 * Whether a cell holds a protein sequence.
 * @param {string} value raw cell text.
 * @returns {boolean} sequence-like.
 */
export function looksLikeSequence(value) {
  const text = String(value ?? '').trim();
  if (text.length < 12) return false;
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length / text.length < 0.92) return false;
  const { sequence } = cleanSequence(text);
  if (sequence.length < 12) return false;
  return new Set(sequence).size >= 5;
}

/**
 * Recognise the shape of the pasted text.
 * @param {string} text pasted text.
 * @param {string} [fileName] source file name, when a file was loaded.
 * @returns {'empty'|'fasta'|'table'|'sequence'} input kind.
 */
export function detectInputKind(text, fileName = '') {
  const value = String(text ?? '');
  if (!value.trim()) return 'empty';
  if (/^\s*>/m.test(value)) return 'fasta';
  if (/\.(xlsx|xlsm|xls)$/i.test(fileName)) return 'table';
  const lines = value.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const delimited = lines.filter((line) => /\t|;|,/.test(line)).length;
  if (delimited >= Math.max(1, Math.ceil(lines.length * 0.6))) return 'table';
  const compact = value.replace(/\s/g, '');
  const { sequence } = cleanSequence(value);
  if (sequence.length >= 10 && sequence.length / Math.max(1, compact.length) >= 0.9) {
    return 'sequence';
  }
  return 'table';
}

/**
 * Split one delimited line, honouring double quotes.
 * @param {string} line raw line.
 * @param {string} delimiter one character.
 * @returns {string[]} cells.
 */
function splitLine(line, delimiter) {
  if (delimiter === '') return [line];
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells;
}

/**
 * Choose the separator used by a block of text.
 * @param {string[]} lines non-empty lines.
 * @returns {string} `\t`, `;`, `,` or an empty string for a single column.
 */
export function detectDelimiter(lines) {
  const candidates = ['\t', ';', ','];
  let best = '';
  let bestScore = 0;
  for (const delimiter of candidates) {
    const counts = lines.map((line) => splitLine(line, delimiter).length - 1);
    const withSeparator = counts.filter((count) => count > 0).length;
    const score = withSeparator * 100 + counts.reduce((total, count) => total + count, 0);
    if (withSeparator > 0 && score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Parse a delimited table into rows.
 * @param {string} text table text.
 * @returns {{delimiter: string, rows: string[][]}} parsed table.
 */
export function parseDelimited(text) {
  const lines = String(text ?? '').split(/\r?\n/).filter((line) => line.trim().length > 0);
  const delimiter = detectDelimiter(lines);
  return { delimiter, rows: lines.map((line) => splitLine(line, delimiter).map((cell) => cell.trim())) };
}

/**
 * Build a chain label for a column that has no recognised name.
 * @param {Set<string>} used labels already taken.
 * @returns {string} next free label.
 */
function nextAutoChain(used) {
  for (const label of AUTO_CHAIN_ORDER) {
    if (!used.has(label)) return label;
  }
  return `chain${used.size + 1}`;
}

/**
 * Work out what each column holds.
 * @param {string[]} header header cells (empty strings when the table has no header).
 * @param {string[][]} rows data rows.
 * @returns {{columns: Array, idIndex: number, commentIndex: number}} column roles.
 */
function classifyColumns(header, rows) {
  const used = new Set();
  const columns = header.map((label, index) => {
    const key = String(label ?? '').trim().toLowerCase().replace(/[\s_.\-]+/g, '');
    const sample = rows.slice(0, 12).map((row) => row[index] ?? '');
    const sequenceRate = sample.filter((cell) => looksLikeSequence(cell)).length / Math.max(1, sample.length);
    if (ID_NAMES.has(key)) return { index, label: label || `#${index + 1}`, role: 'id', chain: null, sequenceRate };
    if (COMMENT_NAMES.has(key)) return { index, label: label || `#${index + 1}`, role: 'comment', chain: null, sequenceRate };
    const chain = chainFromHeader(label);
    if (chain) {
      const label2 = used.has(chain) ? `${chain}${used.size + 1}` : chain;
      used.add(label2);
      return { index, label: label || `#${index + 1}`, role: 'chain', chain: label2, sequenceRate };
    }
    if (sequenceRate >= 0.6) {
      const label2 = nextAutoChain(used);
      used.add(label2);
      return { index, label: label || `#${index + 1}`, role: 'chain', chain: label2, sequenceRate };
    }
    return { index, label: label || `#${index + 1}`, role: 'skip', chain: null, sequenceRate };
  });

  let idIndex = columns.find((column) => column.role === 'id')?.index ?? -1;
  const commentIndex = columns.find((column) => column.role === 'comment')?.index ?? -1;
  if (idIndex < 0) {
    // First column that is not a sequence column becomes the ID.
    const candidate = columns.find((column) => column.role !== 'chain' && column.role !== 'comment');
    if (candidate) {
      candidate.role = 'id';
      idIndex = candidate.index;
    }
  }
  return { columns, idIndex, commentIndex };
}

/**
 * Read a table and describe its columns.
 * @param {string} text table text.
 * @param {{hasHeader?: boolean|null}} [options] header override.
 * @returns {object} table description with data rows and chain columns.
 */
export function analyseTable(text, options = {}) {
  const { delimiter, rows } = parseDelimited(text);
  if (rows.length === 0) {
    return { delimiter, hasHeader: false, header: [], rows: [], columns: [], idIndex: -1, commentIndex: -1, chainColumns: [], warnings: [], columnCount: 0 };
  }
  const warnings = [];
  const first = rows[0];
  const sequenceCells = first.filter((cell) => looksLikeSequence(cell)).length;
  const nonEmpty = first.filter((cell) => String(cell).length > 0).length;
  const autoHeader = sequenceCells === 0 && nonEmpty >= 2;
  const hasHeader = typeof options.hasHeader === 'boolean' ? options.hasHeader : autoHeader;
  if (typeof options.hasHeader !== 'boolean' && !autoHeader && nonEmpty >= 2 && sequenceCells < nonEmpty) {
    warnings.push({ code: 'no-header', level: 'info' });
  }
  const header = hasHeader ? first : first.map((_, index) => '');
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const columnCount = Math.max(...rows.map((row) => row.length), 0);
  const { columns, idIndex } = classifyColumns(header, dataRows);
  const commentIndex = columns.find((column) => column.role === 'comment')?.index ?? -1;
  const chainColumns = columns.filter((column) => column.role === 'chain');

  for (const column of columns) {
    if (column.role === 'skip') {
      const sample = dataRows.find((row) => String(row[column.index] ?? '').length > 0)?.[column.index] ?? '';
      warnings.push({ code: 'skipped-column', level: 'info', params: { label: column.label, sample: String(sample).slice(0, 18) } });
    }
  }
  if (chainColumns.length === 0) {
    warnings.push({ code: 'no-sequence-column', level: 'error' });
  }
  return { delimiter, hasHeader, header, rows: dataRows, columns, idIndex, commentIndex, chainColumns, columnCount, warnings };
}

/**
 * Note the characters a sequence cleanup dropped.
 * @param {{removed: string[], ambiguous: string[]}} cleaned cleanup result.
 * @param {string} id record ID.
 * @param {string} chain chain label.
 * @param {Array} warnings warning sink.
 */
function noteCleanup(cleaned, id, chain, warnings) {
  if (cleaned.removed.length > 0) {
    warnings.push({ code: 'cleaned-chars', level: 'info', params: { chars: cleaned.removed.join(' '), id, chain } });
  }
  if (cleaned.ambiguous.length > 0) {
    warnings.push({ code: 'ambiguous-residues', level: 'info', params: { chars: cleaned.ambiguous.join(' '), id, chain } });
  }
}

/**
 * Strip a trailing chain token from an ID, but only when it really is a chain
 * (`EX001_H` → `EX001`), so `EX001_1` keeps its own molecule.
 * @param {string} id record ID.
 * @param {string|null} chain chain label detected for the record.
 * @returns {string} base ID.
 */
function baseIdOf(id, chain) {
  if (!chain) return id;
  const match = String(id).match(/^(.+)[._\-|:/]([A-Za-z0-9]{1,4})$/);
  if (!match) return id;
  return chainFromHeader(match[2]) ? match[1] : id;
}

/**
 * Build molecules from FASTA records, grouping chains that share a base ID.
 * @param {string} text FASTA text.
 * @param {Array} warnings warning sink.
 * @returns {Array} molecules.
 */
function moleculesFromFasta(text, warnings) {
  const records = [];
  let current = null;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith(';')) continue;
    if (line.startsWith('>')) {
      current = { header: line.slice(1).trim(), lines: [] };
      records.push(current);
      continue;
    }
    if (!current) {
      current = { header: '', lines: [] };
      records.push(current);
    }
    current.lines.push(line);
  }

  const molecules = [];
  const byBase = new Map();
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const [firstToken, ...rest] = record.header.split(/\s+/);
    const id = (firstToken || `seq${index + 1}`).trim() || `seq${index + 1}`;
    const chain = chainFromHeader(id) ?? chainFromHeader(record.header);
    const base = baseIdOf(id, chain);
    const cleaned = cleanSequence(record.lines.join(''));
    if (cleaned.sequence.length === 0) {
      warnings.push({ code: 'empty-record', level: 'warn', params: { id } });
      continue;
    }
    if (cleaned.sequence.length > MAX_RESIDUES) {
      warnings.push({ code: 'too-long', level: 'warn', params: { id, length: cleaned.sequence.length, limit: MAX_RESIDUES } });
      continue;
    }
    noteCleanup(cleaned, base, chain ?? '', warnings);
    const chainEntry = {
      label: chain,
      sequence: cleaned.sequence,
      source: 'fasta',
    };
    const existing = byBase.get(base);
    if (existing) {
      existing.chains.push(chainEntry);
    } else {
      const molecule = {
        id: base,
        comment: rest.join(' ').trim(),
        header: record.header,
        chains: [chainEntry],
        source: 'fasta',
      };
      byBase.set(base, molecule);
      molecules.push(molecule);
    }
  }
  return molecules;
}

/**
 * Build molecules from a delimited table.
 * @param {string} text table text.
 * @param {{hasHeader?: boolean|null}} options header override.
 * @param {Array} warnings warning sink.
 * @returns {{molecules: Array, table: object}} molecules and the table description.
 */
function moleculesFromTable(text, options, warnings) {
  const table = analyseTable(text, options);
  if (table.rows.length === 0) return { molecules: [], table };
  const molecules = [];
  let missingId = 0;
  let emptyCells = 0;
  for (let index = 0; index < table.rows.length; index += 1) {
    const row = table.rows[index];
    if (row.every((cell) => String(cell ?? '').trim().length === 0)) continue;
    let id = table.idIndex >= 0 ? String(row[table.idIndex] ?? '').trim() : '';
    if (!id) {
      id = `row${index + 1}`;
      missingId += 1;
    }
    const comment = table.commentIndex >= 0 ? String(row[table.commentIndex] ?? '').trim() : '';
    const chains = [];
    for (const column of table.chainColumns) {
      const cell = String(row[column.index] ?? '').trim();
      if (!cell) {
        emptyCells += 1;
        continue;
      }
      const cleaned = cleanSequence(cell);
      if (cleaned.sequence.length === 0) {
        emptyCells += 1;
        continue;
      }
      if (cleaned.sequence.length > MAX_RESIDUES) {
        warnings.push({ code: 'too-long', level: 'warn', params: { id, length: cleaned.sequence.length, limit: MAX_RESIDUES } });
        continue;
      }
      noteCleanup(cleaned, id, column.chain, warnings);
      chains.push({ label: column.chain, sequence: cleaned.sequence, source: 'table', column: column.label });
    }
    if (chains.length === 0) continue;
    molecules.push({ id, comment, chains, source: 'table', row: index + 1 });
  }
  if (missingId > 0) warnings.push({ code: 'missing-id', level: 'info', params: { count: missingId } });
  if (emptyCells > 0) warnings.push({ code: 'empty-cells', level: 'info', params: { count: emptyCells } });
  return { molecules, table };
}

/**
 * Annotate one chain and collect its notes.
 * @param {object} chain chain entry.
 * @param {object} molecule owning molecule.
 * @param {Array} references normalised references.
 * @returns {{row: object, notes: Array}} annotated chain row.
 */
function annotateChain(chain, molecule, references) {
  const result = annotateSequence(chain.sequence, references);
  const hit = result.primary;
  const notes = [];
  if (!hit) {
    notes.push({ code: 'no-hit', level: 'warn', params: { id: molecule.id, chain: chain.label ?? '?' } });
  } else {
    if (hit.identity < GOOD_IDENTITY) {
      notes.push({
        code: 'low-identity',
        level: 'warn',
        params: { id: molecule.id, chain: chain.label ?? '?', identity: Math.round(hit.identity * 1000) / 10 },
      });
    }
    if (!hit.fullCoverage) {
      notes.push({
        code: 'partial',
        level: 'info',
        params: { id: molecule.id, chain: chain.label ?? '?', from: hit.euStart, to: hit.euEnd },
      });
    }
    if (result.alternatives.length > 0) {
      // A second parent of the same isotype family (IgG1 vs IgG4) is expected;
      // only a different chain type or an equally good match is worth a note.
      const notable = result.alternatives.filter((alternative) => (
        alternative.kind !== hit.kind || alternative.score >= hit.score * 0.97
      ));
      if (notable.length > 0) {
        notes.push({
          code: 'multiple-hits',
          level: 'info',
          params: {
            id: molecule.id,
            chain: chain.label ?? '?',
            labels: notable.map((alternative) => alternative.refLabel).join(' / '),
          },
        });
      }
    }
    if (hit.insertions.length > 0) {
      notes.push({
        code: 'insertions',
        level: 'info',
        params: { id: molecule.id, chain: chain.label ?? '?', count: hit.insertions.length },
      });
    }
  }
  const chainLabel = chain.label ?? hit?.chain ?? '?';
  const row = {
    key: `${molecule.id}#${chainLabel}#${molecule.row ?? molecule.chains.indexOf(chain)}`,
    moleculeIndex: molecule.index,
    id: molecule.id,
    comment: molecule.comment,
    chain: chainLabel,
    sequence: chain.sequence,
    sequenceLength: chain.sequence.length,
    source: chain.source,
    hit,
    alternatives: result.alternatives,
    notes,
  };
  return { row, notes };
}

/**
 * Run the whole pipeline.
 * @param {string} text pasted text or a table extracted from a workbook.
 * @param {{hasHeader?: boolean|null, references?: Array, fileName?: string}} [options] options.
 * @returns {object} rows, merged molecule rows, stats and warnings.
 */
export function analyse(text, options = {}) {
  const warnings = [];
  const kind = detectInputKind(text, options.fileName ?? '');
  const references = normalizeReferences(options.references);
  let molecules = [];
  let table = null;

  if (kind === 'empty') {
    return { kind, molecules: [], rows: [], merged: [], table: null, stats: { molecules: 0, chains: 0, annotated: 0, mutations: 0, failed: 0 }, warnings: [] };
  }
  if (kind === 'fasta' || kind === 'sequence') {
    molecules = moleculesFromFasta(text, warnings);
  } else {
    const parsed = moleculesFromTable(text, options, warnings);
    molecules = parsed.molecules;
    table = parsed.table;
    warnings.push(...table.warnings);
  }

  if (molecules.length > MAX_RECORDS) {
    warnings.push({ code: 'too-many', level: 'warn', params: { count: molecules.length, limit: MAX_RECORDS } });
    molecules = molecules.slice(0, MAX_RECORDS);
  }

  molecules.forEach((molecule, index) => {
    molecule.index = index;
  });

  const rows = [];
  const merged = [];
  let mutations = 0;
  let annotated = 0;
  let chains = 0;

  for (const molecule of molecules) {
    const chainRows = [];
    for (const chain of molecule.chains) {
      chains += 1;
      const { row, notes } = annotateChain(chain, molecule, references);
      warnings.push(...notes);
      if (row.hit) {
        annotated += 1;
        mutations += row.hit.mutations.length + row.hit.deletions.length;
      }
      chainRows.push(row);
      rows.push(row);
    }
    merged.push({
      key: `molecule-${molecule.index}`,
      id: molecule.id,
      comment: molecule.comment,
      chains: chainRows.map((row) => ({
        chain: row.chain,
        mutations: row.hit ? [...row.hit.mutations, ...row.hit.deletions] : [],
        annotated: Boolean(row.hit),
        kind: row.hit?.kind ?? null,
      })),
      chainCount: chainRows.length,
      annotation: mergeChains(chainRows.map((row) => ({
        chain: row.chain,
        mutations: row.hit ? [...row.hit.mutations, ...row.hit.deletions] : [],
        annotated: Boolean(row.hit),
      })), { unmatched: '?' }),
      rowKeys: chainRows.map((row) => row.key),
    });
  }

  const stats = {
    molecules: molecules.length,
    chains,
    annotated,
    mutations,
    failed: chains - annotated,
  };
  return { kind, molecules, rows, merged, table, stats, warnings: dedupeWarnings(warnings) };
}

/**
 * Drop repeated warnings that carry identical parameters.
 * @param {Array} warnings warning list.
 * @returns {Array} deduplicated list.
 */
export function dedupeWarnings(warnings) {
  const seen = new Set();
  const out = [];
  for (const warning of warnings) {
    const key = `${warning.level}|${warning.code}|${JSON.stringify(warning.params ?? {})}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(warning);
  }
  return out;
}

/**
 * Compact domain text such as `CH1–CH3` for one annotated hit.
 * @param {object|null} hit annotated hit.
 * @returns {string} region label.
 */
export function regionText(hit) {
  if (!hit) return '';
  const domains = Array.isArray(hit.domains) ? hit.domains : [];
  if (domains.length === 0) return '—';
  if (domains.length === 1) return domains[0];
  return `${domains[0]}–${domains[domains.length - 1]}`;
}

/**
 * Mutation text for one row, deletions included, ascending EU.
 * @param {object} row annotated chain row.
 * @param {number} [limit] keep at most this many entries.
 * @returns {{text: string, hidden: number}} mutation text.
 */
export function rowMutationText(row, limit = 0) {
  if (!row?.hit) return { text: '', hidden: 0 };
  const entries = [...row.hit.mutations, ...row.hit.deletions].sort((a, b) => a.eu - b.eu);
  if (entries.length === 0) return { text: '', hidden: 0 };
  const shown = limit > 0 ? entries.slice(0, limit) : entries;
  return {
    text: shown.map(formatMutation).join(', '),
    hidden: entries.length - shown.length,
  };
}

/**
 * One row of `ID / chain / region / coverage` cells for export.
 * @param {object} row annotated chain row.
 * @param {(key: string) => string} t translator for the empty value.
 * @returns {string[]} cells without the localised note column.
 */
export function rowCells(row, t) {
  const hit = row.hit;
  const mutations = rowMutationText(row).text;
  return [
    row.id,
    row.chain,
    hit ? KINDS[hit.kind]?.chain ?? '' : '',
    hit ? `${hit.euStart}–${hit.euEnd}` : '',
    hit ? `${hit.aaCoverage}/${hit.refLength}` : '',
    hit ? `${(hit.identity * 100).toFixed(1)}%` : '',
    mutations || (hit ? t('noneShort') : t('notFoundShort')),
  ];
}

/**
 * One row of `ID / merged annotation` cells for export.
 * @param {object} molecule merged row.
 * @returns {string[]} cells.
 */
export function moleculeCells(molecule) {
  return [molecule.id, molecule.annotation, String(molecule.chainCount)];
}

/**
 * Serialise rows as TSV.
 * @param {string[][]} rows cell rows including a header.
 * @returns {string} text.
 */
export function toTsv(rows) {
  return rows.map((row) => row.map((cell) => String(cell ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}

/**
 * Serialise rows as CSV.
 * @param {string[][]} rows cell rows including a header.
 * @returns {string} text.
 */
export function toCsv(rows) {
  return rows.map((row) => row.map((cell) => {
    const text = String(cell ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(',')).join('\r\n');
}

export { KINDS, MIN_COVERAGE };
