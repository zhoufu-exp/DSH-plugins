/**
 * Constant-region annotator — browser half.
 *
 * A main-column workbench: paste FASTA (or a TSV/CSV table, or drop a
 * .fasta/.tsv/.csv/.xlsx file) on the left, edit the parent constant-region
 * sequences under it, and read the EU-numbered annotation on the right. Every
 * chain is aligned locally to each reference, so a substituted residue becomes
 * `N297G`, a missing one `K447del`, and a chain with no constant region is
 * reported as unmatched.
 *
 * The core modules (CORE, INPUT, XLSX) are inlined by scripts/build.mjs.
 */

const PANEL_ID = 'constant-region';
const STORAGE_KEY = 'dsh.constant-region.v1';
const MAX_RENDER_ROWS = 600;

const DICT = {
  en: {
    panel: 'Constant-region annotation',
    title: 'Constant-region annotation',
    subtitle: 'Annotate constant-region mutations in EU numbering from FASTA, a TSV/CSV table or an Excel workbook.',
    inputTitle: 'Sequence input',
    inputHint: 'Paste FASTA records, a table (one row per molecule, one column per chain) or a single chain; or choose / drop a .fasta, .tsv, .csv, .xlsx file.',
    inputPlaceholder: '>EX001_H\nEVQLVESGGG…ASTKGPSVFPLAP…\n\n>EX001_K\nDIQMTQSPSS…RTVAAPSVFIFPP…',
    chooseFile: 'Choose file',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    example: 'Load example',
    exampleConfirm: 'Replace the input with the example?',
    detectedFasta: 'FASTA · {records} records',
    detectedTable: 'Table · {rows} rows × {columns} columns',
    detectedSequence: 'One sequence · {residues} aa',
    detectedEmpty: 'Nothing loaded',
    fileLoaded: 'File loaded: {name}',
    fileFailed: 'The file could not be read: {message}',
    sheetSelect: 'Worksheet',
    sheetBadge: 'Worksheet “{name}” · {rows} rows × {columns} columns',
    xlsUnsupported: 'Legacy .xls cannot be read. Save the sheet as .xlsx, .csv or .tsv first.',
    dropHint: 'Drop a sequence or table file here',
    dropActive: 'Release to load the file',
    references: 'Parent sequences',
    referencesHint: 'Each chain is compared with these constant regions. Edit a sequence or its first EU number; a blank sequence turns that reference off.',
    referenceName: 'Name',
    referenceStart: 'First EU',
    referenceSequence: 'Sequence',
    referenceLength: '{length} aa',
    referenceRange: 'EU {from}–{to}',
    referenceGaps: 'gap {list}',
    referenceDisabled: 'Empty — not used',
    referenceReset: 'Restore defaults',
    referenceResetDone: 'Default parent sequences restored',
    referenceDetected: 'Detected first EU {start}',
    referencesClosed: 'Edit parent sequences',
    referencesCount: '{count} references',
    viewChain: 'By chain',
    viewMolecule: 'By molecule',
    copy: 'Copy',
    copied: 'Copied {count} rows',
    copyFailed: 'Clipboard unavailable — use the download buttons instead.',
    downloadXlsx: 'Download Excel',
    downloadCsv: 'Download CSV',
    downloaded: 'Downloaded {name}',
    downloadFailed: 'The browser blocked the download',
    statMolecules: '{count} molecules',
    statChains: '{count} chains',
    statMutations: '{count} mutations',
    statFailed: '{count} unmatched',
    captionChain: 'One row per chain. Mutations use WT + EU position + new residue; “del” marks a reference residue missing from the sequence; — means the chain matches its parent.',
    captionMolecule: 'One row per molecule, chains merged the way a design sheet writes them: “H: … | L: …”.',
    captionRefs: 'Reference: {labels}.',
    tableRegion: 'Annotation table',
    emptyTitle: 'Paste sequences to start',
    emptyBody: 'FASTA records and table rows are both accepted. Each chain is compared with IgG1 heavy, kappa and lambda constant regions and every difference is written in EU numbering.',
    noResultTitle: 'Nothing could be annotated',
    noResultBody: 'No chain matched a constant-region reference. Check the input or adjust the parent sequences.',
    columns: {
      id: 'Record',
      comment: 'Source note',
      chain: 'Chain',
      region: 'Constant region',
      coverage: 'Coverage (EU)',
      identity: 'Identity',
      mutations: 'Mutations (EU)',
      notes: 'Notes',
      annotation: 'Annotation (EU)',
      chains: 'Chains',
    },
    noneShort: '—',
    notFoundShort: 'unmatched',
    tooManyRows: 'Showing the first {shown} rows; copy and download include all {total}.',
    warningsTitle: '{count} notes and warnings',
    warn: {
      'no-hit': 'No constant region matched {id} / {chain}.',
      'low-identity': 'Only {identity}% identity for {id} / {chain}: check that the parent sequence is right.',
      'multiple-hits': '{id} / {chain} also matches {labels}; only the best hit is annotated.',
      'partial': '{id} / {chain} covers EU {from}–{to} only.',
      'insertions': '{id} / {chain} has {count} extra residue(s) not in the reference.',
      'cleaned-chars': 'Removed characters “{chars}” in {id} / {chain}.',
      'ambiguous-residues': 'Non-standard residues kept: {chars} ({id} / {chain}).',
      'empty-record': 'Record {id} has no sequence and was skipped.',
      'too-long': 'Record {id} is longer than {limit} aa and was skipped.',
      'too-many': 'Only the first {limit} records are annotated ({count} found).',
      'no-header': 'The first row was read as data because it holds sequences.',
      'no-sequence-column': 'No column holds a protein sequence. Check the header row and the delimiter.',
      'skipped-column': 'Column “{label}” was skipped (for example {sample}).',
      'missing-id': '{count} row(s) have no ID; they use row<number> instead.',
      'empty-cells': '{count} empty chain cell(s) were skipped.',
    },
    notesShort: {
      'low-identity': 'low identity',
      'multiple-hits': 'extra match',
      'partial': 'partial',
      'insertions': 'insertion',
    },
    privacy: 'Annotation runs in this browser. Nothing is uploaded; the input and the parent sequences stay in local storage so a reload keeps them.',
    sheetName: 'Constant-region annotation',
    crashTitle: 'Constant-region annotation failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    reload: 'Reload',
    kindHeavy: 'Heavy chain',
    kindKappa: 'kappa light',
    kindLambda: 'lambda light',
    kindHeavyShort: 'HC',
    kindKappaShort: 'κ',
    kindLambdaShort: 'λ',
    sequenceTitle: 'Sequence',
    exampleComment: 'example',
  },
  zh: {
    panel: '恒定区注释',
    title: '恒定区注释',
    subtitle: '把 FASTA、TSV/CSV 表格或 Excel 里的抗体序列，按 EU 编号注释恒定区突变。',
    inputTitle: '序列输入',
    inputHint: '粘贴 FASTA、表格（一行一个分子、一列一条链）或单条链序列；也可以选择或拖入 .fasta / .tsv / .csv / .xlsx 文件。',
    inputPlaceholder: '>EX001_H\nEVQLVESGGG…ASTKGPSVFPLAP…\n\n>EX001_K\nDIQMTQSPSS…RTVAAPSVFIFPP…',
    chooseFile: '选择文件',
    clear: '清空',
    clearConfirm: '再点一次清空',
    example: '载入示例',
    exampleConfirm: '用示例替换当前输入？',
    detectedFasta: 'FASTA · {records} 条记录',
    detectedTable: '表格 · {rows} 行 × {columns} 列',
    detectedSequence: '单条序列 · {residues} aa',
    detectedEmpty: '尚未输入',
    fileLoaded: '已载入文件：{name}',
    fileFailed: '文件读取失败：{message}',
    sheetSelect: '工作表',
    sheetBadge: '工作表「{name}」· {rows} 行 × {columns} 列',
    xlsUnsupported: '不支持旧版 .xls。请把工作表另存为 .xlsx、.csv 或 .tsv。',
    dropHint: '把序列或表格文件拖到这里',
    dropActive: '松开即可载入',
    references: '亲本序列',
    referencesHint: '每条链与这些恒定区比对。可修改序列或起始 EU 编号；序列留空表示停用该参考。',
    referenceName: '名称',
    referenceStart: '起始 EU',
    referenceSequence: '序列',
    referenceLength: '{length} aa',
    referenceRange: 'EU {from}–{to}',
    referenceGaps: '缺口 {list}',
    referenceDisabled: '留空，不参与比对',
    referenceReset: '恢复默认',
    referenceResetDone: '已恢复默认亲本序列',
    referenceDetected: '已识别起始 EU {start}',
    referencesClosed: '编辑亲本序列',
    referencesCount: '{count} 条参考序列',
    viewChain: '按链',
    viewMolecule: '按分子',
    copy: '复制',
    copied: '已复制 {count} 行',
    copyFailed: '剪贴板不可用——请改用下载按钮。',
    downloadXlsx: '下载 Excel',
    downloadCsv: '下载 CSV',
    downloaded: '已下载 {name}',
    downloadFailed: '浏览器阻止了下载',
    statMolecules: '{count} 个分子',
    statChains: '{count} 条链',
    statMutations: '{count} 个突变',
    statFailed: '{count} 条未匹配',
    captionChain: '一行一条链。突变写作「原残基 + EU 位点 + 新残基」；del 表示序列缺少该参考残基；— 表示与亲本一致。',
    captionMolecule: '一行一个分子，把各链合并成设计表里的写法：「H: … | L: …」。',
    captionRefs: '参考序列：{labels}。',
    tableRegion: '注释表格',
    emptyTitle: '粘贴序列开始注释',
    emptyBody: 'FASTA 记录和表格行都可以。每条链会与 IgG1 重链、kappa 与 lambda 轻链恒定区比对，差异按 EU 编号写出。',
    noResultTitle: '没有可注释的恒定区',
    noResultBody: '没有任何链匹配到恒定区参考序列。请检查输入，或调整亲本序列。',
    columns: {
      id: '记录',
      comment: '原表注释',
      chain: '链',
      region: '恒定区',
      coverage: '覆盖 (EU)',
      identity: '一致性',
      mutations: '突变（EU 编号）',
      notes: '备注',
      annotation: '注释（EU 编号）',
      chains: '链数',
    },
    noneShort: '—',
    notFoundShort: '未匹配',
    tooManyRows: '只显示前 {shown} 行；复制与下载仍包含全部 {total} 行。',
    warningsTitle: '{count} 条提示与警告',
    warn: {
      'no-hit': '{id} / {chain} 没有匹配到恒定区。',
      'low-identity': '{id} / {chain} 一致性只有 {identity}%，请确认亲本序列。',
      'multiple-hits': '{id} / {chain} 还匹配 {labels}；只注释最匹配的一条。',
      'partial': '{id} / {chain} 只覆盖 EU {from}–{to}。',
      'insertions': '{id} / {chain} 有 {count} 个参考序列中没有的残基。',
      'cleaned-chars': '{id} / {chain} 中删除了字符「{chars}」。',
      'ambiguous-residues': '保留了非标准残基：{chars}（{id} / {chain}）。',
      'empty-record': '记录 {id} 没有序列，已跳过。',
      'too-long': '记录 {id} 超过 {limit} aa，已跳过。',
      'too-many': '只注释前 {limit} 条记录（共 {count} 条）。',
      'no-header': '首行含序列，已按数据行处理。',
      'no-sequence-column': '没有列像蛋白序列。请检查表头与分隔符。',
      'skipped-column': '已跳过列「{label}」（例如 {sample}）。',
      'missing-id': '{count} 行没有编号，改用 row<行号>。',
      'empty-cells': '跳过了 {count} 个空链单元格。',
    },
    notesShort: {
      'low-identity': '一致性低',
      'multiple-hits': '另有匹配',
      'partial': '部分覆盖',
      'insertions': '有插入',
    },
    privacy: '注释在本机浏览器内完成，不上传；输入与亲本序列保存在本地存储，刷新后仍在。',
    sheetName: '恒定区注释',
    crashTitle: '恒定区注释面板渲染失败',
    crashBody: '把下面的信息发给助手，或刷新页面。',
    reload: '刷新',
    kindHeavy: '重链',
    kindKappa: 'kappa 轻链',
    kindLambda: 'lambda 轻链',
    kindHeavyShort: 'HC',
    kindKappaShort: 'κ',
    kindLambdaShort: 'λ',
    sequenceTitle: '序列',
    exampleComment: '示例',
  },
};

let pluginContext = null;

/** The Client locale service, when this version exposes one. */
function localeService() {
  try {
    const ctx = pluginContext;
    if (!ctx) return null;
    return typeof ctx.get === 'function' ? ctx.get('locale') : ctx.locale;
  } catch {
    return null;
  }
}

function currentLanguage() {
  try {
    const active = localeService()?.getLocale?.()?.active;
    if (active) return String(active).toLowerCase().startsWith('zh') ? 'zh' : 'en';
    const language = navigator.language || '';
    return language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

function fill(template, params) {
  if (typeof template !== 'string') return '';
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])));
}

/** Read a dotted key such as `columns.id` from a dictionary. */
function lookup(dict, key) {
  let value = dict;
  for (const part of String(key).split('.')) {
    if (!value || typeof value !== 'object') return undefined;
    value = value[part];
  }
  return typeof value === 'string' ? value : undefined;
}

function translate(key, params) {
  const dict = DICT[currentLanguage()] ?? DICT.zh;
  const template = lookup(dict, key) ?? lookup(DICT.zh, key) ?? key;
  return fill(template, params);
}

/** Translate a nested dictionary value, such as `warn.no-hit`. */
function translateIn(group, key, params) {
  const dict = DICT[currentLanguage()]?.[group] ?? DICT.zh[group] ?? {};
  const template = dict[key];
  return typeof template === 'string' ? fill(template, params) : key;
}

/** Re-render when the active language changes. */
function useLocaleRevision() {
  const [, bump] = React.useState(0);
  React.useEffect(() => {
    let dispose;
    try {
      const service = localeService();
      if (typeof service?.subscribe === 'function') {
        dispose = service.subscribe(() => bump((value) => value + 1));
      }
    } catch {
      dispose = undefined;
    }
    return dispose;
  }, []);
}

/* ------------------------------------------------------------------ *
 * Storage and browser helpers
 * ------------------------------------------------------------------ */

function readStored() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStored(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // A browser that refuses storage still annotates normally.
  }
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function fileStamp() {
  const now = new Date();
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function safeFileName(name, extension) {
  const base = String(name ?? '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(fasta|fa|fas|txt|tsv|csv|xlsx|xlsm)$/i, '');
  return `${base || `constant-region-${fileStamp()}`}.${extension}`;
}

async function readFileText(file) {
  if (file && typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file, 'utf-8');
  });
}

async function readFileBuffer(file) {
  if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsArrayBuffer(file);
  });
}

async function copyToClipboard(value) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function saveBlob(blob, name) {
  try {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Small view helpers
 * ------------------------------------------------------------------ */

const KIND_LABELS = {
  heavy: { long: 'kindHeavy', short: 'kindHeavyShort' },
  kappa: { long: 'kindKappa', short: 'kindKappaShort' },
  lambda: { long: 'kindLambda', short: 'kindLambdaShort' },
};

function kindLabel(kind, short = false) {
  const entry = KIND_LABELS[kind];
  if (!entry) return '';
  return translate(short ? entry.short : entry.long);
}

/** Compact note chips for one annotated row. */
function noteChips(row, t) {
  const chips = [];
  for (const note of row.notes) {
    if (note.code === 'no-hit') {
      chips.push({ tone: 'warn', text: t('notFoundShort') });
    } else if (note.code === 'low-identity') {
      chips.push({ tone: 'warn', text: `${translateIn('notesShort', 'low-identity')} ${note.params.identity}%` });
    } else if (note.code === 'multiple-hits') {
      chips.push({ tone: 'info', text: translateIn('notesShort', 'multiple-hits') });
    } else if (note.code === 'partial') {
      chips.push({ tone: 'info', text: translateIn('notesShort', 'partial') });
    } else if (note.code === 'insertions') {
      chips.push({ tone: 'info', text: translateIn('notesShort', 'insertions') });
    }
  }
  return chips;
}

/** Note text for the exported table. */
function noteText(row) {
  return row.notes.map((note) => translateIn('warn', note.code, note.params)).join(' ');
}

/** Chain rows of one molecule, looked up by the keys the pipeline recorded. */
function chainRowsOf(molecule, rowByKey) {
  return (molecule.rowKeys ?? []).map((key) => rowByKey.get(key)).filter(Boolean);
}

/** Merged annotation text, localised: an unmatched chain never reads as wild-type. */
function moleculeAnnotationText(molecule) {
  return molecule.chains.map((chain) => {
    if (!chain.annotated) return `${chain.chain}: ${translate('notFoundShort')}`;
    const text = chain.mutations.length > 0
      ? chain.mutations.map((entry) => CORE.formatMutation(entry)).join(', ')
      : '—';
    return `${chain.chain}: ${text}`;
  }).join(' | ');
}

/** Note text for a whole molecule, deduplicated across its chains. */
function moleculeNoteText(molecule, rowByKey) {
  const seen = new Set();
  const parts = [];
  for (const row of chainRowsOf(molecule, rowByKey)) {
    for (const note of row.notes) {
      const text = translateIn('warn', note.code, note.params);
      if (!text || seen.has(text)) continue;
      seen.add(text);
      parts.push(text);
    }
  }
  return parts.join(' ');
}

/** Compact note chips for a whole molecule, derived from its chain rows. */
function moleculeChips(molecule, rowByKey, t) {
  const chainRows = chainRowsOf(molecule, rowByKey);
  const failed = chainRows.filter((row) => !row.hit).length;
  const low = chainRows.some((row) => row.hit && row.hit.identity < CORE.GOOD_IDENTITY);
  const partial = chainRows.some((row) => row.hit && !row.hit.fullCoverage);
  const chips = [];
  if (failed > 0) chips.push({ tone: 'warn', text: t('notFoundShort') });
  if (low) chips.push({ tone: 'warn', text: translateIn('notesShort', 'low-identity') });
  if (partial) chips.push({ tone: 'info', text: translateIn('notesShort', 'partial') });
  return chips;
}

/* ------------------------------------------------------------------ *
 * Sidebar icon
 * ------------------------------------------------------------------ */

function SidebarIcon({ size = 20 }) {
  return React.createElement('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true,
    focusable: false,
    style: { display: 'block' },
  },
  React.createElement('path', {
    d: 'M5.6 3.9v3.6c0 2.5 2 4.5 4.5 4.5H12',
    stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
  }),
  React.createElement('path', {
    d: 'M18.4 3.9v3.6c0 2.5-2 4.5-4.5 4.5H12',
    stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
  }),
  React.createElement('path', {
    d: 'M12 12v8.1',
    stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
  }),
  React.createElement('circle', {
    cx: 12, cy: 17.4, r: 2.3, fill: 'currentColor', opacity: 0.9,
  }));
}

/* ------------------------------------------------------------------ *
 * Reference editor
 * ------------------------------------------------------------------ */

function ReferenceRow({ reference, index, onChange, onDetect }) {
  const t = translate;
  const length = CORE.cleanSequence(reference.seq).sequence.length;
  const numbering = Array.isArray(reference.numbering) ? reference.numbering : [];
  const gaps = [];
  for (let position = 1; position < numbering.length; position += 1) {
    if (numbering[position] - numbering[position - 1] > 1) {
      gaps.push([numbering[position - 1] + 1, numbering[position] - 1]);
    }
  }
  const rangeText = numbering.length > 0
    ? t('referenceRange', { from: numbering[0], to: numbering[numbering.length - 1] })
    : '';
  const gapText = gaps.length > 0
    ? t('referenceGaps', {
      list: gaps.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(', '),
    })
    : '';
  return React.createElement('div', { className: 'cra-ref' },
    React.createElement('div', { className: 'cra-ref-head' },
      React.createElement('input', {
        className: 'cra-ref-name',
        value: reference.label,
        'aria-label': t('referenceName'),
        onChange: (event) => onChange(index, { label: event.target.value }),
      }),
      React.createElement('span', { className: `cra-ref-kind is-${reference.kind}` }, kindLabel(reference.kind)),
      React.createElement('label', { className: 'cra-ref-start' },
        React.createElement('span', null, t('referenceStart')),
        React.createElement('input', {
          type: 'number',
          min: 1,
          max: 999,
          value: reference.euStart,
          onChange: (event) => onChange(index, { euStart: Number(event.target.value) }),
        }))),
    React.createElement('textarea', {
      className: 'cra-ref-seq',
      spellCheck: false,
      value: reference.seq,
      'aria-label': t('referenceSequence'),
      onChange: (event) => onChange(index, { seq: event.target.value }),
      onBlur: () => onDetect(index),
    }),
    React.createElement('div', { className: 'cra-ref-meta' },
      length > 0 ? t('referenceLength', { length }) : t('referenceDisabled'),
      rangeText ? ` · ${rangeText}` : '',
      gapText ? ` · ${gapText}` : ''));
}

function ReferenceCard({ open, onToggle, references, onChange, onDetect, onReset }) {
  const t = translate;
  const active = references.filter((reference) => CORE.cleanSequence(reference.seq).sequence.length > 0);
  return React.createElement('section', { className: `cra-card cra-refcard${open ? ' is-open' : ''}` },
    React.createElement('div', { className: 'cra-card-head' },
      React.createElement('button', {
        type: 'button',
        className: 'cra-disclosure',
        'aria-expanded': open ? 'true' : 'false',
        onClick: onToggle,
      },
      React.createElement('span', { className: 'cra-caret', 'aria-hidden': true }, open ? '▾' : '▸'),
      React.createElement('span', { className: 'cra-card-title' }, t('references')),
      React.createElement('span', { className: 'cra-card-count' }, t('referencesCount', { count: active.length })))),
    open
      ? React.createElement('div', { className: 'cra-refbody' },
        React.createElement('p', { className: 'cra-card-hint' }, t('referencesHint')),
        references.map((reference, index) => React.createElement(ReferenceRow, {
          key: reference.id,
          reference,
          index,
          onChange,
          onDetect,
        })),
        React.createElement('div', { className: 'cra-refactions' },
          React.createElement('button', {
            type: 'button',
            className: 'cra-btn',
            onClick: onReset,
          }, t('referenceReset'))))
      : React.createElement('p', { className: 'cra-refsummary' },
        active.map((reference) => reference.label).join(' · ') || t('referencesClosed')));
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function Page() {
  const t = translate;
  useLocaleRevision();

  const stored = React.useMemo(() => readStored(), []);
  const [text, setText] = React.useState(() => (stored && typeof stored.text === 'string' ? stored.text : ''));
  const [fileName, setFileName] = React.useState(() => (stored && typeof stored.fileName === 'string' ? stored.fileName : ''));
  const [references, setReferences] = React.useState(() => {
    const raw = stored && Array.isArray(stored.references) ? stored.references : null;
    return raw ? CORE.normalizeReferences(raw) : CORE.normalizeReferences(CORE.DEFAULT_REFERENCES);
  });
  const [refsOpen, setRefsOpen] = React.useState(false);
  const [view, setView] = React.useState(() => (stored && stored.view === 'molecule' ? 'molecule' : 'chain'));
  const [status, setStatus] = React.useState({ tone: 'info', text: '' });
  const [armed, setArmed] = React.useState(null);
  const [dragging, setDragging] = React.useState(false);
  const [workbook, setWorkbook] = React.useState(null);
  const [sheetIndex, setSheetIndex] = React.useState(0);
  const fileInput = React.useRef(null);

  const deferredText = React.useDeferredValue(text);
  const result = React.useMemo(
    () => INPUT.analyse(deferredText, { references, fileName }),
    [deferredText, references, fileName],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => writeStored({ text, fileName, references, view }), 400);
    return () => clearTimeout(timer);
  }, [text, fileName, references, view]);

  const flash = (tone, message) => {
    setStatus({ tone, text: message });
    if (tone === 'ok' || tone === 'warn' || tone === 'error') {
      setTimeout(() => {
        setStatus((current) => (current.text === message ? { tone: 'info', text: '' } : current));
      }, 3200);
    }
  };

  const kind = INPUT.detectInputKind(deferredText, fileName);
  const language = currentLanguage();
  const hasRows = result.rows.length > 0;
  const rows = result.rows.slice(0, MAX_RENDER_ROWS);
  const moleculeRows = result.merged.slice(0, MAX_RENDER_ROWS);
  const visibleCount = view === 'molecule' ? moleculeRows.length : rows.length;
  const totalCount = view === 'molecule' ? result.merged.length : result.rows.length;
  const hiddenRows = totalCount - visibleCount;
  const notes = result.warnings;
  const rowByKey = React.useMemo(
    () => new Map(result.rows.map((row) => [row.key, row])),
    [result],
  );

  const referenceLabels = references
    .filter((reference) => CORE.cleanSequence(reference.seq).sequence.length > 0)
    .map((reference) => reference.label);

  const detectedText = kind === 'empty'
    ? t('detectedEmpty')
    : kind === 'fasta'
      ? t('detectedFasta', {
        records: (deferredText.match(/^\s*>/gm) ?? []).length,
      })
      : kind === 'table'
        ? t('detectedTable', {
          rows: result.table?.rows.length ?? 0,
          columns: result.table?.columnCount ?? 0,
        })
        : t('detectedSequence', { residues: CORE.cleanSequence(deferredText).sequence.length });

  const loadText = (value, name) => {
    setText(value);
    setFileName(name);
    setWorkbook(null);
    setSheetIndex(0);
  };

  const loadFile = async (file) => {
    if (!file) return;
    const name = String(file.name ?? '');
    if (/\.(xlsx|xlsm)$/i.test(name)) {
      try {
        const buffer = await readFileBuffer(file);
        const sheets = await XLSX.readXlsx(buffer);
        setWorkbook({ name, sheets });
        setSheetIndex(0);
        setText(XLSX.rowsToTsv(sheets[0].rows));
        setFileName(name.replace(/\.[^.]+$/, ''));
        const rowsCount = sheets[0].rows.length;
        const columnsCount = sheets[0].rows.reduce((max, row) => Math.max(max, row.length), 0);
        flash('ok', t('sheetBadge', { name: sheets[0].name, rows: rowsCount, columns: columnsCount }));
      } catch (error) {
        flash('error', t('fileFailed', { message: String(error?.message ?? error) }));
      }
      return;
    }
    if (/\.xls$/i.test(name)) {
      flash('error', t('xlsUnsupported'));
      return;
    }
    try {
      const content = await readFileText(file);
      loadText(content, name.replace(/\.[^.]+$/, ''));
      flash('ok', t('fileLoaded', { name }));
    } catch (error) {
      flash('error', t('fileFailed', { message: String(error?.message ?? error) }));
    }
  };

  const chooseSheet = (index) => {
    if (!workbook) return;
    const sheet = workbook.sheets[index];
    if (!sheet) return;
    setSheetIndex(index);
    setText(XLSX.rowsToTsv(sheet.rows));
    const rowsCount = sheet.rows.length;
    const columnsCount = sheet.rows.reduce((max, row) => Math.max(max, row.length), 0);
    flash('ok', t('sheetBadge', { name: sheet.name, rows: rowsCount, columns: columnsCount }));
  };

  const updateReference = (index, patch) => {
    setReferences((current) => current.map((reference, position) => {
      if (position !== index) return reference;
      const next = { ...reference, ...patch };
      if ('euStart' in patch && !(Number.isFinite(next.euStart) && next.euStart >= 1)) {
        next.euStart = reference.euStart;
      }
      return next;
    }));
  };

  /** After a sequence edit, move the first EU number when the paste clearly starts mid-domain. */
  const detectReferenceStart = (index) => {
    const reference = references[index];
    if (!reference) return;
    const canonical = CORE.DEFAULT_REFERENCES.find((entry) => entry.kind === reference.kind);
    const suggested = canonical ? CORE.suggestStart(reference.seq, canonical) : null;
    if (!suggested || suggested === reference.euStart) return;
    setReferences((current) => current.map((entry, position) => (
      position === index ? { ...entry, euStart: suggested } : entry
    )));
    flash('info', t('referenceDetected', { start: suggested }));
  };

  const resetReferences = () => {
    setReferences(CORE.normalizeReferences(CORE.DEFAULT_REFERENCES));
    flash('ok', t('referenceResetDone'));
  };

  const example = () => {
    if (text.trim().length > 0 && armed !== 'example') {
      setArmed('example');
      setTimeout(() => setArmed((current) => (current === 'example' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    loadText(EXAMPLES[currentLanguage()] ?? EXAMPLES.zh, '');
    flash('info', '');
  };

  const clearAll = () => {
    if (text.trim().length > 0 && armed !== 'clear') {
      setArmed('clear');
      setTimeout(() => setArmed((current) => (current === 'clear' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    loadText('', '');
    flash('info', '');
  };

  const exportRows = React.useMemo(() => {
    const header = view === 'molecule'
      ? [t('columns.id'), t('columns.comment'), t('columns.annotation'), t('columns.chains'), t('columns.notes')]
      : [
        t('columns.id'), t('columns.comment'), t('columns.chain'), t('columns.region'),
        t('columns.coverage'), t('columns.identity'), t('columns.mutations'), t('columns.notes'),
      ];
    const body = view === 'molecule'
      ? result.merged.map((molecule) => [
        molecule.id,
        molecule.comment ?? '',
        moleculeAnnotationText(molecule),
        String(molecule.chainCount),
        moleculeNoteText(molecule, rowByKey),
      ])
      : result.rows.map((row) => {
        const hit = row.hit;
        const mutation = INPUT.rowMutationText(row).text || (hit ? t('noneShort') : t('notFoundShort'));
        return [
          row.id,
          row.comment ?? '',
          row.chain,
          hit ? `${hit.refLabel} ${INPUT.regionText(hit)}` : '',
          hit ? `${hit.aaCoverage}/${hit.refLength} aa` : '',
          hit ? `${(hit.identity * 100).toFixed(1)}%` : '',
          mutation,
          noteText(row),
        ];
      });
    return [header, ...body];
  }, [result, view, t, language, rowByKey]);

  const copyTable = async () => {
    if (!hasRows) return;
    const ok = await copyToClipboard(INPUT.toTsv(exportRows));
    flash(ok ? 'ok' : 'error', ok ? t('copied', { count: exportRows.length - 1 }) : t('copyFailed'));
  };

  const downloadCsv = () => {
    if (!hasRows) return;
    const name = safeFileName(fileName, 'csv');
    const blob = new Blob(['\ufeff', INPUT.toCsv(exportRows)], { type: 'text/csv;charset=utf-8' });
    const ok = saveBlob(blob, name);
    flash(ok ? 'ok' : 'error', ok ? t('downloaded', { name }) : t('downloadFailed'));
  };

  const downloadXlsx = () => {
    if (!hasRows) return;
    const name = safeFileName(fileName, 'xlsx');
    try {
      const bytes = XLSX.buildXlsx({
        sheetName: t('sheetName'),
        header: exportRows[0],
        rows: exportRows.slice(1),
        widths: view === 'molecule' ? [20, 26, 96, 8, 44] : [18, 26, 8, 20, 14, 10, 58, 44],
        title: t('sheetName'),
      });
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const ok = saveBlob(blob, name);
      flash(ok ? 'ok' : 'error', ok ? t('downloaded', { name }) : t('downloadFailed'));
    } catch (error) {
      flash('error', String(error?.message ?? error));
    }
  };

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  };

  const table = view === 'molecule'
    ? React.createElement('table', { className: 'cra-table is-molecule' },
      React.createElement('thead', null,
        React.createElement('tr', null,
          React.createElement('th', { scope: 'col', className: 'cra-th-id' }, t('columns.id')),
          React.createElement('th', { scope: 'col' }, t('columns.annotation')),
          React.createElement('th', { scope: 'col', className: 'cra-th-count' }, t('columns.chains')),
          React.createElement('th', { scope: 'col', className: 'cra-th-notes' }, t('columns.notes')))),
      React.createElement('tbody', null, moleculeRows.map((molecule) => {
        const chips = moleculeChips(molecule, rowByKey, t);
        const annotation = moleculeAnnotationText(molecule);
        return React.createElement('tr', { key: molecule.key },
          React.createElement('td', { className: 'cra-td-id' },
            React.createElement('span', { className: 'cra-idtext', title: molecule.id }, molecule.id),
            molecule.comment
              ? React.createElement('span', { className: 'cra-idcomment', title: molecule.comment }, molecule.comment)
              : null),
          React.createElement('td', { className: 'cra-td-mutations' },
            React.createElement('span', { className: 'cra-mutations', title: annotation }, annotation)),
          React.createElement('td', { className: 'cra-td-count' }, String(molecule.chainCount)),
          React.createElement('td', { className: 'cra-td-notes' },
            React.createElement('div', { className: 'cra-notes-wrap' },
              chips.map((chip, chipIndex) => React.createElement('span', {
                key: `${molecule.key}-chip-${chipIndex}`,
                className: `cra-note is-${chip.tone}`,
              }, chip.text)))));
      })))
    : React.createElement('table', { className: 'cra-table' },
      React.createElement('thead', null,
        React.createElement('tr', null,
          React.createElement('th', { scope: 'col', className: 'cra-th-id' }, t('columns.id')),
          React.createElement('th', { scope: 'col', className: 'cra-th-chain' }, t('columns.chain')),
          React.createElement('th', { scope: 'col', className: 'cra-th-region' }, t('columns.region')),
          React.createElement('th', { scope: 'col', className: 'cra-th-cov' }, t('columns.coverage')),
          React.createElement('th', { scope: 'col', className: 'cra-th-idt' }, t('columns.identity')),
          React.createElement('th', { scope: 'col' }, t('columns.mutations')),
          React.createElement('th', { scope: 'col', className: 'cra-th-notes' }, t('columns.notes')))),
      React.createElement('tbody', null, rows.map((row, index) => {
        const previous = rows[index - 1];
        const next = rows[index + 1];
        const first = !previous || previous.id !== row.id;
        const last = !next || next.id !== row.id;
        const chips = noteChips(row, t);
        const mutation = row.hit ? INPUT.rowMutationText(row) : null;
        return React.createElement('tr', {
          key: row.key,
          className: `${first ? 'is-first ' : ''}${last ? 'is-last' : 'is-cont'}`,
        },
        React.createElement('td', { className: 'cra-td-id' },
          first
            ? React.createElement('span', { className: 'cra-idtext', title: row.id }, row.id)
            : null,
          first && row.comment
            ? React.createElement('span', { className: 'cra-idcomment', title: row.comment }, row.comment)
            : null),
        React.createElement('td', { className: 'cra-td-chain' },
          React.createElement('span', { className: `cra-chain${row.hit ? ` is-${row.hit.kind}` : ''}` }, row.chain)),
        React.createElement('td', { className: 'cra-td-region' },
          row.hit
            ? React.createElement('span', null,
              React.createElement('span', { className: 'cra-region-kind' }, row.hit.refLabel),
              React.createElement('span', { className: 'cra-region-domains' }, INPUT.regionText(row.hit)))
            : React.createElement('span', { className: 'cra-muted' }, t('notFoundShort'))),
        React.createElement('td', { className: 'cra-td-cov' },
          row.hit
            ? React.createElement('span', null,
              React.createElement('span', { className: 'cra-cov-range' }, `${row.hit.euStart}–${row.hit.euEnd}`),
              React.createElement('span', { className: 'cra-cov-len' }, `${row.hit.aaCoverage}/${row.hit.refLength} aa`))
            : null),
        React.createElement('td', { className: 'cra-td-idt' },
          row.hit ? `${(row.hit.identity * 100).toFixed(1)}%` : ''),
        React.createElement('td', { className: 'cra-td-mutations' },
          row.hit
            ? (row.hit.mutations.length + row.hit.deletions.length === 0
              ? React.createElement('span', { className: 'cra-muted' }, t('noneShort'))
              : React.createElement('span', { className: 'cra-mutations' }, mutation.text))
            : React.createElement('span', { className: 'cra-muted' }, t('notFoundShort'))),
        React.createElement('td', { className: 'cra-td-notes' },
          React.createElement('div', { className: 'cra-notes-wrap' },
            chips.map((chip, chipIndex) => React.createElement('span', {
              key: `${row.key}-chip-${chipIndex}`,
              className: `cra-note is-${chip.tone}`,
            }, chip.text)))));
      })));

  const emptyView = React.createElement('div', { className: 'cra-empty' },
    React.createElement('strong', null, kind === 'empty' ? t('emptyTitle') : t('noResultTitle')),
    React.createElement('p', null, kind === 'empty' ? t('emptyBody') : t('noResultBody')),
    kind === 'empty'
      ? React.createElement('button', { type: 'button', className: 'cra-btn', onClick: example }, t('example'))
      : null);

  return React.createElement('div', { className: 'cra-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'cra-head' },
      React.createElement('div', { className: 'cra-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'cra-head-actions' },
        React.createElement('button', {
          type: 'button',
          className: `cra-btn${armed === 'example' ? ' is-armed' : ''}`,
          onClick: example,
        }, armed === 'example' ? t('exampleConfirm') : t('example')),
        React.createElement('button', {
          type: 'button',
          className: `cra-btn${armed === 'clear' ? ' is-armed' : ''}`,
          onClick: clearAll,
        }, armed === 'clear' ? t('clearConfirm') : t('clear')))),

    React.createElement('div', { className: 'cra-body' },
      React.createElement('aside', { className: 'cra-inputs' },
        React.createElement('section', {
          className: `cra-card cra-inputcard${dragging ? ' is-dragging' : ''}`,
          onDragOver: (event) => {
            const types = Array.from(event.dataTransfer?.types ?? []);
            if (!types.includes('Files')) return;
            event.preventDefault();
            setDragging(true);
          },
          onDragLeave: (event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          },
          onDrop: onDrop,
        },
          React.createElement('div', { className: 'cra-card-head' },
            React.createElement('span', { className: 'cra-card-title' }, t('inputTitle')),
            React.createElement('span', { className: 'cra-card-count' }, detectedText)),
          React.createElement('div', { className: 'cra-inputtools' },
            React.createElement('button', {
              type: 'button',
              className: 'cra-btn is-primary',
              onClick: () => fileInput.current?.click(),
            }, t('chooseFile')),
            React.createElement('input', {
              ref: fileInput,
              type: 'file',
              accept: '.fasta,.fa,.fas,.fna,.seq,.txt,.tsv,.csv,.xlsx,.xlsm,.xls',
              style: { display: 'none' },
              onChange: (event) => {
                const file = event.target.files?.[0];
                if (file) loadFile(file);
                event.target.value = '';
              },
            }),
            workbook && workbook.sheets.length > 1
              ? React.createElement('label', { className: 'cra-sheet' },
                React.createElement('span', null, t('sheetSelect')),
                React.createElement('select', {
                  value: sheetIndex,
                  onChange: (event) => chooseSheet(Number(event.target.value)),
                }, workbook.sheets.map((sheet, index) => React.createElement('option', {
                  key: `${sheet.name}-${index}`,
                  value: index,
                }, sheet.name))))
              : null),
          React.createElement('div', { className: 'cra-drop' },
          React.createElement('textarea', {
            className: 'cra-editor',
            spellCheck: false,
            value: text,
            placeholder: t('inputPlaceholder'),
            'aria-label': t('inputTitle'),
            onChange: (event) => loadText(event.target.value, fileName),
          })),
          dragging ? React.createElement('div', { className: 'cra-dropmask' }, t('dropActive')) : null,
          React.createElement('p', { className: 'cra-card-hint' }, dragging ? t('dropHint') : t('inputHint'))),

        React.createElement(ReferenceCard, {
          open: refsOpen,
          onToggle: () => setRefsOpen((value) => !value),
          references,
          onChange: updateReference,
          onDetect: detectReferenceStart,
          onReset: resetReferences,
        })),

      React.createElement('section', { className: 'cra-output' },
        React.createElement('div', { className: 'cra-toolbar' },
          React.createElement('div', { className: 'cra-stats' },
            React.createElement('span', { className: 'cra-stat' }, t('statMolecules', { count: result.stats.molecules })),
            React.createElement('span', { className: 'cra-stat' }, t('statChains', { count: result.stats.chains })),
            React.createElement('span', { className: 'cra-stat' }, t('statMutations', { count: result.stats.mutations })),
            result.stats.failed > 0
              ? React.createElement('span', { className: 'cra-stat is-warn' }, t('statFailed', { count: result.stats.failed }))
              : null),
          React.createElement('div', { className: 'cra-actions' },
            React.createElement('div', { className: 'cra-seg', role: 'group', 'aria-label': t('columns.annotation') },
              React.createElement('button', {
                type: 'button',
                className: `cra-seg-btn${view === 'chain' ? ' is-active' : ''}`,
                'aria-pressed': view === 'chain' ? 'true' : 'false',
                onClick: () => setView('chain'),
              }, t('viewChain')),
              React.createElement('button', {
                type: 'button',
                className: `cra-seg-btn${view === 'molecule' ? ' is-active' : ''}`,
                'aria-pressed': view === 'molecule' ? 'true' : 'false',
                onClick: () => setView('molecule'),
              }, t('viewMolecule'))),
            React.createElement('button', {
              type: 'button', className: 'cra-btn is-primary', onClick: copyTable, disabled: !hasRows,
            }, t('copy')),
            React.createElement('button', {
              type: 'button', className: 'cra-btn', onClick: downloadXlsx, disabled: !hasRows,
            }, t('downloadXlsx')),
            React.createElement('button', {
              type: 'button', className: 'cra-btn', onClick: downloadCsv, disabled: !hasRows,
            }, t('downloadCsv')),
            React.createElement('span', {
              className: `cra-status is-${status.tone}`, role: 'status', 'aria-live': 'polite',
            }, status.text))),

        React.createElement('p', { className: 'cra-caption' },
          view === 'molecule' ? t('captionMolecule') : t('captionChain'),
          referenceLabels.length > 0 ? ` ${t('captionRefs', { labels: referenceLabels.join(' · ') })}` : ''),

        React.createElement('div', {
          className: 'cra-table-wrap',
          role: hasRows ? 'region' : undefined,
          'aria-label': hasRows ? t('tableRegion') : undefined,
          tabIndex: hasRows ? 0 : undefined,
        }, hasRows ? table : emptyView),

        hiddenRows > 0
          ? React.createElement('p', { className: 'cra-note-line' }, t('tooManyRows', { shown: visibleCount, total: totalCount }))
          : null,

        notes.length > 0
          ? React.createElement('div', { className: 'cra-warnings' },
            React.createElement('span', { className: 'cra-warnings-title' }, t('warningsTitle', { count: notes.length })),
            React.createElement('ul', null, notes.map((warning, index) => React.createElement('li', {
              key: `${warning.code}-${index}`,
              className: `is-${warning.level}`,
            }, translateIn('warn', warning.code, warning.params)))))
          : null)),

    React.createElement('footer', { className: 'cra-foot' },
      React.createElement('span', { className: 'cra-privacy' }, t('privacy'))));
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.cra-root {
  position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-family: inherit;
}
.cra-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.cra-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 24px clamp(16px, 3vw, 40px) 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.cra-titles h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.cra-titles p { margin: 5px 0 0; max-width: 780px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.cra-head-actions { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; }
.cra-btn {
  height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-family: inherit; cursor: pointer; white-space: nowrap;
}
.cra-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.cra-btn:disabled { opacity: 0.45; cursor: default; }
.cra-btn.is-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.cra-btn.is-primary:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-brand-primary); }
.cra-btn.is-armed { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.cra-body { flex: 1; min-height: 0; display: flex; }
.cra-inputs {
  width: 380px; flex: none; display: flex; flex-direction: column; gap: 12px;
  padding: 12px; border-right: 1px solid var(--dsw-alias-border-l1);
  min-height: 0; box-sizing: border-box; overflow: auto;
}
.cra-card {
  display: flex; flex-direction: column; gap: 8px; padding: 11px 12px 12px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); box-sizing: border-box;
}
.cra-inputcard { position: relative; flex: 1 1 auto; min-height: 260px; }
.cra-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.cra-card-title { font-size: 12px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-primary); }
.cra-card-count { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cra-card-hint { margin: 0; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.cra-inputtools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cra-sheet { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.cra-sheet select {
  height: 26px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 11.5px; font-family: inherit;
}
.cra-drop { position: relative; flex: 1; min-height: 120px; display: flex; }
.cra-inputcard.is-dragging .cra-editor { border-color: var(--dsw-alias-brand-primary); border-style: dashed; }
.cra-dropmask {
  position: absolute; inset: 7px; z-index: 2; display: flex; align-items: center; justify-content: center;
  border-radius: 10px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary);
  font-size: 12.5px; pointer-events: none;
}
.cra-editor {
  flex: 1; min-height: 120px; width: 100%; box-sizing: border-box; resize: none;
  padding: 9px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 1.55; outline: none;
}
.cra-editor:focus { border-color: var(--dsw-alias-brand-primary); }
.cra-editor::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.7; }
.cra-refcard { flex: none; }
.cra-disclosure {
  display: inline-flex; align-items: center; gap: 7px; padding: 0; border: 0; background: none;
  color: var(--dsw-alias-label-primary); font: inherit; cursor: pointer;
}
.cra-caret { color: var(--dsw-alias-label-secondary); font-size: 10px; width: 10px; }
.cra-refsummary {
  margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.5;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cra-refbody { display: flex; flex-direction: column; gap: 10px; }
.cra-ref { display: flex; flex-direction: column; gap: 5px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); }
.cra-ref-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cra-ref-name {
  flex: 1 1 110px; min-width: 0; height: 25px; padding: 0 7px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font-size: 11.5px; font-family: inherit;
}
.cra-ref-kind {
  flex: none; padding: 1px 6px; border-radius: 999px; font-size: 10px;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
}
.cra-ref-kind.is-heavy { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.cra-ref-start { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.cra-ref-start input {
  width: 52px; height: 25px; padding: 0 5px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font-size: 11.5px; font-family: inherit;
}
.cra-ref-meta { font-size: 10px; line-height: 1.4; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.cra-ref-seq {
  width: 100%; height: 54px; box-sizing: border-box; resize: vertical; padding: 6px 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; line-height: 1.5;
}
.cra-refactions { display: flex; justify-content: flex-end; }
.cra-output { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.cra-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap; padding: 10px 14px 8px; }
.cra-stats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.cra-stat {
  display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-variant-numeric: tabular-nums;
}
.cra-stat.is-warn { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.cra-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cra-status { font-size: 11.5px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.cra-status.is-ok { color: var(--dsw-alias-state-success-primary); }
.cra-status.is-warn { color: var(--dsw-alias-state-warn-primary); }
.cra-status.is-error { color: var(--dsw-alias-state-error-primary); }
.cra-seg { display: inline-flex; padding: 2px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.cra-seg-btn {
  height: 24px; padding: 0 9px; border: 0; border-radius: 7px; background: none;
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-family: inherit; cursor: pointer;
}
.cra-seg-btn.is-active { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.cra-caption {
  margin: 0; padding: 0 14px 10px; font-size: 10.5px; line-height: 1.55;
  color: var(--dsw-alias-label-secondary); border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.cra-table-wrap { flex: 1; min-height: 0; overflow: auto; }
.cra-table { width: 100%; min-width: 900px; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 12px; }
.cra-table.is-molecule { min-width: 640px; }
.cra-table th {
  position: sticky; top: 0; z-index: 1; text-align: left; font-weight: 600; padding: 8px 10px;
  background: var(--dsw-alias-bg-layer-1); border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; white-space: nowrap; box-sizing: border-box;
}
.cra-th-id { width: 15%; }
.cra-th-chain { width: 7%; }
.cra-th-region { width: 14%; }
.cra-th-cov { width: 12%; }
.cra-th-idt { width: 8%; }
.cra-th-notes { width: 14%; }
.cra-th-count { width: 8%; }
.cra-table td {
  padding: 7px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top;
  white-space: normal; word-break: break-word; box-sizing: border-box;
}
.cra-table tbody tr:hover td { background: var(--dsw-alias-bg-layer-2); }
.cra-table tr.is-cont td { border-bottom-color: transparent; }
.cra-td-id { overflow: hidden; }
.cra-idtext { font-weight: 500; }
.cra-idcomment {
  display: block; margin-top: 2px; font-size: 10.5px; line-height: 1.4;
  color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cra-td-chain { white-space: nowrap; }
.cra-chain {
  display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 6px;
  border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-size: 11px; font-weight: 600;
}
.cra-chain.is-kappa, .cra-chain.is-lambda { color: var(--dsw-alias-label-secondary); }
.cra-chain.is-heavy { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.cra-region-kind { font-weight: 600; margin-right: 5px; }
.cra-region-domains { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.cra-cov-range { display: block; font-variant-numeric: tabular-nums; }
.cra-cov-len { display: block; font-size: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.cra-td-idt { font-variant-numeric: tabular-nums; white-space: nowrap; }
.cra-td-mutations { line-height: 1.5; }
.cra-mutations {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; letter-spacing: -0.01em;
}
.cra-more { color: var(--dsw-alias-label-secondary); font-family: inherit; }
.cra-notes-wrap { display: flex; flex-wrap: wrap; gap: 4px; }
.cra-note {
  display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px;
  font-size: 10px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
}
.cra-note.is-warn { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.cra-muted { color: var(--dsw-alias-label-secondary); }
.cra-td-count { font-variant-numeric: tabular-nums; }
.cra-empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px;
  height: 100%; min-height: 240px; padding: 32px 24px; text-align: center;
  color: var(--dsw-alias-label-secondary); font-size: 13px;
}
.cra-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.cra-empty p { margin: 0 0 6px; max-width: 520px; line-height: 1.6; }
.cra-note-line {
  margin: 0; padding: 8px 14px; font-size: 11px; line-height: 1.5;
  color: var(--dsw-alias-label-secondary); border-top: 1px solid var(--dsw-alias-border-l1);
}
.cra-warnings {
  flex: none; max-height: 24vh; overflow: auto; padding: 8px 14px 10px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 11.5px;
}
.cra-warnings-title { display: block; margin-bottom: 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.cra-warnings ul { margin: 0; padding-left: 16px; color: var(--dsw-alias-label-primary); line-height: 1.55; }
.cra-warnings li.is-warn::marker { color: var(--dsw-alias-state-warn-primary); }
.cra-warnings li.is-error::marker { color: var(--dsw-alias-state-error-primary); }
.cra-warnings li.is-info::marker { color: var(--dsw-alias-label-secondary); }
.cra-foot {
  flex: none; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 7px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.cra-crash {
  margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary);
  font-size: 12.5px; color: var(--dsw-alias-label-primary);
}
.cra-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.cra-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
@media (max-width: 980px) {
  .cra-body { flex-direction: column; overflow: auto; }
  .cra-inputs { width: auto; max-height: none; padding: 10px 12px 0; border-right: 0; overflow: visible; }
  .cra-card { flex: none; }
  .cra-inputcard { min-height: 200px; }
  .cra-output { flex: none; height: 64vh; min-height: 340px; }
}
`;

/* ------------------------------------------------------------------ *
 * Example input
 * ------------------------------------------------------------------ */

/** Locate one built-in parent by id, so adding an isotype cannot shift the examples. */
function defaultReference(id) {
  return CORE.DEFAULT_REFERENCES.find((entry) => entry.id === id) ?? CORE.DEFAULT_REFERENCES[0];
}

const HEAVY_EXAMPLE = (() => {
  const base = defaultReference('igg1').seq;
  const mutate = (residues) => {
    let sequence = base;
    for (const [eu, residue] of Object.entries(residues)) {
      const index = Number(eu) - 118;
      sequence = sequence.slice(0, index) + residue + sequence.slice(index + 1);
    }
    return sequence;
  };
  return mutate({ 297: 'G', 366: 'W' }).replace(/K$/, '');
})();

const KAPPA_EXAMPLE = (() => {
  const base = defaultReference('kappa').seq;
  const withMutations = `${base.slice(0, 135 - 108)}E${base.slice(135 - 108 + 1)}`;
  return `${withMutations.slice(0, 176 - 108)}M${withMutations.slice(176 - 108 + 1)}`;
})();

const LAMBDA_EXAMPLE = (() => {
  const base = defaultReference('lambda').seq;
  return `${base.slice(0, 162 - 108)}A${base.slice(162 - 108 + 1)}`;
})();

const EXAMPLES = {
  zh: [
    '>EX001_H 示例重链：N297G、T366W（knob）、缺 C 端 K447',
    HEAVY_EXAMPLE,
    '>EX001_K 示例 kappa 轻链：L135E、S176M',
    KAPPA_EXAMPLE,
    '>EX002_L 示例 lambda 轻链：T162A',
    LAMBDA_EXAMPLE,
  ].join('\n'),
  en: [
    '>EX001_H example heavy chain: N297G, T366W knob, no C-terminal K447',
    HEAVY_EXAMPLE,
    '>EX001_K example kappa light chain: L135E, S176M',
    KAPPA_EXAMPLE,
    '>EX002_L example lambda light chain: T162A',
    LAMBDA_EXAMPLE,
  ].join('\n'),
};

/* ------------------------------------------------------------------ *
 * Error boundary and wiring
 * ------------------------------------------------------------------ */

class PanelBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return React.createElement('div', { className: 'cra-crash' },
        React.createElement('style', null, CSS),
        React.createElement('h2', null, translate('crashTitle')),
        React.createElement('p', null, translate('crashBody')),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 'cra-btn', onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(Page, this.props);
  }
}

function apply(ctx) {
  pluginContext = ctx;
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
  }, PanelBoundary));
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 24,
    label: () => translate('panel'),
  }, SidebarIcon));
}
