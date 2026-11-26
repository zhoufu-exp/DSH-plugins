/**
 * Static audit of the bundle: manifest packaging, locale resources, panel
 * translations, theme tokens and the built script. Complements the unit,
 * bundle and render smoke tests.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import * as CORE from '../src/annotate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(root, ...parts), 'utf8');
const problems = [];
const note = (message) => problems.push(message);

/* ---------------------------------------------------------------- manifest */
const manifest = JSON.parse(read('package.json'));
for (const entry of ['.', './client', './locale/*.json', './icon']) {
  if (!manifest.exports || !(entry in manifest.exports)) note(`package.json exports is missing ${entry}`);
}
for (const entry of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'docs', 'icon.svg']) {
  if (!Array.isArray(manifest.files) || !manifest.files.includes(entry)) note(`package.json files is missing ${entry}`);
}
if (!manifest.dsh?.bundle?.patch) note('package.json does not declare dsh.bundle.patch');
if (manifest.dsh?.client?.platform !== 'web') note('dsh.client.platform should be web');
const expectedInject = ['@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-layout', '@deepseek-ai/dsh-client-ui-sidebar'];
for (const entry of expectedInject) {
  if (!manifest.dsh?.client?.inject?.includes(entry)) note(`dsh.client.inject is missing ${entry}`);
}
for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'docs/DETAIL.md', 'docs/DETAIL.zh.md', 'docs/preview.svg']) {
  if (!existsSync(join(root, file))) note(`missing file: ${file}`);
}

/* ---------------------------------------------------------------- locale */
for (const language of ['en', 'zh']) {
  let locale;
  try {
    locale = JSON.parse(read('locale', `${language}.json`));
  } catch (error) {
    note(`locale/${language}.json is not valid JSON: ${error.message}`);
    continue;
  }
  const title = locale.meta?.title;
  const description = locale.meta?.description;
  if (typeof title !== 'string' || title.trim().length < 3) note(`locale/${language}.json meta.title is missing or short`);
  if (typeof description !== 'string' || description.trim().length < 40) {
    note(`locale/${language}.json meta.description is missing or short`);
  }
  const detail = locale.meta?.detail;
  if (typeof detail !== 'string' || !detail.endsWith('.md')) {
    note(`locale/${language}.json meta.detail must be a .md path`);
  } else if (!existsSync(join(root, detail))) {
    note(`locale/${language}.json meta.detail points at a missing file: ${detail}`);
  }
}

/* ---------------------------------------------------------------- panel dictionary */
const uiSource = read('src', 'ui.js')
  .replace('const DICT = {', 'globalThis.__DICT = {')
  .replace('const CSS = `', 'globalThis.__CSS = `');

const context = {
  React: {
    createElement: () => ({}),
    useState: () => [undefined, () => {}],
    useEffect: () => {},
    useMemo: (factory) => factory(),
    useRef: () => ({ current: null }),
    useDeferredValue: (value) => value,
    Component: class {},
  },
  CORE,
  INPUT: {},
  XLSX: {},
  navigator: { language: 'zh-CN' },
  localStorage: { getItem: () => null, setItem: () => {} },
  console,
};
vm.createContext(context);
vm.runInContext(uiSource, context, { filename: 'ui.js' });
const DICT = context.__DICT;
const CSS = context.__CSS;
assert.ok(DICT && typeof DICT === 'object', 'DICT was not captured');
assert.ok(typeof CSS === 'string', 'CSS was not captured');

const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => {
  const path = prefix ? `${prefix}.${key}` : key;
  return value && typeof value === 'object' ? flatten(value, path) : [[path, value]];
});
const enKeys = new Map(flatten(DICT.en));
const zhKeys = new Map(flatten(DICT.zh));
for (const [key, value] of enKeys) {
  if (!zhKeys.has(key)) note(`DICT.zh is missing ${key}`);
  if (typeof value !== 'string') note(`DICT.en.${key} is not a string`);
}
for (const key of zhKeys.keys()) {
  if (!enKeys.has(key)) note(`DICT.en is missing ${key}`);
}

const used = new Set();
const usedGroups = new Set();
const translateCall = /\b(?:t|translate)\('([A-Za-z0-9_.]+)'/g;
const translateInCall = /translateIn\('([A-Za-z]+)',\s*'([^']+)'/g;
let match;
while ((match = translateCall.exec(uiSource)) !== null) used.add(match[1]);
while ((match = translateInCall.exec(uiSource)) !== null) {
  usedGroups.add(match[1]);
  used.add(`${match[1]}.${match[2]}`);
}
for (const key of used) {
  if (!enKeys.has(key)) note(`panel uses a key DICT.en does not define: ${key}`);
  if (!zhKeys.has(key)) note(`panel uses a key DICT.zh does not define: ${key}`);
}

/* warning codes produced by the pipeline must have a translation */
const inputSource = read('src', 'input.js') + read('src', 'annotate.js');
const codes = new Set([...inputSource.matchAll(/code:\s*'([a-z-]+)'/g)].map((entry) => entry[1]));
for (const code of codes) {
  if (!enKeys.has(`warn.${code}`)) note(`warning code ${code} has no English text`);
  if (!zhKeys.has(`warn.${code}`)) note(`warning code ${code} has no Chinese text`);
}
const noteCodes = new Set(['low-identity', 'multiple-hits', 'partial', 'insertions']);
for (const code of noteCodes) {
  if (!enKeys.has(`notesShort.${code}`)) note(`short note ${code} has no English text`);
}

/* ---------------------------------------------------------------- styles */
const hexColour = CSS.match(/#[0-9a-fA-F]{3,8}\b/g);
if (hexColour) note(`CSS contains literal colours: ${[...new Set(hexColour)].join(', ')}`);
const tokens = [...CSS.matchAll(/var\((--[a-z0-9-]+)/g)].map((entry) => entry[1]);
for (const token of new Set(tokens)) {
  if (!/^--(dsw-alias|ds)-/.test(token)) note(`CSS uses an unexpected custom property: ${token}`);
}
for (const forbidden of ['url(', '@import', 'position: fixed']) {
  if (CSS.includes(forbidden)) note(`CSS contains ${forbidden}`);
}

/* ---------------------------------------------------------------- icon */
const icon = read('icon.svg');
if (!icon.trimStart().startsWith('<svg')) note('icon.svg is not an SVG document');
if (!/viewBox="0 0 36 36"/.test(icon)) note('icon.svg should use a 36x36 viewBox');
for (const forbidden of ['<text', '<script', '<foreignObject', 'href="http']) {
  if (icon.includes(forbidden)) note(`icon.svg contains ${forbidden}`);
}
if (statSync(join(root, 'icon.svg')).size > 256 * 1024) note('icon.svg exceeds 256 KiB');

/* ---------------------------------------------------------------- detail images */
const detailEn = read('docs', 'DETAIL.md');
const detailZh = read('docs', 'DETAIL.zh.md');
for (const [name, text] of [['DETAIL.md', detailEn], ['DETAIL.zh.md', detailZh]]) {
  const lines = text.trim().split('\n').filter((line) => line.trim().length > 0);
  if (lines.length !== 1) note(`${name} should hold exactly one image line`);
  if (!/^!\[[^\]]+\]\(preview\.svg\)$/.test(lines[0] ?? '')) note(`${name} does not reference preview.svg with alt text`);
}
const preview = read('docs', 'preview.svg');
for (const forbidden of ['<text', '<script', '<foreignObject', '<image', 'url(http', 'href="http']) {
  if (preview.includes(forbidden)) note(`preview.svg contains ${forbidden}`);
}

/* ---------------------------------------------------------------- built script */
const client = read('client.js');
new vm.Script(client, { filename: 'client.js' });
if (!client.includes("id: 'dsh-constant-region-annotator'")) note('client.js does not declare the module id');
for (const name of ['CORE', 'INPUT', 'XLSX']) {
  if (!client.includes(`const ${name} = (function ()`)) note(`client.js does not inline ${name}`);
}
const requires = [...client.matchAll(/require\('([^']+)'\)/g)].map((entry) => entry[1]);
if (requires.length !== 1 || requires[0] !== 'react') note(`client.js requires unexpected modules: ${requires.join(', ')}`);
const allowedHosts = ['schemas.openxmlformats.org', 'purl.org', 'www.w3.org'];
const urls = [...new Set([...client.matchAll(/https?:\/\/([^\s'"`)/]+)/g)].map((entry) => entry[1]))];
for (const host of urls) {
  if (!allowedHosts.includes(host)) note(`client.js embeds a remote URL: ${host}`);
}
for (const forbidden of ['fetch(', 'XMLHttpRequest', 'sendBeacon']) {
  if (client.includes(forbidden) && forbidden !== 'fetch(') note(`client.js uses ${forbidden}`);
}
for (const file of ['src/annotate.js', 'src/input.js', 'src/xlsx.js', 'src/ui.js']) {
  if (statSync(join(root, file)).mtimeMs > statSync(join(root, 'client.js')).mtimeMs) {
    note(`client.js is older than ${file}; run scripts/build.mjs`);
  }
}

/* ---------------------------------------------------------------- report */
if (problems.length > 0) {
  console.error(`audit found ${problems.length} problem(s):`);
  for (const problem of problems) console.error(' -', problem);
  process.exitCode = 1;
} else {
  const keys = enKeys.size;
  console.log('audit passed');
  console.log(`  locale keys: ${keys} (en/zh aligned)`);
  console.log(`  panel keys used: ${used.size}`);
  console.log(`  warning codes translated: ${codes.size}`);
  console.log(`  css tokens: ${new Set(tokens).size}`);
  console.log(`  client.js: ${client.length} bytes, ${readdirSync(join(root, 'docs')).length} detail files`);
}
