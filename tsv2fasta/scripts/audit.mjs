/**
 * Static audit of the panel source: locale keys, warning coverage, CSS classes,
 * theme tokens and packaged display resources. It evaluates the module (to read
 * DICT and CSS) but never renders a component.
 */
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const uiPath = join(root, 'src', 'ui.js');
const source = readFileSync(uiPath, 'utf8');

/* Load the module only to read its dictionaries and stylesheet. */
const outDir = join(root, 'test', '.out');
mkdirSync(outDir, { recursive: true });
const temp = join(outDir, '.ui-audit.mjs');
writeFileSync(temp, `${source}\nexport { DICT, PANEL_ID, CSS };\n`, 'utf8');
globalThis.React = {
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
  },
};
const ui = await import(pathToFileURL(temp).href);

const failures = [];
const notes = [];
const fail = (message) => failures.push(message);

/* 1. Locale parity and usage. */
const enKeys = new Set(Object.keys(ui.DICT.en));
const zhKeys = new Set(Object.keys(ui.DICT.zh));
for (const key of enKeys) if (!zhKeys.has(key)) fail(`zh is missing the key "${key}"`);
for (const key of zhKeys) if (!enKeys.has(key)) fail(`en is missing the key "${key}"`);

const usedKeys = new Set();
for (const match of source.matchAll(/\bt\('([^']+)'(?=[,)])/g)) usedKeys.add(match[1]);
for (const match of source.matchAll(/\btranslate\('([^']+)'(?=[,)])/g)) usedKeys.add(match[1]);
for (const key of usedKeys) {
  if (!enKeys.has(key)) fail(`ui.js calls t('${key}') but en has no such key`);
  if (!zhKeys.has(key)) fail(`ui.js calls t('${key}') but zh has no such key`);
}
for (const key of enKeys) if (!usedKeys.has(key)) notes.push(`locale key "${key}" is never used by the panel`);

/* 2. Every warning code the parser can emit is translated. */
const P = await import(pathToFileURL(join(root, 'src', 'parse.js')).href);
const H = 'QVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADESTDTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS';
const L = 'DIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTISSLQPEDVATYYCQQYDNLPLTFGGGTKVEIK';
const codes = new Set();
const record = (result) => {
  for (const warning of result.warnings ?? []) codes.add(warning.code);
};
const scan = (text, options = {}, shapeOptions = {}) => {
  const table = P.analyse(text, options);
  record(table);
  const shape = P.describeColumns(table, shapeOptions);
  record(shape);
  record(P.buildFasta(table, shape, options));
};
scan('   ');
scan('ID\nEX1\nEX2');
scan('ACDEFGHIKL\tMKTAYIAKQR');
scan('ID\tH\tL\nEX1\tACDEFGHIKL');
scan('ID\tH\n\n\t\nEX1\tACDEFGHIKL');
scan(`ID\tH\tL\t浓度\n\t${H}\t\t12.3\nEX1\tACDEF*G123HI-KL\t${L}\t9.9\nEX1\t${H}\tMKTAYIAKQR\t`);
scan('ID\tH\nclone 1\tACDEFGHIKLO');
scan('ID\tH\tHeavy\nEX1\tACDEFGHIKL\tMKTAYIAKQR\nEX2\tACDEFGHIKL\tMKTAYIAKQR', { separator: '.' });
scan(`注释\tID\tH\tL\nclone 1\tEX1\t${H}\t${L}`);
for (const code of codes) {
  if (!ui.DICT.en.warn[code]) fail(`warning code "${code}" has no English text`);
  if (!ui.DICT.zh.warn[code]) fail(`warning code "${code}" has no Chinese text`);
}
for (const code of Object.keys(ui.DICT.en.warn)) {
  if (!codes.has(code)) notes.push(`warning text "${code}" was not produced by the audit fixtures`);
}

/* 3. Every parser entry the panel calls is exported and bundled. */
const usedParserNames = new Set([...source.matchAll(/PARSE\.([A-Za-z][A-Za-z0-9]*)/g)].map((match) => match[1]));
const bundle = readFileSync(join(root, 'client.js'), 'utf8');
const exportedBlock = bundle.match(/\/\* PARSE exports \*\/([\s\S]*?)\};/);
if (!exportedBlock) fail('the bundle does not expose a marked PARSE export block');
for (const name of usedParserNames) {
  if (typeof P[name] !== 'function') fail(`ui.js calls PARSE.${name}, which src/parse.js does not export`);
  if (exportedBlock && !new RegExp(`\\b${name}\\b`).test(exportedBlock[1])) fail(`the bundle does not expose PARSE.${name}`);
}

/* 4. Classes used in the tree exist in the stylesheet, and vice versa. */
const cssStart = source.indexOf('const CSS = `');
const cssEnd = source.indexOf('`;', cssStart);
if (cssStart < 0 || cssEnd < 0) fail('could not locate the stylesheet');
const jsPart = source.slice(0, cssStart);
const cssPart = source.slice(cssStart, cssEnd);
const jsClasses = new Set([...jsPart.matchAll(/\bt2f-[a-z0-9-]+/g)].map((match) => match[0]));
const cssClasses = new Set([...cssPart.matchAll(/\.(t2f-[a-z0-9-]+)/g)].map((match) => match[1]));
for (const name of jsClasses) if (!cssClasses.has(name)) fail(`class "${name}" is used but has no CSS rule`);
for (const name of cssClasses) if (!jsClasses.has(name)) notes.push(`CSS rule ".${name}" is not used`);

/* 5. Theme tokens: every token must exist in a shipped panel's stylesheet. */const reference = readFileSync(join(root, '..', 'seq-table', 'src', 'ui.js'), 'utf8');
const knownTokens = new Set([...reference.matchAll(/--dsw-[a-z0-9-]+/g)].map((match) => match[0]));
// Host tokens read from the installation's theme stylesheets (base.css, focus.css).
for (const token of [
  '--dsw-focus-ring-width', '--dsw-focus-ring-color', '--dsw-font-family',
  '--ds-font-family-code', '--dsw-alias-state-business-primary',
]) knownTokens.add(token);
const tokens = new Set([...cssPart.matchAll(/--dsw-[a-z0-9-]+/g)].map((match) => match[0]));
for (const token of tokens) if (!knownTokens.has(token)) fail(`theme token "${token}" is not used by the reference panel`);

/* 6. Display resources. */
const files = ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.svg', 'locale/en.json', 'locale/zh.json'];
for (const file of files) if (!existsSync(join(root, file))) fail(`missing packaged file: ${file}`);
const icon = readFileSync(join(root, 'icon.svg'));
if (icon.length > 256 * 1024) fail(`icon is ${icon.length} bytes, over the 256 KiB limit`);
if (!icon.toString('utf8', 0, 4).includes('<svg')) fail('icon.svg does not start like an SVG');
const preview = readFileSync(join(root, 'docs', 'preview.svg'), 'utf8');
for (const forbidden of ['<text', '<style', 'foreignObject', '<script', '<image']) {
  if (preview.includes(forbidden)) fail(`preview.svg must not contain ${forbidden}`);
}
if (!preview.includes('width="640" height="300"')) fail('preview.svg is not 640x300');
for (const locale of ['en', 'zh']) {
  const meta = JSON.parse(readFileSync(join(root, 'locale', `${locale}.json`), 'utf8')).meta;
  if (!meta.title || !meta.description) fail(`locale/${locale}.json lacks meta.title or meta.description`);
  if (meta.title !== ui.DICT[locale].title) notes.push(`locale/${locale}.json title differs from the panel title`);
  if (meta.detail && !existsSync(join(root, meta.detail))) fail(`locale/${locale}.json points at missing ${meta.detail}`);
  if (meta.detail) {
    const doc = readFileSync(join(root, meta.detail), 'utf8').trim();
    const images = doc.split('\n').filter((line) => line.trim().length > 0);
    if (images.length !== 1 || !images[0].startsWith('![')) fail(`${meta.detail} must be exactly one image line`);
    const target = images[0].match(/\]\(([^)]+)\)/)?.[1];
    if (target && !existsSync(join(root, dirname(meta.detail), target))) fail(`${meta.detail} image ${target} is missing`);
  }
}

try { unlinkSync(temp); } catch { /* already gone */ }

for (const note of notes) console.log(`note ${note}`);
for (const failure of failures) console.error(`FAIL ${failure}`);
if (failures.length > 0) {
  console.error(`\n${failures.length} audit failure(s)`);
  process.exitCode = 1;
} else {
  console.log(`\naudit passed (${codes.size} warning codes, ${tokens.size} theme tokens, ${cssClasses.size} classes)`);
}
