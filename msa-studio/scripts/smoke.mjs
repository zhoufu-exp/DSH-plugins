/**
 * Smoke test: parse the generated bundle and run its plugin wiring against a
 * fake Client context. Catches module-level reference errors and registration
 * mistakes that a syntax check alone cannot.
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
new vm.Script(source, { filename: 'client.js' });

let definition = null;
const registrations = [];
globalThis.window = { __ModuleLoader__: { load: (value) => { definition = value; } }, addEventListener: () => {}, removeEventListener: () => {} };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true });
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
};

const React = {
  createElement: () => ({}),
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useMemo: (fn) => fn(),
  useDeferredValue: (value) => value,
  Component: class {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; }
  },
};

// Execute the bundle: it calls window.__ModuleLoader__.load synchronously.
vm.runInThisContext(source, { filename: 'client.js' });
if (!definition) throw new Error('module loader was not called');
if (definition.id !== 'dsh-msa-studio') throw new Error('unexpected module id: ' + definition.id);

const bundle = definition.factory((name) => {
  if (name === 'react') return React;
  throw new Error('unexpected require: ' + name);
});

const fakeCtx = {
  locale: {
    register: (ns, locale, dict) => {
      if (!dict || typeof dict !== 'object') throw new Error('bad dict');
      return () => {};
    },
    bind: () => (key) => key,
    getLocale: () => ({ active: 'zh' }),
    subscribe: () => () => {},
  },
  slots: {
    inject: (slot, callback) => {
      registrations.push({ slot, registration: callback() });
      return () => {};
    },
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
if (main.registration.key !== 'msa-studio') throw new Error('unexpected panel key');
if (sidebar.registration.id !== 'msa-studio') throw new Error('unexpected sidebar id');

console.log('bundle smoke test passed');
console.log('  main key:', main.registration.key);
console.log('  sidebar id:', sidebar.registration.id, 'order:', sidebar.registration.order);
console.log('  locale label:', sidebar.registration.label());
