/**
 * Render smoke test: run the panel function once with a minimal React shim and
 * walk the returned element tree. Catches reference errors and bad property
 * access in the initial render path without a browser.
 */
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as CORE from '../src/core.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const temp = join(here, '.render-test.mjs');

const source = readFileSync(join(root, 'src', 'ui.js'), 'utf8');
writeFileSync(temp, `const CORE = globalThis.CORE;\nconst React = globalThis.React;\n${source}\nexport { MsaStudioPage, Grid, SidebarIcon, CdrTable, DICT, apply };\n`, 'utf8');

const createElement = (type, props, ...children) => ({
  type,
  props: { ...(props || {}), children: children.flat() },
  children: children.flat(),
});

const React = {
  createElement,
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useMemo: (factory) => factory(),
  useEffect: () => {},
  useRef: (initial) => ({ current: initial }),
  useDeferredValue: (value) => value,
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
  },
};

globalThis.CORE = CORE;
globalThis.React = React;
globalThis.window = { __ModuleLoader__: { load: () => {} }, addEventListener: () => {}, removeEventListener: () => {} };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const ui = await import(new URL('./.render-test.mjs', import.meta.url));
const registrations = [];
const ctx = {
  locale: {
    register: () => () => {},
    bind: () => (key) => ui.DICT.zh[key] ?? key,
    getLocale: () => ({ active: 'zh' }),
    subscribe: () => () => {},
  },
  slots: {
    inject: (slot, callback) => { registrations.push({ slot, registration: callback() }); return () => {}; },
    register: (options) => options,
  },
  effect: (fn) => fn(),
};

ui.apply(ctx);
if (registrations.length !== 2) throw new Error('expected two slot registrations, got ' + registrations.length);

const tree = ui.MsaStudioPage();
if (!tree || tree.type !== 'div' || tree.props.className !== 'msa-root') throw new Error('unexpected root element');

let nodes = 0;
const walk = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (typeof node !== 'object') return;
  nodes += 1;
  if (typeof node.type === 'function') { walk(node.type(node.props)); return; }
  walk(node.children);
};
walk(tree);
if (nodes < 80) throw new Error('render tree looks empty: ' + nodes + ' nodes');

const text = [];
const collect = (node) => {
  if (typeof node === 'string' || typeof node === 'number') { text.push(String(node)); return; }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(collect); return; }
  if (typeof node.type === 'function') { collect(node.type(node.props)); return; }
  collect(node.children);
};
collect(tree);
const joined = text.join(' ');
for (const expected of ['多序列比对工作台', 'trastuzumab_VH', 'ANARCI', '主序列']) {
  if (!joined.includes(expected)) throw new Error('missing rendered text: ' + expected);
}

console.log('render smoke test passed');
console.log('  nodes:', nodes);

// Numbered view: render the grid with CDR bands and the CDR table.
const numbering = CORE.buildNumberingView([
  {
    id: 'a', name: 'a', ok: true, sequence: 'ACDEFG', chainType: 'H',
    positions: [
      { pos: 1, ins: '', aa: 'E' }, { pos: 27, ins: '', aa: 'A' }, { pos: 28, ins: '', aa: 'C' },
      { pos: 38, ins: '', aa: 'D' }, { pos: 56, ins: '', aa: 'E' }, { pos: 105, ins: '', aa: 'F' },
      { pos: 111, ins: 'A', aa: 'G' },
    ],
    cdrs: [{ name: 'CDR1', start: 27, end: 38, sequence: 'ACD' }],
  },
  {
    id: 'b', name: 'b', ok: true, sequence: 'ACD', chainType: 'H',
    positions: [{ pos: 1, ins: '', aa: 'E' }, { pos: 27, ins: '', aa: 'A' }, { pos: 105, ins: '', aa: 'F' }],
    cdrs: [{ name: 'CDR1', start: 27, end: 38, sequence: 'A' }],
  },
], 'imgt');
if (numbering.rows.length !== 2 || numbering.bands.length !== 3) throw new Error('bad numbering fixture');
const t = (key) => key;
const grid = ui.Grid({
  rows: numbering.rows,
  columns: { mode: 'numbering', list: numbering.columns },
  masterId: numbering.rows[0].id,
  settings: { cell: 20, stars: true, scheme: 'clustalx', ruler: false, onMaster: () => {} },
  bands: numbering.bands,
  t,
});
walk(grid);
const table = ui.CdrTable({ rows: numbering.rows, t });
walk(table);
console.log('numbered view render passed');

// Wrap mode: 100 columns at cell 20 and the 900px fallback width split into
// blocks of 35 columns.
const longRow = { id: 'a', name: 'a', aligned: 'A'.repeat(100) };
const wrapGrid = ui.Grid({
  rows: [longRow],
  columns: { mode: 'alignment', list: Array.from({ length: 100 }, (_, index) => ({ pos: index + 1, ins: '' })) },
  masterId: 'a',
  settings: { cell: 20, stars: true, scheme: 'none', ruler: true, wrap: true, onMaster: () => {} },
  bands: [],
  t: (key) => key,
});
let wrapBlocks = 0;
const countBlocks = (node) => {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(countBlocks); return; }
  if (typeof node.type === 'function') { countBlocks(node.type(node.props)); return; }
  if (typeof node.props?.className === 'string' && node.props.className.includes('is-block')) wrapBlocks += 1;
  countBlocks(node.children);
};
countBlocks(wrapGrid);
if (wrapBlocks !== 3) throw new Error('expected 3 wrap blocks, got ' + wrapBlocks);
console.log('wrap view render passed (' + wrapBlocks + ' blocks)');

// Hover tooltip: the handler writes directly to the tooltip node and includes
// the column label.
const children = wrapGrid.children;
const tooltipNode = children.find((child) => child && child.props && child.props.className === 'msa-tooltip');
if (!tooltipNode) throw new Error('tooltip node missing');
const fakeTip = { style: {}, dataset: {}, textContent: '', offsetWidth: 120, offsetHeight: 20 };
tooltipNode.props.ref.current = fakeTip;
wrapGrid.props.onMouseMove({
  target: { closest: () => ({ dataset: { row: 'seqA', char: 'A', pos: '#12' } }) },
  clientX: 40,
  clientY: 50,
});
if (fakeTip.style.display !== 'block') throw new Error('tooltip did not open');
if (!fakeTip.textContent.includes('#12') || !fakeTip.textContent.includes('seqA')) {
  throw new Error('tooltip content missing row/position: ' + fakeTip.textContent);
}
wrapGrid.props.onMouseLeave();
if (fakeTip.style.display !== 'none') throw new Error('tooltip did not close');
console.log('hover tooltip test passed');

// Empty state: re-render with an empty stored document.
globalThis.localStorage.getItem = () => JSON.stringify({ fasta: '' });
const empty = ui.MsaStudioPage();
const emptyText = [];
const collectEmpty = (node) => {
  if (typeof node === 'string' || typeof node === 'number') { emptyText.push(String(node)); return; }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(collectEmpty); return; }
  if (typeof node.type === 'function') { collectEmpty(node.type(node.props)); return; }
  collectEmpty(node.children);
};
collectEmpty(empty);
if (!emptyText.join(' ').includes('粘贴序列开始')) throw new Error('empty state missing');
console.log('empty state render passed');
try { unlinkSync(temp); } catch { /* already removed */ }

