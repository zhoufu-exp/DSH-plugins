/**
 * Load the built Client bundle without a browser and check its wiring and
 * package manifest.  This is a module-load smoke test, not a rendering test.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');

const manifest = JSON.parse(read('package.json'));
assert.equal(manifest.name, 'dsh-protparam');
assert.ok(manifest.exports['./client']);
assert.ok(manifest.exports['./locale/*.json']);
assert.ok(manifest.exports['./icon']);
assert.deepEqual(manifest.dsh.bundle, { patch: './cordis.patch.yml' });
assert.equal(manifest.dsh.client.platform, 'web');
assert.ok(manifest.files.includes('client.js'));

for (const [locale, marker] of [['en', 'Protein properties'], ['zh', '蛋白质理化性质']]) {
  const messages = JSON.parse(read(`locale/${locale}.json`));
  assert.equal(messages.meta.title, marker);
  assert.ok(messages.meta.description.length > 80);
}

const icon = read('icon.svg');
assert.match(icon, /^<svg[^>]+viewBox="0 0 36 36"/);
assert.match(icon, /<\/svg>\s*$/);

const patch = read('cordis.patch.yml');
assert.match(patch, /id: protparam/);
assert.match(patch, /name: '@local\/protparam'/);

const source = read('client.js');
assert.match(source, /id: '@local\/protparam'/);
assert.match(source, /const CORE = \(function \(\) \{/);
assert.match(source, /analyzeAll/);

let definition = null;
const window = {
  __ModuleLoader__: {
    load(value) {
      definition = value;
    },
  },
};
const React = {
  Component: class Component {},
  createElement: () => null,
  useDeferredValue: (value) => value,
  useEffect: () => {},
  useMemo: (factory) => factory(),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
};
const context = vm.createContext({
  window,
  console,
  navigator: { language: 'zh-CN', clipboard: null },
  localStorage: { getItem: () => null, setItem: () => {} },
  document: {},
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
  Blob: class Blob {},
  require: (name) => {
    if (name === 'react') return React;
    throw new Error(`unexpected require: ${name}`);
  },
});
vm.runInContext(source, context);
assert.ok(definition, 'the loader received a definition');
assert.equal(definition.id, manifest.name);

const plugin = definition.factory((name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected require: ${name}`);
});
assert.equal(typeof plugin.apply, 'function');
assert.equal(Array.from(plugin.inject).join(','), 'slots');

const registered = [];
const slots = {
  inject(key, callback) {
    assert.ok(['main', 'sidebar.panellist'].includes(key));
    return callback();
  },
  register(options) {
    registered.push(options);
    return () => {};
  },
};
plugin.apply({ slots, get: () => null });

const main = registered.find((entry) => entry.name === 'main');
assert.ok(main);
assert.equal(main.key, 'protparam');
const panel = registered.find((entry) => entry.name === 'sidebar.panellist');
assert.ok(panel);
assert.equal(panel.id, 'protparam');
assert.equal(panel.order, 22);
assert.equal(typeof panel.label, 'function');

console.log(`ok: ${registered.length} registrations, client.js ${source.length} bytes`);
