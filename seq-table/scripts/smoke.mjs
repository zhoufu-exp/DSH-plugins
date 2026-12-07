/**
 * Bundle smoke test: run the generated client.js against a fake Client context.
 * Catches module-level reference errors and wrong registration options without a
 * browser.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
new vm.Script(source, { filename: 'client.js' });

let definition = null;
const registrations = [];
globalThis.window = {
  __ModuleLoader__: { load: (value) => { definition = value; } },
  addEventListener: () => {},
  removeEventListener: () => {},
};
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const React = {
  createElement: () => ({}),
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useMemo: (factory) => factory(),
  useDeferredValue: (value) => value,
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
  },
};

vm.runInThisContext(source, { filename: 'client.js' });
if (!definition) throw new Error('module loader was not called');
if (definition.id !== '@local/seq-table') throw new Error('unexpected module id: ' + definition.id);

const bundle = definition.factory((name) => {
  if (name === 'react') return React;
  throw new Error('unexpected require: ' + name);
});

const fakeCtx = {
  slots: {
    inject: (slot, callback) => { registrations.push({ slot, registration: callback() }); return () => {}; },
    register: (options) => options,
  },
  effect: (fn) => fn(),
};

bundle.apply(fakeCtx);
if (bundle.inject.indexOf('slots') < 0) throw new Error('slots not injected');
const main = registrations.find((entry) => entry.slot === 'main');
const sidebar = registrations.find((entry) => entry.slot === 'sidebar.panellist');
if (!main) throw new Error('main panel was not registered');
if (!sidebar) throw new Error('sidebar entry was not registered');
if (main.registration.key !== 'seq-table') throw new Error('unexpected panel key');
if (sidebar.registration.id !== 'seq-table') throw new Error('unexpected sidebar id');
if (typeof sidebar.registration.label !== 'function') throw new Error('sidebar label must be a function');

console.log('bundle smoke test passed');
console.log('  main key:', main.registration.key);
console.log('  sidebar id:', sidebar.registration.id, 'order:', sidebar.registration.order);
console.log('  sidebar label:', sidebar.registration.label());
