/**
 * Render smoke test: render the panel with a minimal React shim, then press the
 * two buttons the request names and inspect what they produced — the TSV that
 * reaches the clipboard and the bytes handed to the download anchor.
 */
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as PARSE from '../src/parse.js';
import * as XLSX from '../src/xlsx.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'test', '.out');
mkdirSync(outDir, { recursive: true });
const temp = join(outDir, '.ui-under-test.mjs');

const source = readFileSync(join(root, 'src', 'ui.js'), 'utf8');
writeFileSync(temp, `const React = globalThis.React;
const PARSE = globalThis.PARSE;
const XLSX = globalThis.XLSX;
${source}
export { apply, SeqTablePage, PanelBoundary, SequenceDialog, SidebarIcon, DICT, readTextFile, stemOf };
`, 'utf8');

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

const copied = [];
const clicks = [];
const blobs = [];

globalThis.React = React;
globalThis.PARSE = PARSE;
globalThis.XLSX = XLSX;
globalThis.window = {
  __ModuleLoader__: { load: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
};
Object.defineProperty(globalThis, 'navigator', {
  value: {
    language: 'zh-CN',
    clipboard: { writeText: async (value) => { copied.push(value); } },
  },
  configurable: true,
});
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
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
    const element = {
      tag, style: {}, attrs: {}, href: '', download: '',
      setAttribute(name, value) { this.attrs[name] = value; },
      appendChild() {},
      remove() {},
      click() { clicks.push(element); },
    };
    return element;
  },
  execCommand: () => true,
};

const ui = await import(pathToFileURL(temp).href);

/* ---------------------------------------------------------------- *
 * Helpers
 * ---------------------------------------------------------------- */

const collect = (node, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((child) => collect(child, out)); return out; }
  if (typeof node.type === 'function') return collect(node.type(node.props), out);
  out.push(node);
  collect(node.children, out);
  return out;
};

const textOf = (node) => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return textOf(node.children);
};

const buttonWith = (tree, label) => collect(tree).find(
  (node) => node.type === 'button' && textOf(node).trim() === label,
);

/* ---------------------------------------------------------------- *
 * 1. Wiring
 * ---------------------------------------------------------------- */

const registrations = [];
const ctx = {
  slots: {
    inject: (slot, callback) => { registrations.push({ slot, registration: callback() }); return () => {}; },
    register: (options) => options,
  },
  effect: (fn) => fn(),
};
ui.apply(ctx);
if (registrations.length !== 2) throw new Error(`expected 2 registrations, got ${registrations.length}`);
const main = registrations.find((entry) => entry.slot === 'main');
if (main.registration.key !== 'seq-table') throw new Error('bad main key');
if (main.registration.label !== undefined) throw new Error('sidebar label must not be on the main row');

/* ---------------------------------------------------------------- *
 * 2. Render with a small document and press the buttons
 * ---------------------------------------------------------------- */

const sample = `#演示构建体
>DEMO001.H
ACDEFGHIKL
MNPQRSTVWY
>DEMO001.L
MKTAYIAKQR
#第二条
>DEMO002.H
GGGGSGGGGS
`;
globalThis.localStorage = { getItem: () => JSON.stringify({ text: sample, fileName: 'unit-test' }), setItem: () => {} };

const tree = ui.SeqTablePage();
if (!tree || tree.type !== 'div' || tree.props.className !== 'sst-root') throw new Error('unexpected root element');
const elements = collect(tree);
if (elements.length < 30) throw new Error(`render tree looks empty: ${elements.length} elements`);
const rendered = elements.map(textOf).join(' ');
for (const expected of ['序列转表格', '演示构建体', 'DEMO001', '注释', 'ID', 'H', 'L', 'M', 'N']) {
  if (!rendered.includes(expected)) throw new Error(`missing rendered text: ${expected}`);
}
const headerLabels = elements
  .filter((node) => node.type === 'th')
  .map((node) => textOf(node).trim());
if (headerLabels.join('|') !== '注释|ID|H|L|M|N') throw new Error(`bad headers: ${headerLabels}`);
if (elements.filter((node) => node.type === 'tr').length - 1 !== 2) throw new Error('expected 2 body rows');
if (!elements.some((node) => node.props?.['aria-live'] === 'polite')) throw new Error('status is not announced');
if (!elements.some((node) => node.props?.scope === 'col')) throw new Error('header cells lack scope');
const sequenceButton = elements.find((node) => node.type === 'button'
  && String(node.props?.['aria-label'] ?? '').startsWith('查看完整序列'));
if (!sequenceButton) throw new Error('sequence cell is not an accessible button');

const copyButton = buttonWith(tree, '复制表格');
if (!copyButton) throw new Error('copy button missing');
await copyButton.props.onClick();
const tsv = copied.at(-1) ?? '';
const tsvLines = tsv.split('\r\n');
if (tsvLines.length !== 3) throw new Error(`expected 3 TSV lines, got ${tsvLines.length}`);
if (tsvLines[0] !== '注释\tID\tH\tL\tM\tN') throw new Error(`bad TSV header: ${tsvLines[0]}`);
if (!tsv.startsWith('注释\tID\tH\tL\tM\tN\r\n演示构建体\tDEMO001\tACDEFGHIKLMNPQRSTVWY\tMKTAYIAKQR\t\t')) {
  throw new Error(`unexpected TSV body: ${JSON.stringify(tsvLines[1])}`);
}
console.log('copy button produced the expected TSV');

const downloadButton = buttonWith(tree, '下载 Excel');
if (!downloadButton) throw new Error('download button missing');
downloadButton.props.onClick();
const xlsxBlob = blobs.filter((blob) => blob.type.includes('spreadsheetml')).at(-1);
if (!xlsxBlob) throw new Error('no xlsx blob was created');
const bytes = xlsxBlob.parts[0];
writeFileSync(join(outDir, 'ui-download.xlsx'), bytes);
if (!(bytes instanceof Uint8Array) || bytes.length < 1200) throw new Error(`suspicious workbook: ${bytes.length} bytes`);
const anchor = clicks.at(-1);
if (!anchor || anchor.download !== 'unit-test.xlsx') throw new Error(`unexpected download name: ${anchor?.download}`);
if (anchor.href !== 'blob:unit-test') throw new Error('download did not use an object URL');
console.log('download button produced a workbook:', bytes.length, 'bytes as', anchor.download);

const csvButton = buttonWith(tree, '下载 CSV');
if (!csvButton) throw new Error('CSV button missing');
csvButton.props.onClick();
const csvBlob = blobs.filter((blob) => blob.type.startsWith('text/csv')).at(-1);
if (!csvBlob) throw new Error('no CSV blob was created');
const csvText = csvBlob.parts.join('');
if (!csvText.startsWith('\uFEFF注释,ID,H,L,M,N')) throw new Error('CSV lacks a BOM or header');
if (clicks.at(-1).download !== 'unit-test.csv') throw new Error('CSV download name is wrong');
console.log('CSV button produced a BOM-prefixed file');

/* ---------------------------------------------------------------- *
 * 3. Sequence dialog shows the full chain
 * ---------------------------------------------------------------- */

const longSequence = 'ACDEFGHIKLMNPQRSTVWY'.repeat(3);
const dialog = ui.SequenceDialog({
  detail: { id: 'DEMO001', label: 'H', sequence: longSequence },
  onClose: () => {},
  onCopy: async () => { copied.push(longSequence); },
});
const dialogElements = collect(dialog);
const dialogText = dialogElements.map(textOf).join(' ');
if (dialog.props.role !== 'dialog') throw new Error('dialog lacks its role');
if (!dialogText.includes(longSequence)) throw new Error('dialog does not show the full sequence');
if (!dialogText.includes(`${longSequence.length} aa`)) throw new Error('dialog does not show the length');
const dialogCopy = buttonWith(dialog, '复制序列');
if (!dialogCopy) throw new Error('dialog copy button missing');
await dialogCopy.props.onClick();
if (copied.at(-1) !== longSequence) throw new Error('dialog copy did not copy the sequence');
console.log('sequence dialog renders the full chain and copies it');

/* ---------------------------------------------------------------- *
 * 4. Empty and unrecognised states
 * ---------------------------------------------------------------- */

globalThis.localStorage = { getItem: () => JSON.stringify({ text: '' }), setItem: () => {} };
const empty = ui.SeqTablePage();
const emptyText = collect(empty).map(textOf).join(' ');
if (!emptyText.includes('粘贴文本或打开文件即可开始')) throw new Error('empty state missing');
if (!buttonWith(empty, '复制表格')?.props.disabled) throw new Error('copy should be disabled with no rows');
if (!buttonWith(empty, '下载 Excel')?.props.disabled) throw new Error('download should be disabled with no rows');
console.log('empty state render passed');

globalThis.localStorage = { getItem: () => JSON.stringify({ text: 'ACDEFGHIK\nMNPQ\n' }), setItem: () => {} };
const stray = ui.SeqTablePage();
const strayText = collect(stray).map(textOf).join(' ');
if (!strayText.includes('没有识别到构建体')) throw new Error('stray-only input does not explain itself');
if (strayText.includes('粘贴文本或打开文件即可开始')) throw new Error('stray-only input still shows the empty state');
if (!strayText.includes('已忽略')) throw new Error('stray lines are not reported');
console.log('unrecognised input is explained');

/* ---------------------------------------------------------------- *
 * 5. Real document: 16 constructs render
 * ---------------------------------------------------------------- */

const fixture = join(root, '..', '2601B00.txt');
globalThis.localStorage = {
  getItem: () => JSON.stringify({ text: readFileSync(fixture, 'utf8'), fileName: 'seq' }),
  setItem: () => {},
};
const big = ui.SeqTablePage();
const bigElements = collect(big);
const bigRows = bigElements.filter((node) => node.type === 'tr').length - 1;
if (bigRows !== 16) throw new Error(`expected 16 rows for the real document, got ${bigRows}`);
const bigText = bigElements.map(textOf).join(' ');
for (const expected of ['2601B001', 'Trontinemab']) {
  if (!bigText.includes(expected)) throw new Error(`missing ${expected}`);
}
console.log('real document rendered 16 rows');

/* ---------------------------------------------------------------- *
 * 6. Plain FASTA without chain suffixes renders into the H column
 * ---------------------------------------------------------------- */

const plainVhh = 'EVQLVESGGGLVQPGGSLRLSCAASNFTFTDYGMNWFRQAPGKEREGVGWINTYTGEPTYAADFKRRFTFSLDTSKSTAYLQMNSLRAEDTAVYYCARYSAGGALSDDSQSNLEAYDYWGQGTLVTVSS';
const plainVhh2 = 'EVQLVESGGGLVQPGGSLRLSCAASGLTFTMYAMNWFRQAPGKEREGVGWINTYTGEPTYAADFKRRFTFSLDTSKSTAYLQMNSLRAEDTAVYYCAQETATFVKRNSEDEESSSDHYWGQGTLVTVSS';
const plain = `>rank02_design_086_seed95042_lin129
${plainVhh}
>d091_sm33_cand0412
${plainVhh2}
`;
globalThis.localStorage = {
  getItem: () => JSON.stringify({ text: plain, fileName: 'bev_vhh_final_Dec07_2026' }),
  setItem: () => {},
};
const plainTree = ui.SeqTablePage();
const plainElements = collect(plainTree);
const plainHeaders = plainElements.filter((node) => node.type === 'th').map((node) => textOf(node).trim());
if (plainHeaders.join('|') !== '注释|ID|H|L|M|N') throw new Error(`plain FASTA headers: ${plainHeaders.join('|')}`);
const plainRows = plainElements.filter((node) => node.type === 'tr').length - 1;
if (plainRows !== 2) throw new Error(`expected 2 rows for plain FASTA, got ${plainRows}`);
const plainText = plainElements.map(textOf).join(' ');
if (!plainText.includes('rank02_design_086_seed95042_lin129')) throw new Error('plain FASTA ID missing');
if (!plainText.includes('EVQLVESGGGLVQPGGSLRLSCAAS')) throw new Error('plain FASTA sequence is not in the H column');
if (!plainText.includes('标题没有链后缀')) throw new Error('suffix-less input is not explained in the notes');
if (plainText.includes('链后缀（例如 >ID.H）')) throw new Error('suffix-less input is wrongly reported as unlabeled');
const plainCopy = buttonWith(plainTree, '复制表格');
await plainCopy.props.onClick();
const plainTsv = copied.at(-1) ?? '';
const plainRow = plainTsv.split('\r\n')[1] ?? '';
if (plainRow !== `\trank02_design_086_seed95042_lin129\t${plainVhh}\t\t\t`) {
  throw new Error(`unexpected plain FASTA row: ${JSON.stringify(plainRow)}`);
}
console.log('plain FASTA renders into the H column');

/* ---------------------------------------------------------------- *
 * 7. File picker accepts extension-less FASTA and reads it as text
 * ---------------------------------------------------------------- */

const picker = plainElements.find((node) => node.type === 'input' && node.props?.type === 'file');
if (!picker) throw new Error('file picker missing from the input panel');
if (picker.props.accept !== undefined) throw new Error('the picker must not filter by extension');
if (picker.props['aria-label'] !== '打开文件') throw new Error('the picker needs an accessible name');
const chainSelect = plainElements.find((node) => node.type === 'select' && node.props?.['aria-label'] === '整个文件都没有链后缀时，序列放入哪一列');
if (!chainSelect) throw new Error('the chain selector is missing');
if (chainSelect.props.value !== 'H') throw new Error(`the chain selector must default to H, got ${chainSelect.props.value}`);
const chainOptions = (chainSelect.children ?? []).flat().map((node) => node.props?.value);
if (chainOptions.join('|') !== 'H|L|M|N') throw new Error(`unexpected chain options: ${chainOptions.join('|')}`);
const fakeFile = { name: 'bev_vhh_final_Dec07_2026', size: plain.length, text: async () => plain };
const loaded = await ui.readTextFile(fakeFile);
if (loaded !== plain) throw new Error('readTextFile did not return the file content');
if (ui.stemOf('bev_vhh_final_Dec07_2026.fasta') !== 'bev_vhh_final_Dec07_2026') throw new Error('stemOf mishandles a .fasta name');
if (ui.stemOf('bev_vhh_final_Dec07_2026') !== 'bev_vhh_final_Dec07_2026') throw new Error('stemOf dropped an extension-less name');
const readBack = PARSE.parseConstructs(loaded);
if (readBack.constructs.length !== 2) throw new Error('a loaded extension-less file does not parse');
// The change handler must swallow the event and reset the picker value.
const pickTarget = { value: 'C:\\fake\\file', files: [fakeFile] };
await picker.props.onChange({ target: pickTarget });
if (pickTarget.value !== '') throw new Error('the picker value was not reset, so the same file cannot be picked twice');
console.log('file picker loads extension-less FASTA text');

try { unlinkSync(temp); } catch { /* already gone */ }
console.log('render smoke test passed');
