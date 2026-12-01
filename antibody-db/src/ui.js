/**
 * Antibody database — browser half.
 *
 * A sidebar panel and a main-column workbench. Parsing, deduplication and
 * storage all run on the Host so the panel and the agent tool share one set of
 * rules; this half renders the database, runs the check/import flow and edits
 * metadata through the plugin's own HTTP routes.
 */

const PANEL_ID = 'antibody-db';
const API = '/antibody-db/api';
const DRAFT_KEY = 'dsh.antibody-db.v1';
const PAGE_SIZE = 200;

const DICT = {
  en: {
    panel: 'Antibody database',
    title: 'Antibody sequence database',
    subtitle: 'Deduplicate antibody sequences and keep them in one local database.',
    input: 'Sequence input',
    inputHint: 'FASTA (>name.H / _L / _M / _N; same-name chains are merged into one antibody), a TSV/CSV table with H/L/M/N (or VH/VL) columns, or one plain sequence per line.',
    inputPlaceholder: '>GPC3-1A7.H\nQVQLVQSG...\n>GPC3-1A7.L\nDIQMTQSP...',
    draftNote: 'The draft is kept in this browser’s local storage and cleared after a successful store.',
    source: 'Project',
    sourcePlaceholder: 'optional project, e.g. round-2 designs',
    format: 'Format',
    formatAuto: 'Auto detect',
    formatFasta: 'FASTA',
    formatTable: 'TSV / CSV table',
    formatRaw: 'Plain sequences',
    strict: 'Strict mode',
    strictHint: 'Write nothing when any record is invalid or exactly duplicates a stored one.',
    check: 'Check duplicates',
    import: 'Check and store',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    refresh: 'Refresh',
    loading: 'Loading the database…',
    hostUnavailable: 'The database route is unavailable. Restart DeepSeek Harness and reopen the panel.',
    requestFailed: 'The request failed.',
    emptyTitle: 'The database is empty',
    emptyBody: 'Paste FASTA, a table or plain sequences on the left, check them, then store them.',
    records: 'Records',
    preview: 'Pending import',
    search: 'Search id, name or comment',
    allProjects: 'All projects',
    allLayouts: 'All layouts',
    store: 'Store by rules',
    cancel: 'Cancel',
    rules: 'Ingestion rules',
    ruleNormalize: 'Sequences are upper-cased; whitespace, digits and separators are dropped.',
    ruleDuplicate: 'Exact matching on sequences only: a record is a duplicate when its chain sequences match exactly ({policy}). Chain labels are annotations and never participate, and neither does the input order. One different residue makes it a new record.',
    ruleLimits: 'A record needs at least {min} aa (or {minNt} nt) per chain; internal stops and unknown characters reject it.',
    ruleStrict: 'Strict mode blocks the whole batch when a record is invalid or exactly duplicates a stored one; duplicates inside the paste do not block.',
    policyMerge: 'merged (new tags and notes, sighting +1)',
    policySkip: 'skipped and reported',
    deletionsTitle: 'Recent deletions',
    timeMachine: 'Time machine',
    snapshotsTitle: 'Snapshots',
    snapshotsNote: 'One snapshot is written before every save; the newest {keep} are kept. Rolling back keeps the current version as a new snapshot.',
    snapshotEmpty: 'No snapshot yet — one is written before the next save.',
    snapshotRestore: 'Roll back',
    snapshotConfirm: 'Confirm rollback',
    snapshotRestored: 'Rolled back to {name}: {records} records, {batches} import batches.',
    snapshotMeta: '{records} records · {size} KB · {time}',
    recentRestores: 'Recent rollbacks',
    countTotal: 'records',
    countChains: 'chains',
    countBatches: 'batches',
    countProjects: 'projects',
    dbFile: 'Database file',
    statusNew: 'New',
    statusDuplicate: 'Duplicate',
    statusBatchDuplicate: 'Duplicate in paste',
    statusInvalid: 'Invalid',
    colId: 'ID',
    colName: 'Name',
    colLayout: 'Chains',
    colLength: 'Total length',
    colSource: 'Project',
    colTags: 'Comments',
    colAdded: 'Added',
    colStatus: 'Status',
    colDetail: 'Detail',
    total: '{total} records, {shown} shown',
    filtered: '{total} of {all} records',
    showMore: 'Show more',
    noMatch: 'No record matches the filter.',
    checked: 'Check finished: {total} in input, {fresh} new, {dup} exact duplicates, {invalid} invalid.',
    stored: 'Stored: {inserted} new, {merged} merged, {skipped} skipped, {invalid} invalid. The database now holds {total} records.',
    storedNew: 'New ids: {ids}',
    blocked: 'Strict mode wrote nothing: {invalid} invalid and {dup} exact duplicate record(s). Fix them, or turn strict mode off.',
    nothingToStore: 'This input contains no recognized antibody sequence.',
    detailTitle: 'Record detail',
    chains: 'Chains',
    notes: 'Notes',
    notesPlaceholder: 'Free text kept with this record',
    save: 'Save',
    saved: 'Saved',
    delete: 'Delete',
    deleteConfirm: 'Confirm delete',
    deleted: 'Deleted {count} record(s).',
    close: 'Close',
    copy: 'Copy sequence',
    copied: 'Copied',
    copyFailed: 'Clipboard unavailable — select the sequence and copy it manually.',
    discardConfirm: 'Discard changes?',
    crashTitle: 'The antibody database panel failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    reload: 'Reload',
    download: 'Download',
    downloaded: 'Downloaded {count} record(s).',
    importHint: 'Checking never writes. Storing applies the rules shown below; the preview is cleared as soon as the input changes.',
  },
  zh: {
    panel: '抗体查重库',
    title: '抗体序列查重库',
    subtitle: '对抗体序列查重，并把结果存进一个本地数据库。',
    input: '序列输入',
    inputHint: '支持 FASTA（>名称.H / _L / _M / _N，同名多条链自动合成一条抗体）、带 H/L/M/N（或 VH/VL）列的 TSV/CSV 表格，或每行一条纯序列。',
    inputPlaceholder: '>GPC3-1A7.H\nQVQLVQSG...\n>GPC3-1A7.L\nDIQMTQSP...',
    draftNote: '草稿保存在浏览器本地存储，刷新后仍在；入库成功后自动清空。',
    source: '项目',
    sourcePlaceholder: '可选项目，例如 round-2 designs',
    format: '格式',
    formatAuto: '自动识别',
    formatFasta: 'FASTA',
    formatTable: 'TSV / CSV 表格',
    formatRaw: '纯序列',
    strict: '严格模式',
    strictHint: '只要出现无效序列或与库中完全重复的序列，整批都不入库。',
    check: '查重',
    import: '查重并入库',
    clear: '清空',
    clearConfirm: '再点一次清空',
    refresh: '刷新',
    loading: '正在读取数据库…',
    hostUnavailable: '数据库接口不可用。请重启 DeepSeek Harness 后重新打开面板。',
    requestFailed: '请求失败。',
    emptyTitle: '数据库还是空的',
    emptyBody: '把 FASTA、表格或纯序列粘贴到左侧，先查重，再入库。',
    records: '库内记录',
    preview: '待入库预览',
    search: '搜索编号、名称或注释',
    allProjects: '全部项目',
    allLayouts: '全部布局',
    store: '按规则入库',
    cancel: '取消',
    rules: '入库规则',
    ruleNormalize: '序列统一转大写，空格、数字和分隔符会被去掉。',
    ruleDuplicate: '只看序列的完全匹配：各链序列完全一致才算重复（按「{policy}」处理）；链标签是人工注释，不参与判定，输入顺序也不影响。只要有一个氨基酸不同就是新记录。',
    ruleLimits: '每条链至少 {min} 个氨基酸（核苷酸 {minNt}）；中间出现终止符或非法字符则整条无效。',
    ruleStrict: '严格模式下，只要出现无效序列或与库中完全重复的序列就整批拒绝入库（批内重复不拦截）。',
    policyMerge: '合并元数据',
    policySkip: '跳过并报告',
    deletionsTitle: '最近删除',
    timeMachine: '时光机',
    snapshotsTitle: '快照',
    snapshotsNote: '每次写入前自动生成一份快照，保留最近 {keep} 份。回滚前会把当前版本另存为一份新快照，因此回滚本身也可再回滚。',
    snapshotEmpty: '暂无快照——下一次写入前会自动生成。',
    snapshotRestore: '回滚',
    snapshotConfirm: '确认回滚',
    snapshotRestored: '已回滚到 {name}：{records} 条记录、{batches} 次导入批次。',
    snapshotMeta: '{records} 条记录 · {size} KB · {time}',
    recentRestores: '最近回滚',
    countTotal: '条记录',
    countChains: '条链',
    countBatches: '次导入',
    countProjects: '个项目',
    dbFile: '数据库文件',
    statusNew: '新增',
    statusDuplicate: '完全重复',
    statusBatchDuplicate: '批内重复',
    statusInvalid: '无效',
    colId: '编号',
    colName: '名称',
    colLayout: '链',
    colLength: '总长度',
    colSource: '项目',
    colTags: '注释',
    colAdded: '加入时间',
    colStatus: '状态',
    colDetail: '详情',
    total: '共 {total} 条，显示 {shown} 条',
    filtered: '{total} / {all} 条记录',
    showMore: '显示更多',
    noMatch: '没有符合筛选条件的记录。',
    checked: '查重完成：输入 {total} 条，新增 {fresh}、完全重复 {dup}、无效 {invalid}。',
    stored: '入库完成：新增 {inserted}、合并 {merged}、跳过 {skipped}、无效 {invalid}。库内现有 {total} 条。',
    storedNew: '新编号：{ids}',
    blocked: '严格模式未写入：{invalid} 条无效、{dup} 条与库中完全重复。请修正后重试，或关闭严格模式。',
    nothingToStore: '这批输入里没有识别到抗体序列。',
    detailTitle: '记录详情',
    chains: '序列',
    notes: '备注',
    notesPlaceholder: '随记录保存的自由文本',
    save: '保存',
    saved: '已保存',
    delete: '删除',
    deleteConfirm: '确认删除',
    deleted: '已删除 {count} 条记录。',
    close: '关闭',
    copy: '复制序列',
    copied: '已复制',
    copyFailed: '剪贴板不可用，请手动选中序列复制。',
    discardConfirm: '放弃修改？',
    crashTitle: '抗体查重库面板渲染失败',
    crashBody: '请把下面的信息发给助手，或刷新页面重试。',
    reload: '刷新页面',
    download: '下载',
    downloaded: '已下载 {count} 条记录。',
    importHint: '「查重」只预览、不写入；「入库」按下面的规则写库，修改输入后预览会自动清空。',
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
    const language = (typeof navigator === 'object' && navigator?.language) || '';
    return language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

let translate = (key) => DICT[currentLanguage()][key] ?? DICT.en[key] ?? key;

/** Fill `{name}` placeholders. */
function fill(text, values = {}) {
  return String(text).replace(/\{(\w+)\}/g, (match, key) => (values[key] === undefined ? match : String(values[key])));
}

/** ISO timestamp as the browser's local date. */
function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? '').slice(0, 10);
  return date.toLocaleDateString();
}

/** ISO timestamp as local date and time. */
function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  return date.toLocaleString();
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

/** Report a panel failure to the Host log route. */
function reportDiagnostic(payload) {
  try {
    fetch(`${API}/log`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ at: Date.now(), ...payload }),
    }).catch(() => {});
  } catch {
    // Diagnostics must never break the panel.
  }
}

/** JSON call against the plugin's Host routes. */
async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: options.body ? { 'content-type': 'application/json' } : undefined,
  });
  if (!response.ok) {
    let detail = `${response.status}`;
    try {
      const payload = await response.json();
      if (payload?.error) detail = payload.error;
    } catch {
      detail = `${response.status} ${response.statusText}`;
    }
    throw new Error(detail);
  }
  return response.json();
}

/* ------------------------------------------------------------------ *
 * Icons
 * ------------------------------------------------------------------ */

function SidebarIcon({ size = 20 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    'aria-hidden': true, focusable: false, style: { display: 'block' },
  },
  React.createElement('ellipse', { cx: 12, cy: 6, rx: 8, ry: 3, stroke: 'currentColor', strokeWidth: 1.6 }),
  React.createElement('path', { d: 'M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
  React.createElement('path', { d: 'M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', opacity: 0.7 }));
}

function CopyIcon({ size = 13 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
    'aria-hidden': true, focusable: false, style: { display: 'block' },
  },
  React.createElement('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.3 }),
  React.createElement('path', { d: 'M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5', stroke: 'currentColor', strokeWidth: 1.3 }));
}

/* ------------------------------------------------------------------ *
 * Small controls
 * ------------------------------------------------------------------ */

function Button({ children, onClick, primary = false, danger = false, disabled = false, title, busy = false }) {
  return React.createElement('button', {
    type: 'button',
    className: `adb-btn${primary ? ' is-primary' : ''}${danger ? ' is-danger' : ''}`,
    onClick,
    disabled: disabled || busy,
    'aria-busy': busy || undefined,
    title,
  }, children);
}

function Switch({ checked, onChange, label, hint }) {
  return React.createElement('div', { className: 'adb-switch-row' },
    React.createElement('button', {
      type: 'button',
      role: 'switch',
      'aria-checked': checked,
      className: 'adb-switch',
      onClick: () => onChange(!checked),
      title: hint,
    },
    React.createElement('span', { className: 'adb-switch-track', 'aria-hidden': true },
      React.createElement('span', { className: 'adb-switch-thumb' })),
    React.createElement('span', { className: 'adb-switch-label' }, label)));
}

function StatusBadge({ status, text }) {
  const label = text ?? translate(`status${status[0].toUpperCase()}${status.slice(1)}`);
  return React.createElement('span', { className: `adb-badge is-${status}` }, label);
}

function Stat({ value, label, title }) {
  return React.createElement('div', { className: 'adb-stat', title },
    React.createElement('strong', null, value),
    React.createElement('span', null, label));
}

/* ------------------------------------------------------------------ *
 * Records table
 * ------------------------------------------------------------------ */

function tagList(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return '—';
  return tags.slice(0, 3).join(' · ') + (tags.length > 3 ? ` +${tags.length - 3}` : '');
}

function RecordsTable({ rows, total, onOpen, t, limit, onMore, highlight }) {
  if (rows.length === 0) {
    return React.createElement('div', { className: 'adb-empty' },
      React.createElement('p', null, t('noMatch')));
  }
  const shown = rows.slice(0, limit);
  return React.createElement(React.Fragment, null,
    React.createElement('div', { className: 'adb-table-wrap' },
      React.createElement('table', { className: 'adb-table' },
        React.createElement('thead', null,
          React.createElement('tr', null,
            ['colId', 'colName', 'colLayout', 'colLength', 'colTags', 'colSource', 'colAdded'].map((key) => React.createElement('th', { key, scope: 'col' }, t(key))))),
        React.createElement('tbody', null, shown.map((record) => {
          const fresh = highlight instanceof Set && highlight.has(record.id);
          return React.createElement('tr', {
            key: record.id,
            className: `adb-row${fresh ? ' is-new' : ''}`,
            tabIndex: 0,
            onClick: () => onOpen(record.id),
            onKeyDown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onOpen(record.id);
              }
            },
          },
          React.createElement('td', { className: 'adb-id' }, record.id),
          React.createElement('td', { className: 'adb-name', title: record.name }, record.name),
          React.createElement('td', null, React.createElement('span', { className: 'adb-chip' }, record.layout)),
          React.createElement('td', { className: 'adb-num' }, `${record.totalLength} ${record.seqType === 'nt' ? 'nt' : 'aa'}`),
          React.createElement('td', { className: 'adb-tags', title: (record.tags ?? []).join(', ') }, tagList(record.tags)),
          React.createElement('td', { className: 'adb-source', title: record.batch }, record.source || '—'),
          React.createElement('td', { className: 'adb-date' }, formatDate(record.createdAt)));
        })))),
    React.createElement('div', { className: 'adb-table-foot' },
      React.createElement('span', null, fill(t('total'), { total, shown: shown.length })),
      rows.length > shown.length
        ? React.createElement(Button, { onClick: onMore }, t('showMore'))
        : null));
}

/* ------------------------------------------------------------------ *
 * Preview table
 * ------------------------------------------------------------------ */

function PreviewTable({ plan, t }) {
  const lang = currentLanguage();
  return React.createElement('div', { className: 'adb-table-wrap' },
    React.createElement('table', { className: 'adb-table is-preview' },
      React.createElement('thead', null,
        React.createElement('tr', null,
          ['colStatus', 'colName', 'colLayout', 'colLength', 'colDetail'].map((key) => React.createElement('th', { key, scope: 'col' }, t(key))))),
      React.createElement('tbody', null, plan.items.map((item) => {
        const details = [];
        const target = item.inBatch
          ? `#${item.batchIndex ?? '?'}${item.batchName ? `（${item.batchName}）` : ''}`
          : (item.existingId ? `↔ ${item.existingId}${item.existingName ? `（${item.existingName}）` : ''}` : '');
        if (item.status === 'duplicate') details.push(target);
        for (const problem of item.problems ?? []) details.push(CORE.problemText(problem, lang));
        const warnings = (item.warnings ?? []).slice(0, 2).map((warning) => `⚠ ${CORE.problemText(warning, lang)}`);
        const batchDuplicate = item.status === 'duplicate' && item.inBatch;
        return React.createElement('tr', { key: item.index, className: `adb-preview-row is-${item.status}` },
          React.createElement('td', null, batchDuplicate
            ? React.createElement(StatusBadge, { status: 'batch', text: t('statusBatchDuplicate') })
            : React.createElement(StatusBadge, { status: item.status })),
          React.createElement('td', { className: 'adb-name', title: item.name }, item.name),
          React.createElement('td', null, item.layout ?? '—'),
          React.createElement('td', { className: 'adb-num' }, item.totalLength ? `${item.totalLength} ${item.seqType === 'nt' ? 'nt' : 'aa'}` : '—'),
          React.createElement('td', { className: 'adb-detail-cell' },
            React.createElement('span', null, details.filter(Boolean).join(' ')),
            warnings.length > 0 ? React.createElement('span', { className: 'adb-warn-text' }, ` ${warnings.join(' ')}`) : null));
      }))),
    plan.truncated
      ? React.createElement('div', { className: 'adb-table-foot' },
          React.createElement('span', null, `+${Math.max(0, (plan.counts?.total ?? 0) - plan.items.length)}`))
      : null);
}

/* ------------------------------------------------------------------ *
 * Detail dialog
 * ------------------------------------------------------------------ */

function RecordDialog({ record, onClose, onSaved, onDeleted, t }) {
  const original = { name: record.name, notes: record.notes ?? '', tags: (record.tags ?? []).join(', ') };
  const [draft, setDraft] = React.useState(original);
  const [saved, setSaved] = React.useState(original);
  const [busy, setBusy] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [error, setError] = React.useState('');
  const dirty = draft.name !== saved.name || draft.notes !== saved.notes || draft.tags !== saved.tags;

  const requestClose = () => {
    if (dirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  React.useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/update', {
        method: 'POST',
        body: JSON.stringify({
          id: record.id,
          patch: {
            name: draft.name,
            notes: draft.notes,
            tags: draft.tags.split(/[,，;；]/).map((tag) => tag.trim()).filter(Boolean),
          },
        }),
      });
      setSaved(draft);
      setConfirmDiscard(false);
      setNotice(t('saved'));
      onSaved();
    } catch (failure) {
      setError(String(failure.message ?? failure));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api('/remove', { method: 'POST', body: JSON.stringify({ ids: [record.id] }) });
      onDeleted(result.removed?.length ?? 0);
    } catch (failure) {
      setError(String(failure.message ?? failure));
      setBusy(false);
    }
  };

  const copy = async (sequence) => {
    try {
      await navigator.clipboard.writeText(sequence);
      setNotice(t('copied'));
    } catch {
      setNotice(t('copyFailed'));
    }
  };

  return React.createElement('div', { className: 'adb-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('detailTitle') },
    React.createElement('div', { className: 'adb-modal-card' },
      React.createElement('header', { className: 'adb-modal-head' },
        React.createElement('strong', null, `${record.id} · ${record.name}`),
        React.createElement('span', { className: 'adb-chip' }, record.layout),
        React.createElement('span', { className: 'adb-modal-meta' }, `${record.totalLength} ${record.seqType === 'nt' ? 'nt' : 'aa'} · ${record.seen}× · ${formatDate(record.createdAt)}`),
        React.createElement(Button, { onClick: requestClose, title: t('close') }, confirmDiscard ? t('discardConfirm') : t('close'))),

      React.createElement('div', { className: 'adb-modal-body' },
        record.chains.map((chain) => React.createElement('section', { key: chain.label, className: 'adb-chain' },
          React.createElement('div', { className: 'adb-chain-head' },
            React.createElement('strong', null, chain.label),
            React.createElement('span', null, `${chain.length} ${record.seqType === 'nt' ? 'nt' : 'aa'}`),
            React.createElement(Button, { onClick: () => copy(chain.seq), title: t('copy') }, React.createElement(CopyIcon), ' ', t('copy'))),
          React.createElement('pre', { className: 'adb-seq' }, chain.seq))),

        React.createElement('section', { className: 'adb-fields' },
          React.createElement('label', null,
            React.createElement('span', null, t('colName')),
            React.createElement('input', {
              className: 'adb-input',
              value: draft.name,
              autoFocus: true,
              onChange: (event) => setDraft({ ...draft, name: event.target.value }),
            })),
          React.createElement('label', null,
            React.createElement('span', null, t('colTags')),
            React.createElement('input', {
              className: 'adb-input',
              value: draft.tags,
              onChange: (event) => setDraft({ ...draft, tags: event.target.value }),
            })),
          React.createElement('label', { className: 'adb-field-wide' },
            React.createElement('span', null, t('notes')),
            React.createElement('textarea', {
              className: 'adb-input adb-textarea-sm',
              value: draft.notes,
              placeholder: t('notesPlaceholder'),
              onChange: (event) => setDraft({ ...draft, notes: event.target.value }),
            })))),

      React.createElement('footer', { className: 'adb-modal-foot' },
        React.createElement('span', { className: 'adb-modal-note' }, error || notice),
        React.createElement(Button, { danger: true, busy, onClick: remove }, confirmDelete ? t('deleteConfirm') : t('delete')),
        React.createElement(Button, { primary: true, busy, onClick: save }, t('save')))));
}

/* ------------------------------------------------------------------ *
 * Snapshots (time machine)
 * ------------------------------------------------------------------ */

function SnapshotsDialog({ data, loading, error, busy, onRestore, onClose, t }) {
  const [confirm, setConfirm] = React.useState('');
  const rows = data?.snapshots ?? [];
  const keep = data?.keep ?? 10;

  React.useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const body = [];
  if (error) body.push(React.createElement('div', { className: 'adb-banner is-error', role: 'alert', key: 'error' }, error));
  if (loading) body.push(React.createElement('div', { className: 'adb-loading', key: 'loading' }, '…'));
  if (!loading && rows.length === 0) {
    body.push(React.createElement('div', { className: 'adb-empty adb-snap-empty', key: 'empty' },
      React.createElement('p', null, t('snapshotEmpty'))));
  }
  if (!loading && rows.length > 0) {
    body.push(React.createElement('div', { className: 'adb-snap-list', key: 'list' },
      rows.map((row) => React.createElement('div', { className: 'adb-snap-row', key: row.name },
        React.createElement('div', { className: 'adb-snap-text' },
          React.createElement('strong', null, formatDateTime(row.updatedAt ?? row.at)),
          React.createElement('span', { className: 'adb-hint' },
            fill(t('snapshotMeta'), {
              records: row.records,
              size: Math.round(row.size / 1024),
              time: formatDateTime(row.at),
            }))),
        React.createElement(Button, {
          primary: confirm === row.name,
          busy: busy === row.name,
          onClick: () => {
            if (confirm === row.name) onRestore(row.name);
            else setConfirm(row.name);
          },
        }, confirm === row.name ? t('snapshotConfirm') : t('snapshotRestore'))))));
  }

  return React.createElement('div', { className: 'adb-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('snapshotsTitle') },
    React.createElement('div', { className: 'adb-modal-card adb-snap-card' },
      React.createElement('header', { className: 'adb-modal-head' },
        React.createElement('strong', null, t('snapshotsTitle')),
        React.createElement(Button, { onClick: onClose, title: t('close') }, t('close'))),
      React.createElement('p', { className: 'adb-hint adb-snap-note' }, fill(t('snapshotsNote'), { keep })),
      ...body));
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function readDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeDraft(value) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(value));
  } catch {
    // draft storage is a convenience, not a requirement
  }
}

function AntibodyDbPage() {
  const t = translate;
  useLocaleRevision();

  const initial = React.useMemo(() => readDraft(), []);
  const [draft, setDraft] = React.useState(() => (typeof initial?.content === 'string' ? initial.content : ''));
  const [source, setSource] = React.useState(() => (typeof initial?.source === 'string' ? initial.source : ''));
  const [format, setFormat] = React.useState(() => (typeof initial?.format === 'string' ? initial.format : ''));
  const [strict, setStrict] = React.useState(() => initial?.strict === true);
  const [db, setDb] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState('');
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState(null);
  const [plan, setPlan] = React.useState(null);
  const [query, setQuery] = React.useState('');
  const [projectFilter, setProjectFilter] = React.useState('');
  const [layoutFilter, setLayoutFilter] = React.useState('');
  const [detail, setDetail] = React.useState(null);
  const [exportFormat, setExportFormat] = React.useState('fasta');
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [rowLimit, setRowLimit] = React.useState(PAGE_SIZE);
  const [lastBatch, setLastBatch] = React.useState(null);
  const [snapshotsOpen, setSnapshotsOpen] = React.useState(false);
  const [snapshotData, setSnapshotData] = React.useState(null);
  const [snapshotLoading, setSnapshotLoading] = React.useState(false);
  const [snapshotBusy, setSnapshotBusy] = React.useState('');
  const [snapshotError, setSnapshotError] = React.useState('');
  const requestId = React.useRef(0);

  React.useEffect(() => {
    const timer = setTimeout(() => writeDraft({ content: draft, source, format, strict }), 500);
    return () => clearTimeout(timer);
  }, [draft, source, format, strict]);

  // A checked preview describes one exact paste; editing any input invalidates it.
  React.useEffect(() => {
    setPlan(null);
  }, [draft, source, format, strict]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const state = await api('/state');
      setDb(state);
      setError('');
    } catch (failure) {
      setError(String(failure.message ?? failure));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const rules = db?.rules ?? { minLength: 60, minNtLength: 180, onDuplicate: 'merge' };
  const records = db?.records ?? [];
  const displayRecords = React.useMemo(() => [...records].reverse(), [records]);
  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return displayRecords.filter((record) => {
      if (projectFilter && (record.source || 'manual') !== projectFilter) return false;
      if (layoutFilter && record.layout !== layoutFilter) return false;
      if (!needle) return true;
      if (record.id.toLowerCase().startsWith(needle)) return true;
      if (record.name.toLowerCase().includes(needle)) return true;
      if ((record.tags ?? []).some((tag) => tag.toLowerCase().includes(needle))) return true;
      return false;
    });
  }, [displayRecords, query, projectFilter, layoutFilter]);

  const projects = db?.stats?.projects ?? [];
  const layouts = React.useMemo(() => Object.keys(db?.stats?.layouts ?? {}).sort(), [db]);

  const check = async () => {
    if (!draft.trim()) return;
    const seq = requestId.current + 1;
    requestId.current = seq;
    setBusy('check');
    setError('');
    try {
      const result = await api('/check', { method: 'POST', body: JSON.stringify({ content: draft, format: format || undefined, source }) });
      if (seq !== requestId.current) return;
      setPlan(result);
      const counts = result.counts ?? {};
      setNotice({
        tone: counts.invalid > 0 ? 'warn' : 'ok',
        text: fill(t('checked'), { total: counts.total ?? 0, fresh: counts.new ?? 0, dup: counts.duplicate ?? 0, invalid: counts.invalid ?? 0 }),
      });
    } catch (failure) {
      if (seq === requestId.current) setError(String(failure.message ?? failure));
    } finally {
      if (seq === requestId.current) setBusy('');
    }
  };

  const store = async () => {
    if (!draft.trim()) return;
    requestId.current += 1;
    setBusy('import');
    setError('');
    try {
      const result = await api('/import', { method: 'POST', body: JSON.stringify({ content: draft, format: format || undefined, source, strict }) });
      const outcome = result.result ?? {};
      if (outcome.applied) {
        const ids = outcome.inserted ?? [];
        const text = fill(t('stored'), {
          inserted: ids.length,
          merged: outcome.merged?.length ?? 0,
          skipped: outcome.skipped ?? 0,
          invalid: outcome.counts?.invalid ?? 0,
          total: outcome.total ?? 0,
        }) + (ids.length > 0 ? ` ${fill(t('storedNew'), { ids: ids.slice(0, 6).join('、') + (ids.length > 6 ? '…' : '') })}` : '');
        setNotice({ tone: 'ok', text });
        setLastBatch(new Set(ids));
        setDraft('');
        setPlan(null);
        await load();
      } else if (outcome.blocked) {
        const counts = outcome.counts ?? {};
        const blocking = (outcome.plan?.items ?? []).filter((item) => item.status === 'duplicate' && !item.inBatch).length;
        setNotice({ tone: 'warn', text: fill(t('blocked'), { invalid: counts.invalid ?? 0, dup: blocking }) });
        setPlan(outcome.plan ?? null);
      } else {
        setNotice({ tone: 'warn', text: t('nothingToStore') });
      }
    } catch (failure) {
      setError(String(failure.message ?? failure));
    } finally {
      setBusy('');
    }
  };

  const openDetail = async (id) => {
    try {
      const result = await api(`/record?id=${encodeURIComponent(id)}`);
      const record = result.records?.[0];
      if (record) setDetail(record);
    } catch (failure) {
      setError(String(failure.message ?? failure));
    }
  };

  const download = async () => {
    try {
      const params = new URLSearchParams({ format: exportFormat });
      if (projectFilter) params.set('project', projectFilter);
      if (layoutFilter) params.set('layout', layoutFilter);
      if (query.trim()) params.set('query', query.trim());
      const response = await fetch(`${API}/export?${params.toString()}`);
      if (!response.ok) throw new Error(translate('requestFailed'));
      const disposition = response.headers.get('content-disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = match?.[1] ?? `antibody-db.${exportFormat}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice({ tone: 'ok', text: fill(t('downloaded'), { count: filtered.length }) });
    } catch (failure) {
      setError(String(failure.message ?? failure));
    }
  };

  const openSnapshots = async () => {
    setSnapshotsOpen(true);
    setSnapshotError('');
    setSnapshotLoading(true);
    try {
      setSnapshotData(await api('/snapshots'));
    } catch (failure) {
      setSnapshotError(String(failure.message ?? failure));
    } finally {
      setSnapshotLoading(false);
    }
  };

  const restoreSnapshot = async (name) => {
    setSnapshotBusy(name);
    setSnapshotError('');
    try {
      const result = await api('/restore', { method: 'POST', body: JSON.stringify({ name }) });
      setNotice({
        tone: 'ok',
        text: fill(t('snapshotRestored'), { name: result.from, records: result.records, batches: result.batches }),
      });
      setSnapshotsOpen(false);
      setLastBatch(null);
      await load();
      const data = await api('/snapshots').catch(() => null);
      if (data) setSnapshotData(data);
    } catch (failure) {
      setSnapshotError(String(failure.message ?? failure));
    } finally {
      setSnapshotBusy('');
    }
  };

  const clear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setDraft('');
    setPlan(null);
    setNotice(null);
    setConfirmClear(false);
  };

  const stats = db?.stats ?? { total: 0, chains: 0, batches: 0, tags: [], layouts: {} };
  const busyAny = Boolean(busy);
  const policy = rules.onDuplicate === 'skip' ? t('policySkip') : t('policyMerge');

  return React.createElement('div', { className: 'adb-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'adb-head' },
      React.createElement('div', { className: 'adb-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'adb-stats' },
        React.createElement(Stat, { value: stats.total, label: t('countTotal') }),
        React.createElement(Stat, { value: stats.chains, label: t('countChains') }),
        React.createElement(Stat, { value: stats.batches, label: t('countBatches') }),
        React.createElement(Stat, { value: stats.projects?.length ?? 0, label: t('countProjects') }),
        React.createElement(Button, { onClick: openSnapshots, title: t('snapshotsTitle') }, t('timeMachine')),
        React.createElement(Button, { onClick: load, busy: loading }, t('refresh')))),

    error ? React.createElement('div', { className: 'adb-banner is-error', role: 'alert' },
      React.createElement('span', null, error),
      React.createElement('button', { type: 'button', className: 'adb-link', 'aria-label': t('close'), onClick: () => setError('') }, '✕')) : null,
    notice ? React.createElement('div', { className: `adb-banner is-${notice.tone}`, role: 'status' },
      React.createElement('span', null, notice.text),
      React.createElement('button', { type: 'button', className: 'adb-link', 'aria-label': t('close'), onClick: () => setNotice(null) }, '✕')) : null,
    loading && db === null ? React.createElement('div', { className: 'adb-loading' }, t('loading')) : null,
    !loading && db === null && !error ? React.createElement('div', { className: 'adb-loading' }, t('hostUnavailable')) : null,

    React.createElement('div', { className: 'adb-body' },
      React.createElement('section', { className: 'adb-side' },
        React.createElement('label', { className: 'adb-label' },
          React.createElement('span', null, t('input')),
          React.createElement('span', { className: 'adb-hint' }, t('inputHint'))),
        React.createElement('textarea', {
          className: 'adb-input adb-textarea',
          value: draft,
          placeholder: t('inputPlaceholder'),
          spellCheck: false,
          onChange: (event) => setDraft(event.target.value),
        }),
        React.createElement('p', { className: 'adb-hint' }, t('draftNote')),
        React.createElement('div', { className: 'adb-fields-row' },
          React.createElement('label', { className: 'adb-field' },
            React.createElement('span', null, t('source')),
            React.createElement('input', {
              className: 'adb-input',
              value: source,
              placeholder: t('sourcePlaceholder'),
              onChange: (event) => setSource(event.target.value),
            })),
          React.createElement('label', { className: 'adb-field adb-field-sm' },
            React.createElement('span', null, t('format')),
            React.createElement('select', {
              className: 'adb-input',
              value: format,
              onChange: (event) => setFormat(event.target.value),
            },
            React.createElement('option', { value: '' }, t('formatAuto')),
            React.createElement('option', { value: 'fasta' }, t('formatFasta')),
            React.createElement('option', { value: 'table' }, t('formatTable')),
            React.createElement('option', { value: 'raw' }, t('formatRaw'))))),
        React.createElement(Switch, { checked: strict, onChange: setStrict, label: t('strict'), hint: t('strictHint') }),
        React.createElement('div', { className: 'adb-actions' },
          React.createElement(Button, { onClick: check, busy: busy === 'check', disabled: !draft.trim() || busyAny }, busy === 'check' ? '…' : t('check')),
          React.createElement(Button, { primary: true, onClick: store, busy: busy === 'import', disabled: !draft.trim() || busyAny }, busy === 'import' ? '…' : t('import')),
          React.createElement(Button, { onClick: clear, danger: confirmClear }, confirmClear ? t('clearConfirm') : t('clear'))),
        React.createElement('p', { className: 'adb-hint adb-import-hint' }, t('importHint')),
        React.createElement('h2', { className: 'adb-subhead' }, t('rules')),
        React.createElement('ul', { className: 'adb-rules' },
          React.createElement('li', null, t('ruleNormalize')),
          React.createElement('li', null, fill(t('ruleDuplicate'), { policy })),
          React.createElement('li', null, fill(t('ruleLimits'), { min: rules.minLength, minNt: rules.minNtLength })),
          React.createElement('li', null, t('ruleStrict')),
          React.createElement('li', { className: 'adb-path', title: db?.dbPath ?? '' }, `${t('dbFile')}: ${db?.dbPath ?? '—'}`)),
        (db?.deletions ?? []).length > 0
          ? React.createElement(React.Fragment, null,
              React.createElement('h2', { className: 'adb-subhead' }, t('deletionsTitle')),
              React.createElement('ul', { className: 'adb-rules adb-deletions' },
                db.deletions.slice(0, 6).map((entry, index) => React.createElement('li', {
                  key: `${entry.id}-${index}`,
                  className: 'adb-path',
                  title: `${entry.layout ?? ''} ${entry.totalLength ?? ''}`,
                }, `${entry.id} ${entry.name} · ${formatDate(entry.at)}`))))
          : null,
        (db?.restores ?? []).length > 0
          ? React.createElement(React.Fragment, null,
              React.createElement('h2', { className: 'adb-subhead' }, t('recentRestores')),
              React.createElement('ul', { className: 'adb-rules adb-deletions' },
                db.restores.slice(0, 4).map((entry, index) => React.createElement('li', {
                  key: `${entry.at}-${index}`,
                  className: 'adb-path',
                }, `${formatDateTime(entry.at)} ← ${entry.from}`))))
          : null),

      React.createElement('section', { className: 'adb-main' },
        React.createElement('div', { className: 'adb-toolbar' },
          plan
            ? React.createElement('div', { className: 'adb-toolbar-left' },
                React.createElement('strong', null, t('preview')),
                React.createElement('span', { className: 'adb-count' }, previewCounts(plan.counts, t)))
            : React.createElement('div', { className: 'adb-toolbar-left' },
                React.createElement('input', {
                  className: 'adb-input adb-search',
                  value: query,
                  'aria-label': t('search'),
                  placeholder: t('search'),
                  onChange: (event) => { setQuery(event.target.value); setRowLimit(PAGE_SIZE); },
                }),
                React.createElement('select', {
                  className: 'adb-input adb-select',
                  value: projectFilter,
                  'aria-label': t('allProjects'),
                  onChange: (event) => setProjectFilter(event.target.value),
                },
                React.createElement('option', { value: '' }, t('allProjects')),
                projects.map((entry) => React.createElement('option', { key: entry.project, value: entry.project }, `${entry.project} (${entry.count})`))),
                React.createElement('select', {
                  className: 'adb-input adb-select',
                  value: layoutFilter,
                  'aria-label': t('allLayouts'),
                  onChange: (event) => setLayoutFilter(event.target.value),
                },
                React.createElement('option', { value: '' }, t('allLayouts')),
                layouts.map((layout) => React.createElement('option', { key: layout, value: layout }, layout))),
                rowsSummary(filtered.length, records.length, t)),
          React.createElement('div', { className: 'adb-toolbar-right' },
            plan
              ? React.createElement(React.Fragment, null,
                  React.createElement(Button, { primary: true, onClick: store, busy: busy === 'import' }, t('store')),
                  React.createElement(Button, { onClick: () => setPlan(null), disabled: busyAny }, t('cancel')))
              : React.createElement(React.Fragment, null,
                  React.createElement('select', {
                    className: 'adb-input adb-select',
                    value: exportFormat,
                    'aria-label': 'format',
                    onChange: (event) => setExportFormat(event.target.value),
                  },
                  React.createElement('option', { value: 'fasta' }, 'FASTA'),
                  React.createElement('option', { value: 'tsv' }, 'TSV'),
                  React.createElement('option', { value: 'csv' }, 'CSV'),
                  React.createElement('option', { value: 'json' }, 'JSON')),
                  React.createElement(Button, { onClick: download, disabled: filtered.length === 0 }, t('download'))))),

        plan
          ? React.createElement(React.Fragment, null,
              (plan.issues ?? []).length > 0
                ? React.createElement('div', { className: 'adb-issues', role: 'status' },
                    plan.issues.slice(0, 6).map((issue, index) => React.createElement('div', { key: index }, CORE.problemText(issue, currentLanguage()))))
                : null,
              React.createElement(PreviewTable, { plan, t }))
          : records.length === 0
            ? React.createElement('div', { className: 'adb-empty' },
                React.createElement('strong', null, t('emptyTitle')),
                React.createElement('p', null, t('emptyBody')))
            : React.createElement(RecordsTable, {
                rows: filtered,
                total: records.length,
                onOpen: openDetail,
                t,
                limit: rowLimit,
                onMore: () => setRowLimit((value) => value + PAGE_SIZE),
                highlight: lastBatch,
              }))),

    detail ? React.createElement(RecordDialog, {
      record: detail,
      onClose: () => setDetail(null),
      onSaved: () => { load(); },
      onDeleted: (count) => {
        setDetail(null);
        setNotice({ tone: 'ok', text: fill(t('deleted'), { count }) });
        load();
      },
      t,
    }) : null,

    snapshotsOpen ? React.createElement(SnapshotsDialog, {
      data: snapshotData,
      loading: snapshotLoading,
      error: snapshotError,
      busy: snapshotBusy,
      onRestore: restoreSnapshot,
      onClose: () => setSnapshotsOpen(false),
      t,
    }) : null);
}

/** Small line showing how many records the filter keeps. */
function rowsSummary(shown, total, t) {
  if (shown === total) return null;
  return React.createElement('span', { className: 'adb-count' }, fill(t('filtered'), { total: shown, all: total }));
}

/** Counts line for the preview header. */
function previewCounts(counts = {}, t) {
  return [
    `${counts.total ?? 0} ${t('countTotal')}`,
    `${t('statusNew')} ${counts.new ?? 0}`,
    `${t('statusDuplicate')} ${counts.duplicate ?? 0}`,
    `${t('statusInvalid')} ${counts.invalid ?? 0}`,
  ].join(' · ');
}
class PanelBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    reportDiagnostic({
      event: 'render-error',
      message: String(error?.stack || error),
      componentStack: String(info?.componentStack || ''),
    });
  }

  render() {
    if (this.state.error) {
      return React.createElement('div', { className: 'adb-crash' },
        React.createElement('h2', null, DICT[currentLanguage()].crashTitle),
        React.createElement('p', null, DICT[currentLanguage()].crashBody),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 'adb-btn is-primary', onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(AntibodyDbPage, this.props);
  }
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.adb-root {
  display: flex; flex-direction: column; height: 100%; min-height: 0; position: relative;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-size: 13px; line-height: 1.5;
}
.adb-head {
  flex: none; display: flex; align-items: flex-start; gap: 16px; flex-wrap: wrap;
  padding: 12px 16px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.adb-titles { min-width: 220px; flex: 1 1 260px; }
.adb-titles h1 { margin: 0; font-size: 15px; font-weight: 600; }
.adb-titles p { margin: 2px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.adb-stats { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.adb-stat { display: flex; flex-direction: column; align-items: flex-end; min-width: 46px; }
.adb-stat strong { font-size: 14px; font-variant-numeric: tabular-nums; }
.adb-stat span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.adb-btn {
  appearance: none; display: inline-flex; align-items: center; gap: 5px;
  padding: 5px 10px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12px; line-height: 1.4; cursor: pointer; white-space: nowrap;
}
.adb-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
.adb-btn:disabled { opacity: 0.45; cursor: default; }
.adb-btn.is-primary { background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1)); }
.adb-btn.is-primary:hover:not(:disabled) { filter: brightness(1.06); }
.adb-btn.is-danger { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: transparent; }
.adb-btn:focus-visible, .adb-row:focus-visible, .adb-input:focus-visible, .adb-switch:focus-visible, .adb-link:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.adb-banner {
  flex: none; display: flex; align-items: center; gap: 10px; justify-content: space-between;
  margin: 0; padding: 7px 16px; font-size: 12px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.adb-banner.is-ok { color: var(--dsw-alias-state-success-primary); }
.adb-banner.is-warn { color: var(--dsw-alias-state-warn-primary); }
.adb-banner.is-error { color: var(--dsw-alias-state-error-primary); }
.adb-link { appearance: none; border: 0; background: transparent; color: inherit; cursor: pointer; font-size: 12px; }
.adb-loading { padding: 32px 16px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; text-align: center; }
.adb-body { flex: 1; display: flex; min-height: 0; }
.adb-side {
  width: 366px; flex: none; display: flex; flex-direction: column; gap: 9px;
  padding: 12px 14px; overflow: auto; border-right: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.adb-label { display: flex; flex-direction: column; gap: 2px; font-size: 12px; }
.adb-hint { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; }
.adb-input {
  box-sizing: border-box; width: 100%; padding: 6px 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-family: inherit;
}
.adb-textarea {
  min-height: 150px; flex: 1 1 auto; resize: vertical; line-height: 1.55;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px;
}
.adb-textarea-sm { min-height: 64px; resize: vertical; }
.adb-fields-row { display: flex; gap: 8px; }
.adb-field { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: var(--dsw-alias-label-secondary); flex: 1 1 auto; min-width: 0; }
.adb-field-sm { flex: 0 0 128px; }
.adb-switch-row { display: flex; align-items: center; gap: 8px; }
.adb-switch { appearance: none; display: inline-flex; align-items: center; gap: 7px; border: 0; background: transparent; padding: 0; cursor: pointer; color: var(--dsw-alias-label-primary); font-size: 12px; }
.adb-switch-track {
  width: 30px; height: 17px; border-radius: 9px; background: var(--dsw-alias-border-l2);
  display: inline-flex; align-items: center; padding: 2px; box-sizing: border-box; transition: background 120ms ease;
}
.adb-switch[aria-checked="true"] .adb-switch-track { background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); }
.adb-switch-thumb { width: 13px; height: 13px; border-radius: 50%; background: var(--dsw-alias-bg-layer-1); transition: transform 120ms ease; }
.adb-switch[aria-checked="true"] .adb-switch-thumb { transform: translateX(13px); }
.adb-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.adb-import-hint { margin: 0; }
.adb-subhead { margin: 4px 0 0; font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); text-transform: none; }
.adb-rules { margin: 0; padding-left: 16px; font-size: 11px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.adb-rules li { margin: 1px 0; }
.adb-path { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; word-break: break-all; }
.adb-main { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--dsw-alias-bg-layer-2); }
.adb-toolbar {
  flex: none; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 9px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
}
.adb-toolbar-left { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0; flex-wrap: wrap; }
.adb-toolbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.adb-search { width: 230px; }
.adb-select { width: auto; min-width: 96px; max-width: 170px; }
.adb-count { font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.adb-table-wrap { flex: 1; min-height: 0; overflow: auto; }
.adb-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.adb-table th {
  position: sticky; top: 0; z-index: 1; text-align: left; padding: 7px 10px;
  background: var(--dsw-alias-bg-layer-1); border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-weight: 500; font-size: 11px; white-space: nowrap;
}
.adb-table td { padding: 6px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: middle; }
.adb-row { cursor: pointer; }
.adb-row.is-new td:first-child { box-shadow: inset 2px 0 0 var(--dsw-alias-state-success-primary); }
.adb-row.is-new .adb-id { color: var(--dsw-alias-state-success-primary); }
.adb-row:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1)); }
.adb-id { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; white-space: nowrap; }
.adb-name { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adb-num { font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--dsw-alias-label-secondary); }
.adb-tags { color: var(--dsw-alias-label-secondary); max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adb-source { color: var(--dsw-alias-label-secondary); max-width: 130px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adb-date { color: var(--dsw-alias-label-secondary); white-space: nowrap; font-size: 11.5px; }
.adb-chip {
  display: inline-block; padding: 1px 6px; border-radius: 6px; font-size: 10.5px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.adb-badge { display: inline-block; padding: 1px 7px; border-radius: 6px; font-size: 10.5px; white-space: nowrap; border: 1px solid transparent; }
.adb-badge.is-new { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.adb-badge.is-duplicate, .adb-badge.is-batch { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.adb-badge.is-invalid { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.adb-detail-cell { color: var(--dsw-alias-label-secondary); font-size: 11px; max-width: 380px; }
.adb-warn-text { color: var(--dsw-alias-state-warn-primary); }
.adb-table-foot {
  flex: none; display: flex; gap: 12px; align-items: center; flex-wrap: wrap;
  padding: 6px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
}
.adb-foot-warn { color: var(--dsw-alias-state-warn-primary); }
.adb-issues {
  flex: none; max-height: 96px; overflow: auto; padding: 7px 14px; font-size: 11px; line-height: 1.6;
  color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-bg-layer-1);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.adb-empty {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 4px; padding: 32px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12.5px;
}
.adb-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.adb-empty p { margin: 0; max-width: 380px; }
.adb-modal {
  position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
  padding: 20px; background: var(--dsw-alias-bg-mask-1, color-mix(in srgb, var(--dsw-alias-bg-base) 70%, transparent));
}
.adb-modal-card {
  display: flex; flex-direction: column; width: min(760px, 100%); max-height: 100%; box-sizing: border-box;
  border-radius: 12px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--dsw-elevation-panel, 0 10px 30px rgba(0, 0, 0, 0.18));
}
.adb-modal-head { display: flex; align-items: center; gap: 9px; padding: 12px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.adb-modal-head strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 380px; }
.adb-modal-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.adb-modal-head .adb-btn { margin-left: auto; }
.adb-modal-body { padding: 12px 14px; overflow: auto; display: flex; flex-direction: column; gap: 12px; }
.adb-chain { display: flex; flex-direction: column; gap: 5px; }
.adb-chain-head { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.adb-chain-head strong { color: var(--dsw-alias-label-primary); }
.adb-chain-head .adb-btn { margin-left: auto; }
.adb-seq {
  margin: 0; padding: 8px 10px; border-radius: 8px; overflow: auto; max-height: 168px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 1.65; word-break: break-all; white-space: pre-wrap;
}
.adb-fields { display: flex; flex-wrap: wrap; gap: 10px; }
.adb-fields label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: var(--dsw-alias-label-secondary); flex: 1 1 200px; min-width: 0; }
.adb-field-wide { flex: 1 1 100% !important; }
.adb-modal-foot {
  display: flex; align-items: center; gap: 8px; padding: 10px 14px;
  border-top: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap;
}
.adb-modal-note { flex: 1 1 auto; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.adb-snap-card { width: min(640px, 100%); }
.adb-snap-note { padding: 10px 14px 0; margin: 0; }
.adb-snap-list { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; overflow: auto; min-height: 0; }
.adb-snap-row {
  display: flex; align-items: center; gap: 10px; padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2);
}
.adb-snap-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; }
.adb-snap-text strong { font-size: 12px; font-weight: 600; }
.adb-snap-empty { padding: 18px 14px; }
.adb-crash { margin: 20px; padding: 16px; border-radius: 10px; overflow: auto; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary); font-size: 12.5px; }
.adb-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.adb-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11px; }
@media (max-width: 900px) {
  .adb-body { flex-direction: column; }
  .adb-side { width: auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); max-height: 46vh; }
}
`;

/* ------------------------------------------------------------------ *
 * Plugin wiring
 * ------------------------------------------------------------------ */

function apply(ctx) {
  pluginContext = ctx;
  reportDiagnostic({ event: 'apply' });
  ctx.effect(() => {
    const onError = (event) => reportDiagnostic({ event: 'window-error', message: String(event?.error?.stack || event?.message || 'unknown error') });
    const onRejection = (event) => reportDiagnostic({ event: 'unhandled-rejection', message: String(event?.reason?.stack || event?.reason || 'unknown rejection') });
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  });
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
