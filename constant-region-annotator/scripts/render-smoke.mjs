/**
 * Render smoke test: load the built bundle with a minimal React shim, render the
 * panel over a real FASTA fixture, and press the buttons the panel offers (copy,
 * download Excel, switch to the merged view, open the parent-sequence editor).
 *
 * This is a unit test of the component tree, not a visual check: it catches
 * undefined symbols, wrong hook usage and broken handlers before the panel is
 * opened in the browser.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const source = readFileSync(new URL('client.js', root), 'utf8');

let definition = null;
const copied = [];
const blobs = [];
const clicks = [];

const createElement = (type, props, ...children) => ({
  type,
  props: { ...(props || {}), children: children.flat(Infinity) },
});

let renderHooks = [];
let hookIndex = 0;
let dirty = false;

const React = {
  createElement,
  useState: (initial) => {
    const index = hookIndex++;
    if (!(index in renderHooks)) {
      renderHooks[index] = typeof initial === 'function' ? initial() : initial;
    }
    const set = (next) => {
      renderHooks[index] = typeof next === 'function' ? next(renderHooks[index]) : next;
      dirty = true;
    };
    return [renderHooks[index], set];
  },
  useEffect: () => {},
  useMemo: (factory) => factory(),
  useRef: (initial) => ({ current: initial }),
  useDeferredValue: (value) => value,
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
    render() { return null; }
  },
};

globalThis.window = { __ModuleLoader__: { load: (value) => { definition = value; } } };
Object.defineProperty(globalThis, 'navigator', {
  value: { language: 'zh-CN', clipboard: { writeText: async (value) => { copied.push(value); } } },
  configurable: true,
});
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, value); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.Blob = class Blob {
  constructor(parts, options) {
    this.parts = parts;
    this.type = options?.type ?? '';
    blobs.push(this);
  }
};
globalThis.URL.createObjectURL = () => 'blob:unit-test';
globalThis.URL.revokeObjectURL = () => {};
globalThis.document = {
  body: { appendChild() {}, removeChild() {} },
  createElement(tag) {
    return {
      tag, style: {}, href: '', download: '', textContent: '',
      setAttribute() {}, appendChild() {}, remove() {}, select() {},
      click() { clicks.push({ tag, download: this.download }); },
    };
  },
  execCommand: () => true,
};

vm.runInThisContext(source, { filename: 'client.js' });
const bundle = definition.factory((name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected require: ${name}`);
});

const registrations = [];
bundle.apply({
  slots: {
    inject: (slot, callback) => { registrations.push({ slot, registration: callback() }); return () => {}; },
    register: (options, component) => ({ ...options, component }),
  },
});
const main = registrations.find((entry) => entry.slot === 'main');
const Panel = main.registration.component;

/** Resolve the element tree by calling function and class components. */
function resolve(node) {
  if (node === null || node === undefined || node === false || node === true) return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(resolve).filter((child) => child !== null);
  const isClass = typeof node.type === 'function' && node.type.prototype
    && typeof node.type.prototype.render === 'function';
  if (isClass) return resolve(new node.type(node.props).render());
  if (typeof node.type === 'function') return resolve(node.type(node.props));
  return {
    tag: node.type,
    props: node.props,
    children: resolve(node.props?.children ?? []),
  };
}

/** Render the panel with a fresh hook pass. */
function render() {
  hookIndex = 0;
  dirty = false;
  return resolve(createElement(Panel, {}));
}

/** Collect every element with the given tag. */
function collect(node, tag, found = []) {
  if (node === null || node === undefined) return found;
  if (Array.isArray(node)) {
    for (const child of node) collect(child, tag, found);
    return found;
  }
  if (typeof node !== 'object') return found;
  if (node.tag === tag) found.push(node);
  collect(node.children, tag, found);
  return found;
}

/** Every string of a subtree. */
function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.children);
}

/** Find the first button or element whose text contains the needle. */
function findButton(node, needle) {
  return collect(node, 'button').find((button) => textOf(button).includes(needle));
}

/* ------------------------------------------------------------------ */

const fixture = readFileSync(new URL('test/fixtures/bsigg_sheet2.fasta', root), 'utf8');
store.set('dsh.constant-region.v1', JSON.stringify({ text: fixture, fileName: 'bsigg' }));

let tree = render();
assert.ok(textOf(tree).includes('恒定区注释'), 'title renders');
assert.ok(textOf(tree).includes('序列输入'), 'input card renders');
assert.ok(textOf(tree).includes('亲本序列'), 'parent-sequence card renders');

const rows = collect(tree, 'tr');
assert.equal(rows.length, 45, `header + 44 chain rows, got ${rows.length}`);
assert.ok(textOf(tree).includes('K214R, N297G, T366W, K447del'), 'r1_0 heavy annotation renders');
assert.ok(textOf(tree).includes('L135E, S176M'), 'r1_1 light annotation renders');

// Copy: the TSV must carry one header and 44 data rows.
const copyButton = findButton(tree, '复制');
assert.ok(copyButton, 'copy button exists');
await copyButton.props.onClick();
assert.equal(copied.length, 1, 'clipboard received one payload');
const lines = copied[0].split('\n');
assert.equal(lines.length, 45, `TSV rows, got ${lines.length}`);
assert.match(lines[0], /^记录\t原表注释\t链\t恒定区\t覆盖 \(EU\)\t一致性\t突变（EU 编号）\t备注$/);
assert.ok(lines.some((line) => line.split('\t')[0] === 'r1_0' && line.split('\t')[2] === 'H'), 'r1_0 H row exported');
assert.ok(lines.some((line) => line.includes('T366S, L368A, Y407V')), 'hole mutations exported');

// Excel download: the bytes must be a ZIP (PK\x03\x04) delivered as an .xlsx.
const excelButton = findButton(tree, '下载 Excel');
assert.ok(excelButton, 'Excel button exists');
excelButton.props.onClick();
assert.equal(blobs.length, 1, 'one workbook blob');
const bytes = blobs[0].parts[blobs[0].parts.length - 1];
assert.equal(bytes[0], 0x50, 'PK signature');
assert.equal(bytes[1], 0x4b);
assert.ok(clicks.some((entry) => entry.tag === 'a' && /\.xlsx$/.test(entry.download || '')), 'download anchor used');
mkdirSync(new URL('../test/.out', import.meta.url), { recursive: true });
writeFileSync(new URL('../test/.out/panel-export.xlsx', import.meta.url), bytes);

// CSV download.
const csvButton = findButton(tree, '下载 CSV');
csvButton.props.onClick();
assert.ok(clicks.some((entry) => entry.tag === 'a' && /\.csv$/.test(entry.download || '')), 'csv anchor used');

// Merged view.
const moleculeButton = findButton(tree, '按分子');
assert.ok(moleculeButton, 'merged view toggle exists');
moleculeButton.props.onClick();
tree = render();
assert.ok(textOf(tree).includes('H: K214R, N297G, T366W, K447del | L: — | M: K214R, N297G, T366S, L368A, Y407V, K447del | N: —'), 'merged annotation renders');
assert.equal(collect(tree, 'tr').length, 12, `header + 11 molecules, got ${collect(tree, 'tr').length}`);

// Parent-sequence editor.
const openReferences = findButton(tree, '亲本序列');
assert.ok(openReferences, 'reference disclosure exists');
openReferences.props.onClick();
tree = render();
const areas = collect(tree, 'textarea');
assert.ok(areas.length >= 4, `reference editors render, got ${areas.length}`);
assert.ok(areas.some((area) => String(area.props.value).startsWith('ASTKGPSVFPLAP')), 'heavy parent editable');
assert.ok(areas.some((area) => String(area.props.value).startsWith('RTVAAPSVFIFPP')), 'kappa parent editable');
assert.ok(areas.some((area) => String(area.props.value).startsWith('GQPKAAPSVTLFPP')), 'lambda parent editable');

// A missing constant region must not crash the table.
store.set('dsh.constant-region.v1', JSON.stringify({ text: '>X\nMKTAYIAKQRQISFVKSHFSRQDILDLWIYHTQGYFP', fileName: 'x' }));
renderHooks = [];
tree = render();
assert.ok(textOf(tree).includes('未匹配'), 'unmatched chain reported');
assert.ok(textOf(tree).includes('没有匹配到恒定区'), 'unmatched warning listed');
const mergeUnmatched = findButton(tree, '按分子');
mergeUnmatched.props.onClick();
tree = render();
assert.ok(textOf(tree).includes('?: 未匹配'), 'an unmatched chain is never shown as wild-type in the merged view');
const copyUnmatched = findButton(tree, '复制');
assert.ok(copyUnmatched, 'copy button exists for the unmatched case');
await copyUnmatched.props.onClick();
assert.ok(copied.at(-1).includes('未匹配'), 'the merged export carries the unmatched state');

// Empty state -> example: the built-in example must annotate without a file.
store.delete('dsh.constant-region.v1');
renderHooks = [];
tree = render();
const exampleButton = findButton(tree, '载入示例');
assert.ok(exampleButton, 'example button exists in the empty state');
exampleButton.props.onClick();
tree = render();
const exampleText = textOf(tree);
assert.ok(exampleText.includes('EX001'), 'example molecules render');
assert.ok(exampleText.includes('N297G, T366W, K447del'), 'example heavy annotation renders');
assert.ok(exampleText.includes('L135E, S176M'), 'example kappa annotation renders');
assert.ok(exampleText.includes('T162A'), 'example lambda annotation renders');
assert.equal(collect(tree, 'tr').length, 4, `header + 3 example chains, got ${collect(tree, 'tr').length}`);
const mergeExample = findButton(tree, '按分子');
mergeExample.props.onClick();
tree = render();
assert.equal(collect(tree, 'tr').length, 3, `header + 2 example molecules, got ${collect(tree, 'tr').length}`);
assert.ok(textOf(tree).includes('H: N297G, T366W, K447del | κ: L135E, S176M'), 'example merged annotation renders');

// Table input (the shape an uploaded TSV/Excel produces).
store.set('dsh.constant-region.v1', JSON.stringify({ text: readFileSync(new URL('test/fixtures/bsigg_sheet2.tsv', root), 'utf8'), fileName: 'bsigg_sheet2' }));
renderHooks = [];
tree = render();
assert.equal(collect(tree, 'tr').length, 45, 'TSV: header + 44 chain rows');
assert.ok(textOf(tree).includes('表格 · 11 行 × 6 列'), 'TSV kind is recognised');
const mergeTable = findButton(tree, '按分子');
mergeTable.props.onClick();
tree = render();
assert.equal(collect(tree, 'tr').length, 12, 'TSV merged view: header + 11 molecules');
assert.ok(textOf(tree).includes('H: T169I, F170W, S183V, V185S, K214R, N297G, T366W, K447del | L: L135E, S176M'), 'TSV merged annotation');

// The source-note column of an uploaded table must survive into the export.
const tsvLines = readFileSync(new URL('test/fixtures/bsigg_sheet2.tsv', root), 'utf8').split('\n');
const cells = tsvLines[1].split('\t');
cells[0] = 'knob 设计';
tsvLines[1] = cells.join('\t');
store.set('dsh.constant-region.v1', JSON.stringify({ text: tsvLines.join('\n'), fileName: 'commented' }));
renderHooks = [];
tree = render();
assert.ok(textOf(tree).includes('knob 设计'), 'source note is shown under the record ID');
const copyCommented = findButton(tree, '复制');
await copyCommented.props.onClick();
assert.ok(copied.at(-1).includes('knob 设计'), 'source note is exported');

console.log('render smoke test passed');
console.log('  rows (chain view):', 44);
console.log('  tev/tsv lines:', lines.length);
console.log('  workbook bytes:', bytes.length);
console.log('  blob type:', blobs[0].type);
