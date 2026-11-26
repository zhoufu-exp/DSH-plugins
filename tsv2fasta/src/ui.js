/**
 * TSV → FASTA — browser half.
 *
 * A main-column workbench: paste the antibody table (or drop a .tsv/.csv file)
 * on the left, read the FASTA preview on the right, switch between `ID.chain`
 * and `ID_chain` headers, then copy or download the `.fasta`. Everything runs
 * in this browser tab; the plugin has no Host route, so no sequence leaves the
 * machine.
 */

const PANEL_ID = 'tsv2fasta';
const STORAGE_KEY = 'dsh.tsv2fasta.v1';
const PREVIEW_RECORDS = 60;

const DICT = {
  en: {
    panel: 'TSV to FASTA',
    title: 'TSV to FASTA',
    subtitle: 'Turn an antibody TSV into FASTA records, with ID.chain or ID_chain headers.',
    inputLabel: 'TSV input',
    characters: 'characters',
    inputHint: 'Paste a table copied from Excel or drop a .tsv/.csv file. One row is one antibody and one column is one chain; column names such as H, L, VH, heavy or 重链 set the chain label used in the header.',
    chooseFile: 'Choose file',
    dropHint: 'Drop a .tsv or .csv file here',
    dropActive: 'Release to load the file',
    fileLoaded: 'File loaded',
    fileReadFailed: 'The file could not be read: {message}',
    xlsxUnsupported: 'Excel workbooks are not read here. Copy the cells and paste them, or save the sheet as TSV.',
    example: 'Load example',
    exampleConfirm: 'Replace with the example?',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    summary: 'Table',
    delimiterTab: 'tab-separated',
    delimiterComma: 'comma-separated',
    delimiterSemicolon: 'semicolon-separated',
    delimiterSingle: 'single column',
    columnsUnit: 'columns',
    columnN: 'Column {index}',
    rowsUnit: 'rows',
    recordsUnit: 'chains',
    headerYes: 'first row is the header',
    headerNo: 'no header row',
    columnsTitle: 'Chain columns',
    columnsHint: 'Column names pick the chain; choose how the ID and the chain are joined.',
    headerFormat: 'Header format',
    formatDot: 'ID.chain',
    formatUnderscore: 'ID_chain',
    idColumn: 'ID column',
    commentColumn: 'Description column',
    autoDetect: 'Detect',
    none: 'None',
    widthLabel: 'Line width',
    widthNone: 'No wrap',
    uppercase: 'Uppercase',
    headerToggle: 'First row is a header',
    fileName: 'File name',
    copy: 'Copy FASTA',
    copied: 'FASTA copied to the clipboard',
    copyFailed: 'Clipboard unavailable — use “Download .fasta” and copy the content from the file.',
    download: 'Download .fasta',
    started: 'Download started',
    downloadFailed: 'The browser blocked the download',
    previewTitle: 'FASTA preview',
    previewTruncated: 'Preview shows the first 60 records; the copy and download include the other {count}.',
    emptyTitle: 'Paste a table to start',
    emptyBody: 'Each non-empty chain cell becomes one record, headed by the row ID, the chosen separator and the chain label. Pick ID.chain or ID_chain in the chain-column card.',
    unrecognisedTitle: 'No antibody sequence found',
    unrecognisedBody: 'The table has no column that looks like a protein sequence. Check that the first row is the header and that sequence columns hold letters only.',
    noData: 'No record to copy yet.',
    notes: 'Notes',
    warnKind: 'Warning',
    noteKind: 'Note',
    privacy: 'Conversion runs in this browser. The pasted table is kept in local storage so it survives a reload; nothing is uploaded, and a file is created only when you download one.',
    reload: 'Reload',
    crashTitle: 'TSV to FASTA failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    warn: {
      'no-header': 'The first row holds only sequences, so it was read as data and records are numbered by row.',
      'single-column': 'No tab or comma was found, so each line is one cell.',
      'ragged-rows': '{count} row(s) have a different cell count than the widest row; missing cells are treated as empty.',
      'skipped-column': 'Column “{label}” does not look like a sequence (for example {sample}) and was skipped.',
      'no-sequence-column': 'No column looks like a protein sequence.',
      'blank-rows': '{count} empty row(s) were skipped.',
      'missing-id': '{count} row(s) have no ID; their headers use row<line> instead.',
      'spaced-id': 'Spaces inside {count} ID(s) were replaced with “_”.',
      'empty-cells': '{count} empty chain cell(s) were skipped.',
      'stop-codons': 'Stop characters (*) were removed from {count} cell(s).',
      'cleaned-chars': 'These non-letter characters were removed: {chars}',
      'ambiguous-residues': 'Non-standard or ambiguous residues kept as-is: {chars}',
      'duplicate-headers': '{count} FASTA header(s) repeat: {headers}',
      'chain-collision': 'Two columns map to the same chain ({chains}); their headers will collide.',
      'no-records': 'No FASTA record could be built from this table.',
    },
  },
  zh: {
    panel: '序列转 FASTA',
    title: '序列转 FASTA',
    subtitle: '把「一行一个抗体、一列一条链」的 TSV 转成 FASTA，标题可选 ID.chain 或 ID_chain 两种格式。',
    inputLabel: 'TSV 输入',
    characters: '字符',
    inputHint: '粘贴从 Excel 复制的表格，或拖入 .tsv / .csv 文件。一行一个抗体，一列一条链；列名 H、L、VH、heavy、重链 等决定标题里的链名。',
    chooseFile: '选择文件',
    dropHint: '把 .tsv 或 .csv 文件拖到这里',
    dropActive: '松开即可载入',
    fileLoaded: '已载入文件',
    fileReadFailed: '文件读取失败：{message}',
    xlsxUnsupported: '这里不能直接读 Excel 工作簿。请复制单元格后粘贴，或把工作表另存为 TSV。',
    example: '载入示例',
    exampleConfirm: '用示例替换当前内容？',
    clear: '清空',
    clearConfirm: '再点一次清空',
    summary: '表格',
    delimiterTab: '制表符分隔',
    delimiterComma: '逗号分隔',
    delimiterSemicolon: '分号分隔',
    delimiterSingle: '单列',
    columnsUnit: '列',
    columnN: '第 {index} 列',
    rowsUnit: '行',
    recordsUnit: '条链',
    headerYes: '首行为表头',
    headerNo: '无表头',
    columnsTitle: '链列',
    columnsHint: '列名决定链名；选择编号与链名之间的连接方式。',
    headerFormat: '标题格式',
    formatDot: 'ID.chain',
    formatUnderscore: 'ID_chain',
    idColumn: '编号列',
    commentColumn: '附加注释列',
    autoDetect: '自动识别',
    none: '不附带',
    widthLabel: '每行宽度',
    widthNone: '不换行',
    uppercase: '转为大写',
    headerToggle: '首行是表头',
    fileName: '文件名',
    copy: '复制 FASTA',
    copied: 'FASTA 已复制到剪贴板',
    copyFailed: '剪贴板不可用，请用「下载 .fasta」保存文件后再复制内容。',
    download: '下载 .fasta',
    started: '已开始下载',
    downloadFailed: '浏览器阻止了下载',
    previewTitle: 'FASTA 预览',
    previewTruncated: '预览只显示前 60 条；复制与下载包含其余 {count} 条。',
    emptyTitle: '粘贴表格即可开始',
    emptyBody: '每个非空的链单元格都会成为一条记录，标题为「编号 + 分隔符 + 链名」；在「链列」卡片里选 ID.chain 或 ID_chain。',
    unrecognisedTitle: '没有找到抗体序列',
    unrecognisedBody: '表格里没有一列像蛋白质序列。请检查首行是否为表头，以及序列列是否只包含字母。',
    noData: '还没有可复制的记录。',
    notes: '提示',
    warnKind: '警告',
    noteKind: '说明',
    privacy: '转换在本机浏览器内完成。粘贴的表格保存在浏览器本地存储中，刷新后仍在；不会上传，只有点击下载时才会生成文件。',
    reload: '刷新页面',
    crashTitle: '序列转 FASTA 面板渲染失败',
    crashBody: '请把下面的信息发给助手，或刷新页面重试。',
    warn: {
      'no-header': '首行全是序列，已按数据读取，标题用行号编号。',
      'single-column': '没有找到制表符或逗号，每行按一个单元格处理。',
      'ragged-rows': '有 {count} 行的单元格数与最宽行不一致，缺少的单元格按空处理。',
      'skipped-column': '列“{label}”不像序列（例如 {sample}），已跳过。',
      'no-sequence-column': '没有任何一列像蛋白质序列。',
      'blank-rows': '有 {count} 个空行已跳过。',
      'missing-id': '有 {count} 行没有编号，标题改用 row<行号>。',
      'spaced-id': '有 {count} 个编号中的空格已替换为“_”。',
      'empty-cells': '有 {count} 个空的链单元格已跳过。',
      'stop-codons': '有 {count} 个单元格中的终止符 * 已去除。',
      'cleaned-chars': '已去除非字母字符：{chars}',
      'ambiguous-residues': '出现非标准或简并残基，按原样保留：{chars}',
      'duplicate-headers': '有 {count} 个 FASTA 标题重复：{headers}',
      'chain-collision': '两列映射到同一条链（{chains}），标题会重复。',
      'no-records': '这张表没有生成任何 FASTA 记录。',
    },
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

function translate(key, params) {
  const dict = DICT[currentLanguage()] ?? DICT.zh;
  return fill(dict[key] ?? DICT.zh[key] ?? key, params);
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

/** Render one parser note in the active language. */
function describeWarning(warning) {
  const dict = DICT[currentLanguage()]?.warn;
  const template = dict ? dict[warning.code] : undefined;
  if (typeof template === 'string') return fill(template, warning.params);
  return warning.code;
}

/* ------------------------------------------------------------------ *
 * Storage and small helpers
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
    // A browser that refuses storage still converts normally.
  }
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function defaultFileName() {
  const now = new Date();
  return `antibody-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function withExtension(name, extension) {
  const base = String(name ?? '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(fasta|fa|fas|seq)$/i, '');
  return `${base || defaultFileName()}.${extension}`;
}

/** Read a picked file as text, falling back to FileReader. */
function readFileAsText(file) {
  if (file && typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Put text on the clipboard, falling back to a hidden textarea.
 * @param {string} value text.
 * @returns {Promise<boolean>} whether the copy succeeded.
 */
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

/**
 * Hand a Blob to the browser's download machinery.
 * @param {Blob} blob content.
 * @param {string} name suggested file name.
 * @returns {boolean} whether the anchor click ran.
 */
function saveBlob(blob, name) {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Column helpers
 * ------------------------------------------------------------------ */

function columnKey(table, index) {
  return PARSE.columnKey(table.header, index);
}

/**
 * Turn a stored column choice into a column index: a label selects its column,
 * the empty string means none, and anything else falls back to detection.
 */
function resolveChoice(table, choice, fallback) {
  if (choice === null || choice === undefined) return fallback;
  if (choice === '') return -1;
  for (let index = 0; index < table.width; index += 1) {
    if (columnKey(table, index) === choice) return index;
  }
  return fallback;
}

const WIDTH_CHOICES = [0, 50, 60, 70, 80, 100];

/* ------------------------------------------------------------------ *
 * Example document
 * ------------------------------------------------------------------ */

function exampleFor(language) {
  const zh = language === 'zh';
  const header = zh ? '注释\tID\tH\tL' : 'Comment\tID\tH\tL';
  const first = zh ? '示例抗体' : 'Example antibody';
  const second = zh ? '只有重链' : 'Heavy chain only';
  return [
    header,
    `${first}\tEX001\tKVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITAD\tDIVMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTD`,
    `${second}\tEX002\tEVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQAPGKGLEWVSAINASGTRTYYADSVKGRFTISRD\t`,
  ].join('\n');
}

/* ------------------------------------------------------------------ *
 * Error boundary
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
      return React.createElement('div', { className: 't2f-crash' },
        React.createElement('style', null, CSS),
        React.createElement('h2', null, translate('crashTitle')),
        React.createElement('p', null, translate('crashBody')),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 't2f-btn', onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(TsvFastaPage, this.props);
  }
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
    d: 'M5.6 3.4h8.3l4.5 4.5v12a1.1 1.1 0 0 1-1.1 1.1H5.6a1.1 1.1 0 0 1-1.1-1.1V4.5a1.1 1.1 0 0 1 1.1-1.1Z',
    stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M13.9 3.7v4.4h4.3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M7.4 11.3 9.9 13.2 7.4 15.1', stroke: 'currentColor', strokeWidth: 1.6,
    strokeLinecap: 'round', strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M11.4 15.2h4.4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
  }),
  React.createElement('path', {
    d: 'M7.4 18.5h8.4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', opacity: 0.5,
  }));
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function TsvFastaPage() {
  const t = translate;
  useLocaleRevision();

  const stored = React.useMemo(() => readStored(), []);
  const [text, setText] = React.useState(() => (stored && typeof stored.text === 'string' ? stored.text : ''));
  const [fileName, setFileName] = React.useState(() => (
    stored && typeof stored.fileName === 'string' && stored.fileName.trim().length > 0
      ? stored.fileName
      : defaultFileName()
  ));
  const [options, setOptions] = React.useState(() => ({
    width: 60,
    uppercase: true,
    hasHeader: null,
    separator: '_',
    ...(stored && stored.options && typeof stored.options === 'object' ? stored.options : {}),
  }));
  const [idChoice, setIdChoice] = React.useState(() => (
    stored && typeof stored.idChoice === 'string' ? stored.idChoice : null
  ));
  const [commentChoice, setCommentChoice] = React.useState(() => (
    stored && typeof stored.commentChoice === 'string' ? stored.commentChoice : ''
  ));
  const [status, setStatus] = React.useState({ tone: 'info', text: '' });
  const [armed, setArmed] = React.useState(null);
  const [dragging, setDragging] = React.useState(false);

  const deferredText = React.useDeferredValue(text);
  const table = React.useMemo(
    () => PARSE.analyse(deferredText, { hasHeader: typeof options.hasHeader === 'boolean' ? options.hasHeader : undefined }),
    [deferredText, options.hasHeader],
  );
  const idIndex = resolveChoice(table, idChoice, table.suggestedIdIndex);
  const commentIndex = resolveChoice(table, commentChoice, -1);
  const shape = React.useMemo(
    () => PARSE.describeColumns(table, { idIndex, commentIndex }),
    [table, idIndex, commentIndex],
  );
  const outputOptions = {
    width: options.width,
    uppercase: options.uppercase,
    includeComment: commentIndex >= 0,
    separator: options.separator,
  };
  const fasta = React.useMemo(
    () => PARSE.buildFasta(table, shape, outputOptions),
    [table, shape, options.width, options.uppercase, options.separator, commentIndex],
  );
  const preview = React.useMemo(() => {
    const head = fasta.records.slice(0, PREVIEW_RECORDS);
    return {
      text: PARSE.formatFasta(head, { width: outputOptions.width }),
      hidden: fasta.records.length - head.length,
    };
  }, [fasta, outputOptions.width]);

  const warnings = table.empty ? [] : [...table.warnings, ...shape.warnings, ...fasta.warnings];
  const hasRecords = fasta.records.length > 0;
  const hasText = deferredText.trim().length > 0;
  const hasHeaderValue = typeof options.hasHeader === 'boolean' ? options.hasHeader : table.hasHeader;
  const commentValue = commentChoice ?? '';
  const activeSeparator = options.separator === '.' ? '.' : '_';
  const firstHeader = fasta.records.length > 0 ? fasta.records[0].header : '';

  const labelCounts = React.useMemo(() => {
    const counts = new Map();
    for (const label of table.header) counts.set(label, (counts.get(label) ?? 0) + 1);
    return counts;
  }, [table]);

  /** Friendly name of one column, with its number when the header repeats. */
  const nameOf = (index) => {
    const label = table.header[index] ?? '';
    if (label.length === 0) return t('columnN', { index: index + 1 });
    return (labelCounts.get(label) ?? 0) > 1 ? `${label} · ${index + 1}` : label;
  };

  React.useEffect(() => {
    const timer = setTimeout(() => writeStored({ text, fileName, options, idChoice, commentChoice }), 400);
    return () => clearTimeout(timer);
  }, [text, fileName, options, idChoice, commentChoice]);

  const flash = (tone, message) => {
    setStatus({ tone, text: message });
    if (tone === 'ok') {
      setTimeout(() => setStatus((current) => (current.text === message ? { tone: 'info', text: '' } : current)), 2600);
    }
  };

  const updateOption = (patch) => setOptions((current) => ({ ...current, ...patch }));

  const loadFile = async (file) => {
    if (!file) return;
    const name = String(file.name ?? '');
    if (/\.(xlsx|xlsm|xls|numbers)$/i.test(name)) {
      flash('warn', t('xlsxUnsupported'));
      return;
    }
    try {
      const content = await readFileAsText(file);
      setText(content);
      updateOption({ hasHeader: null });
      setIdChoice(null);
      setCommentChoice('');
      const base = name.replace(/\.[^.]+$/, '').trim();
      if (base.length > 0) setFileName(base);
      flash('ok', `${t('fileLoaded')} · ${name}`);
    } catch (error) {
      flash('error', fill(t('fileReadFailed'), { message: String(error?.message ?? error) }));
    }
  };

  const loadExample = () => {
    if (text.trim().length > 0 && armed !== 'example') {
      setArmed('example');
      setTimeout(() => setArmed((current) => (current === 'example' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setText(exampleFor(currentLanguage()));
    updateOption({ hasHeader: null });
    setIdChoice(null);
    setCommentChoice('');
    setFileName(defaultFileName());
    flash('info', '');
  };

  const clearAll = () => {
    if (armed !== 'clear') {
      setArmed('clear');
      setTimeout(() => setArmed((current) => (current === 'clear' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setText('');
    flash('info', '');
  };

  const copyFasta = async () => {
    if (!hasRecords) {
      flash('warn', t('noData'));
      return;
    }
    const ok = await copyToClipboard(fasta.text);
    flash(ok ? 'ok' : 'error', ok ? t('copied') : t('copyFailed'));
  };

  const downloadFasta = () => {
    if (!hasRecords) {
      flash('warn', t('noData'));
      return;
    }
    const name = withExtension(fileName, 'fasta');
    const ok = saveBlob(new Blob([fasta.text], { type: 'text/plain;charset=utf-8' }), name);
    flash(ok ? 'ok' : 'error', ok ? `${t('started')} · ${name}` : t('downloadFailed'));
  };

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  };

  const delimiterName = table.delimiter === '\t'
    ? t('delimiterTab')
    : table.delimiter === ','
      ? t('delimiterComma')
      : table.delimiter === ';'
        ? t('delimiterSemicolon')
        : t('delimiterSingle');
  const detected = table.empty
    ? ''
    : `${t('summary')} · ${delimiterName} · ${table.width} ${t('columnsUnit')} · ${fasta.stats.rows} ${t('rowsUnit')} · ${hasHeaderValue ? t('headerYes') : t('headerNo')}`;

  const emptyState = hasText
    ? { title: t('unrecognisedTitle'), body: t('unrecognisedBody') }
    : { title: t('emptyTitle'), body: t('emptyBody') };

  const renderColumn = (column) => {
    const label = nameOf(column.index);
    return React.createElement('div', { className: 't2f-col', key: `${column.index}:${column.key}` },
      React.createElement('div', { className: 't2f-col-head' },
        React.createElement('span', { className: 't2f-col-name', title: label }, label),
        React.createElement('span', { className: 't2f-col-cells' }, `${column.cells}`)),
      React.createElement('div', { className: 't2f-col-sample', title: column.sample }, column.sample),
      React.createElement('div', { className: 't2f-col-chain' },
        React.createElement('span', { className: 't2f-arrow', 'aria-hidden': true }, '→'),
        React.createElement('span', { className: 't2f-chain-chip' }, `${activeSeparator}${column.chain}`)));
  };

  return React.createElement('div', { className: 't2f-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 't2f-head' },
      React.createElement('div', { className: 't2f-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 't2f-head-actions' },
        React.createElement('button', {
          type: 'button',
          className: `t2f-btn${armed === 'example' ? ' is-armed' : ''}`,
          onClick: loadExample,
        }, armed === 'example' ? t('exampleConfirm') : t('example')),
        React.createElement('button', {
          type: 'button',
          className: `t2f-btn${armed === 'clear' ? ' is-armed' : ''}`,
          onClick: clearAll,
        }, armed === 'clear' ? t('clearConfirm') : t('clear')))),

    React.createElement('div', { className: 't2f-body' },
      React.createElement('aside', {
        className: `t2f-side${dragging ? ' is-drag' : ''}`,
        onDragOver: (event) => { event.preventDefault(); if (!dragging) setDragging(true); },
        onDragEnter: (event) => { event.preventDefault(); setDragging(true); },
        onDragLeave: (event) => {
          const next = event.relatedTarget;
          if (!next || !(next instanceof Node) || !event.currentTarget.contains(next)) setDragging(false);
        },
        onDrop,
      },
      React.createElement('div', { className: 't2f-side-head' },
        React.createElement('span', null, t('inputLabel')),
        React.createElement('span', { className: 't2f-count' }, `${text.length} ${t('characters')}`)),
      React.createElement('textarea', {
        className: 't2f-editor',
        value: text,
        spellCheck: false,
        placeholder: 'ID\tH\tL\nEX001\tQVQLVQSG…\tDIQMTQS…',
        'aria-label': t('inputLabel'),
        onChange: (event) => setText(event.target.value),
      }),
      React.createElement('div', { className: 't2f-file-row' },
        React.createElement('label', { className: 't2f-btn' },
          t('chooseFile'),
          React.createElement('input', {
            type: 'file',
            className: 't2f-file-input',
            accept: '.tsv,.csv,.tab,.txt,text/tab-separated-values,text/csv,text/plain',
            onChange: (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              loadFile(file);
            },
          })),
        React.createElement('span', { className: 't2f-drop-hint' }, dragging ? t('dropActive') : t('dropHint'))),
      React.createElement('p', { className: 't2f-hint' }, t('inputHint')),
      detected.length > 0 ? React.createElement('p', { className: 't2f-detected' }, detected) : null),

      React.createElement('section', { className: 't2f-output' },
        React.createElement('div', { className: 't2f-toolbar' },
          React.createElement('div', { className: 't2f-stats' },
            React.createElement('span', { className: 't2f-stat' }, `${fasta.stats.rows} ${t('rowsUnit')}`),
            React.createElement('span', { className: 't2f-stat' }, `${fasta.stats.records} ${t('recordsUnit')}`),
            React.createElement('span', { className: 't2f-stat' }, `${fasta.stats.residues} aa`)),
          React.createElement('div', { className: 't2f-actions' },
            React.createElement('label', { className: 't2f-file' },
              React.createElement('span', null, t('fileName')),
              React.createElement('input', {
                className: 't2f-file-name',
                type: 'text',
                value: fileName,
                spellCheck: false,
                'aria-label': t('fileName'),
                onChange: (event) => setFileName(event.target.value),
              })),
            React.createElement('button', {
              type: 'button', className: 't2f-btn', onClick: copyFasta, disabled: !hasRecords,
            }, t('copy')),
            React.createElement('button', {
              type: 'button', className: 't2f-btn is-primary', onClick: downloadFasta, disabled: !hasRecords,
            }, t('download')),
            React.createElement('span', {
              className: `t2f-status is-${status.tone}`,
              role: 'status',
              'aria-live': 'polite',
            }, status.text))),

        table.empty ? null : React.createElement('div', { className: 't2f-card' },
          React.createElement('div', { className: 't2f-card-head' },
            React.createElement('div', { className: 't2f-card-title' },
              React.createElement('strong', null, t('columnsTitle')),
              React.createElement('span', { className: 't2f-card-count' }, `${shape.columns.length} ${t('columnsUnit')}`)),
            React.createElement('div', { className: 't2f-format' },
              React.createElement('span', { className: 't2f-format-label' }, t('headerFormat')),
              React.createElement('div', { className: 't2f-segment', role: 'group', 'aria-label': t('headerFormat') },
                React.createElement('button', {
                  type: 'button',
                  className: `t2f-segment-btn${activeSeparator === '.' ? ' is-active' : ''}`,
                  'aria-pressed': activeSeparator === '.',
                  onClick: () => updateOption({ separator: '.' }),
                }, t('formatDot')),
                React.createElement('button', {
                  type: 'button',
                  className: `t2f-segment-btn${activeSeparator === '_' ? ' is-active' : ''}`,
                  'aria-pressed': activeSeparator === '_',
                  onClick: () => updateOption({ separator: '_' }),
                }, t('formatUnderscore'))),
              firstHeader.length > 0
                ? React.createElement('span', { className: 't2f-header-sample', title: firstHeader }, `>${firstHeader}`)
                : null)),
          React.createElement('p', { className: 't2f-card-hint' }, t('columnsHint')),
          shape.columns.length > 0
            ? React.createElement('div', { className: 't2f-columns' }, shape.columns.map(renderColumn))
            : null,
          React.createElement('div', { className: 't2f-options' },
            React.createElement('label', { className: 't2f-field' },
              React.createElement('span', null, t('idColumn')),
              React.createElement('select', {
                className: 't2f-select',
                value: idChoice ?? '',
                'aria-label': t('idColumn'),
                onChange: (event) => setIdChoice(event.target.value === '' ? null : event.target.value),
              },
              React.createElement('option', { value: '' }, t('autoDetect')),
              Array.from({ length: table.width }, (_, index) => React.createElement('option', {
                key: index, value: columnKey(table, index),
              }, nameOf(index))))),
            React.createElement('label', { className: 't2f-field' },
              React.createElement('span', null, t('commentColumn')),
              React.createElement('select', {
                className: 't2f-select',
                value: commentValue,
                'aria-label': t('commentColumn'),
                onChange: (event) => setCommentChoice(event.target.value),
              },
              React.createElement('option', { value: '' }, t('none')),
              Array.from({ length: table.width }, (_, index) => React.createElement('option', {
                key: index, value: columnKey(table, index), disabled: index === idIndex,
              }, nameOf(index))))),
            React.createElement('label', { className: 't2f-field' },
              React.createElement('span', null, t('widthLabel')),
              React.createElement('select', {
                className: 't2f-select',
                value: String(options.width),
                'aria-label': t('widthLabel'),
                onChange: (event) => updateOption({ width: Number(event.target.value) }),
              },
              WIDTH_CHOICES.map((width) => React.createElement('option', {
                key: width, value: String(width),
              }, width === 0 ? t('widthNone') : String(width))))),
            React.createElement('label', { className: 't2f-check' },
              React.createElement('input', {
                type: 'checkbox',
                checked: options.uppercase,
                onChange: (event) => updateOption({ uppercase: event.target.checked }),
              }),
              t('uppercase')),
            React.createElement('label', { className: 't2f-field' },
              React.createElement('span', null, t('headerToggle')),
              React.createElement('select', {
                className: 't2f-select',
                value: options.hasHeader === true ? 'yes' : options.hasHeader === false ? 'no' : 'auto',
                'aria-label': t('headerToggle'),
                onChange: (event) => updateOption({
                  hasHeader: event.target.value === 'auto' ? null : event.target.value === 'yes',
                }),
              },
              React.createElement('option', { value: 'auto' }, t('autoDetect')),
              React.createElement('option', { value: 'yes' }, t('headerYes')),
              React.createElement('option', { value: 'no' }, t('headerNo')))))),

        React.createElement('div', { className: 't2f-preview-wrap' },
          hasRecords
            ? React.createElement('div', { className: 't2f-preview-head' },
              React.createElement('span', null, t('previewTitle')),
              preview.hidden > 0
                ? React.createElement('span', { className: 't2f-preview-note' },
                  fill(t('previewTruncated'), { count: preview.hidden }))
                : null)
            : null,
          hasRecords
            ? React.createElement('pre', {
              className: 't2f-preview',
              'aria-label': t('previewTitle'),
            }, preview.text)
            : React.createElement('div', { className: 't2f-empty' },
              React.createElement('strong', null, emptyState.title),
              React.createElement('p', null, emptyState.body))),

        warnings.length > 0
          ? React.createElement('div', { className: 't2f-warnings' },
            React.createElement('span', {
              className: 't2f-warnings-title',
              role: 'status',
              'aria-live': 'polite',
            }, `${t('notes')} · ${warnings.length}`),
            React.createElement('ul', null, warnings.map((warning, index) => {
              const kind = warning.level === 'warn' ? t('warnKind') : t('noteKind');
              return React.createElement('li', {
                key: index,
                className: warning.level === 'warn' ? 'is-warn' : 'is-info',
              },
              React.createElement('span', { className: 't2f-warn-kind' }, `${kind} · `),
              describeWarning(warning));
            })))
          : null)),

    React.createElement('footer', { className: 't2f-foot' },
      React.createElement('span', null, t('privacy'))));
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.t2f-root {
  position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif);
}
.t2f-root :focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.t2f-file-row .t2f-btn:has(.t2f-file-input:focus-visible) {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.t2f-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 24px clamp(16px, 3vw, 40px) 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.t2f-titles h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.t2f-titles p { margin: 5px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.t2f-head-actions { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; }
.t2f-btn {
  position: relative; display: inline-flex; align-items: center; justify-content: center; height: 30px; padding: 0 12px;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-family: inherit; cursor: pointer; white-space: nowrap;
}
.t2f-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-interactive-bg-hover); }
.t2f-btn:disabled { opacity: 0.5; cursor: default; }
.t2f-btn.is-primary {
  background: var(--dsw-alias-button-primary-fill); border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground);
}
.t2f-btn.is-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); border-color: transparent; }
.t2f-btn.is-small { height: 26px; padding: 0 9px; font-size: 11.5px; }
.t2f-btn.is-armed { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.t2f-body { flex: 1; min-height: 0; display: flex; }
.t2f-side {
  width: 336px; flex: none; display: flex; flex-direction: column; gap: 8px;
  padding: 12px; border-right: 1px solid var(--dsw-alias-border-l1);
  min-height: 0; box-sizing: border-box; overflow: auto;
}
.t2f-side.is-drag { background: var(--dsw-alias-bg-layer-1); box-shadow: inset 0 0 0 2px var(--dsw-alias-brand-primary); }
.t2f-side-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.t2f-count { font-variant-numeric: tabular-nums; white-space: nowrap; }
.t2f-editor {
  flex: 1; min-height: 150px; resize: none; width: 100%; box-sizing: border-box;
  padding: 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px; line-height: 1.55; outline: none;
}
.t2f-editor::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.75; }
.t2f-file-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.t2f-file-input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.t2f-drop-hint { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.t2f-hint { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.t2f-detected { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.5; font-variant-numeric: tabular-nums; }
.t2f-output { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.t2f-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap;
  padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.t2f-stats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.t2f-stat {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-variant-numeric: tabular-nums;
}
.t2f-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.t2f-file { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.t2f-file-name {
  height: 30px; width: 168px; box-sizing: border-box; padding: 0 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-family: inherit;
}
.t2f-status { font-size: 11.5px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.t2f-status.is-ok { color: var(--dsw-alias-state-success-primary); }
.t2f-status.is-warn { color: var(--dsw-alias-state-warn-primary); }
.t2f-status.is-error { color: var(--dsw-alias-state-error-primary); }
.t2f-card {
  flex: none; display: flex; flex-direction: column; gap: 6px;
  padding: 10px 14px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.t2f-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.t2f-card-title { display: flex; align-items: baseline; gap: 8px; }
.t2f-card-title strong { font-size: 12.5px; font-weight: 600; }
.t2f-card-count { font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.t2f-format { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.t2f-format-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.t2f-segment {
  display: inline-flex; align-items: center; padding: 2px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
}
.t2f-segment-btn {
  height: 24px; padding: 0 10px; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-family: inherit; cursor: pointer;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
}
.t2f-segment-btn:hover { color: var(--dsw-alias-label-primary); }
.t2f-segment-btn.is-active {
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2);
}
.t2f-header-sample {
  max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  padding: 2px 7px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  font-size: 11px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
}
.t2f-card-hint { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.t2f-columns {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(216px, 1fr)); gap: 6px;
  max-height: 176px; overflow: auto;
}
.t2f-col {
  display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: 6px 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
}
.t2f-col-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.t2f-col-name {
  font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.t2f-col-cells { font-size: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.t2f-col-sample {
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 10.5px;
  color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.t2f-col-chain { display: flex; align-items: center; gap: 5px; }
.t2f-arrow { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.t2f-chain-chip {
  padding: 1px 7px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-size: 11px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
}
.t2f-options { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding-top: 2px; }
.t2f-field { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.t2f-select {
  height: 26px; max-width: 150px; box-sizing: border-box; padding: 0 6px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 11.5px; font-family: inherit;
}
.t2f-check { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.t2f-preview-wrap { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.t2f-preview-head {
  display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 6px 14px 2px; font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.t2f-preview-note { color: var(--dsw-alias-state-warn-primary); }
.t2f-preview {
  flex: 1; min-height: 0; margin: 0; overflow: auto; padding: 6px 14px 12px;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px; line-height: 1.6; white-space: pre; tab-size: 8;
  color: var(--dsw-alias-label-primary);
}
.t2f-empty {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  padding: 40px 24px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px;
}
.t2f-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.t2f-empty p { margin: 0; max-width: 460px; line-height: 1.6; }
.t2f-warnings {
  flex: none; max-height: 26vh; overflow: auto; padding: 8px 14px 10px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
}
.t2f-warnings-title { display: block; margin-bottom: 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.t2f-warnings ul { margin: 0; padding-left: 16px; color: var(--dsw-alias-label-primary); line-height: 1.55; }
.t2f-warnings li.is-warn::marker { color: var(--dsw-alias-state-warn-primary); }
.t2f-warnings li.is-info::marker { color: var(--dsw-alias-label-secondary); }
.t2f-warn-kind { font-weight: 600; }
.t2f-warnings li.is-warn .t2f-warn-kind { color: var(--dsw-alias-state-warn-primary); }
.t2f-foot {
  flex: none; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 7px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.t2f-crash {
  margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary); font-size: 12.5px;
  color: var(--dsw-alias-label-primary);
}
.t2f-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.t2f-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
@media (max-width: 900px) {
  .t2f-body { flex-direction: column; }
  .t2f-side { width: auto; max-height: 38vh; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
  .t2f-editor { min-height: 96px; }
}
`;

/* ------------------------------------------------------------------ *
 * Plugin wiring
 * ------------------------------------------------------------------ */

function apply(ctx) {
  pluginContext = ctx;
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
  }, PanelBoundary));
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 23,
    label: () => translate('panel'),
  }, SidebarIcon));
}
