/**
 * Patent sequence plugin — browser half.
 *
 * A dbfetch-style workbench: enter one or more patent numbers, pick a source
 * database and output format, search, then download the selected records.
 * All network access happens on the Host through `/patent-seq/api`, so the
 * panel and the agent tools share the same hits and files.
 */

const PANEL_ID = 'patent-seq';
const API = '/patent-seq/api';
const STORAGE_KEY = 'dsh.patent-seq.v1';
const TABLE_CAP = 300;

const DICT = {
  en: {
    panel: 'Patent sequences',
    title: 'Patent sequences',
    subtitle: 'Resolve a patent number to its DNA or protein sequences and download them.',
    patentLabel: 'Patent numbers',
    patentHint: 'One per line. Office prefix decides the source: US, WO, EP, JP or KR. Spaces, commas, slashes, hyphens and kind codes are ignored.',
    patentPlaceholder: 'US10517942\nWO2010138675\nEP0054331',
    databaseLabel: 'Database',
    groupAll: 'All sources',
    groupOffice: 'Patent office sequences',
    groupNr: 'Non-redundant patent sets',
    groupFamily: 'Patent family',
    limitLabel: 'Max per source',
    formatLabel: 'Format',
    search: 'Search',
    searchFamily: 'Look up family',
    example: 'Load example',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    searching: 'Searching patent databases…',
    searchFailed: 'The search failed.',
    hostUnavailable: 'The patent-sequence route is unavailable. Restart DeepSeek Harness and reopen the panel.',
    resultsTitle: 'Results',
    resultsEmpty: 'No records yet',
    resultsEmptyBody: 'Enter a patent number on the left and search. With “Auto” the plugin checks EBI patentdata and the NCBI GenBank patent division, then merges the hits.',
    hitsUnit: 'records',
    truncated: 'Showing the first {shown} of {total} rows; selection and download still cover all of them.',
    selectAll: 'Select all',
    selectNone: 'Select none',
    selectedCount: '{count} selected',
    download: 'Download',
    downloadStarted: 'Download started',
    downloadFailed: 'The download failed.',
    downloading: 'Downloading…',
    noSelection: 'Select at least one record first.',
    onlyFirst10: 'Only the first 10 patent numbers are searched.',
    failedLines: 'Failed: {list}',
    missingRecords: 'Not found',
    previewTruncated: 'Preview shows the first 40 lines; the download contains the full record.',
    copy: 'Copy',
    copied: 'Copied to the clipboard',
    copyFailed: 'Clipboard unavailable',
    familyTitle: 'Patent family',
    familyEmpty: 'Choose the “Patent family equivalents” database and search a patent number.',
    previewTitle: 'Sequence preview',
    previewHint: 'Select a row to preview its record.',
    seqFilter: 'SEQ ID filter',
    seqFilterApply: 'Apply',
    seqFilterHint: 'List or ranges, e.g. 7-10,18,22',
    copyRecord: 'Copy record',
    previewLoading: 'Loading record…',
    previewEmpty: 'No record selected.',
    columnAccession: 'Accession',
    columnPatent: 'Patent',
    columnSeqId: 'SEQ ID',
    columnType: 'Type',
    columnLength: 'Length',
    columnDescription: 'Description',
    typeProtein: 'protein',
    typeDna: 'DNA',
    sourceNote: 'Sources: EBI patentdata (dbfetch) for USPTO, EPO, JPO and KIPO proteins and the non-redundant patent sets; NCBI GenBank patent division for PCT/WO and cross-checks. WIPO records are not in EBI patentdata.',
    warningPrefix: 'Note',
    selectedRowsOnly: 'Download {count} selected record(s)',
    crashTitle: 'The patent sequence panel failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    reload: 'Reload',
    noPatent: 'Enter at least one patent number or search term.',
    invalidPatent: 'Not a patent number: {value}',
    emptyResult: 'No sequence records found for {value}.',
  },
  zh: {
    panel: '专利序列查询',
    title: '专利序列查询',
    subtitle: '把专利号解析成 DNA 或蛋白序列，再下载为 FASTA / EMBL。',
    patentLabel: '专利号',
    patentHint: '每行一个。前缀决定来源：US、WO、EP、JP、KR。空格、逗号、斜杠、连字符与种类代码都会被忽略。',
    patentPlaceholder: 'US10517942\nWO2010138675\nEP0054331',
    databaseLabel: '数据库',
    groupAll: '全部来源',
    groupOffice: '各专利局序列',
    groupNr: '非冗余专利序列集',
    groupFamily: '专利族',
    limitLabel: '每来源最多',
    formatLabel: '格式',
    search: '检索',
    searchFamily: '查专利族',
    example: '载入示例',
    clear: '清空',
    clearConfirm: '再点一次清空',
    searching: '正在检索专利数据库…',
    searchFailed: '检索失败。',
    hostUnavailable: '专利序列接口不可用。请重启 DeepSeek Harness 后重新打开面板。',
    resultsTitle: '结果',
    resultsEmpty: '还没有结果',
    resultsEmptyBody: '在左侧输入专利号后检索。选「自动」时，插件会同时查询 EBI patentdata 与 NCBI GenBank 专利分部并合并结果。',
    hitsUnit: '条',
    truncated: '仅显示前 {shown} 行（共 {total} 行）；勾选与下载仍覆盖全部记录。',
    selectAll: '全选',
    selectNone: '取消全选',
    selectedCount: '已选 {count} 条',
    download: '下载',
    downloadStarted: '已开始下载',
    downloadFailed: '下载失败。',
    downloading: '正在下载…',
    noSelection: '请先选择至少一条记录。',
    onlyFirst10: '只检索前 10 个专利号。',
    failedLines: '失败：{list}',
    missingRecords: '未找到',
    previewTruncated: '预览只显示前 40 行；下载文件包含完整记录。',
    copy: '复制',
    copied: '已复制到剪贴板',
    copyFailed: '剪贴板不可用',
    familyTitle: '专利族',
    familyEmpty: '选择「专利族等同项」数据库并检索专利号。',
    previewTitle: '序列预览',
    previewHint: '选中一行即可预览其记录。',
    seqFilter: 'SEQ ID 过滤',
    seqFilterApply: '应用',
    seqFilterHint: '支持列表与范围，如 7-10,18,22',
    copyRecord: '复制序列',
    previewLoading: '正在读取记录…',
    previewEmpty: '尚未选中记录。',
    columnAccession: '编号',
    columnPatent: '专利号',
    columnSeqId: 'SEQ ID',
    columnType: '类型',
    columnLength: '长度',
    columnDescription: '描述',
    typeProtein: '蛋白',
    typeDna: 'DNA',
    sourceNote: '数据来源：EBI patentdata（dbfetch）提供 USPTO、EPO、JPO、KIPO 蛋白序列与非冗余专利集；NCBI GenBank 专利分部提供 PCT/WO 序列与交叉校验。WIPO 记录不在 EBI patentdata 中。',
    warningPrefix: '提示',
    selectedRowsOnly: '下载所选的 {count} 条记录',
    crashTitle: '专利序列面板渲染失败',
    crashBody: '请把下面的信息发给助手，或刷新页面重试。',
    reload: '刷新页面',
    noPatent: '请至少输入一个专利号或检索词。',
    invalidPatent: '不是专利号：{value}',
    emptyResult: '没有找到 {value} 的序列记录。',
  },
};

let pluginContext = null;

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
  const dict = DICT[currentLanguage()] ?? DICT.en;
  return fill(dict[key] ?? DICT.en[key] ?? key, params);
}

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

/** Localized name from a catalog entry. */
function localized(entry, field = 'name') {
  return entry?.[field]?.[currentLanguage()] ?? entry?.[field]?.en ?? '';
}

/* ------------------------------------------------------------------ *
 * Storage and small helpers
 * ------------------------------------------------------------------ */

function readStored() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function writeStored(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage may be unavailable; the panel still works.
  }
}

function rowKey(row) {
  return `${row.accession}\u0000${row.db ?? ''}`;
}

function saveBlob(blob, filename) {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Split the patent textarea into non-empty lines. */
function patentLines(text) {
  return String(text ?? '').split(/[\n,;]+/).map((line) => line.trim()).filter(Boolean);
}

/* ------------------------------------------------------------------ *
 * API
 * ------------------------------------------------------------------ */

async function api(path, body) {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`HTTP ${response.status}`);
  }
  if (!response.ok || !payload?.ok) throw new Error(payload?.error || `HTTP ${response.status}`);
  return payload;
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
      return React.createElement('div', { className: 'pseq-crash' },
        React.createElement('style', null, CSS),
        React.createElement('h2', null, translate('crashTitle')),
        React.createElement('p', null, translate('crashBody')),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 'pseq-btn', onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(PatentPage, this.props);
  }
}

function SidebarIcon({ size = 20 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    'aria-hidden': true, focusable: false, style: { display: 'block' },
  },
  React.createElement('path', {
    d: 'M6.2 3.3h8.1l4.1 4.1v11.8a1.5 1.5 0 0 1-1.5 1.5H6.2a1.5 1.5 0 0 1-1.5-1.5V4.8a1.5 1.5 0 0 1 1.5-1.5Z',
    stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M14.1 3.6v4.1h3.9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M8.3 10.5c1.6 1.3 3.9 1.3 5.5 0M8.3 13.1c1.6 1.3 3.9 1.3 5.5 0M8.3 15.7c1.6 1.3 3.9 1.3 5.5 0M8.3 10.5v5.2M13.8 10.5v5.2',
    stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
  }));
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function PatentPage() {
  const t = translate;
  useLocaleRevision();

  const stored = React.useMemo(() => readStored(), []);
  const [patentText, setPatentText] = React.useState(() => (typeof stored?.patentText === 'string' ? stored.patentText : ''));
  const [database, setDatabase] = React.useState(() => (typeof stored?.database === 'string' ? stored.database : 'auto'));
  const [format, setFormat] = React.useState(() => (typeof stored?.format === 'string' ? stored.format : 'fasta'));
  const [limit, setLimit] = React.useState(() => (Number(stored?.limit) > 0 ? Number(stored.limit) : 50));
  const [seqIds, setSeqIds] = React.useState(() => (typeof stored?.seqIds === 'string' ? stored.seqIds : ''));
  const [rows, setRows] = React.useState([]);
  const [warnings, setWarnings] = React.useState([]);
  const [selected, setSelected] = React.useState(() => new Set());
  const [busy, setBusy] = React.useState(false);
  const [busyLabel, setBusyLabel] = React.useState('');
  const [status, setStatus] = React.useState({ tone: 'info', text: '' });
  const [familyText, setFamilyText] = React.useState('');
  const [preview, setPreview] = React.useState({ key: null, text: '', loading: false });
  const [armed, setArmed] = React.useState(null);
  const previewSeq = React.useRef(0);

  const isFamily = database === 'patent_family';
  const entry = React.useMemo(() => CORE.databaseById(database), [database]);

  React.useEffect(() => {
    writeStored({ patentText, database, format, limit, seqIds });
  }, [patentText, database, format, limit, seqIds]);

  const flash = (tone, text) => {
    setStatus({ tone, text });
    if (tone === 'ok') {
      setTimeout(() => setStatus((current) => (current.text === text ? { tone: 'info', text: '' } : current)), 2600);
    }
  };

  const showError = (error) => {
    const message = String(error?.message ?? error);
    flash('error', message === 'Failed to fetch' ? t('hostUnavailable') : message);
  };

  const runSearch = async () => {
    const lines = patentLines(patentText);
    if (lines.length === 0) {
      flash('warn', t('noPatent'));
      return;
    }
    setBusy(true);
    setBusyLabel(t('searching'));
    setStatus({ tone: 'info', text: t('searching') });
    setFamilyText('');
    setRows([]);
    setSelected(new Set());
    setWarnings([]);
    try {
      if (isFamily) {
        const payload = await api('/family', { patent: lines[0] });
        setFamilyText(payload.text ?? '');
        return;
      }
      const collected = [];
      const notes = lines.length > 10 ? [t('onlyFirst10')] : [];
      const failed = [];
      for (const line of lines.slice(0, 10)) {
        try {
          const payload = CORE.parsePatent(line)
            ? await api('/search', { patent: line, database, limit, seqIds })
            : await api('/search', { query: line, database, limit, seqIds });
          collected.push(...(payload.rows ?? []));
          notes.push(...(payload.warnings ?? []));
        } catch (error) {
          failed.push(`${line}: ${String(error?.message ?? error)}`);
        }
      }
      const merged = CORE.sortHits(CORE.mergeHits(collected));
      setRows(merged);
      setWarnings([...new Set(notes)]);
      setSelected(new Set(merged.map(rowKey)));
      if (failed.length > 0) flash('warn', t('failedLines', { list: failed.join('; ') }));
      else if (merged.length === 0) flash('warn', t('emptyResult', { value: lines.join(', ') }));
      else flash('info', '');
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const toggleRow = (row) => {
    const key = rowKey(row);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedRows = React.useMemo(() => rows.filter((row) => selected.has(rowKey(row))), [rows, selected]);

  const download = async () => {
    if (selectedRows.length === 0) {
      flash('warn', t('noSelection'));
      return;
    }
    setBusy(true);
    setBusyLabel(t('downloading'));
    try {
      const payload = await api('/fetch', { rows: selectedRows, format });
      const ok = saveBlob(new Blob([payload.text ?? ''], { type: `${payload.mime ?? 'text/plain'};charset=utf-8` }), payload.filename ?? 'patent-sequences.fasta');
      if (ok) flash('ok', `${t('downloadStarted')} · ${payload.filename}`);
      else flash('error', t('downloadFailed'));
      const extra = [...(payload.warnings ?? [])];
      if (payload.missing?.length) extra.push(`${t('missingRecords')}: ${payload.missing.join(', ')}`);
      if (extra.length > 0) setWarnings((current) => [...new Set([...current, ...extra])]);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const copySelected = async () => {
    if (selectedRows.length === 0) {
      flash('warn', t('noSelection'));
      return;
    }
    setBusy(true);
    setBusyLabel(t('downloading'));
    try {
      const payload = await api('/fetch', { rows: selectedRows, format });
      const ok = await copyText(payload.text ?? '');
      flash(ok ? 'ok' : 'error', ok ? t('copied') : t('copyFailed'));
      if (payload.warnings?.length) setWarnings((current) => [...new Set([...current, ...payload.warnings])]);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const copyPreview = async () => {
    if (!preview.full) {
      flash('warn', t('previewEmpty'));
      return;
    }
    const ok = await copyText(preview.full);
    flash(ok ? 'ok' : 'error', ok ? t('copied') : t('copyFailed'));
  };

  const loadPreview = async (row) => {
    const key = rowKey(row);
    if (preview.key === key && preview.text) return;
    const seq = previewSeq.current + 1;
    previewSeq.current = seq;
    setPreview({ key, text: '', full: '', loading: true });
    try {
      const payload = await api('/fetch', { rows: [row], format: 'fasta' });
      if (previewSeq.current !== seq) return;
      const lines = String(payload.text ?? '').split('\n');
      const body = lines.slice(0, 40).join('\n');
      setPreview({
        key,
        text: lines.length > 40 ? `${body}\n… ${t('previewTruncated')}` : body,
        full: String(payload.text ?? ''),
        loading: false,
      });
    } catch (error) {
      if (previewSeq.current !== seq) return;
      setPreview({ key, text: String(error?.message ?? error), full: '', loading: false });
    }
  };

  const loadExample = () => {
    setPatentText('US10517942\nWO2010138675');
    setDatabase('auto');
    flash('info', '');
  };

  const clearAll = () => {
    if (armed !== 'clear') {
      setArmed('clear');
      setTimeout(() => setArmed((current) => (current === 'clear' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setPatentText('');
    setRows([]);
    setSelected(new Set());
    setFamilyText('');
    setWarnings([]);
    setPreview({ key: null, text: '', full: '', loading: false });
    flash('info', '');
  };

  const groups = React.useMemo(() => {
    const all = [];
    const office = [];
    const nr = [];
    const family = [];
    for (const item of CORE.DATABASES) {
      if (item.id === 'auto') all.push(item);
      else if (item.source === 'family') family.push(item);
      else if (item.id.startsWith('nrnl') || item.id.startsWith('nrpl')) nr.push(item);
      else office.push(item);
    }
    return [
      { id: 'all', label: t('groupAll'), items: all },
      { id: 'office', label: t('groupOffice'), items: office },
      { id: 'nr', label: t('groupNr'), items: nr },
      { id: 'family', label: t('groupFamily'), items: family },
    ];
  }, [database, currentLanguage()]);

  const visibleRows = rows.slice(0, TABLE_CAP);
  const selectedCount = selectedRows.length;

  const renderOption = (item) => React.createElement('option', { key: item.id, value: item.id }, localized(item));

  const renderRow = (row) => {
    const key = rowKey(row);
    const checked = selected.has(key);
    return React.createElement('tr', {
      key,
      className: `${checked ? 'is-checked' : ''}${preview.key === key ? ' is-active' : ''}`,
      tabIndex: 0,
      onClick: () => loadPreview(row),
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          loadPreview(row);
        }
      },
    },
    React.createElement('td', { className: 'pseq-cell-check' },
      React.createElement('input', {
        type: 'checkbox',
        checked,
        'aria-label': row.accession,
        onChange: () => toggleRow(row),
        onClick: (event) => event.stopPropagation(),
      })),
    React.createElement('td', { className: 'pseq-mono' }, row.accession),
    React.createElement('td', { className: 'pseq-mono pseq-patent' }, row.patents?.[0] ?? '—'),
    React.createElement('td', { className: 'pseq-num pseq-seqid' }, row.seqId ?? '—'),
    React.createElement('td', null,
      React.createElement('span', { className: `pseq-chip${row.molecule === 'dna' ? ' is-dna' : ''}` },
        row.molecule === 'dna' ? t('typeDna') : t('typeProtein'))),
    React.createElement('td', { className: 'pseq-num' }, row.length ?? '—'),
    React.createElement('td', { className: 'pseq-desc', title: row.description }, row.description || '—'));
  };

  const renderTable = () => {
    if (visibleRows.length === 0) {
      return React.createElement('div', { className: 'pseq-empty' },
        React.createElement('strong', null, t('resultsEmpty')),
        React.createElement('p', null, t('resultsEmptyBody')));
    }
    const proteins = visibleRows.filter((row) => row.molecule !== 'dna').length;
    const dna = visibleRows.length - proteins;
    return React.createElement('div', { className: 'pseq-table-wrap' },
      React.createElement('table', { className: 'pseq-table' },
        React.createElement('thead', null,
          React.createElement('tr', null,
            React.createElement('th', { className: 'pseq-cell-check' }),
            React.createElement('th', null, t('columnAccession')),
            React.createElement('th', null, t('columnPatent')),
            React.createElement('th', { className: 'pseq-num' }, t('columnSeqId')),
            React.createElement('th', null, t('columnType')),
            React.createElement('th', { className: 'pseq-num' }, t('columnLength')),
            React.createElement('th', null, t('columnDescription')))),
        React.createElement('tbody', null, visibleRows.map(renderRow))),
      React.createElement('p', { className: 'pseq-table-foot' },
        `${proteins} ${t('typeProtein')} · ${dna} ${t('typeDna')}`,
        rows.length > TABLE_CAP ? ` · ${t('truncated', { shown: TABLE_CAP, total: rows.length })}` : ''));
  };

  const renderFamily = () => React.createElement('div', { className: 'pseq-family' },
    React.createElement('h2', null, t('familyTitle')),
    familyText
      ? React.createElement('pre', { className: 'pseq-family-text' }, familyText)
      : React.createElement('p', { className: 'pseq-muted' }, t('familyEmpty')));

  return React.createElement('div', { className: 'pseq-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'pseq-head' },
      React.createElement('div', { className: 'pseq-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'pseq-head-actions' },
        React.createElement('button', { type: 'button', className: 'pseq-btn', onClick: loadExample }, t('example')),
        React.createElement('button', {
          type: 'button',
          className: `pseq-btn${armed === 'clear' ? ' is-armed' : ''}`,
          onClick: clearAll,
        }, armed === 'clear' ? t('clearConfirm') : t('clear')))),

    React.createElement('div', { className: 'pseq-body' },
      React.createElement('aside', { className: 'pseq-side' },
        React.createElement('label', { className: 'pseq-field' },
          React.createElement('span', null, t('patentLabel')),
          React.createElement('textarea', {
            className: 'pseq-input pseq-patents',
            rows: 5,
            spellCheck: false,
            value: patentText,
            placeholder: t('patentPlaceholder'),
            onChange: (event) => setPatentText(event.target.value),
          }),
          React.createElement('small', null, t('patentHint'))),

        React.createElement('label', { className: 'pseq-field' },
          React.createElement('span', null, t('databaseLabel')),
          React.createElement('select', {
            className: 'pseq-input',
            value: database,
            onChange: (event) => setDatabase(event.target.value),
          }, groups.map((group) => (group.items.length === 0 ? null : React.createElement('optgroup', { key: group.id, label: group.label },
            group.items.map(renderOption)))))),

        entry ? React.createElement('p', { className: 'pseq-note' }, localized(entry, 'note')) : null,

        React.createElement('div', { className: 'pseq-row' },
          React.createElement('label', { className: 'pseq-field pseq-grow' },
            React.createElement('span', null, t('limitLabel')),
            React.createElement('input', {
              className: 'pseq-input',
              type: 'number',
              min: 1,
              max: 2000,
              value: limit,
              disabled: isFamily,
              onChange: (event) => setLimit(Math.max(1, Math.min(2000, Number(event.target.value) || 50))),
            })),
          React.createElement('label', { className: 'pseq-field pseq-grow' },
            React.createElement('span', null, t('formatLabel')),
            React.createElement('select', {
              className: 'pseq-input',
              value: format,
              disabled: isFamily,
              onChange: (event) => setFormat(event.target.value),
            }, CORE.FORMATS.map((item) => React.createElement('option', { key: item.id, value: item.id }, localized(item)))))),

        React.createElement('button', {
          type: 'button',
          className: 'pseq-btn pseq-primary',
          disabled: busy,
          onClick: runSearch,
        }, busy ? busyLabel : (isFamily ? t('searchFamily') : t('search'))),

        React.createElement('p', { className: 'pseq-source' }, t('sourceNote')),

        React.createElement('div', { className: 'pseq-preview' },
          React.createElement('div', { className: 'pseq-preview-head' },
            React.createElement('h3', null, t('previewTitle')),
            React.createElement('button', {
              type: 'button',
              className: 'pseq-btn pseq-small',
              disabled: !preview.full,
              onClick: copyPreview,
            }, t('copyRecord'))),
          React.createElement('pre', { className: 'pseq-preview-text' },
            preview.loading ? t('previewLoading') : (preview.text || t('previewEmpty'))),
          React.createElement('span', { className: 'pseq-muted' }, preview.key ? '' : t('previewHint')))),

      React.createElement('section', { className: 'pseq-main' },
        React.createElement('div', { className: 'pseq-results-head' },
          React.createElement('h2', null, t('resultsTitle'), rows.length > 0 ? ` · ${rows.length} ${t('hitsUnit')}` : ''),
          rows.length > 0 && !isFamily ? React.createElement('div', { className: 'pseq-tools' },
            React.createElement('button', {
              type: 'button', className: 'pseq-btn pseq-small',
              onClick: () => setSelected(new Set(rows.map(rowKey))),
            }, t('selectAll')),
            React.createElement('button', {
              type: 'button', className: 'pseq-btn pseq-small',
              onClick: () => setSelected(new Set()),
            }, t('selectNone')),
            React.createElement('button', {
              type: 'button', className: 'pseq-btn pseq-small pseq-primary', disabled: busy || selectedCount === 0,
              onClick: download,
            }, `${t('download')} · ${selectedCount}`),
            React.createElement('button', {
              type: 'button', className: 'pseq-btn pseq-small', disabled: busy || selectedCount === 0,
              onClick: copySelected,
            }, t('copy'))) : null),

        isFamily ? null : React.createElement('div', { className: 'pseq-filterbar' },
          React.createElement('label', { className: 'pseq-filter-label' },
            React.createElement('span', null, t('seqFilter')),
            React.createElement('input', {
              className: 'pseq-input pseq-seqinput',
              value: seqIds,
              placeholder: '7-10,18,22',
              spellCheck: false,
              onChange: (event) => setSeqIds(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  runSearch();
                }
              },
            })),
          React.createElement('button', {
            type: 'button', className: 'pseq-btn pseq-small', disabled: busy, onClick: runSearch,
          }, t('seqFilterApply')),
          React.createElement('span', { className: 'pseq-muted' }, t('seqFilterHint'))),

        React.createElement('div', { className: 'pseq-status', role: 'status', 'aria-live': 'polite' },
          status.text ? React.createElement('span', { className: `pseq-status-text is-${status.tone}` }, status.text) : null,
          warnings.length > 0 ? React.createElement('ul', { className: 'pseq-warnings' },
            warnings.slice(0, 6).map((warning, index) => React.createElement('li', { key: `${index}:${warning}` },
              `${t('warningPrefix')}: ${warning}`))) : null),

        isFamily ? renderFamily() : renderTable())));
}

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
    order: 25,
    label: () => translate('panel'),
  }, SidebarIcon));
}

const CSS = `
.pseq-root { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.pseq-head { display: flex; align-items: flex-start; gap: 16px; padding: 16px 20px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.pseq-titles { min-width: 0; flex: 1 1 auto; }
.pseq-titles h1 { margin: 0 0 4px; font-size: 17px; font-weight: 650; }
.pseq-titles p { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.pseq-head-actions { display: flex; gap: 8px; flex: none; }
.pseq-body { display: flex; min-height: 0; flex: 1 1 auto; }
.pseq-side { display: flex; flex-direction: column; gap: 12px; width: 336px; flex: none; padding: 14px; overflow: auto; border-right: 1px solid var(--dsw-alias-border-l1); }
.pseq-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; flex: 1 1 auto; padding: 14px 16px; gap: 10px; }
.pseq-field { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pseq-field > span { font-weight: 600; color: var(--dsw-alias-label-primary); }
.pseq-field small { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.pseq-input {
  width: 100%; box-sizing: border-box; padding: 7px 9px; border-radius: 7px; font-size: 12.5px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1); outline: none;
}
.pseq-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; border-color: var(--dsw-alias-border-l2); }
.pseq-input:disabled { opacity: 0.55; }
.pseq-patents { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; resize: vertical; min-height: 92px; }
.pseq-row { display: flex; gap: 10px; }
.pseq-grow { flex: 1 1 0; min-width: 0; }
.pseq-note { margin: 0; font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.pseq-source { margin: 4px 0 0; font-size: 10.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.pseq-btn {
  appearance: none; cursor: pointer; font: inherit; font-size: 12px; padding: 6px 12px; border-radius: 7px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
}
.pseq-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.pseq-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.pseq-btn:disabled { opacity: 0.5; cursor: default; }
.pseq-btn.is-armed { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.pseq-primary {
  color: var(--dsw-alias-brand-primary); font-weight: 600;
  border-color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
}
.pseq-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-bg-layer-1)); }
.pseq-small { padding: 4px 9px; font-size: 11.5px; }
.pseq-filterbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
.pseq-filter-label { display: flex; align-items: center; gap: 7px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pseq-seqinput { width: 150px; padding: 4px 8px; font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.pseq-filterbar .pseq-muted { flex: 1 1 auto; min-width: 120px; }
.pseq-results-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-height: 28px; }
.pseq-results-head h2 { margin: 0; font-size: 13.5px; font-weight: 650; flex: 1 1 auto; min-width: 0; }
.pseq-tools { display: flex; gap: 6px; flex-wrap: wrap; }
.pseq-status { display: flex; flex-direction: column; gap: 3px; min-height: 16px; }
.pseq-status-text { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pseq-status-text.is-ok { color: var(--dsw-alias-state-success-primary, #2f9e5f); }
.pseq-status-text.is-warn { color: var(--dsw-alias-state-warn-primary, #b7791f); }
.pseq-status-text.is-error { color: var(--dsw-alias-state-error-primary, #d64545); }
.pseq-warnings { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; }
.pseq-warnings li { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-state-warn-primary); }
.pseq-table-wrap { min-height: 0; flex: 1 1 auto; display: flex; flex-direction: column; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; overflow: auto; background: var(--dsw-alias-bg-layer-1); }
.pseq-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.pseq-table thead th {
  position: sticky; top: 0; z-index: 1; text-align: left; padding: 7px 9px; font-size: 11px; font-weight: 600;
  color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
  border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap;
}
.pseq-table td { padding: 6px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top; }
.pseq-table tbody tr { cursor: pointer; }
.pseq-table tbody tr:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.pseq-table tbody tr:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.pseq-table tbody tr.is-active { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.pseq-table tbody tr.is-checked { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, transparent); }
.pseq-cell-check { width: 28px; text-align: center; }
.pseq-cell-check input { cursor: pointer; }
.pseq-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; white-space: nowrap; }
.pseq-patent { color: var(--dsw-alias-label-secondary); }
.pseq-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pseq-seqid { color: var(--dsw-alias-label-primary); }
.pseq-desc { color: var(--dsw-alias-label-secondary); max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pseq-chip { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 10.5px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
.pseq-chip.is-dna { color: var(--dsw-alias-label-primary); }
.pseq-table-foot { margin: 0; padding: 7px 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); border-top: 1px solid var(--dsw-alias-border-l1); }
.pseq-empty { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px; text-align: center; border: 1px dashed var(--dsw-alias-border-l1); border-radius: 9px; }
.pseq-empty strong { font-size: 13.5px; }
.pseq-empty p { margin: 0; max-width: 440px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.pseq-preview { flex: none; display: flex; flex-direction: column; gap: 6px; min-height: 132px; max-height: 30vh; margin-top: 2px; }
.pseq-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.pseq-preview-head h3 { margin: 0; font-size: 12.5px; font-weight: 650; }
.pseq-preview-text { margin: 0; flex: 1 1 auto; overflow: auto; min-height: 0; padding: 9px 11px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.55; white-space: pre-wrap; word-break: break-all; }
.pseq-muted { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pseq-family { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
.pseq-family h2 { margin: 0; font-size: 13px; }
.pseq-family-text { margin: 0; flex: 1 1 auto; overflow: auto; padding: 10px 12px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.6; white-space: pre; }
.pseq-crash { margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary); font-size: 12.5px; }
.pseq-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.pseq-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
@media (max-width: 900px) {
  .pseq-body { flex-direction: column; }
  .pseq-side { width: auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); max-height: 46vh; }
}
`;
