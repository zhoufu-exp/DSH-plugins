/**
 * MSA Studio browser half.
 *
 * A sidebar panel plus a main-column workbench: a live FASTA editor on the left,
 * an alignment on the right. Everything that is not ANARCI runs in the browser,
 * so typing re-aligns immediately; ANARCI runs on the Host through the plugin's
 * own HTTP route and only feeds the numbered/CDR view.
 */

const PANEL_ID = 'msa-studio';
const API = '/msa-studio/api';
const STORAGE_KEY = 'msa-studio:v2';
const LEGACY_STORAGE_KEY = 'msa-studio:v1';

const DICT = {
  en: {
    panel: 'MSA Studio',
    title: 'MSA Studio',
    subtitle: 'Live multiple-sequence alignment with a master sequence and ANARCI CDR annotation.',
    sequences: 'Sequences',
    editorHint: 'FASTA format. Edit any residue or header — the alignment updates as you type.',
    loadExample: 'Load example',
    clear: 'Clear',
    copyFasta: 'Copy FASTA',
    copied: 'Copied',
    alignment: 'Alignment',
    numbering: 'ANARCI numbering',
    master: 'Master',
    scheme: 'Colour',
    cellSize: 'Cell',
    stars: 'Differences as *',
    ruler: 'Ruler',
    wrap: 'Wrap',
    hideSequence: 'Hide sequence',
    showAll: 'Show all',
    annotate: 'Annotate CDRs',
    annotating: 'Annotating…',
    recheck: 'Recheck',
    anarciReady: 'ANARCI ready',
    anarciMissing: 'ANARCI not found',
    anarciError: 'ANARCI check failed',
    checking: 'Checking ANARCI…',
    hostUnavailable: 'Host route unavailable',
    setup: 'Setup',
    helpTitle: 'Enable ANARCI',
    helpIntro: 'CDR annotation needs ANARCI and HMMER in a local Python environment. The alignment itself never needs them.',
    helpStep1: 'Install ANARCI (which pulls in HMMER) in a Python environment you control:',
    helpStep2: 'Point the plugin at that interpreter in the plugin row config:',
    helpStep3: 'Restart DeepSeek Harness, then press Recheck.',
    helpNote: 'Nothing leaves this machine: sequences are sent only to the local Host route that runs ANARCI.',
    close: 'Close',
    noSequences: 'Add at least one sequence.',
    parseIssue: 'Some input could not be parsed',
    tooMany: 'Too many sequences or residues for live alignment. Keep it under 100 sequences and 20,000 residues.',
    columns: 'columns',
    meanIdentity: 'mean identity to master',
    alignedIn: 'aligned in',
    failed: 'failed',
    notNumbered: 'Not numbered',
    stale: 'Sequences changed since annotation — annotate again.',
    legend: 'CDR',
    chain: 'chain',
    numberingScheme: 'Numbering',
    showHelp: 'Show setup',
    hideHelp: 'Hide setup',
    reset: 'Reset',
    annotationErrors: 'Some sequences could not be numbered',
    notIdentified: 'No antibody domain recognised',
    results: 'CDR sequences',
    noCdr: 'No CDR table for this chain type.',
    emptyTitle: 'Paste sequences to start',
    emptyBody: 'Use the editor on the left, or load the example antibody VH set.',
    identity: 'Identity',
    differences: 'Differences',
    annotateHint: 'Annotate to add IMGT positions and CDR bands.',
    confirmClear: 'Click again to clear',
    allFailed: 'No sequence could be numbered. Check the setup and the input.',
    numbered: 'numbered',
    schemeChanged: 'Numbering scheme changed — annotate again to refresh the numbered view.',
    masterPromoted: 'The master sequence was not numbered; the numbered view is compared with',
    dismiss: 'Dismiss',
    notReadyHint: 'ANARCI is not available — open Setup to enable CDR annotation.',
    masterMissing: 'Saved master was not found — comparing with',
    masterNotNumbered: 'The master has no numbering — the numbered view compares with',
  },
  zh: {
    panel: '多序列比对',
    title: '多序列比对工作台',
    subtitle: '实时多序列比对，支持主序列对照与 ANARCI CDR 注释。',
    sequences: '序列',
    editorHint: 'FASTA 格式。可直接修改任意残基或标题，比对会随输入实时更新。',
    loadExample: '载入示例',
    clear: '清空',
    copyFasta: '复制 FASTA',
    copied: '已复制',
    alignment: '比对视图',
    numbering: 'ANARCI 编号',
    master: '主序列',
    scheme: '配色',
    cellSize: '格宽',
    stars: '差异显示为 *',
    ruler: '标尺',
    wrap: '换行',
    hideSequence: '隐藏该序列',
    showAll: '显示全部',
    annotate: '注释 CDR',
    annotating: '注释中…',
    recheck: '重新检测',
    anarciReady: 'ANARCI 可用',
    anarciMissing: '未找到 ANARCI',
    anarciError: 'ANARCI 检测失败',
    checking: '正在检测 ANARCI…',
    hostUnavailable: '宿主接口不可用',
    setup: '安装说明',
    helpTitle: '启用 ANARCI',
    helpIntro: 'CDR 注释需要本地 Python 环境中的 ANARCI 与 HMMER；比对本身不依赖它们。',
    helpStep1: '在可控的 Python 环境中安装 ANARCI（会一并安装 HMMER）：',
    helpStep2: '在插件行配置中指定该解释器：',
    helpStep3: '重启 DeepSeek Harness，然后点“重新检测”。',
    helpNote: '数据不会离开本机：序列只发送给本地宿主接口来运行 ANARCI。',
    close: '关闭',
    noSequences: '请至少添加一条序列。',
    parseIssue: '部分输入无法解析',
    tooMany: '序列或残基过多，无法实时比对。请控制在 100 条序列、20,000 个残基以内。',
    columns: '列',
    meanIdentity: '相对主序列的平均一致性',
    alignedIn: '比对耗时',
    failed: '失败',
    notNumbered: '未编号',
    stale: '注释后序列已修改，请重新注释。',
    legend: 'CDR',
    chain: '链',
    numberingScheme: '编号方案',
    showHelp: '查看安装说明',
    hideHelp: '收起说明',
    reset: '重置',
    annotationErrors: '部分序列无法编号',
    notIdentified: '未识别到抗体结构域',
    results: 'CDR 序列',
    noCdr: '该链类型没有 CDR 表。',
    emptyTitle: '粘贴序列开始',
    emptyBody: '使用左侧编辑器，或载入示例抗体 VH 序列。',
    identity: '一致性',
    differences: '差异',
    annotateHint: '注释后可显示 IMGT 位置与 CDR 区段。',
    confirmClear: '再次点击清空',
    allFailed: '没有序列能被编号，请检查安装说明与输入序列。',
    numbered: '已编号',
    schemeChanged: '编号方案已更改，请重新注释以刷新编号视图。',
    masterPromoted: '主序列未能编号，编号视图改为以该序列为参照：',
    dismiss: '关闭',
    notReadyHint: '未检测到 ANARCI，请查看安装说明后再注释。',
    masterMissing: '找不到已保存的主序列，暂以该序列为参照：',
    masterNotNumbered: '主序列没有编号，编号视图改以该序列为参照：',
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
    return 'en';
  }
}

let translate = (key) => DICT[currentLanguage()][key] ?? DICT.en[key] ?? key;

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

function readStored(key = STORAGE_KEY) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStored(value) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* storage may be full */ }
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(value >= 0.995 ? 0 : 1)}%`;
}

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

/* ------------------------------------------------------------------ *
 * Sidebar icon
 * ------------------------------------------------------------------ */

function SidebarIcon({ size = 20 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    'aria-hidden': true, focusable: false,
    style: { display: 'block' },
  },
  React.createElement('rect', { x: 2.5, y: 4, width: 7, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.9 }),
  React.createElement('rect', { x: 2.5, y: 8.4, width: 11, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.9 }),
  React.createElement('rect', { x: 2.5, y: 12.8, width: 15, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.9 }),
  React.createElement('rect', { x: 2.5, y: 17.2, width: 9, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.9 }),
  React.createElement('path', {
    d: 'M19 2.6l.95 1.95 2.15.3-1.55 1.5.37 2.12-1.92-1.02-1.92 1.02.37-2.12-1.55-1.5 2.15-.3L19 2.6z',
    fill: 'currentColor',
  }));
}

/* ------------------------------------------------------------------ *
 * Small controls
 * ------------------------------------------------------------------ */

function Switch({ checked, onChange, label }) {
  return React.createElement('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': checked,
    className: 'msa-switch',
    onClick: () => onChange(!checked),
  },
  React.createElement('span', { className: 'msa-switch-track', 'aria-hidden': true },
    React.createElement('span', { className: 'msa-switch-thumb' })),
  React.createElement('span', { className: 'msa-switch-label' }, label));
}

function StatusPill({ state, t, onClick }) {
  const tone = state === 'ready' ? 'ok' : state === 'missing' ? 'warn' : state === 'error' ? 'bad' : 'idle';
  const text = state === 'ready' ? t('anarciReady')
    : state === 'missing' ? t('anarciMissing')
      : state === 'error' ? t('anarciError')
        : state === 'unreachable' ? t('hostUnavailable')
          : t('checking');
  return React.createElement('button', {
    type: 'button', className: `msa-pill is-${tone}`, onClick, title: t('setup'),
  },
  React.createElement('span', { className: 'msa-dot' }),
  React.createElement('span', null, text));
}

/* ------------------------------------------------------------------ *
 * Alignment grid
 * ------------------------------------------------------------------ */

function buildRulerLabels(mode, columns, width) {
  const labels = new Array(columns.length).fill('');
  if (mode === 'numbering') {
    let lastPosition = null;
    columns.forEach((column, index) => {
      const key = `${column.pos}${column.ins}`;
      if (key !== lastPosition) {
        labels[index] = String(column.pos) + (column.ins ? column.ins : '');
        lastPosition = key;
      }
    });
    return labels;
  }
  const step = width >= 22 ? 5 : 10;
  columns.forEach((_, index) => {
    const position = index + 1;
    if (position % step === 0) labels[index] = String(position);
  });
  return labels;
}

const NAME_WIDTH = 190;

function EyeIcon({ size = 14 }) {
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
    'aria-hidden': true, focusable: false, style: { display: 'block' },
  },
  React.createElement('path', {
    d: 'M8 3.2C4.7 3.2 2 5.5 1.1 8c.9 2.5 3.6 4.8 6.9 4.8S14.9 10.5 15.8 8C14.9 5.5 11.3 3.2 8 3.2z',
    stroke: 'currentColor', strokeWidth: 1.3,
  }),
  React.createElement('circle', { cx: 8, cy: 8, r: 2.1, fill: 'currentColor' }));
}

function Grid({ rows, columns, masterId, settings, bands, t }) {
  const master = rows.find((row) => row.id === masterId) ?? rows[0];
  const ordered = master ? [master, ...rows.filter((row) => row !== master)] : rows;
  const labels = buildRulerLabels(columns.mode, columns.list, settings.cell);
  // Numbered rows can mix heavy and light chains; comparing them at the same
  // ANARCI positions is meaningless, so statistics and `*` stay within a class.
  const chainClass = (type) => (type === 'H' ? 'H' : type === 'K' || type === 'L' ? 'L' : type ?? '');
  const masterClass = chainClass(master?.chainType);
  const hidden = new Set(Array.isArray(settings.hidden) ? settings.hidden : []);
  const visibleOrdered = ordered.filter((row) => row.id === master?.id || !hidden.has(row.id));
  const comparable = visibleOrdered.filter((row) => chainClass(row.chainType) === masterClass);
  const differences = CORE.columnDifferences(comparable, master ? master.id : undefined);
  const identity = CORE.identityToMaster(comparable, master ? master.id : undefined);
  const scrollRef = React.useRef(null);
  const tipRef = React.useRef(null);
  const [available, setAvailable] = React.useState(0);

  const hideTip = () => {
    const tip = tipRef.current;
    if (tip) tip.style.display = 'none';
  };

  // The tooltip follows the pointer without React state, so moving the mouse
  // does not re-render the residue grid.
  const handleHoverMove = (event) => {
    const tip = tipRef.current;
    if (!tip) return;
    const target = event.target;
    const cell = target && typeof target.closest === 'function' ? target.closest('[data-msa-cell]') : null;
    if (!cell) {
      hideTip();
      return;
    }
    const key = `${cell.dataset.row}|${cell.dataset.char}|${cell.dataset.pos}`;
    if (tip.dataset.key !== key) {
      tip.dataset.key = key;
      tip.textContent = `${cell.dataset.row} · ${cell.dataset.char} · ${cell.dataset.pos}`;
    }
    tip.style.display = 'block';
    const width = tip.offsetWidth || 220;
    const height = tip.offsetHeight || 26;
    const viewportWidth = window.innerWidth || 0;
    const viewportHeight = window.innerHeight || 0;
    const left = Math.max(8, Math.min(event.clientX + 12, viewportWidth - width - 8));
    const top = Math.max(8, Math.min(event.clientY + 22, viewportHeight - height - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };

  React.useEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    const update = () => setAvailable(element.clientWidth);
    update();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const total = columns.list.length;
  const perBlock = settings.wrap
    ? Math.max(10, Math.floor(((available || 900) - NAME_WIDTH - 8) / Math.max(1, settings.cell)))
    : Math.max(1, total);
  const blocks = [];
  for (let start = 0; start < total; start += perBlock) {
    blocks.push({ start, end: Math.min(total, start + perBlock) });
  }

  const renderBlock = (block) => {
    const blockColumns = columns.list.slice(block.start, block.end);
    const blockBands = bands.filter((band) => band.start < block.end && band.end >= block.start);

    return React.createElement('div', {
      key: block.start,
      className: 'msa-grid' + (settings.wrap ? ' is-block' : ''),
      style: { '--msa-cell': `${settings.cell}px`, '--msa-name': `${NAME_WIDTH}px` },
    },
    settings.ruler && React.createElement('div', { className: 'msa-row msa-ruler-row' },
      React.createElement('div', { className: 'msa-name msa-name-head' },
        React.createElement('span', null, columns.mode === 'numbering' ? t('numbering') : t('alignment'))),
      blockColumns.map((column, index) => {
        const absolute = block.start + index;
        return React.createElement('div', {
          key: absolute,
          className: 'msa-cell msa-ruler-cell',
          title: columns.mode === 'numbering' ? `${column.pos}${column.ins}` : `#${absolute + 1}`,
        }, labels[absolute]);
      })),

    blockBands.length > 0 && React.createElement('div', {
      className: 'msa-row msa-band-row', style: { top: settings.ruler ? 22 : 0 },
    },
      React.createElement('div', { className: 'msa-name msa-name-head' },
        React.createElement('span', { className: 'msa-band-legend' },
          blockBands.map((band) => React.createElement('span', {
            key: band.name,
            className: `msa-swatch msa-swatch-${bands.indexOf(band) + 1}`,
            title: `${band.name} ${band.from}–${band.to}`,
          }, band.name)))),
      blockColumns.map((column, index) => {
        const absolute = block.start + index;
        const bandIndex = bands.findIndex((band) => absolute >= band.start && absolute <= band.end);
        return React.createElement('div', {
          key: absolute,
          className: 'msa-cell msa-band-cell' + (bandIndex >= 0 ? ` msa-band-${bandIndex + 1}` : ''),
        });
      })),

    visibleOrdered.map((row) => {
      const isMaster = master && row.id === master.id;
      const comparableRow = chainClass(row.chainType) === masterClass;
      return React.createElement('div', { key: row.id, className: 'msa-row' + (isMaster ? ' is-master' : '') },
        React.createElement('div', { className: 'msa-name' },
          React.createElement('button', {
            type: 'button',
            className: 'msa-eye',
            title: t('hideSequence'),
            'aria-label': t('hideSequence'),
            disabled: isMaster,
            onClick: () => settings.onHide?.(row.id),
          }, React.createElement(EyeIcon, { size: 14 })),
          React.createElement('button', {
            type: 'button',
            className: 'msa-name-btn',
            onClick: () => settings.onMaster(row.id),
            'aria-pressed': Boolean(isMaster),
            title: `${row.name} — ${t('master')}`,
          },
          React.createElement('span', { className: 'msa-star', 'aria-hidden': true }, isMaster ? '★' : '☆'),
          React.createElement('span', { className: 'msa-name-text' }, row.name),
          row.chainType && React.createElement('span', { className: 'msa-chip' }, row.chainType),
          !isMaster && React.createElement('span', { className: 'msa-pct' },
            comparableRow ? formatPercent(identity.get(row.id)) : '—'))),
        row.aligned.slice(block.start, block.end).split('').map((char, index) => {
          const absolute = block.start + index;
          const column = columns.list[absolute];
          const reference = master ? master.aligned[absolute] : char;
          const isGap = char === '-';
          const isStar = comparableRow && !isMaster && settings.stars && !isGap && reference !== '-' && char === reference;
          const colors = !isGap ? CORE.residueColor(settings.scheme, char) : null;
          const position = columns.mode === 'numbering' ? `${column.pos}${column.ins}` : `#${absolute + 1}`;
          return React.createElement('div', {
            key: absolute,
            'data-msa-cell': '1',
            'data-row': row.name,
            'data-char': char,
            'data-pos': position,
            className: 'msa-cell'
              + (isGap ? ' is-gap' : '')
              + (isStar ? ' is-star' : '')
              + (isMaster ? ' is-master' : ''),
            style: colors ? { background: colors.background, color: colors.color } : undefined,
          }, React.createElement('span', { className: 'msa-char' }, isStar ? '*' : char));
        }));
    }),

    React.createElement('div', { className: 'msa-row msa-diff-row' },
      React.createElement('div', { className: 'msa-name msa-name-head' }, t('differences')),
      blockColumns.map((_, index) => {
        const absolute = block.start + index;
        return React.createElement('div', {
          key: absolute, className: 'msa-cell msa-diff-cell',
        }, differences[absolute] ? React.createElement('span', { className: 'msa-diff-bar' }) : null);
      })));
  };

  return React.createElement('div', {
    className: 'msa-scroll' + (settings.wrap ? ' is-wrap' : ''),
    ref: scrollRef,
    onMouseMove: handleHoverMove,
    onMouseLeave: hideTip,
    onScroll: hideTip,
  }, blocks.map(renderBlock),
  React.createElement('div', {
    ref: tipRef,
    className: 'msa-tooltip',
    role: 'tooltip',
  }));
}

/* ------------------------------------------------------------------ *
 * CDR table
 * ------------------------------------------------------------------ */

function CdrTable({ rows, t }) {
  const withCdrs = rows.filter((row) => row.cdrs && row.cdrs.length > 0);
  if (withCdrs.length === 0) return null;
  return React.createElement('div', { className: 'msa-table-wrap' },
    React.createElement('div', { className: 'msa-table-title' }, t('results')),
    React.createElement('table', { className: 'msa-table' },
      React.createElement('thead', null, React.createElement('tr', null,
        React.createElement('th', { scope: 'col' }, t('sequences')),
        React.createElement('th', { scope: 'col' }, t('chain')),
        ['CDR1', 'CDR2', 'CDR3'].map((name) => React.createElement('th', { key: name, scope: 'col' }, name)))),
      React.createElement('tbody', null, withCdrs.map((row) => React.createElement('tr', { key: row.id },
        React.createElement('td', { className: 'msa-td-name' }, row.name),
        React.createElement('td', null, row.chainType ?? '—'),
        ['CDR1', 'CDR2', 'CDR3'].map((name) => {
          const cdr = row.cdrs.find((entry) => entry.name === name);
          return React.createElement('td', { key: name, className: 'msa-td-seq', title: cdr ? `${cdr.sequence} (${cdr.start}–${cdr.end})` : '' },
            cdr ? cdr.sequence : '—');
        }))))));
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

  componentDidCatch(error, info) {
    reportDiagnostic({
      event: 'render-error',
      message: String(error?.stack || error),
      componentStack: String(info?.componentStack || ''),
    });
  }

  render() {
    if (this.state.error) {
      return React.createElement('div', { className: 'msa-crash' },
        React.createElement('h2', null, 'MSA Studio failed to render'),
        React.createElement('p', null, '请把下面的信息发给助手，或刷新页面重试。'),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button', className: 'msa-btn is-primary', onClick: () => location.reload(),
        }, 'Reload'));
    }
    return React.createElement(MsaStudioPage, this.props);
  }
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function MsaStudioPage() {
  const t = translate;
  useLocaleRevision();

  // v2 resets display defaults (no colours, Kabat) while keeping sequences from
  // a v1 document.
  const storedV2 = React.useMemo(() => readStored(), []);
  const storedV1 = React.useMemo(() => readStored(LEGACY_STORAGE_KEY), []);
  const stored = storedV2 ?? storedV1;
  const storedCell = Number(storedV2?.settings?.cell);
  const initialCell = Number.isFinite(storedCell) && storedCell >= 12 && storedCell <= 24 ? storedCell : 12;
  const [fasta, setFasta] = React.useState(() => (stored && typeof stored.fasta === 'string' ? stored.fasta : CORE.EXAMPLE_FASTA));
  const [masterId, setMasterId] = React.useState(() => (stored && typeof stored.masterId === 'string' ? stored.masterId : ''));
  const [settings, setSettings] = React.useState(() => ({
    scheme: storedV2?.settings?.scheme ?? 'none',
    cell: initialCell,
    stars: storedV2?.settings?.stars ?? true,
    ruler: storedV2?.settings?.ruler ?? true,
    wrap: storedV2?.settings?.wrap ?? false,
    hidden: Array.isArray(storedV2?.settings?.hidden)
      ? storedV2.settings.hidden.filter((id) => typeof id === 'string')
      : [],
  }));
  const [scheme, setScheme] = React.useState(() => (storedV2 && typeof storedV2.annotScheme === 'string' ? storedV2.annotScheme : 'kabat'));
  const [view, setView] = React.useState('alignment');
  const [host, setHost] = React.useState({ state: 'checking', detail: null });
  const [annotation, setAnnotation] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [noticeTone, setNoticeTone] = React.useState('info');
  const [dismissed, setDismissed] = React.useState('');
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [statusRefresh, setStatusRefresh] = React.useState(0);
  const fastaRef = React.useRef(fasta);
  fastaRef.current = fasta;

  const useDeferred = React.useDeferredValue ?? ((value) => value);
  const deferredFasta = useDeferred(fasta);

  const parsed = React.useMemo(() => CORE.parseFasta(fasta), [fasta]);
  const deferredParsed = React.useMemo(() => CORE.parseFasta(deferredFasta), [deferredFasta]);

  const tooLarge = React.useMemo(() => {
    const list = deferredParsed.sequences;
    if (list.length > 100) return true;
    const total = list.reduce((sum, entry) => sum + entry.seq.length, 0);
    if (total > 20000) return true;
    const maxLength = list.reduce((max, entry) => Math.max(max, entry.seq.length), 0);
    if (maxLength > 1500) return true;
    // Pairwise DP allocates (m+1)*(n+1) cells per pair; keep that bounded.
    return maxLength * maxLength * Math.max(1, list.length - 1) > 20_000_000;
  }, [deferredParsed]);

  const alignment = React.useMemo(() => {
    if (tooLarge) return { rows: [], columns: 0, elapsedMs: 0 };
    return CORE.alignAll(deferredParsed.sequences);
  }, [deferredParsed, tooLarge]);

  const rows = alignment.rows;
  const effectiveMaster = rows.find((row) => row.id === masterId)?.id ?? rows[0]?.id ?? '';
  const hideSequence = (id) => {
    if (id === effectiveMaster) return;
    setSettings((current) => {
      const list = Array.isArray(current.hidden) ? current.hidden : [];
      if (list.includes(id)) return current;
      return { ...current, hidden: [...list, id] };
    });
  };
  const showAllHidden = () => setSettings((current) => ({ ...current, hidden: [] }));
  const hiddenCount = (Array.isArray(settings.hidden) ? settings.hidden : [])
    .filter((id) => id !== effectiveMaster && parsed.sequences.some((entry) => entry.id === id)).length;
  const annotationStale = Boolean(annotation && (annotation.sourceFasta !== fasta || annotation.scheme !== scheme));
  const staleText = annotation && annotationStale
    ? (annotation.scheme !== scheme ? t('schemeChanged') : t('stale'))
    : '';

  React.useEffect(() => {
    writeStored({ fasta, masterId, settings, annotScheme: scheme });
  }, [fasta, masterId, settings, scheme]);

  React.useEffect(() => {
    if (settings.cell < 12 || settings.cell > 24) {
      setSettings((current) => ({ ...current, cell: 12 }));
    }
  }, [settings.cell]);

  React.useEffect(() => {
    if (!confirmClear) return undefined;
    const timer = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmClear]);

  React.useEffect(() => {
    let alive = true;
    setHost((current) => ({ ...current, state: 'checking' }));
    const controller = new AbortController();
    fetch(`${API}/status${statusRefresh ? '?refresh=1' : ''}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        if (!alive) return;
        setHost({ state: payload?.anarci?.available ? 'ready' : 'missing', detail: payload });
      })
      .catch((error) => {
        if (!alive || error.name === 'AbortError') return;
        setHost({ state: 'unreachable', detail: { error: String(error.message ?? error) } });
      });
    return () => { alive = false; controller.abort(); };
  }, [statusRefresh]);

  const numbering = React.useMemo(() => {
    if (!annotation || annotationStale) return null;
    const effective = annotation.results.filter((result) => result.ok);
    if (effective.length === 0) return null;
    const built = CORE.buildNumberingView(annotation.results, annotation.scheme);
    return { ...built, scheme: annotation.scheme, results: annotation.results };
  }, [annotation, annotationStale]);

  const numberingMaster = numbering
    ? (numbering.rows.find((row) => row.id === effectiveMaster)?.id ?? numbering.rows[0]?.id ?? '')
    : '';

  const onEdit = (value) => {
    setFasta(value);
    setDismissed('');
  };

  const annotate = async () => {
    if (parsed.sequences.length === 0 || busy) return;
    if (host.state !== 'ready') {
      setHelpOpen(true);
      setNotice(t('notReadyHint'));
      setNoticeTone('warn');
      return;
    }
    const snapshot = fasta;
    const requestScheme = scheme;
    setBusy(true);
    setNotice('');
    setNoticeTone('info');
    setDismissed('');
    try {
      const response = await fetch(`${API}/anarci`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          scheme: requestScheme,
          sequences: parsed.sequences.map((entry) => ({ id: entry.id, name: entry.name, sequence: entry.seq })),
        }),
      });
      const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
      if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
      const results = payload.results ?? [];
      setAnnotation({ scheme: payload.scheme ?? requestScheme, results, sourceFasta: snapshot });
      const ok = results.filter((result) => result.ok);
      if (ok.length === 0) {
        setView('alignment');
        setNotice(payload.error || t('allFailed'));
        setNoticeTone('error');
        return;
      }
      const failed = results.filter((result) => !result.ok);
      if (fastaRef.current === snapshot) setView('numbering');
      if (fastaRef.current === snapshot && !ok.some((result) => result.id === effectiveMaster)) {
        setMasterId(ok[0].id);
        setNotice(`${t('masterPromoted')} ${ok[0].name}`);
        setNoticeTone('warn');
      } else if (fastaRef.current === snapshot && failed.length > 0) {
        setNotice(`${t('annotationErrors')}: ${failed.length}`);
        setNoticeTone('warn');
      }
    } catch (error) {
      setNotice(`${t('annotate')}: ${error.message ?? error}`);
      setNoticeTone('error');
    } finally {
      setBusy(false);
    }
  };

  const copyFasta = async () => {
    try {
      await navigator.clipboard.writeText(CORE.toFasta(parsed.sequences));
      setNotice(t('copied'));
      setNoticeTone('info');
      setTimeout(() => setNotice(''), 1500);
    } catch {
      setNotice('Clipboard unavailable');
      setNoticeTone('error');
    }
  };

  const clearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    onEdit('');
    setAnnotation(null);
    setView('alignment');
    setNotice('');
  };

  const identity = CORE.identityToMaster(rows, effectiveMaster);
  const meanIdentity = rows.length > 1
    ? rows.filter((row) => row.id !== effectiveMaster).reduce((sum, row) => sum + (identity.get(row.id) ?? 0), 0) / Math.max(1, rows.length - 1)
    : 1;
  const failedResults = annotation ? annotation.results.filter((result) => !result.ok) : [];
  const tooLargeRender = rows.length * alignment.columns > 60000;
  const numberingTooLarge = numbering ? numbering.rows.length * numbering.columns.length > 60000 : false;
  const masterMissing = Boolean(masterId) && rows.length > 0 && !rows.some((row) => row.id === masterId);
  const numberingFallback = numbering && !numbering.rows.some((row) => row.id === effectiveMaster) ? numbering.rows[0] : null;
  const masterText = numberingFallback
    ? `${t('masterNotNumbered')} ${numberingFallback.name}`
    : (masterMissing ? `${t('masterMissing')} ${rows[0]?.name ?? ''}` : '');
  let bannerText = '';
  let bannerTone = 'warn';
  if (notice && noticeTone === 'error') {
    bannerText = notice;
    bannerTone = 'error';
  } else if (staleText) {
    bannerText = staleText;
  } else if (masterText) {
    bannerText = masterText;
  } else if (notice) {
    bannerText = notice;
    bannerTone = noticeTone;
  }
  const showBanner = Boolean(bannerText) && dismissed !== bannerText;

  const statusState = host.state;
  const showGrid = rows.length > 0;
  const numberingReady = Boolean(numbering && numbering.rows.length > 0);
  const activeView = view === 'numbering' && numberingReady ? 'numbering' : 'alignment';
  const columns = activeView === 'numbering'
    ? { mode: 'numbering', list: numbering.columns }
    : { mode: 'alignment', list: Array.from({ length: alignment.columns }, (_, index) => ({ pos: index + 1, ins: '' })) };
  const gridRows = activeView === 'numbering' ? numbering.rows : rows;
  const gridMaster = activeView === 'numbering' ? numberingMaster : effectiveMaster;
  const bands = activeView === 'numbering' ? numbering.bands : [];
  const detail = host.detail;
  const canvasBlocked = activeView === 'numbering' ? numberingTooLarge : (tooLarge || tooLargeRender);
  const canvasEmpty = activeView === 'numbering' ? !numberingReady : !showGrid;

  return React.createElement('div', { className: 'msa-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'msa-head' },
      React.createElement('div', { className: 'msa-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'msa-head-actions' },
        React.createElement('button', {
          type: 'button', className: 'msa-btn', onClick: () => setHelpOpen((open) => !open),
          title: t('helpTitle'),
        }, helpOpen ? t('hideHelp') : t('setup')),
        React.createElement(StatusPill, { state: statusState, t, onClick: () => setHelpOpen(true) }),
        React.createElement('button', {
          type: 'button', className: 'msa-btn is-primary',
          onClick: annotate,
          disabled: busy || parsed.sequences.length === 0,
          'aria-busy': busy,
          title: statusState === 'ready' ? t('annotate') : t('annotateHint'),
        }, busy ? t('annotating') : t('annotate')))),

    showBanner && React.createElement('div', {
      className: `msa-banner is-${bannerTone}`,
      role: bannerTone === 'error' ? 'alert' : 'status',
    },
    React.createElement('span', { className: 'msa-banner-text' }, bannerText),
    React.createElement('button', {
      type: 'button', className: 'msa-link', 'aria-label': t('dismiss'),
      onClick: () => setDismissed(bannerText),
    }, t('dismiss'))),

    helpOpen && React.createElement('div', { className: 'msa-help' },
      React.createElement('div', { className: 'msa-help-head' },
        React.createElement('strong', null, t('helpTitle')),
        React.createElement('button', { type: 'button', className: 'msa-link', onClick: () => setHelpOpen(false) }, t('close'))),
      React.createElement('p', null, t('helpIntro')),
      React.createElement('ol', null,
        React.createElement('li', null,
          React.createElement('span', null, t('helpStep1')),
          React.createElement('pre', null, 'pip install anarci\n# hmmscan (HMMER) must be on PATH\n# Linux/macOS: conda install -c bioconda hmmer\n# Windows: build HMMER with Cygwin/MSYS2')),
        React.createElement('li', null,
          React.createElement('span', null, t('helpStep2')),
          React.createElement('pre', null, "- id: msa-studio\n  name: 'dsh-msa-studio'\n  config:\n    pythonPath: C:\\path\\to\\python.exe\n    hmmerPath: C:\\cygwin64\\usr\\local\\bin")),
        React.createElement('li', null, t('helpStep3'))),
      React.createElement('p', null, t('helpNote')),
      detail && React.createElement('div', { className: 'msa-help-status' },
        React.createElement('div', null, `${t('anarciReady')}: ${detail?.anarci?.available ? 'yes' : 'no'}`),
        detail?.anarci?.python && React.createElement('div', null, `python: ${detail.anarci.python}`),
        detail?.anarci?.version && React.createElement('div', null, `ANARCI: ${detail.anarci.version}`),
        detail?.anarci?.error && React.createElement('pre', { className: 'msa-pre-error' }, detail.anarci.error),
        detail?.error && React.createElement('pre', { className: 'msa-pre-error' }, detail.error)),
      React.createElement('button', {
        type: 'button', className: 'msa-btn', onClick: () => setStatusRefresh((value) => value + 1),
      }, t('recheck'))),

    React.createElement('div', { className: 'msa-body' },
      React.createElement('aside', { className: 'msa-side' },
        React.createElement('div', { className: 'msa-side-head' },
          React.createElement('span', null, t('sequences')),
          React.createElement('span', { className: 'msa-count' }, parsed.sequences.length)),
        React.createElement('textarea', {
          className: 'msa-editor',
          value: fasta,
          spellCheck: false,
          onChange: (event) => onEdit(event.target.value),
          'aria-label': t('sequences'),
        }),
        React.createElement('div', { className: 'msa-side-actions' },
          React.createElement('button', { type: 'button', className: 'msa-btn is-small', onClick: () => onEdit(CORE.EXAMPLE_FASTA) }, t('loadExample')),
          React.createElement('button', { type: 'button', className: 'msa-btn is-small', onClick: clearAll }, confirmClear ? t('confirmClear') : t('clear')),
          React.createElement('button', { type: 'button', className: 'msa-btn is-small', onClick: copyFasta, disabled: parsed.sequences.length === 0 }, t('copyFasta'))),
        React.createElement('p', { className: 'msa-hint' }, t('editorHint')),
        parsed.errors.length > 0 && React.createElement('div', { className: 'msa-alert' },
          React.createElement('strong', null, t('parseIssue')),
          parsed.errors.slice(0, 3).map((error, index) => React.createElement('div', { key: index }, error))),
        tooLarge && React.createElement('div', { className: 'msa-alert' }, t('tooMany'))),

      React.createElement('section', { className: 'msa-view' },
        React.createElement('div', { className: 'msa-toolbar' },
          React.createElement('div', { className: 'msa-tabs', role: 'group', 'aria-label': t('alignment') },
            React.createElement('button', {
              type: 'button', 'aria-pressed': activeView === 'alignment',
              className: 'msa-tab' + (activeView === 'alignment' ? ' is-active' : ''),
              onClick: () => setView('alignment'),
            }, t('alignment')),
            React.createElement('button', {
              type: 'button', 'aria-pressed': activeView === 'numbering',
              className: 'msa-tab' + (activeView === 'numbering' ? ' is-active' : ''),
              disabled: !numberingReady,
              title: numberingReady ? t('numbering') : t('annotateHint'),
              onClick: () => setView('numbering'),
            }, t('numbering'))),

          React.createElement('label', { className: 'msa-field' },
            React.createElement('span', null, t('master')),
            React.createElement('select', {
              value: activeView === 'numbering' ? numberingMaster : effectiveMaster,
              onChange: (event) => setMasterId(event.target.value),
            }, (activeView === 'numbering' ? numbering.rows : rows).map((row) => React.createElement('option', { key: row.id, value: row.id }, row.name)))),

          React.createElement('label', { className: 'msa-field' },
            React.createElement('span', null, t('scheme')),
            React.createElement('select', {
              value: settings.scheme,
              onChange: (event) => setSettings({ ...settings, scheme: event.target.value }),
            }, CORE.colorSchemes().map((entry) => React.createElement('option', { key: entry.id, value: entry.id }, entry.label)))),

          React.createElement('label', { className: 'msa-field' },
            React.createElement('span', null, t('numberingScheme')),
            React.createElement('select', {
              value: scheme,
              onChange: (event) => { setDismissed(''); setScheme(event.target.value); },
            }, ['imgt', 'kabat', 'chothia', 'martin'].map((entry) => React.createElement('option', { key: entry, value: entry }, entry.toUpperCase())))),

          React.createElement('label', { className: 'msa-field msa-field-range' },
            React.createElement('span', null, `${t('cellSize')} ${settings.cell}px`),
            React.createElement('input', {
              type: 'range', min: 12, max: 24, step: 1, value: settings.cell,
              onChange: (event) => setSettings({ ...settings, cell: Number(event.target.value) }),
            })),

          React.createElement(Switch, {
            checked: settings.stars, label: t('stars'),
            onChange: (value) => setSettings({ ...settings, stars: value }),
          }),
          React.createElement(Switch, {
            checked: settings.ruler, label: t('ruler'),
            onChange: (value) => setSettings({ ...settings, ruler: value }),
          }),
          React.createElement(Switch, {
            checked: settings.wrap, label: t('wrap'),
            onChange: (value) => setSettings({ ...settings, wrap: value }),
          }),
          hiddenCount > 0 && React.createElement('button', {
            type: 'button', className: 'msa-btn is-small', title: t('showAll'),
            onClick: showAllHidden,
          }, `${t('showAll')} (${hiddenCount})`)),

        React.createElement('div', { className: 'msa-canvas' },
          canvasBlocked
            ? React.createElement('div', { className: 'msa-empty' }, t('tooMany'))
            : canvasEmpty
              ? React.createElement('div', { className: 'msa-empty' },
                React.createElement('strong', null, t('emptyTitle')),
                React.createElement('p', null, t('emptyBody')),
                React.createElement('button', { type: 'button', className: 'msa-btn is-primary', onClick: () => onEdit(CORE.EXAMPLE_FASTA) }, t('loadExample')))
              : React.createElement(Grid, {
                rows: gridRows,
                columns,
                masterId: gridMaster,
                settings: { ...settings, ruler: settings.ruler, onMaster: setMasterId, onHide: hideSequence },
                bands,
                t,
              })),

        activeView === 'numbering' && failedResults.length > 0 && React.createElement('div', {
          className: 'msa-alert msa-alert-inline',
        },
        React.createElement('strong', null, `${t('annotationErrors')} (${failedResults.length})`),
        failedResults.map((result) => React.createElement('div', {
          key: result.id, title: result.error || '',
        }, `${result.name || result.id}: ${result.error || t('notNumbered')}`))),

        activeView === 'numbering' && numbering && React.createElement(CdrTable, { rows: numbering.rows, t }),

        React.createElement('div', { className: 'msa-footer' },
          activeView === 'numbering'
            ? React.createElement('span', null, `${numbering.rows.length}/${parsed.sequences.length} ${t('numbered')} · ${numbering.scheme.toUpperCase()} · ${numbering.columns.length} ${t('columns')}`)
            : React.createElement('span', null, `${parsed.sequences.length} ${t('sequences').toLowerCase()} · ${alignment.columns} ${t('columns')} · ${t('alignedIn')} ${alignment.elapsedMs} ms`),
          activeView === 'alignment' && rows.length > 1 && React.createElement('span', null, `${t('meanIdentity')} ${formatPercent(meanIdentity)}`)))));
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.msa-root {
  display: flex; flex-direction: column; height: 100%; min-height: 0;
  box-sizing: border-box; color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
}
.msa-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.msa-crash {
  margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-label-primary); font-size: 12.5px;
}
.msa-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.msa-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
.msa-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 24px clamp(16px, 3vw, 40px) 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.msa-titles h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.msa-titles p { margin: 5px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.msa-head-actions { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; justify-content: flex-end; }
.msa-btn {
  height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12.5px; cursor: pointer; white-space: nowrap;
}
.msa-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
.msa-btn:disabled { opacity: 0.5; cursor: default; }
.msa-btn.is-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: #fff; }
.msa-banner {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  padding: 9px clamp(16px, 3vw, 40px); font-size: 12px; line-height: 1.5;
  border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
}
.msa-banner.is-error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); }
.msa-banner.is-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.msa-banner-text { min-width: 0; }
.msa-btn.is-small { height: 26px; padding: 0 8px; font-size: 11.5px; }
.msa-link { background: none; border: 0; color: var(--dsw-alias-brand-primary); cursor: pointer; font-size: 12px; padding: 0; }
.msa-pill {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px;
  border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 11.5px; cursor: pointer; white-space: nowrap;
}
.msa-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.msa-pill.is-ok .msa-dot { background: var(--dsw-alias-state-success-primary); }
.msa-pill.is-warn .msa-dot { background: var(--dsw-alias-state-warn-primary); }
.msa-pill.is-bad .msa-dot { background: var(--dsw-alias-state-error-primary); }
.msa-help {
  padding: 14px clamp(16px, 3vw, 40px) 16px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); font-size: 12.5px; color: var(--dsw-alias-label-secondary);
  line-height: 1.65; max-height: 42vh; overflow: auto;
}
.msa-help-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; color: var(--dsw-alias-label-primary); }
.msa-help p { margin: 6px 0; }
.msa-help ol { margin: 6px 0 6px 18px; padding: 0; }
.msa-help li { margin: 4px 0; }
.msa-help pre {
  margin: 6px 0; padding: 8px 10px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); overflow: auto; font-size: 11.5px; color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.msa-pre-error { color: var(--dsw-alias-state-error-primary); white-space: pre-wrap; }
.msa-help-status { margin: 8px 0; font-size: 11.5px; }
.msa-body { flex: 1; min-height: 0; display: flex; }
.msa-side {
  width: 320px; flex: none; display: flex; flex-direction: column; gap: 8px;
  padding: 12px; border-right: 1px solid var(--dsw-alias-border-l1);
  min-height: 0; box-sizing: border-box; overflow: auto;
}
.msa-side-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.msa-count { font-variant-numeric: tabular-nums; }
.msa-editor {
  flex: 1; min-height: 120px; resize: none; width: 100%; box-sizing: border-box;
  padding: 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px; line-height: 1.55; outline: none;
}
.msa-editor:focus-visible { border-color: var(--dsw-alias-brand-primary); outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.msa-side-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.msa-hint { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.msa-alert {
  padding: 8px 10px; border-radius: 8px; font-size: 11.5px; line-height: 1.5;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-label-primary); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
}
.msa-alert-inline { margin: 8px 14px 0; max-height: 84px; overflow: auto; }
.msa-view { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.msa-toolbar {
  display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap;
  padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.msa-tabs { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); gap: 2px; }
.msa-tab {
  height: 26px; padding: 0 10px; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); font-size: 12px; cursor: pointer;
}
.msa-tab.is-active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,0.12); }
.msa-tab:disabled { opacity: 0.45; cursor: default; }
.msa-field { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.msa-field select {
  height: 26px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 11.5px; padding: 0 4px;
  max-width: 170px;
}
.msa-field-range input { width: 90px; accent-color: var(--dsw-alias-brand-primary); }
.msa-switch {
  display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary);
  cursor: pointer; user-select: none; background: none; border: 0; padding: 0; font-family: inherit;
}
.msa-switch-track {
  width: 28px; height: 16px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); position: relative; transition: background 120ms ease;
}
.msa-switch-thumb {
  position: absolute; top: 1px; left: 1px; width: 12px; height: 12px; border-radius: 50%;
  background: var(--dsw-alias-label-secondary); transition: transform 120ms ease;
}
.msa-switch[aria-checked="true"] .msa-switch-track { background: var(--dsw-alias-brand-primary); border-color: transparent; }
.msa-switch[aria-checked="true"] .msa-switch-thumb { transform: translateX(12px); background: #fff; }
.msa-canvas { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.msa-scroll { flex: 1; min-height: 0; overflow: auto; }
.msa-scroll.is-wrap { overflow: auto; }
.msa-scroll.is-wrap .msa-grid.is-block { margin-bottom: 14px; }
.msa-scroll.is-wrap .msa-grid.is-block:last-child { margin-bottom: 0; }
.msa-scroll.is-wrap .msa-ruler-row,
.msa-scroll.is-wrap .msa-band-row { position: static; }
.msa-scroll.is-wrap .msa-name { position: static; }
.msa-grid {
  width: max-content; min-width: 100%; padding-bottom: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.msa-row { display: flex; align-items: stretch; height: max(18px, calc(var(--msa-cell) + 4px)); }
.msa-name {
  position: sticky; left: 0; z-index: 2; flex: none; width: var(--msa-name);
  display: flex; align-items: center; gap: 4px; padding: 0 4px 0 6px;
  background: var(--dsw-alias-bg-base); border-right: 1px solid var(--dsw-alias-border-l1);
  font-family: inherit; font-size: 12px; color: var(--dsw-alias-label-primary);
  box-sizing: border-box; overflow: hidden;
}
.msa-name:hover { background: var(--dsw-alias-bg-layer-1); }
.msa-name-btn {
  display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; height: 100%;
  background: none; border: 0; padding: 0; color: inherit; font: inherit;
  text-align: left; cursor: pointer; overflow: hidden;
}
.msa-eye {
  flex: none; width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 4px; padding: 0; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.msa-eye:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.msa-eye:disabled { opacity: 0.3; cursor: default; }
.msa-name-head { cursor: default; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); font-family: inherit; font-size: 12px; }
.msa-name-head:hover { background: var(--dsw-alias-bg-layer-1); }
.msa-star { color: var(--dsw-alias-brand-primary); font-size: 12px; flex: none; }
.msa-name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
.msa-chip { flex: none; padding: 1px 4px; border-radius: 4px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 12px; }
.msa-pct { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; }
.msa-row.is-master .msa-name { box-shadow: inset 3px 0 0 var(--dsw-alias-brand-primary); }
.msa-cell {
  flex: none; width: var(--msa-cell); height: 100%; display: flex; align-items: center; justify-content: center;
  font-size: 12px;
  color: var(--dsw-alias-label-primary); border-radius: 2px;
}
.msa-cell.is-gap { color: var(--dsw-alias-state-idle-primary); }
.msa-cell.is-star { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.msa-char { display: inline-block; line-height: 1; transform-origin: center; transition: transform 70ms ease; }
.msa-cell[data-msa-cell]:hover { position: relative; z-index: 7; }
.msa-cell[data-msa-cell]:hover .msa-char {
  font-weight: 700;
  transform: scale(1.7);
  text-shadow: 0 0 3px var(--dsw-alias-bg-base);
}
.msa-tooltip {
  position: fixed; display: none; z-index: 9999; pointer-events: none;
  padding: 4px 8px; border-radius: 6px; font-size: 12px; line-height: 1.5;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
  white-space: nowrap; max-width: 360px; overflow: hidden; text-overflow: ellipsis;
}
.msa-ruler-row { height: 22px; position: sticky; top: 0; z-index: 4; background: var(--dsw-alias-bg-layer-1); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.msa-ruler-cell { font-size: 12px; color: var(--dsw-alias-label-secondary); align-items: flex-end; padding-bottom: 2px; }
.msa-band-row { height: 18px; position: sticky; top: 22px; z-index: 3; background: var(--dsw-alias-bg-layer-1); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.msa-band-cell { border-radius: 0; }
.msa-band-1 { background: color-mix(in srgb, #d98fc9 55%, transparent); }
.msa-band-2 { background: color-mix(in srgb, #7fa6d9 55%, transparent); }
.msa-band-3 { background: color-mix(in srgb, #e8a33d 55%, transparent); }
.msa-band-legend { display: inline-flex; gap: 4px; font-size: 12px; }
.msa-swatch { padding: 1px 4px; border-radius: 3px; color: #16181d; font-size: 12px; }
.msa-swatch-1 { background: #d98fc9; }
.msa-swatch-2 { background: #7fa6d9; }
.msa-swatch-3 { background: #e8a33d; }
.msa-diff-row { height: 14px; border-top: 1px solid var(--dsw-alias-border-l1); margin-top: 4px; }
.msa-diff-cell { align-items: flex-end; }
.msa-diff-bar {
  display: block; width: 70%; height: 3px; border-radius: 2px; margin: 0 auto 2px;
  background: var(--dsw-alias-state-error-primary);
}
.msa-empty {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 13px; text-align: center; padding: 24px;
}
.msa-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.msa-empty p { margin: 0 0 8px; }
.msa-footer {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 6px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary); min-height: 28px; box-sizing: border-box;
}
.msa-notice { color: var(--dsw-alias-label-primary); }
.msa-table-wrap { border-top: 1px solid var(--dsw-alias-border-l1); padding: 8px 14px 12px; overflow: auto; max-height: 30vh; flex: none; }
.msa-table-title { font-size: 11px; color: var(--dsw-alias-label-secondary); margin: 0 0 4px; }
.msa-table { border-collapse: collapse; font-size: 11.5px; width: 100%; }
.msa-table th, .msa-table td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top; }
.msa-table th { color: var(--dsw-alias-label-secondary); font-weight: 500; font-size: 10.5px; }
.msa-td-name { max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.msa-td-seq { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; word-break: break-all; }
@media (max-width: 820px) {
  .msa-body { flex-direction: column; }
  .msa-side { width: auto; height: auto; max-height: 46vh; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
}
`;

/* ------------------------------------------------------------------ *
 * Plugin wiring
 * ------------------------------------------------------------------ */

function apply(ctx) {
  pluginContext = ctx;
  const t = translate;
  reportDiagnostic({ event: 'apply' });
  ctx.effect(() => {
    const onError = (event) => reportDiagnostic({
      event: 'window-error',
      message: String(event?.error?.stack || event?.message || 'unknown error'),
    });
    const onRejection = (event) => reportDiagnostic({
      event: 'unhandled-rejection',
      message: String(event?.reason?.stack || event?.reason || 'unknown rejection'),
    });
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
    order: 20,
    label: () => t('panel'),
  }, SidebarIcon));
}
