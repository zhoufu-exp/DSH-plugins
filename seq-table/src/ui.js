/**
 * Sequence table converter — browser half.
 *
 * A main-column workbench: paste the block text on the left, read the resulting
 * table on the right, then copy it as TSV or download a real `.xlsx`/`.csv`.
 * Everything happens in this browser tab; the plugin has no Host route, so no
 * sequence leaves the machine.
 */

const PANEL_ID = 'seq-table';
const STORAGE_KEY = 'dsh.seq-table.v1';
const MAX_RENDER_ROWS = 500;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const DICT = {
  en: {
    panel: 'Sequence table',
    title: 'Sequence table converter',
    subtitle: 'Turn # comment / >ID.chain text into a comment, ID, H, L, M, N table.',
    inputLabel: 'Input',
    inputHint: 'Paste the text. A line starting with # opens a construct, >ID.chain starts a chain, and every following line continues it — blank lines and wrapped fragments are joined automatically.',
    example: 'Load example',
    exampleConfirm: 'Replace with the example?',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    copy: 'Copy table',
    copied: 'Table copied to the clipboard (TSV)',
    copyFailed: 'Clipboard unavailable — select the table and copy it manually',
    copySequence: 'Copy sequence',
    sequenceCopied: 'sequence copied',
    download: 'Download Excel',
    downloadCsv: 'Download CSV',
    started: 'Download started',
    downloadFailed: 'The browser blocked the download',
    fileName: 'File name',
    emptyTitle: 'Paste text to start',
    emptyBody: 'The table appears as you type. The comment becomes the first column; each chain type becomes its own column.',
    unrecognisedTitle: 'No construct recognised',
    unrecognisedBody: 'The text has content, but no # comment and >ID.chain header pair was found. Check the notes below, or open the example.',
    constructs: 'constructs',
    chains: 'chains',
    residues: 'aa',
    characters: 'characters',
    notes: 'Notes',
    noData: 'No construct to convert yet.',
    tooManyRows: 'Only the first 500 rows are shown; copy and download still include every row.',
    privacy: 'Conversion runs in this browser. The pasted text is kept in local storage so it survives a reload; nothing is uploaded, and a file is created only when you download one.',
    reload: 'Reload',
    crashTitle: 'Sequence table failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    openSequence: 'View sequence',
    close: 'Close',
    sequenceOf: 'Sequence',
    headerComment: 'Comment',
    headerId: 'ID',
    sheetName: 'Sequence',
    warn: {
      'empty-chain': 'Construct {id} has an empty {chain} chain.',
      'unlabeled-header': 'Some headers have no chain suffix (for example >ID.H); those sequences go to the “Unlabeled” column.',
      'extra-chain': 'Chain type “{chain}” is outside H/L/M/N and becomes an extra column.',
      'duplicate-chain': 'Construct {id} repeats the {chain} header; the sequences were joined in order.',
      'header-without-comment': '{count} header(s) appear before any # comment, so their comment cell is empty.',
      'stray-lines': '{count} sequence line(s) appear before any header and were ignored.',
      'cleaned-lines': 'Spaces, digits and hyphens inside sequence lines were removed.',
      'stop-codons': 'Stop characters (*) were removed.',
      'bad-residues': 'Unrecognised residue characters: {chars}',
      'ambiguous-residues': 'Ambiguous or non-standard residues kept as-is: {chars}',
      'duplicate-ids': 'Repeated construct IDs: {ids}',
      'missing-chain': '{count} construct(s) have no {chain} chain, so that column is empty.',
      'id-mismatch': 'Construct {id} uses different IDs across its headers: {ids}',
    },
  },
  zh: {
    panel: '序列转表格',
    title: '序列转表格',
    subtitle: '把 # 注释 / >ID.链 的序列文本转成「注释、ID、H、L、M、N」表格。',
    inputLabel: '输入',
    inputHint: '粘贴文本：# 开头的行开始一个构建体，>ID.链 开始一条链，其后所有行都归入该链——空行与折行会自动拼接。',
    example: '载入示例',
    exampleConfirm: '用示例替换当前内容？',
    clear: '清空',
    clearConfirm: '再点一次清空',
    copy: '复制表格',
    copied: '表格已复制（TSV，可直接粘贴进 Excel）',
    copyFailed: '剪贴板不可用，请手动选中表格复制',
    copySequence: '复制序列',
    sequenceCopied: '序列已复制',
    download: '下载 Excel',
    downloadCsv: '下载 CSV',
    started: '已开始下载',
    downloadFailed: '浏览器阻止了下载',
    fileName: '文件名',
    emptyTitle: '粘贴文本即可开始',
    emptyBody: '表格会随输入实时生成：# 注释成为第一列，每种链型成为一列。',
    unrecognisedTitle: '没有识别到构建体',
    unrecognisedBody: '文本有内容，但没有找到「# 注释 + >ID.链」的结构。请查看下方提示，或载入示例对照。',
    constructs: '个构建体',
    chains: '条链',
    residues: 'aa',
    characters: '字符',
    notes: '提示',
    noData: '还没有可转换的构建体。',
    tooManyRows: '仅显示前 500 行；复制与下载仍包含全部数据。',
    privacy: '转换在本机浏览器内完成。粘贴的内容保存在浏览器本地存储中，刷新后仍在；不会上传，只有点击下载时才会生成文件。',
    reload: '刷新页面',
    crashTitle: '序列转表格面板渲染失败',
    crashBody: '请把下面的信息发给助手，或刷新页面重试。',
    openSequence: '查看完整序列',
    close: '关闭',
    sequenceOf: '序列',
    headerComment: '注释',
    headerId: 'ID',
    sheetName: '序列',
    warn: {
      'empty-chain': '构建体 {id} 的 {chain} 链没有序列',
      'unlabeled-header': '部分标题缺少链后缀（例如 >ID.H）；这些序列放在“未标注”列，请确认',
      'extra-chain': '出现 H/L/M/N 之外的链类型“{chain}”，已作为附加列输出',
      'duplicate-chain': '构建体 {id} 出现重复的 {chain} 链标题，序列已按出现顺序拼接',
      'header-without-comment': '有 {count} 个标题出现在 # 注释之前，这些行的“注释”列为空',
      'stray-lines': '有 {count} 行序列出现在任何标题之前，已忽略',
      'cleaned-lines': '序列行中的非字母字符（空格、数字、连字符）已自动去除',
      'stop-codons': '序列中的终止符 * 已去除',
      'bad-residues': '出现无法识别的残基字符：{chars}',
      'ambiguous-residues': '出现简并/非标准残基：{chars}（按原样保留）',
      'duplicate-ids': '构建体编号重复：{ids}',
      'missing-chain': '有 {count} 个构建体没有 {chain} 链，该列留空',
      'id-mismatch': '构建体 {id} 内的链标题使用了不同编号：{ids}',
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

let translate = (key, params) => {
  const dict = DICT[currentLanguage()] ?? DICT.zh;
  const template = dict[key] ?? DICT.zh[key] ?? key;
  if (typeof template !== 'string') return key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (params[name] === undefined ? match : String(params[name])));
};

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

/** Render one parser warning in the active language, falling back to its text. */
function describeWarning(warning) {
  const dict = DICT[currentLanguage()]?.warn;
  const template = dict ? dict[warning.code] : undefined;
  if (typeof template === 'string') {
    return template.replace(/\{(\w+)\}/g, (match, name) => (
      warning.params && warning.params[name] !== undefined ? String(warning.params[name]) : match
    ));
  }
  return warning.message;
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
  return `sequence-table-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function withExtension(name, extension) {
  const base = String(name ?? '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(xlsx|csv)$/i, '');
  return `${base || defaultFileName()}.${extension}`;
}

function widthsFor(header) {
  return header.map((label, index) => (index === 0 ? 32 : index === 1 ? 14 : 58));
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
 * Example document
 * ------------------------------------------------------------------ */

function exampleFor(language) {
  const first = language === 'zh' ? '#Nirsevimab 示例' : '#Nirsevimab example';
  const second = language === 'zh' ? '#只有重链的示例' : '#Heavy chain only';
  return `${first}
>EX001.H
QVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADEST
DTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS
>EX001.M
QVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADEST
DTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS
>EX001.L
DIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTIS
SLQPEDVATYYCQQYDNLPLTFGGGTKVEIK

${second}
>EX002.H
EVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQAPGKGLEWVSAINASGTRTYYADSVKGRFTISRDNSK
NTLYLQMNSLRAEDTAVYYCARGKGNTHKPYGYVRYFDVWGQGTLVTVSS
`;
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
      return React.createElement('div', { className: 'sst-crash' },
        React.createElement('style', null, CSS),
        React.createElement('h2', null, translate('crashTitle')),
        React.createElement('p', null, translate('crashBody')),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 'sst-btn', onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(SeqTablePage, this.props);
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
  React.createElement('rect', { x: 2.6, y: 3.6, width: 18.8, height: 16.8, rx: 2.6, stroke: 'currentColor', strokeWidth: 1.7 }),
  React.createElement('path', { d: 'M2.6 8.4h18.8', stroke: 'currentColor', strokeWidth: 1.7 }),
  React.createElement('path', { d: 'M2.6 13.2h18.8', stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.55 }),
  React.createElement('path', { d: 'M2.6 18h18.8', stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.55 }),
  React.createElement('path', { d: 'M8.2 8.4v12', stroke: 'currentColor', strokeWidth: 1.7 }),
  React.createElement('path', { d: 'M14.6 8.4v12', stroke: 'currentColor', strokeWidth: 1.4, opacity: 0.55 }),
  React.createElement('rect', { x: 9.2, y: 9.4, width: 4.6, height: 2.6, rx: 1.2, fill: 'currentColor' }));
}

/**
 * Read-only dialog showing one full chain sequence.
 * @param {{detail: {id: string, label: string, sequence: string}, onClose: Function, onCopy: Function}} props props.
 * @returns {object} dialog element.
 */
function SequenceDialog({ detail, onClose, onCopy }) {
  const t = translate;
  return React.createElement('div', {
    className: 'sst-modal',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': `${detail.id} ${detail.label}`,
    onClick: (event) => { if (event.target === event.currentTarget) onClose(); },
  },
  React.createElement('div', { className: 'sst-modal-card' },
    React.createElement('div', { className: 'sst-modal-head' },
      React.createElement('strong', null, `${detail.id} · ${detail.label}`),
      React.createElement('span', { className: 'sst-modal-len' }, `${detail.sequence.length} aa`),
      React.createElement('button', {
        type: 'button',
        className: 'sst-btn is-small',
        autoFocus: true,
        onClick: onClose,
      }, t('close'))),
    React.createElement('pre', { className: 'sst-modal-seq' }, detail.sequence),
    React.createElement('div', { className: 'sst-modal-foot' },
      React.createElement('button', {
        type: 'button',
        className: 'sst-btn is-primary',
        onClick: onCopy,
      }, t('copySequence')))));
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function SeqTablePage() {
  const t = translate;
  useLocaleRevision();

  const stored = React.useMemo(() => readStored(), []);
  const [text, setText] = React.useState(() => (stored && typeof stored.text === 'string' ? stored.text : ''));
  const [fileName, setFileName] = React.useState(() => (
    stored && typeof stored.fileName === 'string' && stored.fileName.trim().length > 0
      ? stored.fileName
      : defaultFileName()
  ));
  const [status, setStatus] = React.useState({ tone: 'info', text: '' });
  const [armed, setArmed] = React.useState(null);
  const [detail, setDetail] = React.useState(null);

  const deferredText = React.useDeferredValue(text);
  const parsed = React.useMemo(() => PARSE.parseConstructs(deferredText), [deferredText]);
  const table = React.useMemo(
    () => PARSE.buildTable(parsed, { comment: t('headerComment'), id: t('headerId') }),
    [parsed, t],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => writeStored({ text, fileName }), 400);
    return () => clearTimeout(timer);
  }, [text, fileName]);

  React.useEffect(() => {
    if (detail === null) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setDetail(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail]);

  const flash = (tone, message) => {
    setStatus({ tone, text: message });
    if (tone === 'ok') {
      setTimeout(() => setStatus((current) => (current.text === message ? { tone: 'info', text: '' } : current)), 2600);
    }
  };

  const hasRows = table.rows.length > 0;
  const hasText = deferredText.trim().length > 0;

  const copyTable = async () => {
    if (!hasRows) {
      flash('warn', t('noData'));
      return;
    }
    const ok = await copyToClipboard(PARSE.toTsv(table));
    flash(ok ? 'ok' : 'error', ok ? t('copied') : t('copyFailed'));
  };

  const downloadXlsx = () => {
    if (!hasRows) {
      flash('warn', t('noData'));
      return;
    }
    try {
      const bytes = XLSX.buildXlsx({
        sheetName: t('sheetName'),
        header: table.header,
        rows: table.rows,
        widths: widthsFor(table.header),
        title: fileName,
      });
      const name = withExtension(fileName, 'xlsx');
      const ok = saveBlob(new Blob([bytes], { type: XLSX_MIME }), name);
      flash(ok ? 'ok' : 'error', ok ? `${t('started')} · ${name}` : t('downloadFailed'));
    } catch (error) {
      flash('error', String(error?.message ?? error));
    }
  };

  const downloadCsv = () => {
    if (!hasRows) {
      flash('warn', t('noData'));
      return;
    }
    const name = withExtension(fileName, 'csv');
    const ok = saveBlob(
      new Blob(['\uFEFF', PARSE.toCsv(table)], { type: 'text/csv;charset=utf-8' }),
      name,
    );
    flash(ok ? 'ok' : 'error', ok ? `${t('started')} · ${name}` : t('downloadFailed'));
  };

  const loadExample = () => {
    if (text.trim().length > 0 && armed !== 'example') {
      setArmed('example');
      setTimeout(() => setArmed((current) => (current === 'example' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setText(exampleFor(currentLanguage()));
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

  const rows = table.rows.slice(0, MAX_RENDER_ROWS);
  const hiddenRows = table.rows.length - rows.length;

  const emptyState = hasText
    ? { title: t('unrecognisedTitle'), body: t('unrecognisedBody') }
    : { title: t('emptyTitle'), body: t('emptyBody') };

  const renderCell = (row, cell, index) => {
    if (index <= 1) {
      return React.createElement('td', {
        key: index,
        className: index === 0 ? 'sst-comment' : 'sst-id',
        title: String(cell ?? ''),
      }, String(cell ?? ''));
    }
    if (!cell) {
      return React.createElement('td', { key: index, className: 'sst-empty-cell' }, '—');
    }
    const label = table.header[index];
    const short = cell.length > 28 ? `${cell.slice(0, 28)}…` : cell;
    const button = React.createElement('button', {
      key: 'seq',
      type: 'button',
      className: 'sst-seq',
      title: t('openSequence'),
      'aria-label': `${t('openSequence')} · ${row[1]} ${label} · ${cell.length} aa`,
      onClick: () => setDetail({ id: row[1], label, sequence: cell }),
    },
    React.createElement('span', { className: 'sst-seq-text' }, short),
    React.createElement('span', { className: 'sst-seq-len' }, String(cell.length)));
    return React.createElement('td', { key: index, className: 'sst-seq-cell' }, button);
  };

  const renderTable = () => React.createElement('table', { className: 'sst-table' },
    React.createElement('thead', null,
      React.createElement('tr', null, table.header.map((label, index) =>
        React.createElement('th', {
          key: index, scope: 'col', className: index > 1 ? 'is-seq' : '',
        }, label)))),
    React.createElement('tbody', null, rows.map((row, rowIndex) =>
      React.createElement('tr', { key: rowIndex }, row.map((cell, cellIndex) =>
        renderCell(row, cell, cellIndex))))));

  return React.createElement('div', { className: 'sst-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'sst-head' },
      React.createElement('div', { className: 'sst-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'sst-head-actions' },
        React.createElement('button', {
          type: 'button',
          className: `sst-btn${armed === 'example' ? ' is-armed' : ''}`,
          onClick: loadExample,
        }, armed === 'example' ? t('exampleConfirm') : t('example')),
        React.createElement('button', {
          type: 'button',
          className: `sst-btn${armed === 'clear' ? ' is-armed' : ''}`,
          onClick: clearAll,
        }, armed === 'clear' ? t('clearConfirm') : t('clear')))),

    React.createElement('div', { className: 'sst-body' },
      React.createElement('aside', { className: 'sst-side' },
        React.createElement('div', { className: 'sst-side-head' },
          React.createElement('span', null, t('inputLabel')),
          React.createElement('span', { className: 'sst-count' }, `${text.length} ${t('characters')}`)),
        React.createElement('textarea', {
          className: 'sst-editor',
          value: text,
          spellCheck: false,
          placeholder: '#注释\n>ID.H\nQVQLVQSG…\n>ID.L\nDIQMTQS…',
          onChange: (event) => setText(event.target.value),
          'aria-label': t('inputLabel'),
        }),
        React.createElement('p', { className: 'sst-hint' }, t('inputHint'))),

      React.createElement('section', { className: 'sst-output' },
        React.createElement('div', { className: 'sst-toolbar' },
          React.createElement('div', { className: 'sst-stats' },
            React.createElement('span', { className: 'sst-stat' }, parsed.stats.constructs, ' ', t('constructs')),
            React.createElement('span', { className: 'sst-stat' }, parsed.stats.chains, ' ', t('chains')),
            React.createElement('span', { className: 'sst-stat' }, parsed.stats.residues, ' ', t('residues'))),
          React.createElement('div', { className: 'sst-actions' },
            React.createElement('label', { className: 'sst-file' },
              React.createElement('span', null, t('fileName')),
              React.createElement('input', {
                className: 'sst-file-input',
                type: 'text',
                value: fileName,
                spellCheck: false,
                'aria-label': t('fileName'),
                onChange: (event) => setFileName(event.target.value),
              })),
            React.createElement('button', {
              type: 'button', className: 'sst-btn', onClick: copyTable, disabled: !hasRows,
            }, t('copy')),
            React.createElement('button', {
              type: 'button', className: 'sst-btn is-primary', onClick: downloadXlsx, disabled: !hasRows,
            }, t('download')),
            React.createElement('button', {
              type: 'button', className: 'sst-btn', onClick: downloadCsv, disabled: !hasRows,
            }, t('downloadCsv')),
            React.createElement('span', {
              className: `sst-status is-${status.tone}`,
              role: 'status',
              'aria-live': 'polite',
            }, status.text))),

        React.createElement('div', { className: 'sst-table-wrap' },
          hasRows
            ? renderTable()
            : React.createElement('div', { className: 'sst-empty' },
              React.createElement('strong', null, emptyState.title),
              React.createElement('p', null, emptyState.body))),

        hiddenRows > 0
          ? React.createElement('p', { className: 'sst-note' }, t('tooManyRows'))
          : null,

        parsed.warnings.length > 0
          ? React.createElement('div', { className: 'sst-warnings' },
            React.createElement('span', { className: 'sst-warnings-title' }, `${t('notes')} · ${parsed.warnings.length}`),
            React.createElement('ul', null, parsed.warnings.map((warning, index) =>
              React.createElement('li', {
                key: index,
                className: warning.level === 'warn' ? 'is-warn' : 'is-info',
              }, describeWarning(warning)))))
          : null)),

    React.createElement('footer', { className: 'sst-foot' },
      React.createElement('span', { className: 'sst-privacy' }, t('privacy'))),

    detail === null ? null : React.createElement(SequenceDialog, {
      detail,
      onClose: () => setDetail(null),
      onCopy: async () => {
        const ok = await copyToClipboard(detail.sequence);
        flash(ok ? 'ok' : 'error', ok ? `${detail.id} ${detail.label} ${t('sequenceCopied')}` : t('copyFailed'));
      },
    }));
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.sst-root {
  position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
}
.sst-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.sst-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 24px clamp(16px, 3vw, 40px) 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.sst-titles h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.sst-titles p { margin: 5px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.sst-head-actions { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; }
.sst-btn {
  height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-family: inherit; cursor: pointer; white-space: nowrap;
}
.sst-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-interactive-bg-hover); }
.sst-btn:disabled { opacity: 0.5; cursor: default; }
.sst-btn.is-primary {
  background: var(--dsw-alias-button-primary-fill); border-color: transparent;
  color: var(--dsw-alias-label-primary-foreground);
}
.sst-btn.is-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); border-color: transparent; }
.sst-btn.is-small { height: 26px; padding: 0 9px; font-size: 11.5px; }
.sst-btn.is-armed { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.sst-body { flex: 1; min-height: 0; display: flex; }
.sst-side {
  width: 340px; flex: none; display: flex; flex-direction: column; gap: 8px;
  padding: 12px; border-right: 1px solid var(--dsw-alias-border-l1);
  min-height: 0; box-sizing: border-box; overflow: auto;
}
.sst-side-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.sst-count { font-variant-numeric: tabular-nums; white-space: nowrap; }
.sst-editor {
  flex: 1; min-height: 140px; resize: none; width: 100%; box-sizing: border-box;
  padding: 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px; line-height: 1.55; outline: none;
}
.sst-editor::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.75; }
.sst-hint { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.sst-output { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.sst-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap;
  padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.sst-stats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.sst-stat {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-variant-numeric: tabular-nums;
}
.sst-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sst-file { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.sst-file-input {
  height: 30px; width: 180px; box-sizing: border-box; padding: 0 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-family: inherit;
}
.sst-status { font-size: 11.5px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.sst-status.is-ok { color: var(--dsw-alias-state-success-primary); }
.sst-status.is-warn { color: var(--dsw-alias-state-warn-primary); }
.sst-status.is-error { color: var(--dsw-alias-state-error-primary); }
.sst-table-wrap { flex: 1; min-height: 0; overflow: auto; }
.sst-table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 12px; }
.sst-table th {
  position: sticky; top: 0; z-index: 1; text-align: left; font-weight: 600;
  padding: 8px 10px; background: var(--dsw-alias-bg-layer-1);
  border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  font-size: 11.5px; white-space: nowrap;
}
.sst-table td { padding: 7px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top; }
.sst-table tbody tr:nth-child(even) td { background: var(--dsw-alias-bg-layer-1); }
.sst-table tbody tr:hover td { background: var(--dsw-alias-interactive-bg-hover); }
.sst-comment { min-width: 170px; max-width: 260px; }
.sst-id { font-variant-numeric: tabular-nums; white-space: nowrap; }
.sst-empty-cell { color: var(--dsw-alias-label-secondary); }
.sst-seq-cell { min-width: 210px; }
.sst-seq {
  display: inline-flex; align-items: center; gap: 8px; max-width: 100%;
  background: none; border: 0; padding: 0; cursor: pointer; color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; text-align: left;
}
.sst-seq:hover .sst-seq-text { color: var(--dsw-alias-brand-primary); text-decoration: underline; }
.sst-seq-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sst-seq-len {
  flex: none; padding: 0 6px; border-radius: 999px; font-size: 10px; font-family: inherit;
  color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
  font-variant-numeric: tabular-nums;
}
.sst-empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 40px 24px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.sst-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.sst-empty p { margin: 0; max-width: 460px; line-height: 1.6; }
.sst-note { margin: 0; padding: 8px 14px; font-size: 11px; color: var(--dsw-alias-label-secondary); border-top: 1px solid var(--dsw-alias-border-l1); }
.sst-warnings {
  flex: none; max-height: 26vh; overflow: auto; padding: 8px 14px 10px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
}
.sst-warnings-title { display: block; margin-bottom: 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.sst-warnings ul { margin: 0; padding-left: 16px; color: var(--dsw-alias-label-primary); line-height: 1.55; }
.sst-warnings li.is-warn::marker { color: var(--dsw-alias-state-warn-primary); }
.sst-warnings li.is-info::marker { color: var(--dsw-alias-label-secondary); }
.sst-foot {
  flex: none; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 7px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.sst-modal {
  position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
  padding: 24px; background: var(--dsw-alias-bg-mask-1);
}
.sst-modal-card {
  display: flex; flex-direction: column; gap: 10px; width: min(720px, 100%); max-height: 100%;
  box-sizing: border-box; padding: 16px; border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--dsw-elevation-panel);
}
.sst-modal-head { display: flex; align-items: center; gap: 10px; font-size: 13px; }
.sst-modal-head strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sst-modal-len { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.sst-modal-head .sst-btn { margin-left: auto; }
.sst-modal-seq {
  margin: 0; overflow: auto; min-height: 0; padding: 10px 12px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px; line-height: 1.7; word-break: break-all; white-space: pre-wrap;
  color: var(--dsw-alias-label-primary);
}
.sst-modal-foot { display: flex; justify-content: flex-end; }
.sst-crash {
  margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary); font-size: 12.5px;
  color: var(--dsw-alias-label-primary);
}
.sst-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.sst-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
@media (max-width: 860px) {
  .sst-body { flex-direction: column; }
  .sst-side { width: auto; max-height: 38vh; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
  .sst-editor { min-height: 90px; }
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
    order: 21,
    label: () => translate('panel'),
  }, SidebarIcon));
}
