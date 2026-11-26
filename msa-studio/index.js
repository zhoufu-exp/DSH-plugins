/**
 * MSA Studio Host half.
 *
 * The browser aligns sequences itself; this half only runs ANARCI, because that
 * needs Python, HMMER and the germline HMM database. Two routes serve the page:
 *
 *   GET  /msa-studio/api/status   → whether a usable interpreter/ANARCI exists
 *   POST /msa-studio/api/anarci   → numbered positions, chain type and CDRs
 *
 * Nothing is written to disk and results are cached in memory per paste.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const inject = ['webServer'];

const RUNNER = join(dirname(fileURLToPath(import.meta.url)), 'anarci-runner.py');
const SCHEMES = ['imgt', 'kabat', 'chothia', 'martin'];
const MAX_SEQUENCES = 200;
const MAX_RESIDUES = 4000;
const DETECT_TTL_MS = 20_000;
const HMMER_DIRS = [
  'C:\\cygwin64\\usr\\local\\bin',
  'C:\\cygwin64\\bin',
  'C:\\msys64\\mingw64\\bin',
];

/**
 * Run one child process and always resolve with its outcome.
 * @param {string} file executable.
 * @param {string[]} args arguments.
 * @param {{timeout?: number, input?: string}} options options.
 * @returns {Promise<{ok: boolean, stdout: string, stderr: string, timedOut: boolean}>} outcome.
 */
function run(file, args, options = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = execFile(file, args, {
        timeout: options.timeout ?? 30_000,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
        encoding: 'utf8',
        env: options.env ?? process.env,
      }, (error, stdout, stderr) => {
        resolve({
          ok: !error,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
          timedOut: Boolean(error && error.killed),
          code: error?.code,
          error: error ? String(error.message ?? error) : null,
        });
      });
    } catch (error) {
      resolve({
        ok: false,
        stdout: '',
        stderr: '',
        timedOut: false,
        code: error?.code,
        error: String(error?.message ?? error),
      });
      return;
    }
    if (options.input !== undefined) {
      child.stdin?.end(options.input);
    } else {
      child.stdin?.end();
    }
  });
}

/**
 * Register the Host routes.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {object} [config] plugin row config.
 */
export function apply(ctx, config = {}) {
  const settings = {
    pythonPath: typeof config.pythonPath === 'string' ? config.pythonPath.trim() : '',
    hmmerPath: typeof config.hmmerPath === 'string' ? config.hmmerPath.trim() : '',
    scheme: SCHEMES.includes(config.scheme) ? config.scheme : 'kabat',
    timeoutMs: Number.isFinite(config.timeoutMs) ? Math.min(600_000, Math.max(5_000, config.timeoutMs)) : 120_000,
  };

  const cache = new Map();
  const diagnostics = [];
  let detection = null;

  const installedPythons = () => {
    const found = [];
    const roots = [];
    if (process.env.LOCALAPPDATA) roots.push(join(process.env.LOCALAPPDATA, 'Programs', 'Python'));
    if (process.env.ProgramFiles) roots.push(join(process.env.ProgramFiles, 'Python'));
    for (const root of roots) {
      try {
        for (const name of readdirSync(root)) {
          const exe = join(root, name, 'python.exe');
          if (existsSync(exe)) found.push(exe);
        }
      } catch {
        // directory absent
      }
    }
    for (const exe of ['C:\\Python312\\python.exe', 'C:\\Python311\\python.exe', 'C:\\Python310\\python.exe']) {
      if (existsSync(exe)) found.push(exe);
    }
    return found.sort().reverse();
  };

  const hmmerDirs = () => {
    const list = [];
    if (settings.hmmerPath) {
      for (const part of settings.hmmerPath.split(delimiter)) {
        if (part.trim()) list.push(part.trim());
      }
    }
    for (const directory of HMMER_DIRS) {
      if (existsSync(directory)) list.push(directory);
    }
    return [...new Set(list)];
  };

  const childEnv = () => {
    const directories = hmmerDirs();
    if (directories.length === 0) return process.env;
    return {
      ...process.env,
      PATH: directories.join(delimiter) + delimiter + (process.env.PATH ?? ''),
      MSA_HMMER_PATH: directories.join(delimiter),
    };
  };

  const candidates = () => {
    const list = [];
    if (settings.pythonPath) list.push(settings.pythonPath);
    for (const python of installedPythons()) {
      if (!list.includes(python)) list.push(python);
    }
    for (const name of ['python', 'python3', 'py']) {
      if (!list.includes(name)) list.push(name);
    }
    return list;
  };

  const detect = async (force) => {
    if (!force && detection && Date.now() - detection.at < DETECT_TTL_MS) return detection.value;
    const errors = [];
    for (const python of candidates()) {
      const result = await run(python, [
        '-c',
        "import sys, shutil, anarci; sys.stdout.write(getattr(anarci, '__version__', 'unknown') + '\\n' + (shutil.which('hmmscan') or ''))",
      ], { timeout: 25_000, env: childEnv() });
      if (result.ok) {
        const [versionLine = '', hmmerLine = ''] = result.stdout.split('\n');
        const version = versionLine.trim() || 'unknown';
        const hmmer = hmmerLine.trim();
        if (!hmmer) {
          errors.push(`${python}: ANARCI ${version} found but hmmscan is missing from PATH`);
          continue;
        }
        const value = {
          available: true,
          python,
          version,
          hmmer,
          error: null,
        };
        detection = { at: Date.now(), value };
        return value;
      }
      const detail = (result.stderr || result.stdout || result.error || '').trim().split('\n').filter(Boolean).pop();
      errors.push(`${python}: ${result.timedOut ? 'timed out' : detail || result.code || 'not available'}`);
    }
    const value = {
      available: false,
      python: null,
      version: null,
      hmmer: null,
      error: errors.join('\n') || 'No Python interpreter was found.',
    };
    detection = { at: Date.now(), value };
    return value;
  };

  const annotateBody = async (body) => {
    const scheme = SCHEMES.includes(body?.scheme) ? body.scheme : settings.scheme;
    const sequences = Array.isArray(body?.sequences) ? body.sequences : [];
    if (sequences.length === 0) return { status: 400, body: { ok: false, error: 'no sequences supplied' } };
    if (sequences.length > MAX_SEQUENCES) {
      return { status: 400, body: { ok: false, error: `at most ${MAX_SEQUENCES} sequences per request` } };
    }
    const cleaned = [];
    for (const entry of sequences) {
      const sequence = typeof entry?.sequence === 'string' ? entry.sequence.trim() : '';
      if (!/^[A-Za-z]+$/.test(sequence)) {
        return { status: 400, body: { ok: false, error: `invalid sequence for ${entry?.name ?? entry?.id ?? '?'}` } };
      }
      if (sequence.length > MAX_RESIDUES) {
        return { status: 400, body: { ok: false, error: `sequence ${entry?.name ?? entry?.id ?? '?'} is too long` } };
      }
      cleaned.push({ id: String(entry?.id ?? cleaned.length), name: String(entry?.name ?? ''), sequence });
    }

    const status = await detect(false);
    if (!status.available) {
      return {
        status: 503,
        body: {
          ok: false,
          error: status.error || 'ANARCI is not available in the configured Python environment.',
        },
      };
    }

    const digest = createHash('sha1')
      .update(scheme)
      .update('\u0000')
      .update(cleaned.map((entry) => `${entry.id}:${entry.name}:${entry.sequence}`).join('\u0001'))
      .digest('hex');
    if (cache.has(digest)) return { status: 200, body: { ...cache.get(digest), cached: true } };

    const outcome = await run(status.python, [RUNNER, scheme], {
      timeout: settings.timeoutMs,
      input: JSON.stringify({ scheme, sequences: cleaned }),
      env: childEnv(),
    });
    if (outcome.timedOut) {
      return {
        status: 504,
        body: { ok: false, error: `ANARCI timed out after ${Math.round(settings.timeoutMs / 1000)}s` },
      };
    }
    if (!outcome.stdout.trim()) {
      const detail = (outcome.stderr || outcome.error || '').trim().split('\n').slice(-3).join('\n');
      return { status: 500, body: { ok: false, error: detail || 'ANARCI produced no output' } };
    }
    let payload;
    try {
      payload = JSON.parse(outcome.stdout);
    } catch {
      return { status: 500, body: { ok: false, error: 'ANARCI output was not JSON' } };
    }
    if (!payload.ok) return { status: 500, body: { ok: false, error: payload.error || 'ANARCI failed' } };
    payload.scheme = scheme;
    payload.anarciVersion = payload.anarciVersion || status.version;
    if (cache.size > 32) cache.clear();
    cache.set(digest, payload);
    return { status: 200, body: payload };
  };

  const send = (res, status, body) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(body));
  };

  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) {
        reject(new Error('request body too large'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/msa-studio/api/status',
    handler: async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const anarci = await detect(url.searchParams.get('refresh') === '1');
        send(res, 200, {
          ok: true,
          anarci,
          config: {
            scheme: settings.scheme,
            timeoutMs: settings.timeoutMs,
            runner: RUNNER,
            pythonPath: settings.pythonPath,
            hmmerPath: settings.hmmerPath || hmmerDirs().join(delimiter),
          },
        });
      } catch (error) {
        send(res, 500, { ok: false, error: String(error?.message ?? error) });
      }
    },
  }), 'msa-studio: status route');

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/msa-studio/api/anarci',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'POST required' });
        return;
      }
      let body;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        send(res, 400, { ok: false, error: 'invalid JSON body' });
        return;
      }
      try {
        const result = await annotateBody(body);
        send(res, result.status, result.body);
      } catch (error) {
        send(res, 500, { ok: false, error: String(error?.message ?? error) });
      }
    },
  }), 'msa-studio: annotate route');

  // Browser-side diagnostics: a crashing panel reports its stack here so the
  // failure can be read from outside the renderer.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/msa-studio/api/log',
    handler: async (req, res) => {
      if (req.method === 'GET') {
        send(res, 200, { ok: true, logs: diagnostics });
        return;
      }
      if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'GET or POST required' });
        return;
      }
      try {
        const entry = JSON.parse(await readBody(req));
        diagnostics.push({
          at: entry?.at ?? Date.now(),
          event: String(entry?.event ?? 'unknown'),
          message: String(entry?.message ?? ''),
          componentStack: String(entry?.componentStack ?? ''),
        });
        if (diagnostics.length > 50) diagnostics.shift();
        res.statusCode = 204;
        res.end();
      } catch {
        send(res, 400, { ok: false, error: 'invalid JSON body' });
      }
    },
  }), 'msa-studio: diagnostics route');
}
