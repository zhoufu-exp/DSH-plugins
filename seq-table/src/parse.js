/**
 * Sequence text → table core.
 *
 * The input is a block-oriented text file: a `# comment` line opens a construct,
 * `>ID.chain` headers start one chain, and every following non-empty line
 * continues that chain, even when blank lines separate wrapped fragments. Two
 * constructs therefore produce one table row each, with one column per chain
 * type. Pure functions only: no DOM, no React, no Node APIs, so the browser
 * bundle and the unit tests share this file.
 *
 * Plain FASTA is accepted as well. When no header in the whole input carries a
 * chain suffix — the `>ID` / `>ID description` shape of ordinary FASTA files,
 * including files whose name has no extension — every record is one
 * single-chain construct, and its sequence lands in `defaultChain` (H unless the
 * caller says otherwise) instead of the “未标注” column. In that shape each `>`
 * header starts a new row even when a `#` comment line opens the construct, so
 * records are never concatenated by accident. A header description fills the
 * comment when the construct has no `#` comment of its own.
 */

/** Chain columns the request names, in output order. */
export const BASE_CHAIN_ORDER = ['H', 'L', 'M', 'N'];

/** The twenty standard residues. */
export const CORE_RESIDUES = 'ACDEFGHIKLMNPQRSTVWY';

/** IUPAC ambiguity codes and selenocysteine/pyrrolysine, accepted without noise. */
export const AMBIGUOUS_RESIDUES = 'BZXUOJ';

/** Column that holds chains whose header carried no recognised chain suffix. */
export const UNLABELED_COLUMN = '未标注';

const CORE_SET = new Set(CORE_RESIDUES.split(''));
const AMBIGUOUS_SET = new Set(AMBIGUOUS_RESIDUES.split(''));
const CHAIN_SUFFIX = /^[A-Za-z][A-Za-z0-9]{0,3}$/;

/** Internal marker for a chain whose header had no suffix; never a column name. */
const PENDING_CHAIN = '';

/**
 * Read one header line into an identifier, a chain label and a FASTA description.
 * `2601B001.H` → `{ id: '2601B001', type: 'H', description: '' }`;
 * `seq1 Homo sapiens VHH` → `{ id: 'seq1', type: '', description: 'Homo sapiens VHH' }`.
 * A header without a recognised suffix keeps the whole identifier and reports an
 * empty label.
 * @param {string} header text after `>`.
 * @returns {{id: string, type: string, description: string}} parts.
 */
export function splitHeader(header) {
  const text = String(header == null ? '' : header).trim();
  const space = text.search(/\s/);
  const name = space < 0 ? text : text.slice(0, space);
  const description = space < 0 ? '' : text.slice(space + 1).trim();
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const suffix = name.slice(dot + 1);
    if (CHAIN_SUFFIX.test(suffix)) {
      return { id: name.slice(0, dot), type: suffix.toUpperCase(), description };
    }
  }
  return { id: name, type: '', description };
}

/**
 * Accept only a plausible chain label from the caller; anything else falls back
 * to heavy chain, the default for single-chain antibody fragments.
 * @param {unknown} value requested chain label.
 * @returns {string} validated upper-case label.
 */
function normalizeChain(value) {
  const text = String(value == null ? '' : value).trim();
  return CHAIN_SUFFIX.test(text) ? text.toUpperCase() : 'H';
}

/**
 * Convert the posted text into constructs with one sequence per chain type.
 * @param {string} rawText pasted text.
 * @param {{defaultChain?: string}} [options] `defaultChain` receives the sequence
 *   of every header without a chain suffix when the input is plain FASTA (no
 *   header in the whole text carries one); it defaults to `H`.
 * @returns {{
 *   constructs: Array<{comment: string, id: string, chains: Record<string, string>}>,
 *   columns: string[],
 *   warnings: Array<{level: 'info'|'warn', message: string}>,
 *   stats: {constructs: number, chains: number, residues: number, comments: number},
 * }} parsed input.
 */
export function parseConstructs(rawText, options = {}) {
  const defaultChain = normalizeChain(options?.defaultChain);
  const text = String(rawText == null ? '' : rawText).replace(/^\uFEFF/, '');
  const lines = text.split(/\r\n|\r|\n/);

  // A text without a single chain suffix is record-oriented FASTA: every header
  // carries a whole sequence, so each one starts its own row (see the header
  // branch below) and the sequence goes to the default chain column.
  const trimmed = lines.map((line) => line.trim()).filter((line) => line.length > 0);
  const hasSuffix = trimmed.some((line) => line.startsWith('>') && splitHeader(line.slice(1)).type !== '');

  const constructs = [];
  const warnings = [];
  const warned = new Set();
  const extraTypes = [];
  const badResidues = new Set();
  const ambiguousResidues = new Set();
  let cleanedLineCount = 0;
  let stopCodons = 0;

  let current = null;
  let chain = null;
  let strayLines = 0;
  let pendingChains = 0;
  let order = 0;

  const warn = (level, code, params, message) => {
    const key = `${code}:${JSON.stringify(params ?? {})}`;
    if (warned.has(key)) return;
    warned.add(key);
    warnings.push({ level, code, params: params ?? {}, message });
  };

  const startConstruct = (comment) => {
    current = {
      comment,
      description: '',
      headerSeen: false,
      id: '',
      chains: Object.create(null),
      order: order += 1,
      ids: [],
    };
    constructs.push(current);
    chain = null;
  };

  const closeChain = () => {
    if (chain === null || current === null) return;
    const sequence = chain.parts.join('');
    const pendingLabel = hasSuffix ? UNLABELED_COLUMN : defaultChain;
    if (sequence.length === 0) {
      warn('info', 'empty-chain',
        { id: current.id || `#${current.order}`, chain: chain.type || pendingLabel },
        `构建体 ${current.id || `#${current.order}`} 的 ${chain.type || pendingLabel} 链没有序列`);
      chain = null;
      return;
    }
    const type = chain.type;
    if (type === PENDING_CHAIN) {
      // The column is decided after the whole text is read: plain FASTA sends the
      // sequence to defaultChain, a mixed file keeps it in its own column.
      pendingChains += 1;
    } else if (!BASE_CHAIN_ORDER.includes(type) && !extraTypes.includes(type)) {
      extraTypes.push(type);
      warn('info', 'extra-chain', { chain: type },
        `出现 H/L/M/N 之外的链类型“${type}”，已作为附加列输出`);
    }
    const previous = current.chains[type];
    if (previous !== undefined) {
      current.chains[type] = previous + sequence;
      warn('warn', 'duplicate-chain',
        { id: current.id || `#${current.order}`, chain: type || pendingLabel },
        `构建体 ${current.id || `#${current.order}`} 出现重复的 ${type || pendingLabel} 链标题，序列已按出现顺序拼接`);
    } else {
      current.chains[type] = sequence;
    }
    // A description only counts once its chain actually carries a sequence, so an
    // empty header cannot label the next record.
    if (chain.description && current.description === '') current.description = chain.description;
    current.ids.push(chain.id);
    chain = null;
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (line.length === 0) return;

    if (line.startsWith('#')) {
      // Consecutive comment lines above one header are one banner, not several
      // comment-only constructs.
      const comment = line.slice(1).trim();
      if (current !== null && !current.headerSeen && Object.keys(current.chains).length === 0) {
        current.comment = current.comment === '' ? comment : `${current.comment} ${comment}`;
        return;
      }
      closeChain();
      startConstruct(comment);
      return;
    }

    if (line.startsWith('>')) {
      closeChain();
      // Without any chain suffix a header carries a whole record: it opens a new
      // row unless a `#` comment just opened one and nothing filled it yet.
      if (current === null || (!hasSuffix && current.headerSeen)) {
        startConstruct('');
      }
      current.headerSeen = true;
      const { id, type, description } = splitHeader(line.slice(1).trim());
      chain = { id, type, description, parts: [] };
      return;
    }

    const cleaned = line.replace(/[^A-Za-z*]/g, '');
    if (cleaned !== line) cleanedLineCount += 1;
    const residues = cleaned.replace(/\*/g, '');
    if (residues.length < cleaned.length) stopCodons += 1;
    if (residues.length === 0) return;
    if (chain === null) {
      strayLines += 1;
      return;
    }
    chain.parts.push(residues.toUpperCase());
  });

  closeChain();

  // A text without any chain suffix is plain FASTA: one sequence per record, so
  // it belongs in the default chain column rather than in a separate one.
  const unlabeledTarget = hasSuffix ? UNLABELED_COLUMN : defaultChain;
  if (pendingChains > 0) {
    constructs.forEach((construct) => {
      const pending = construct.chains[PENDING_CHAIN];
      if (pending === undefined) return;
      delete construct.chains[PENDING_CHAIN];
      const fixed = construct.chains[unlabeledTarget];
      construct.chains[unlabeledTarget] = fixed === undefined ? pending : fixed + pending;
    });
    if (!BASE_CHAIN_ORDER.includes(unlabeledTarget) && !extraTypes.includes(unlabeledTarget)) {
      extraTypes.push(unlabeledTarget);
    }
    if (hasSuffix) {
      warn('warn', 'unlabeled-header', {},
        '部分标题缺少链后缀（例如 >ID.H）；这些序列放在“未标注”列，请确认');
    } else {
      warn('info', 'plain-fasta', { count: pendingChains, chain: unlabeledTarget },
        `标题没有链后缀：${pendingChains} 条序列已放入 ${unlabeledTarget} 列`);
    }
  }

  // Chain identifiers inside one construct must agree; a mismatch means a typo
  // in a header, so the first identifier wins and the row is reported.
  constructs.forEach((construct) => {
    const ids = [...new Set(construct.ids.filter((id) => id.length > 0))];
    construct.id = ids[0] ?? '';
    if (construct.comment === '' && construct.description !== '') {
      construct.comment = construct.description;
    }
    if (ids.length > 1) {
      warn('warn', 'id-mismatch',
        { id: construct.id, ids: ids.join(' / ') },
        `构建体 ${construct.id} 内的链标题使用了不同编号：${ids.join(' / ')}`);
    }
  });

  // A record whose header carries no sequence would otherwise render as a blank
  // row; drop it and say so. A comment that trails the last record is not a
  // skipped record, and comment-only input is simply nothing to convert.
  const records = constructs.filter((construct) => Object.keys(construct.chains).length > 0);
  const skipped = constructs.filter((construct) => (
    construct.headerSeen && Object.keys(construct.chains).length === 0
  )).length;
  if (skipped > 0) {
    warn('info', 'empty-record', { count: skipped },
      `有 ${skipped} 条记录没有任何序列，已跳过`);
  }
  if (hasSuffix) {
    const noComment = records.filter((construct) => construct.comment === '').length;
    if (noComment > 0) {
      warn('info', 'header-without-comment', { count: noComment },
        `有 ${noComment} 个构建体没有注释（既没有 # 注释，也没有标题描述）`);
    }
  }

  // Residue validation, on the assembled sequences.
  const chainCount = { total: 0, residues: 0 };
  records.forEach((construct) => {
    Object.entries(construct.chains).forEach(([type, sequence]) => {
      chainCount.total += 1;
      chainCount.residues += sequence.length;
      for (const residue of sequence) {
        if (CORE_SET.has(residue)) continue;
        if (AMBIGUOUS_SET.has(residue)) {
          ambiguousResidues.add(residue);
          continue;
        }
        badResidues.add(residue);
      }
    });
  });

  if (strayLines > 0) {
    warn('warn', 'stray-lines', { count: strayLines },
      `有 ${strayLines} 行序列出现在任何标题之前，已忽略`);
  }
  if (cleanedLineCount > 0) {
    warn('info', 'cleaned-lines', {}, '序列行中的非字母字符（空格、数字、连字符）已自动去除');
  }
  if (stopCodons > 0) {
    warn('info', 'stop-codons', {}, '序列中的终止符 * 已去除');
  }
  if (badResidues.size > 0) {
    warn('warn', 'bad-residues', { chars: [...badResidues].slice(0, 12).join(' ') },
      `出现无法识别的残基字符：${[...badResidues].slice(0, 12).join(' ')}`);
  }
  if (ambiguousResidues.size > 0) {
    warn('info', 'ambiguous-residues', { chars: [...ambiguousResidues].slice(0, 12).join(' ') },
      `出现简并/非标准残基：${[...ambiguousResidues].slice(0, 12).join(' ')}`);
  }

  const duplicateIds = new Map();
  records.forEach((construct) => {
    if (!construct.id) return;
    duplicateIds.set(construct.id, (duplicateIds.get(construct.id) ?? 0) + 1);
  });
  const repeated = [...duplicateIds.entries()].filter(([, count]) => count > 1).map(([id]) => id);
  if (repeated.length > 0) {
    warn('warn', 'duplicate-ids', { ids: repeated.slice(0, 8).join(', ') },
      `构建体编号重复：${repeated.slice(0, 8).join(', ')}`);
  }

  // Missing-chain notes only make sense for multi-chain constructs; in plain
  // FASTA every record has exactly one chain by definition.
  if (hasSuffix) {
    BASE_CHAIN_ORDER.forEach((type) => {
      const missing = records.filter((construct) => !construct.chains[type]).length;
      if (missing > 0 && missing < records.length) {
        warn('info', 'missing-chain', { chain: type, count: missing },
          `有 ${missing} 个构建体没有 ${type} 链，该列留空`);
      }
    });
  }

  const columns = [...BASE_CHAIN_ORDER, ...extraTypes];

  return {
    constructs: records.map(({ comment, id, chains }) => ({
      comment,
      id,
      chains: Object.fromEntries(Object.entries(chains)),
    })),
    columns,
    warnings,
    stats: {
      constructs: records.length,
      chains: chainCount.total,
      residues: chainCount.residues,
      comments: records.filter((construct) => construct.comment.length > 0).length,
    },
  };
}

/**
 * Turn parsed constructs into a header row and value rows.
 * @param {ReturnType<typeof parseConstructs>} parsed parsed input.
 * @param {{comment?: string, id?: string}} [labels] localized labels for the first
 *   two columns; they default to the Chinese column names the conversion targets.
 * @returns {{header: string[], rows: string[][], columns: string[]}} table.
 */
export function buildTable(parsed, labels = {}) {
  const columns = parsed.columns.length > 0 ? parsed.columns : [...BASE_CHAIN_ORDER];
  const header = [labels.comment ?? '注释', labels.id ?? 'ID', ...columns];
  const rows = parsed.constructs.map((construct) => [
    construct.comment,
    construct.id,
    ...columns.map((type) => construct.chains[type] ?? ''),
  ]);
  return { header, rows, columns };
}

/**
 * Serialise the table as tab-separated text, ready to paste into a spreadsheet.
 * @param {{header: string[], rows: string[][]}} table table.
 * @param {{includeHeader?: boolean}} [options] options.
 * @returns {string} TSV text with CRLF row endings.
 */
export function toTsv(table, options = {}) {
  const includeHeader = options.includeHeader !== false;
  const lines = [];
  if (includeHeader) lines.push(table.header.join('\t'));
  for (const row of table.rows) {
    lines.push(row.map((cell) => String(cell ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t'));
  }
  return lines.join('\r\n');
}

/**
 * Serialise the table as RFC 4180 CSV text.
 * @param {{header: string[], rows: string[][]}} table table.
 * @param {{includeHeader?: boolean}} [options] options.
 * @returns {string} CSV text with CRLF row endings.
 */
export function toCsv(table, options = {}) {
  const includeHeader = options.includeHeader !== false;
  const quote = (cell) => {
    const value = String(cell ?? '');
    return /[",\r\n\t]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  };
  const lines = [];
  if (includeHeader) lines.push(table.header.map(quote).join(','));
  for (const row of table.rows) lines.push(row.map(quote).join(','));
  return lines.join('\r\n');
}
