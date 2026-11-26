/**
 * Protein properties — browser half.
 *
 * A main-column workbench: FASTA on top and TSV underneath on the left, the
 * five-column result table on the right.  The core is `src/protparam.js`, which
 * is inlined into client.js by scripts/build.mjs; nothing leaves this tab.
 */

const PANEL_ID = 'protparam';
const STORAGE_KEY = 'dsh.protparam.v1';
const MAX_RENDER_ROWS = 500;

const DICT = {
  en: {
    panel: 'Properties',
    title: 'Protein properties',
    subtitle: 'Paste FASTA (one molecule per record) or TSV (Comment / ID / H / L / M / N; one row per molecule) to compute residue count, molecular weight, isoelectric point and A280 absorbance as you type.',
    fastaTitle: 'FASTA',
    fastaSub: 'One record = one molecule (single chain)',
    fastaHint: 'Starts with >; wrapped lines and blank lines are joined; # comment lines are ignored.',
    fastaPlaceholder: '>Ubiquitin\nMQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG',
    fastaCount: '{records} records · {residues} aa',
    tsvTitle: 'TSV',
    tsvSub: 'Comment, ID, H/L/M/N; one row = one molecule',
    tsvHint: 'Tab separated; H/L/M/N hold chain sequences and may be empty. MW/Num_AA add up, pI covers the whole molecule.',
    tsvPlaceholder: 'Comment\tID\tH\tL\tM\tN\nNirsevimab\tEX001\tQVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADESTDTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS\tDIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTISSLQPEDVATYYCQQYDNLPLTFGGGTKVEIK\t\t',
    tsvCount: '{molecules} molecules · {chains} chains',
    example: 'Load example',
    exampleConfirm: 'Replace the current text with the example?',
    clear: 'Clear',
    clearConfirm: 'Click again to clear',
    copy: 'Copy table',
    copied: 'Copied {count} row(s) as TSV',
    copiedPartial: 'Copied {count} row(s) as TSV; {failed} had no result',
    copyFailed: 'Clipboard unavailable — select the table and copy it manually',
    download: 'Download CSV',
    downloaded: 'Download started: {name}',
    downloadFailed: 'The browser blocked the download',
    statMolecules: '{count} molecules',
    statChains: '{count} chains',
    statResidues: '{count} aa',
    statFailed: '{count} failed',
    tableRegion: 'Results table',
    chainShort: '{count} chains',
    chainWord: 'chain',
    chainTitle: 'Chains: {chains}',
    sourceFasta: 'FASTA input',
    sourceTsv: 'TSV input',
    caption: 'MW in Da (average mass) · PI is the Bjellqvist theoretical isoelectric point · Abs columns are A280 of a 0.1 % (1 g/L) solution; Non-Reduced assumes every Cys is in a cystine, Reduced assumes every Cys is reduced',
    hintId: 'Molecule or record identifier',
    hintNumAa: 'Residue count; summed across chains for a multi-chain molecule',
    hintMw: 'Average molecular weight in Da; summed across chains',
    hintPi: 'Theoretical isoelectric point; for multiple chains, the pH of zero net charge of the whole molecule',
    hintAbsNonReduced: 'A280 of a 0.1 % (1 g/L) solution assuming all Cys form cystines (adds 125 per disulfide bond)',
    hintAbsReduced: 'A280 of a 0.1 % (1 g/L) solution with every cysteine reduced',
    emptyTitle: 'Paste a sequence to start',
    emptyBody: 'Each FASTA record becomes one molecule. In TSV, rows sharing an ID are merged as chains and evaluated as one molecule. Results update as you type.',
    noResultTitle: 'Nothing computable yet',
    noResultBody: 'The input has content but no usable sequence. Check the notes below.',
    notes: 'Notes',
    moreNotes: '{count} more note(s) are not shown.',
    tooManyRows: 'Showing the first {shown} of {total} rows; copy and download still include every row.',
    privacy: 'Everything runs in this browser and sequences are never uploaded. The inputs are kept in local storage so they survive a reload.',
    crashTitle: 'The protein properties panel failed to render',
    crashBody: 'Send the details below to the assistant, or reload the page.',
    reload: 'Reload page',
    errorInvalid: 'Not computed: unsupported residue(s) {letters}',
    errorEmpty: 'Not computed: no sequence',
    errorNoSequences: 'Not computed: no usable chain',
    warnCleaned: '{source}: removed {parts} from the sequence text.',
    warnCleanedStop: '{count} stop codon(s)',
    warnCleanedGap: '{count} gap character(s)',
    warnCleanedDigit: '{count} digit(s)',
    warnCleanedOther: '{count} other character(s)',
    warnCleanedJoin: ', ',
    warnStrayLines: '{count} sequence line(s) before the first header were ignored.',
    warnMissingId: '{count} FASTA header(s) had no ID and were named automatically.',
    warnDuplicateIds: 'Repeated FASTA IDs: {ids}',
    warnEmptySequence: 'Record {id} has no sequence.',
    warnEmptySequenceRows: '{count} TSV row(s) have no sequence and were skipped (first: {id}).',
    warnInvalidResidues: '{target} contains unsupported residue letter(s): {letters}; this row was not computed.',
    warnHeaderColumns: 'The TSV header needs Comment / ID / H / L / M / N columns (or an ID / Chain / Sequence long table).',
    warnTooFewColumns: 'Each TSV row needs at least an ID and a sequence; the wide layout is Comment / ID / H / L / M / N.',
    warnExtraColumns: '{count} extra column(s) per TSV row were ignored.',
    warnEmptyId: '{count} TSV row(s) have no ID and were skipped.',
    warnMissingSequence: '{count} TSV row(s) are missing the sequence cell and were skipped.',
    warnNoChains: '{count} molecule row(s) have no non-empty H/L/M/N cell (first: {id}).',
    warnEmptyChainCells: '{count} chain cell(s) had no residues (first: {id}/{chain}).',
    warnRepeatedMolecules: 'IDs on multiple rows had their chains combined: {ids}',
    warnDuplicateChains: 'Repeated chain names in one molecule: {ids} (counted as separate chains)',
    warnMassOnly: '{id}: {letters} is included in MW but not in pI/Abs.',
  },
  zh: {
    panel: '理化性质',
    title: '蛋白质理化性质',
    subtitle: '粘贴 FASTA（每条记录＝一个分子）或 TSV（注释 / ID / H / L / M / N，一行一个分子），实时计算残基数、分子量、等电点与 A280 吸光度。',
    fastaTitle: 'FASTA',
    fastaSub: '每条记录 = 一个分子（单链）',
    fastaHint: '以 > 开头；折行与空行会自动拼接；# 开头的注释行自动忽略。',
    fastaPlaceholder: '>Ubiquitin\nMQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG',
    fastaCount: '{records} 条记录 · {residues} aa',
    tsvTitle: 'TSV',
    tsvSub: '注释、ID、H/L/M/N；同一行是一个分子',
    tsvHint: '制表符分隔；H/L/M/N 为各链序列，可留空。MW/残基数求和，pI 按整体计算。',
    tsvPlaceholder: '注释\tID\tH\tL\tM\tN\nNirsevimab\tEX001\tQVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADESTDTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS\tDIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTISSLQPEDVATYYCQQYDNLPLTFGGGTKVEIK\t\t',
    tsvCount: '{molecules} 个分子 · {chains} 条链',
    example: '载入示例',
    exampleConfirm: '用示例替换当前内容？',
    clear: '清空',
    clearConfirm: '再点一次清空',
    copy: '复制表格',
    copied: '已复制 {count} 行（TSV）',
    copiedPartial: '已复制 {count} 行（TSV），其中 {failed} 行未计算',
    copyFailed: '剪贴板不可用，请手动选中表格复制',
    download: '下载 CSV',
    downloaded: '已开始下载：{name}',
    downloadFailed: '浏览器阻止了下载',
    statMolecules: '{count} 个分子',
    statChains: '{count} 条链',
    statResidues: '{count} aa',
    statFailed: '{count} 未计算',
    tableRegion: '结果表',
    chainShort: '{count} 链',
    chainWord: '链',
    chainTitle: '链：{chains}',
    sourceFasta: 'FASTA 输入',
    sourceTsv: 'TSV 输入',
    caption: 'MW：道尔顿（平均质量）· PI：Bjellqvist 理论等电点 · Abs：0.1 %（1 g/L）溶液在 280 nm 的吸光度；Non-Reduced 按 Cys 全部形成二硫键计算，Reduced 按 Cys 全部还原计算',
    hintId: '分子或记录编号',
    hintNumAa: '氨基酸残基数；多链分子为各链之和',
    hintMw: '平均分子量（Da）；多链分子为各链之和',
    hintPi: '理论等电点；多链分子为整体净电荷为零时的 pH',
    hintAbsNonReduced: '按 Cys 全部形成二硫键计算（每条二硫键 +125）',
    hintAbsReduced: '按 Cys 全部还原计算',
    emptyTitle: '粘贴序列即可开始',
    emptyBody: 'FASTA 的每条记录算一个分子；TSV 中相同 ID 的多行按链合并、整体计算。结果随输入实时更新。',
    noResultTitle: '没有可计算的结果',
    noResultBody: '输入有内容，但没有可用的序列。请查看下方提示。',
    notes: '提示',
    moreNotes: '另有 {count} 条提示未显示。',
    tooManyRows: '仅显示前 {shown} 行（共 {total} 行）；复制与下载仍包含全部数据。',
    privacy: '全部计算在本机浏览器内完成，序列不会上传；输入保存在浏览器本地存储中，刷新后仍在。',
    crashTitle: '理化性质面板渲染失败',
    crashBody: '请把下面的信息发给助手，或刷新页面重试。',
    reload: '刷新页面',
    errorInvalid: '未计算：含不支持的残基 {letters}',
    errorEmpty: '未计算：没有序列',
    errorNoSequences: '未计算：没有可用的链',
    warnCleaned: '{source}：已自动移除序列中的 {parts}。',
    warnCleanedStop: '{count} 个终止符 *',
    warnCleanedGap: '{count} 个间隔符 -/.',
    warnCleanedDigit: '{count} 个数字',
    warnCleanedOther: '{count} 个其他字符',
    warnCleanedJoin: '、',
    warnStrayLines: '首个标题之前的 {count} 行序列已忽略。',
    warnMissingId: '{count} 个 FASTA 标题没有编号，已自动命名。',
    warnDuplicateIds: 'FASTA 编号重复：{ids}',
    warnEmptySequence: '记录 {id} 没有序列。',
    warnEmptySequenceRows: '{count} 行 TSV 没有序列，已跳过（首个：{id}）。',
    warnInvalidResidues: '{target} 含不支持的残基字母：{letters}，该行未计算。',
    warnHeaderColumns: 'TSV 表头需要「注释 / ID / H / L / M / N」列（或 ID / Chain / Sequence 长表）。',
    warnTooFewColumns: 'TSV 每行至少需要 ID 与序列；宽表格式为「注释 / ID / H / L / M / N」。',
    warnExtraColumns: '每行有 {count} 个多余列，已忽略。',
    warnEmptyId: '{count} 行没有 ID，已跳过。',
    warnMissingSequence: '{count} 行缺少序列单元格，已跳过。',
    warnNoChains: '有 {count} 个分子的 H/L/M/N 列全为空（首个：{id}）。',
    warnEmptyChainCells: '有 {count} 个链单元格没有有效残基（首个：{id}/{chain}）。',
    warnRepeatedMolecules: 'ID 出现在多行，链已合并：{ids}',
    warnDuplicateChains: '同一分子内链名重复：{ids}（按多条链分别求和）',
    warnMassOnly: '{id}：{letters} 只计入分子量，不参与 pI/Abs。',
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

function translate(key, params) {
  const dict = DICT[currentLanguage()] ?? DICT.zh;
  const template = typeof dict[key] === 'string'
    ? dict[key]
    : typeof DICT.en[key] === 'string' ? DICT.en[key] : key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (
    params[name] === undefined || params[name] === null ? match : String(params[name])
  ));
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

function describeWarning(item) {
  const params = item.params ?? {};
  switch (item.code) {
    case 'cleaned': {
      const parts = [];
      if (params.stop) parts.push(translate('warnCleanedStop', { count: params.stop }));
      if (params.gap) parts.push(translate('warnCleanedGap', { count: params.gap }));
      if (params.digit) parts.push(translate('warnCleanedDigit', { count: params.digit }));
      if (params.other) parts.push(translate('warnCleanedOther', { count: params.other }));
      return translate('warnCleaned', {
        source: params.source ?? '',
        parts: parts.join(translate('warnCleanedJoin')),
      });
    }
    case 'stray-lines':
      return translate('warnStrayLines', params);
    case 'missing-id':
      return translate('warnMissingId', params);
    case 'duplicate-ids':
      return translate('warnDuplicateIds', params);
    case 'empty-sequence':
      return translate('warnEmptySequence', params);
    case 'empty-sequence-rows':
      return translate('warnEmptySequenceRows', params);
    case 'invalid-residues': {
      const target = params.chain ? `${params.id}/${params.chain}` : params.id;
      return translate('warnInvalidResidues', { target, letters: params.letters ?? '' });
    }
    case 'header-missing-columns':
      return translate('warnHeaderColumns');
    case 'too-few-columns':
      return translate('warnTooFewColumns');
    case 'extra-columns':
      return translate('warnExtraColumns', params);
    case 'empty-id':
      return translate('warnEmptyId', params);
    case 'missing-sequence':
      return translate('warnMissingSequence', params);
    case 'no-chains':
      return translate('warnNoChains', params);
    case 'empty-chain-cells':
      return translate('warnEmptyChainCells', params);
    case 'repeated-molecules':
      return translate('warnRepeatedMolecules', params);
    case 'duplicate-chains':
      return translate('warnDuplicateChains', params);
    case 'mass-only-residues':
      return translate('warnMassOnly', params);
    default:
      return item.message;
  }
}

function rowErrorText(error) {
  if (!error) return '';
  if (error.code === 'invalid-residues') {
    return translate('errorInvalid', { letters: error.params?.letters ?? '' });
  }
  if (error.code === 'empty-sequence') {
    return translate('errorEmpty');
  }
  if (error.code === 'no-sequences') {
    return translate('errorNoSequences');
  }
  return error.code;
}

function chainTitle(row) {
  const chains = row.chains
    .map((chain, index) => {
      const name = chain.name || `${translate('chainWord')} ${index + 1}`;
      return `${name} (${chain.length} aa)`;
    })
    .join(' · ');
  return translate('chainTitle', { chains });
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
    // A browser that refuses storage still computes normally.
  }
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function fileStamp() {
  const now = new Date();
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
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
 * Example
 * ------------------------------------------------------------------ */

function exampleFasta() {
  return `>Ubiquitin
MQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG
>Lysozyme
KVFGRCELAAAMKRHGLDNYRGYSLGNWVCAAKFESNFNTQATNRNTDGSTDYGILQINSRWWCNDGRTPGSRNLCNIPCSALLSSDITASVNCAKKIVSDGNGMNAWVAWRNRCKGTDVQAWIRGCRL
`;
}

function exampleTsv() {
  const comment = currentLanguage() === 'zh' ? '注释' : 'Comment';
  const heavy = 'QVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADESTDTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS';
  const light = 'DIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTISSLQPEDVATYYCQQYDNLPLTFGGGTKVEIK';
  return `${comment}\tID\tH\tL\tM\tN
Nirsevimab\tEX001\t${heavy}\t${light}\t\t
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
      return React.createElement('div', { className: 'spp-crash' },
        React.createElement('style', null, CSS),
        React.createElement('h2', null, translate('crashTitle')),
        React.createElement('p', null, translate('crashBody')),
        React.createElement('pre', null, String(this.state.error?.stack || this.state.error)),
        React.createElement('button', {
          type: 'button',
          className: 'spp-btn',
          onClick: () => location.reload(),
        }, translate('reload')));
    }
    return React.createElement(Page, this.props);
  }
}

/* ------------------------------------------------------------------ *
 * Sidebar icon
 * ------------------------------------------------------------------ */

function SidebarIcon({ size = 20 }) {
  return React.createElement('svg', {
    width: size,
    height: size,
    viewBox: '0 0 20 20',
    fill: 'none',
    'aria-hidden': true,
    focusable: false,
    style: { display: 'block' },
  },
  React.createElement('path', {
    d: 'M7.2 2.6h5.6v4.1l4.6 8.6a1.7 1.7 0 0 1-1.5 2.5H4.1a1.7 1.7 0 0 1-1.5-2.5l4.6-8.6V2.6Z',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinejoin: 'round',
  }),
  React.createElement('path', {
    d: 'M5.9 2.6h8.2',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
  }),
  React.createElement('path', {
    d: 'M6.2 13.6c1.4-1.1 2.9 1.1 4.3 0s2.2-.6 3.1 0',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
  }));
}

/* ------------------------------------------------------------------ *
 * Small view pieces
 * ------------------------------------------------------------------ */

function InputCard({ id, title, sub, hint, count, value, placeholder, onChange, error }) {
  return React.createElement('div', { className: 'spp-card' },
    React.createElement('div', { className: 'spp-card-head' },
      React.createElement('label', { className: 'spp-card-title', htmlFor: id }, title),
      count ? React.createElement('span', { className: 'spp-card-count' }, count) : null),
    React.createElement('p', { className: 'spp-card-sub' }, sub),
    React.createElement('textarea', {
      id,
      className: 'spp-editor',
      value,
      placeholder,
      spellCheck: false,
      autoComplete: 'off',
      onChange: (event) => onChange(event.target.value),
      'aria-label': title,
    }),
    error
      ? React.createElement('p', { className: 'spp-card-error', role: 'alert' }, error)
      : null,
    React.createElement('p', { className: 'spp-card-hint' }, hint));
}

function ErrorMark() {
  return React.createElement('span', { className: 'spp-error' },
    React.createElement('svg', {
      width: 12,
      height: 12,
      viewBox: '0 0 12 12',
      fill: 'none',
      'aria-hidden': true,
      focusable: false,
    },
    React.createElement('circle', { cx: 6, cy: 6, r: 5.2, stroke: 'currentColor', strokeWidth: 1.4 }),
    React.createElement('path', { d: 'M6 3.4v3.1', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
    React.createElement('circle', { cx: 6, cy: 8.6, r: 0.75, fill: 'currentColor' })));
}

function MetricCell({ value, digits, title }) {
  return React.createElement('td', {
    className: 'spp-num',
    title: value === null || value === undefined ? undefined : title,
  }, value === null || value === undefined ? '—' : value.toFixed(digits));
}

function Warnings({ items }) {
  const shown = items.slice(0, 80);
  return React.createElement('div', { className: 'spp-warnings' },
    React.createElement('span', { className: 'spp-warnings-title' }, `${translate('notes')} · ${items.length}`),
    React.createElement('ul', null, shown.map((item, index) =>
      React.createElement('li', {
        key: index,
        className: `is-${item.level === 'error' ? 'error' : item.level === 'warn' ? 'warn' : 'info'}`,
      }, describeWarning(item)))),
    items.length > shown.length
      ? React.createElement('p', { className: 'spp-more' }, translate('moreNotes', { count: items.length - shown.length }))
      : null);
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

function Page() {
  const t = translate;
  useLocaleRevision();

  const stored = React.useMemo(() => readStored(), []);
  const [fasta, setFasta] = React.useState(() => (stored && typeof stored.fasta === 'string' ? stored.fasta : ''));
  const [tsv, setTsv] = React.useState(() => (stored && typeof stored.tsv === 'string' ? stored.tsv : ''));
  const [status, setStatus] = React.useState({ tone: 'info', text: '' });
  const [armed, setArmed] = React.useState(null);

  const deferredFasta = React.useDeferredValue(fasta);
  const deferredTsv = React.useDeferredValue(tsv);
  const result = React.useMemo(
    () => CORE.analyzeAll(deferredFasta, deferredTsv),
    [deferredFasta, deferredTsv],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => writeStored({ fasta, tsv }), 400);
    return () => clearTimeout(timer);
  }, [fasta, tsv]);

  const flash = (tone, message) => {
    setStatus({ tone, text: message });
    if (tone === 'ok' || tone === 'warn') {
      setTimeout(() => {
        setStatus((current) => (current.text === message ? { tone: 'info', text: '' } : current));
      }, 3000);
    }
  };

  const hasRows = result.rows.length > 0;
  const hasInput = deferredFasta.trim().length > 0 || deferredTsv.trim().length > 0;
  const fastaStats = result.stats.bySource.fasta;
  const tsvStats = result.stats.bySource.tsv;
  const failed = result.stats.molecules - result.stats.computed;
  const fatalTsv = result.warnings.find((item) => item.level === 'error');
  const rows = result.rows.slice(0, MAX_RENDER_ROWS);
  const hiddenRows = result.rows.length - rows.length;

  const copyTable = async () => {
    const ok = await copyToClipboard(CORE.toTsv(result.rows));
    if (!ok) {
      flash('error', t('copyFailed'));
      return;
    }
    flash(
      failed > 0 ? 'warn' : 'ok',
      failed > 0
        ? t('copiedPartial', { count: result.rows.length, failed })
        : t('copied', { count: result.rows.length }),
    );
  };

  const downloadCsv = () => {
    const name = `protein-properties-${fileStamp()}.csv`;
    const blob = new Blob(['\uFEFF', CORE.toCsv(result.rows)], { type: 'text/csv;charset=utf-8' });
    const ok = saveBlob(blob, name);
    flash(ok ? 'ok' : 'error', ok ? t('downloaded', { name }) : t('downloadFailed'));
  };

  const loadExample = () => {
    if ((fasta.trim().length > 0 || tsv.trim().length > 0) && armed !== 'example') {
      setArmed('example');
      setTimeout(() => setArmed((current) => (current === 'example' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setFasta(exampleFasta());
    setTsv(exampleTsv());
    flash('info', '');
  };

  const clearAll = () => {
    if (armed !== 'clear') {
      setArmed('clear');
      setTimeout(() => setArmed((current) => (current === 'clear' ? null : current)), 3000);
      return;
    }
    setArmed(null);
    setFasta('');
    setTsv('');
    flash('info', '');
  };

  const headers = [
    { label: 'ID', hint: t('hintId'), className: '' },
    { label: 'Num_AA', hint: t('hintNumAa'), className: 'spp-num' },
    { label: 'MW', hint: t('hintMw'), className: 'spp-num' },
    { label: 'PI', hint: t('hintPi'), className: 'spp-num' },
    { label: 'Abs (Non-Reduced)', hint: t('hintAbsNonReduced'), className: 'spp-num' },
    { label: 'Abs (Reduced)', hint: t('hintAbsReduced'), className: 'spp-num' },
  ];

  const renderRow = (row) => React.createElement('tr', { key: row.key },
    React.createElement('td', { className: 'spp-idcell' },
      React.createElement('div', { className: 'spp-idwrap' },
        React.createElement('span', {
          className: `spp-src is-${row.source}`,
          title: t(row.source === 'fasta' ? 'sourceFasta' : 'sourceTsv'),
        }, row.source.toUpperCase()),
        React.createElement('span', {
          className: 'spp-idtext',
          title: row.comment ? `${row.id} · ${row.comment}` : row.id,
        }, row.id),
        row.chains.length > 1
          ? React.createElement('span', { className: 'spp-chaincount', title: chainTitle(row) },
            t('chainShort', { count: row.chains.length }))
          : null,
        row.error
          ? React.createElement('span', {
            className: 'spp-errorwrap',
            title: rowErrorText(row.error),
            'aria-label': rowErrorText(row.error),
            role: 'img',
          }, ErrorMark())
          : null)),
    React.createElement('td', { className: 'spp-num', title: `${row.numAa} aa` }, String(row.numAa)),
    React.createElement(MetricCell, {
      value: row.mw,
      digits: 2,
      title: `${row.mw === null ? '' : row.mw.toFixed(4)} Da`,
    }),
    React.createElement(MetricCell, {
      value: row.pi,
      digits: 2,
      title: `pH ${row.pi === null ? '' : row.pi.toFixed(4)}`,
    }),
    React.createElement(MetricCell, {
      value: row.absNonReduced,
      digits: 3,
      title: row.absNonReduced === null ? '' : row.absNonReduced.toFixed(6),
    }),
    React.createElement(MetricCell, {
      value: row.absReduced,
      digits: 3,
      title: row.absReduced === null ? '' : row.absReduced.toFixed(6),
    }));

  const table = React.createElement('table', { className: 'spp-table' },
    React.createElement('thead', null,
      React.createElement('tr', null, headers.map((header) => React.createElement('th', {
        key: header.label,
        scope: 'col',
        className: header.className,
        title: header.hint,
      }, header.label)))),
    React.createElement('tbody', null, rows.map(renderRow)));

  const emptyView = React.createElement('div', { className: 'spp-empty' },
    React.createElement('strong', null, hasInput ? t('noResultTitle') : t('emptyTitle')),
    React.createElement('p', null, hasInput ? t('noResultBody') : t('emptyBody')),
    hasInput
      ? null
      : React.createElement('button', {
        type: 'button',
        className: 'spp-btn',
        onClick: loadExample,
      }, t('example')));

  return React.createElement('div', { className: 'spp-root' },
    React.createElement('style', null, CSS),

    React.createElement('header', { className: 'spp-head' },
      React.createElement('div', { className: 'spp-titles' },
        React.createElement('h1', null, t('title')),
        React.createElement('p', null, t('subtitle'))),
      React.createElement('div', { className: 'spp-head-actions' },
        React.createElement('button', {
          type: 'button',
          className: `spp-btn${armed === 'example' ? ' is-armed' : ''}`,
          onClick: loadExample,
        }, armed === 'example' ? t('exampleConfirm') : t('example')),
        React.createElement('button', {
          type: 'button',
          className: `spp-btn${armed === 'clear' ? ' is-armed' : ''}`,
          onClick: clearAll,
        }, armed === 'clear' ? t('clearConfirm') : t('clear')))),

    React.createElement('div', { className: 'spp-body' },
      React.createElement('aside', { className: 'spp-inputs' },
        React.createElement(InputCard, {
          id: 'spp-fasta',
          title: t('fastaTitle'),
          sub: t('fastaSub'),
          hint: t('fastaHint'),
          count: fastaStats.molecules > 0
            ? t('fastaCount', { records: fastaStats.molecules, residues: fastaStats.residues })
            : '',
          value: fasta,
          placeholder: t('fastaPlaceholder'),
          onChange: setFasta,
        }),
        React.createElement(InputCard, {
          id: 'spp-tsv',
          title: t('tsvTitle'),
          sub: t('tsvSub'),
          hint: t('tsvHint'),
          count: tsvStats.molecules > 0
            ? t('tsvCount', { molecules: tsvStats.molecules, chains: tsvStats.chains })
            : '',
          value: tsv,
          placeholder: t('tsvPlaceholder'),
          onChange: setTsv,
          error: fatalTsv ? describeWarning(fatalTsv) : '',
        })),

      React.createElement('section', { className: 'spp-output' },
        React.createElement('div', { className: 'spp-toolbar' },
          React.createElement('div', { className: 'spp-stats' },
            React.createElement('span', { className: 'spp-stat' }, t('statMolecules', { count: result.stats.molecules })),
            React.createElement('span', { className: 'spp-stat' }, t('statChains', { count: result.stats.chains })),
            React.createElement('span', { className: 'spp-stat' }, t('statResidues', { count: result.stats.residues })),
            failed > 0
              ? React.createElement('span', { className: 'spp-stat is-error' }, t('statFailed', { count: failed }))
              : null),
          React.createElement('div', { className: 'spp-actions' },
            React.createElement('button', {
              type: 'button',
              className: 'spp-btn is-primary',
              onClick: copyTable,
              disabled: !hasRows,
            }, t('copy')),
            React.createElement('button', {
              type: 'button',
              className: 'spp-btn',
              onClick: downloadCsv,
              disabled: !hasRows,
            }, t('download')),
            React.createElement('span', {
              className: `spp-status is-${status.tone}`,
              role: 'status',
              'aria-live': 'polite',
            }, status.text))),

        React.createElement('p', { className: 'spp-caption' }, t('caption')),

        React.createElement('div', {
          className: 'spp-table-wrap',
          role: hasRows ? 'region' : undefined,
          'aria-label': hasRows ? t('tableRegion') : undefined,
          tabIndex: hasRows ? 0 : undefined,
        }, hasRows ? table : emptyView),

        hiddenRows > 0
          ? React.createElement('p', { className: 'spp-note' },
            t('tooManyRows', { shown: rows.length, total: result.rows.length }))
          : null,

        result.warnings.length > 0
          ? React.createElement(Warnings, { items: result.warnings })
          : null)),

    React.createElement('footer', { className: 'spp-foot' },
      React.createElement('span', { className: 'spp-privacy' }, t('privacy'))));
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const CSS = `
.spp-root {
  position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-family: inherit;
}
.spp-root :focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.spp-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
  padding: 24px clamp(16px, 3vw, 40px) 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.spp-titles h1 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.spp-titles p { margin: 5px 0 0; max-width: 780px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.spp-head-actions { display: flex; align-items: center; gap: 8px; flex: none; flex-wrap: wrap; }
.spp-btn {
  height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font-size: 12.5px; font-family: inherit; cursor: pointer; white-space: nowrap;
}
.spp-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.spp-btn:disabled { opacity: 0.45; cursor: default; }
.spp-btn.is-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.spp-btn.is-primary:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-brand-primary); }
.spp-btn.is-armed { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.spp-body { flex: 1; min-height: 0; display: flex; }
.spp-inputs {
  width: 360px; flex: none; display: flex; flex-direction: column; gap: 12px;
  padding: 12px; border-right: 1px solid var(--dsw-alias-border-l1);
  min-height: 0; box-sizing: border-box; overflow: auto;
}
.spp-card {
  flex: 1 1 0; min-height: 180px; display: flex; flex-direction: column; gap: 7px;
  padding: 11px 12px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); box-sizing: border-box;
}
.spp-card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.spp-card-title { font-size: 12px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-primary); }
.spp-card-count { font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.spp-card-sub { margin: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.spp-card-error { margin: 0; font-size: 10.5px; line-height: 1.5; color: var(--dsw-alias-state-error-primary); }
.spp-editor {
  flex: 1; min-height: 100px; width: 100%; box-sizing: border-box; resize: none;
  padding: 9px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 1.55; outline: none;
}
.spp-editor:focus { border-color: var(--dsw-alias-brand-primary); }
.spp-editor::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.7; }
.spp-card-hint { margin: 0; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.spp-output { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.spp-toolbar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap;
  padding: 10px 14px 8px;
}
.spp-stats { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.spp-stat {
  display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-variant-numeric: tabular-nums;
}
.spp-stat.is-error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.spp-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.spp-status { font-size: 11.5px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.spp-status.is-ok { color: var(--dsw-alias-state-success-primary); }
.spp-status.is-warn { color: var(--dsw-alias-state-warn-primary); }
.spp-status.is-error { color: var(--dsw-alias-state-error-primary); }
.spp-caption {
  margin: 0; padding: 0 14px 10px; font-size: 10.5px; line-height: 1.55;
  color: var(--dsw-alias-label-secondary); border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.spp-table-wrap { flex: 1; min-height: 0; overflow: auto; }
.spp-table { width: 100%; min-width: 760px; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 12px; }
.spp-table th {
  position: sticky; top: 0; z-index: 1; text-align: left; font-weight: 600;
  padding: 8px 10px; background: var(--dsw-alias-bg-layer-1);
  border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  font-size: 11.5px; white-space: nowrap; box-sizing: border-box;
}
.spp-table th:nth-child(1) { width: 32%; }
.spp-table th:nth-child(2) { width: 10%; }
.spp-table th:nth-child(3) { width: 14%; }
.spp-table th:nth-child(4) { width: 8%; }
.spp-table th:nth-child(5) { width: 19%; }
.spp-table th:nth-child(6) { width: 17%; }
.spp-table td { padding: 7px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; vertical-align: middle; }
.spp-table tbody tr:hover td { background: var(--dsw-alias-bg-layer-2); }
.spp-table .spp-num { text-align: right; font-variant-numeric: tabular-nums; }
.spp-idcell { overflow: hidden; }
.spp-idwrap { display: flex; align-items: center; gap: 7px; min-width: 0; }
.spp-src {
  flex: none; padding: 1px 5px; border-radius: 5px; font-size: 9.5px; font-weight: 600; letter-spacing: 0.03em;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-1);
}
.spp-src.is-fasta { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.spp-src.is-tsv { color: var(--dsw-alias-label-secondary); }
.spp-idtext { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.spp-chaincount {
  flex: none; padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-variant-numeric: tabular-nums;
}
.spp-errorwrap { flex: none; display: inline-flex; }
.spp-error { color: var(--dsw-alias-state-error-primary); display: inline-flex; }
.spp-empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px;
  height: 100%; min-height: 220px; padding: 32px 24px; text-align: center;
  color: var(--dsw-alias-label-secondary); font-size: 13px;
}
.spp-empty strong { color: var(--dsw-alias-label-primary); font-size: 14px; }
.spp-empty p { margin: 0 0 6px; max-width: 480px; line-height: 1.6; }
.spp-note {
  margin: 0; padding: 8px 14px; font-size: 11px; color: var(--dsw-alias-label-secondary);
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.spp-warnings {
  flex: none; max-height: 24vh; overflow: auto; padding: 8px 14px 10px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
}
.spp-warnings-title { display: block; margin-bottom: 4px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.spp-warnings ul { margin: 0; padding-left: 16px; color: var(--dsw-alias-label-primary); line-height: 1.55; }
.spp-warnings li.is-warn::marker { color: var(--dsw-alias-state-warn-primary); }
.spp-warnings li.is-error::marker { color: var(--dsw-alias-state-error-primary); }
.spp-warnings li.is-info::marker { color: var(--dsw-alias-label-secondary); }
.spp-more { margin: 6px 0 0; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.spp-foot {
  flex: none; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 7px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary);
}
.spp-crash {
  margin: 24px; padding: 16px; border-radius: 10px; overflow: auto; height: 100%; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-state-error-primary);
  font-size: 12.5px; color: var(--dsw-alias-label-primary);
}
.spp-crash h2 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-state-error-primary); }
.spp-crash pre { white-space: pre-wrap; word-break: break-word; font-size: 11.5px; line-height: 1.5; }
@media (max-width: 900px) {
  .spp-body { flex-direction: column; overflow: auto; }
  .spp-inputs { width: auto; max-height: none; padding: 10px 12px 0; border-right: 0; border-bottom: 0; overflow: visible; }
  .spp-card { flex: none; min-height: 0; }
  .spp-editor { min-height: 96px; }
  .spp-output { flex: none; height: 62vh; min-height: 320px; }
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
    order: 22,
    label: () => translate('panel'),
  }, SidebarIcon));
}
