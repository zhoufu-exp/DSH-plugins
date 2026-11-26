/**
 * Bundle smoke test: compile the generated client.js, run its factory against a
 * fake Client context, and check the two slot registrations. Catches syntax
 * errors, a wrong module id and wrong registration options without a browser.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
new vm.Script(source, { filename: 'client.js' });

let definition = null;
globalThis.window = {
  __ModuleLoader__: { load: (value) => { definition = value; } },
  addEventListener: () => {},
  removeEventListener: () => {},
};
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true });
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const React = {
  createElement: () => ({}),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useMemo: (factory) => factory(),
  useRef: () => ({ current: null }),
  useDeferredValue: (value) => value,
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
  },
};

vm.runInThisContext(source, { filename: 'client.js' });
if (!definition) throw new Error('module loader was not called');
if (definition.id !== 'dsh-constant-region-annotator') throw new Error(`unexpected module id: ${definition.id}`);

const bundle = definition.factory((name) => {
  if (name === 'react') return React;
  throw new Error(`unexpected require: ${name}`);
});

const registrations = [];
const fakeCtx = {
  slots: {
    inject: (slot, callback) => { registrations.push({ slot, registration: callback() }); return () => {}; },
    register: (options) => options,
  },
};

bundle.apply(fakeCtx);
if (!Array.isArray(bundle.inject) || bundle.inject.indexOf('slots') < 0) throw new Error('slots not injected');
if (registrations.length !== 2) throw new Error(`expected 2 registrations, got ${registrations.length}`);

const main = registrations.find((entry) => entry.slot === 'main');
const sidebar = registrations.find((entry) => entry.slot === 'sidebar.panellist');
if (!main) throw new Error('main panel was not registered');
if (!sidebar) throw new Error('sidebar entry was not registered');
if (main.registration.key !== 'constant-region') throw new Error(`unexpected main key: ${main.registration.key}`);
if (main.registration.label !== undefined) throw new Error('the main row must not carry a sidebar label');
if (sidebar.registration.id !== 'constant-region') throw new Error('unexpected sidebar id');
if (sidebar.registration.order !== 24) throw new Error('unexpected sidebar order');
if (typeof sidebar.registration.label !== 'function') throw new Error('sidebar label must be a function');

console.log('bundle smoke test passed');
console.log('  id:', definition.id);
console.log('  main key:', main.registration.key);
console.log('  sidebar id:', sidebar.registration.id, 'order:', sidebar.registration.order);
console.log('  sidebar label:', sidebar.registration.label());
