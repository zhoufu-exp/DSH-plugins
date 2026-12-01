/**
 * Panel render smoke test: render the page and its tables with a minimal React
 * shim, then check the text a user would read and the callbacks a click fires.
 * It is a structural check only — no browser is involved.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'test', '.out');
mkdirSync(outDir, { recursive: true });
const temp = join(outDir, '.ui-under-test.mjs');

const source = readFileSync(join(root, 'src', 'ui.js'), 'utf8');
writeFileSync(temp, `const CORE = globalThis.CORE;
${source}
export { apply, AntibodyDbPage, PanelBoundary, RecordDialog, RecordsTable, PreviewTable, SnapshotsDialog, SidebarIcon, translate, fill };
`, 'utf8');

const core = await import(pathToFileURL(join(root, 'src', 'core.js')).href);
globalThis.CORE = { problemText: core.problemText };

const React = {
  createElement: (type, props, ...children) => ({
    type,
    props: { ...(props ?? {}), children: children.flat() },
  }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useMemo: (factory) => factory(),
  useCallback: (factory) => factory,
  useRef: (initial) => ({ current: initial }),
  useEffect: () => {},
  Fragment: 'Fragment',
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
  },
};

const clipboard = [];
const fetched = [];
globalThis.React = React;
globalThis.window = {
  __ModuleLoader__: { load: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  location: { reload: () => {} },
};
Object.defineProperty(globalThis, 'navigator', {
  value: {
    language: 'zh-CN',
    clipboard: { writeText: async (value) => clipboard.push(value) },
  },
  configurable: true,
});
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.fetch = async (url, options = {}) => {
  fetched.push({ url, options });
  return {
    ok: true,
    status: 200,
    headers: { get: () => '' },
    json: async () => ({ ok: true, stats: { total: 0 }, records: [], rules: {} }),
    blob: async () => ({}),
  };
};
globalThis.document = {
  body: { appendChild() {}, removeChild() {} },
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {}, click() {} }),
};
globalThis.URL.createObjectURL = () => 'blob:smoke';
globalThis.URL.revokeObjectURL = () => {};

const UI = await import(pathToFileURL(temp).href);
/** Flatten a rendered tree into visible text, invoking function components. */
function textOf(node) {
  if (node === null || node === undefined || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'object') {
    if (typeof node.type === 'function') return textOf(node.type(node.props));
    return textOf(node.props?.children);
  }
  return '';
}

/** Depth-first search for elements matching a predicate. */
function find(node, predicate, out = []) {
  if (Array.isArray(node)) {
    for (const child of node) find(child, predicate, out);
    return out;
  }
  if (node === null || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  find(node.props?.children, predicate, out);
  return out;
}

const checks = [];
const check = (name, condition, detail) => {
  checks.push({ name, ok: Boolean(condition), detail });
  if (!condition) console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
};

/* 1. The empty page renders title, rules and the input affordance. */
const page = React.createElement(UI.AntibodyDbPage, {});
const pageText = textOf(page);
check('page title', pageText.includes('抗体序列查重库'));
check('page subtitle', pageText.includes('对抗体序列查重'));
check('input hint', pageText.includes('支持 FASTA'));
check('rules', pageText.includes('入库规则') && pageText.includes('严格模式'));
check('loading state', pageText.includes('正在读取数据库'));
check('buttons', pageText.includes('查重') && pageText.includes('查重并入库') && pageText.includes('刷新'));
check('project labels', pageText.includes('项目') && pageText.includes('个项目'));
check('time machine button', pageText.includes('时光机'));

/* 1b. The snapshot dialog lists one row and asks for confirmation first. */
const snapDialog = textOf(UI.SnapshotsDialog({
  data: {
    snapshots: [{
      name: 'db-20261127-130000-000-abcd.json',
      records: 25,
      size: 94000,
      updatedAt: '2026-11-27T05:00:00.000Z',
      at: '2026-11-27T05:00:01.000Z',
    }],
    keep: 10,
  },
  loading: false,
  error: '',
  busy: '',
  onRestore: () => {},
  onClose: () => {},
  t: UI.translate,
}));
check('snapshot dialog', snapDialog.includes('快照') && snapDialog.includes('25 条记录') && snapDialog.includes('回滚'), snapDialog);

/* 2. The records table lists a stored record and opens it on click. */
const opened = [];
const rows = [{
  id: 'AB-000001',
  name: 'GPC3-1A7',
  layout: 'H+L',
  seqType: 'aa',
  totalLength: 226,
  chains: [{ label: 'H', length: 118 }, { label: 'L', length: 108 }],
  tags: ['GPC3'],
  source: 'round-1',
  batch: 'IMP-1',
  createdAt: '2026-11-26T08:00:00.000Z',
  seen: 2,
}];
const table = UI.RecordsTable({ rows, total: 1, onOpen: (id) => opened.push(id), t: UI.translate, limit: 200, onMore: () => {} });
const tableText = textOf(table);
check('table id', tableText.includes('AB-000001'));
check('table name', tableText.includes('GPC3-1A7'));
check('table layout', tableText.includes('H+L'));
check('table headers', tableText.includes('注释') && tableText.includes('项目'), tableText);
check('table footer', tableText.includes('共 1 条'));
const rowElement = find(table, (node) => node.props?.className === 'adb-row')[0];
rowElement.props.onClick();
check('row click', opened[0] === 'AB-000001', JSON.stringify(opened));

/* 2b. A four-chain bispecific renders its full layout. */
const fourChain = {
  id: 'AB-000002',
  name: 'BI-1',
  layout: 'H+L+M+N',
  seqType: 'aa',
  totalLength: 476,
  chains: [
    { label: 'H', length: 118 },
    { label: 'L', length: 108 },
    { label: 'M', length: 118 },
    { label: 'N', length: 108 },
  ],
  tags: ['bispecific'],
  source: 'bispecific',
  batch: 'IMP-2',
  createdAt: '2026-11-26T09:00:00.000Z',
  seen: 1,
};
const fourTable = textOf(UI.RecordsTable({ rows: [fourChain], total: 1, onOpen: () => {}, t: UI.translate, limit: 200, onMore: () => {} }));
check('four-chain layout', fourTable.includes('H+L+M+N') && fourTable.includes('476 aa'), fourTable);

/* 3. The preview table shows each duplicate status. */
const plan = {
  counts: { total: 4, new: 1, duplicate: 2, invalid: 1 },
  items: [
    { index: 1, name: 'new-one', status: 'new', layout: 'H', totalLength: 118, seqType: 'aa', problems: [], warnings: [{ code: 'ambiguous-heavy', chain: 'H', count: 12, percent: 10, message: 'ambiguous residues' }] },
    { index: 2, name: 'dup-one', status: 'duplicate', layout: 'H+L', totalLength: 226, seqType: 'aa', existingId: 'AB-000001', existingName: 'GPC3-1A7', problems: [], warnings: [] },
    { index: 3, name: 'bad-one', status: 'invalid', layout: null, totalLength: null, problems: [{ code: 'too-short', chain: 'H', length: 30, minimum: 60, message: 'The H chain has 30 residues; the minimum is 60.' }], warnings: [] },
    { index: 4, name: 'batch-dup', status: 'duplicate', layout: 'H', totalLength: 118, seqType: 'aa', inBatch: true, batchIndex: 1, batchName: 'new-one', problems: [], warnings: [] },
  ],
  truncated: false,
};
const previewText = textOf(UI.PreviewTable({ plan, t: UI.translate }));
check('preview new', previewText.includes('新增'));
check('preview duplicate', previewText.includes('完全重复') && previewText.includes('AB-000001') && previewText.includes('GPC3-1A7'), previewText);
check('preview batch duplicate', previewText.includes('批内重复') && previewText.includes('#1') && previewText.includes('new-one'));
check('preview invalid', previewText.includes('无效') && previewText.includes('H 链只有 30 个残基，少于下限 60'), previewText);
check('preview warning', previewText.includes('⚠') && previewText.includes('模糊残基'), previewText);

/* 4. The detail dialog shows both chains and the editable fields. */
const record = {
  ...rows[0],
  chains: [
    { label: 'H', length: 118, seq: 'QVQLVQSGAEVKKPGASVKVSCKAS' },
    { label: 'L', length: 108, seq: 'DIQMTQSPSSLSASVGDRVTITCRASQ' },
  ],
  notes: 'kept',
};
const dialogText = textOf(UI.RecordDialog({ record, onClose: () => {}, onSaved: () => {}, onDeleted: () => {}, t: UI.translate }));
check('dialog id', dialogText.includes('AB-000001 · GPC3-1A7'));
check('dialog sequences', dialogText.includes('QVQLVQSGAEVKKPGASVKVSCKAS') && dialogText.includes('DIQMTQSPSSLSASVGDRVTITCRASQ'));
check('dialog actions', dialogText.includes('保存') && dialogText.includes('删除') && dialogText.includes('关闭'));

const fourDialog = textOf(UI.RecordDialog({
  record: {
    ...fourChain,
    chains: [
      { label: 'H', length: 118, seq: 'QVQLVQSGAEVKKPGASVKVSCKAS' },
      { label: 'L', length: 108, seq: 'DIQMTQSPSSLSASVGDRVTITCRASQ' },
      { label: 'M', length: 118, seq: 'QVQLVQSGAEVKKPGASVKVSCKASGY' },
      { label: 'N', length: 108, seq: 'EIVLTQSPATLSLSPGERATLSCRASQ' },
    ],
    notes: '',
  },
  onClose: () => {}, onSaved: () => {}, onDeleted: () => {}, t: UI.translate,
}));
check('dialog four chains', fourDialog.includes('QVQLVQSGAEVKKPGASVKVSCKASGY') && fourDialog.includes('EIVLTQSPATLSLSPGERATLSCRASQ'), fourDialog);

/* 5. apply() registers the panel in the main column and the sidebar list. */
const registered = [];
const context = {
  slots: {
    inject: (owner, factory) => {
      factory();
      registered.push(owner);
    },
    register: (options) => {
      registered.push(options);
      return () => {};
    },
  },
  effect: (factory) => {
    factory();
    return () => {};
  },
  get: () => null,
};
UI.apply(context);
check('main slot', registered.some((entry) => entry?.name === 'main' && entry?.key === 'antibody-db'));
check('sidebar slot', registered.some((entry) => entry?.name === 'sidebar.panellist' && entry?.id === 'antibody-db'));
check('sidebar layer', registered.includes('main') && registered.includes('sidebar.panellist'));

/* 6. The error boundary reports a caught render failure. */
const boundaryState = UI.PanelBoundary.getDerivedStateFromError(new Error('boom'));
check('boundary state', boundaryState.error instanceof Error);

/* 7. The built client.js parses and its factory wires the same slots. */
let spec = null;
const loader = globalThis.window.__ModuleLoader__;
loader.load = (value) => { spec = value; };
const clientSource = readFileSync(join(root, 'client.js'), 'utf8');
new Function(clientSource)();
check('bundle id', spec?.id === '@local/antibody-db', spec?.id);
const built = spec.factory((name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected module: ${name}`);
});
check('bundle inject', Array.isArray(built.inject) && built.inject.includes('slots'));
check('bundle apply', typeof built.apply === 'function');
const bundleRegistrations = [];
built.apply({
  slots: {
    inject: (owner, factory) => { factory(); bundleRegistrations.push(owner); },
    register: (options) => { bundleRegistrations.push(options); return () => {}; },
  },
  effect: (factory) => { factory(); return () => {}; },
  get: () => null,
});
check('bundle slots', bundleRegistrations.some((entry) => entry?.key === 'antibody-db') && bundleRegistrations.some((entry) => entry?.id === 'antibody-db'));

const failed = checks.filter((entry) => !entry.ok);
console.log(`${checks.length - failed.length}/${checks.length} render checks passed`);
if (failed.length > 0) process.exit(1);
