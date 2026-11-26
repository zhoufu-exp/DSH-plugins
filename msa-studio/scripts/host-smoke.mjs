/**
 * Host-half smoke test: register the two routes against a fake web server and
 * exercise their validation and ANARCI-detection paths.
 */
import { Readable } from 'node:stream';
import { apply } from '../index.js';

const routes = new Map();
const ctx = {
  webServer: {
    register: (route) => {
      if (routes.has(route.path)) throw new Error('duplicate route ' + route.path);
      routes.set(route.path, route);
      return () => routes.delete(route.path);
    },
  },
  effect: (fn) => fn(),
};

apply(ctx, { timeoutMs: 20000 });
if (!routes.has('/msa-studio/api/status')) throw new Error('status route missing');
if (!routes.has('/msa-studio/api/anarci')) throw new Error('annotate route missing');

const call = (path, { method = 'GET', body } = {}) => new Promise((resolve, reject) => {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]);
  req.method = method;
  req.url = path;
  const response = {
    statusCode: 0,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    end(chunk) {
      resolve({ status: this.statusCode, headers: this.headers, text: String(chunk ?? '') });
    },
  };
  Promise.resolve(routes.get(path).handler(req, response)).catch(reject);
});

const status = await call('/msa-studio/api/status');
const statusBody = JSON.parse(status.text);
console.log('status:', status.status, JSON.stringify(statusBody.anarci));
if (status.status !== 200 || statusBody.ok !== true) throw new Error('status route failed');

const get = await call('/msa-studio/api/anarci');
if (get.status !== 405) throw new Error('GET should be 405, got ' + get.status);

const bad = await call('/msa-studio/api/anarci', {
  method: 'POST', body: JSON.stringify({ sequences: [{ id: 'a', name: 'a', sequence: 'AC-DE' }] }),
});
if (bad.status !== 400) throw new Error('invalid sequence should be 400, got ' + bad.status);

const annotate = await call('/msa-studio/api/anarci', {
  method: 'POST', body: JSON.stringify({ sequences: [{ id: 'a', name: 'a', sequence: 'EVQLVESGGGLVQPGG' }] }),
});
const annotateBody = JSON.parse(annotate.text);
console.log('annotate:', annotate.status, annotateBody.error ? annotateBody.error.split('\n')[0] : 'ok');
if (statusBody.anarci.available && annotate.status !== 200) throw new Error('ANARCI available but annotate failed');
if (!statusBody.anarci.available && annotate.status !== 503) throw new Error('ANARCI missing but annotate did not report 503');

console.log('host smoke test passed');
