/**
 * Patent sequence plugin — Host half.
 *
 * Exposes:
 *   - `patent_seq_search` / `patent_seq_fetch` / `patent_seq_family` agent
 *     tools, so a chat can resolve a patent number and download its sequences;
 *   - a JSON HTTP API under `/patent-seq/api` for the Web panel.
 *
 * The panel and the tools call the same `src/sources.js` functions, so both
 * show the same hits and download the same records.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import {
  DATABASES,
  FORMATS,
  databaseById,
  formatById,
  parsePatent,
  selectionName,
} from './src/shared.js';
import { family, fetchRows, ncbiSearch, ncbiSummaries, search } from './src/sources.js';

const API = '/patent-seq/api';
const TOOL_ROWS = 40;
const MAX_BODY = 2 * 1024 * 1024;

export const name = 'patent-seq';
export const inject = ['tools'];


/** Best-effort session working directory for relative output paths. */
function sessionDirectory(ctx, exec) {
  try {
    const service = ctx.get('workingDirectory');
    const session = exec?.agent?.session;
    if (service && session) return service.get(session);
  } catch {
    // fall through to the process directory
  }
  return process.cwd();
}

/** Resolve one path against a base directory. */
function resolvePath(path, base) {
  const raw = String(path ?? '').trim();
  if (!raw) return '';
  if (isAbsolute(raw)) return raw;
  if (raw.startsWith('~')) return join(homedir(), raw.slice(1));
  return resolve(base, raw);
}


/** Render search hits as a compact text table. */
function renderHits(rows, { limit = TOOL_ROWS, warnings = [] } = {}) {
  const lines = [];
  const proteins = rows.filter((row) => row.molecule !== 'dna');
  const dna = rows.filter((row) => row.molecule === 'dna');
  const section = (title, list) => {
    if (list.length === 0) return;
    lines.push(title);
    for (const row of list.slice(0, limit)) {
      const patent = row.patents?.[0] ? ` · ${row.patents[0]}` : '';
      const source = row.source ? ` [${row.source}:${row.db}]` : '';
      const seq = row.seqId != null ? ` SEQ ${row.seqId}` : '';
      const description = row.description ? ` — ${row.description}` : '';
      lines.push(`- ${row.accession}${source}${patent}${seq} · ${row.length ?? '?'} ${row.molecule === 'dna' ? 'nt' : 'aa'}${description}`);
    }
    if (list.length > limit) lines.push(`  … ${list.length - limit} more`);
  };
  section(`Protein sequences (${proteins.length})`, proteins);
  section(`Nucleotide sequences (${dna.length})`, dna);
  if (rows.length === 0) lines.push('No sequence records matched.');
  for (const warning of warnings) lines.push(`Note: ${warning}`);
  return lines.join('\n');
}

/** Distinct office-normalized patent numbers behind a row set. */
function patentsOf(rows) {
  return [...new Set(rows
    .map((row) => row.patents?.[0])
    .filter(Boolean)
    .map((value) => parsePatent(value)?.normalized ?? String(value)))];
}

/** File extension for the format a download actually produced. */
function extensionFor(formats, requested) {
  const produced = new Set(formats ?? []);
  if (produced.size === 1) {
    const only = [...produced][0];
    if (only === 'embl') return 'embl';
    if (only === 'genbank') return 'gb';
    return formatById(only).ext;
  }
  if (produced.size > 1) return 'txt';
  return formatById(requested).ext;
}

/** Build the default output file name for a selection. */
function defaultFileName({ rows, format, formats }) {
  return `${selectionName(patentsOf(rows))}.${extensionFor(formats, format)}`;
}

/** Write a payload and report its location. */
function writeOutput(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
  return { path, bytes: Buffer.byteLength(text) };
}

/**
 * Register the tools and the panel routes.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {object} [config] plugin row config.
 */
export function apply(ctx, config = {}) {
  const settings = { defaultLimit: 50, maxRows: 2000 };

  const searchTool = {
    name: 'patent_seq_search',
    description: [
      'Find DNA or protein sequences disclosed in a patent, across USPTO, WIPO/PCT, EPO, JPO and KIPO.',
      'Give a patent number (US10517942, WO2010138675, EP0054331, JP2006516089, KR20047013665) or free text when a database is named.',
      'Returns sequence accessions with patent number, molecule and length; pass them to patent_seq_fetch to download.',
      'Sources: EBI patentdata (USPTO/EPO/JPO/KIPO proteins, non-redundant patent DNA and protein sets) and the NCBI GenBank patent division (PCT/WO protein and nucleotide records, plus USPTO/EPO cross-checks).',
      'WIPO/PCT records exist only in NCBI GenBank; JP and KR coverage is strongest in EBI patentdata.',
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        patent: {
          type: 'string',
          description: 'Patent number with an office prefix, e.g. US10517942, WO2010138675, EP0054331, JP2006516089, KR20047013665. Spaces, commas, slashes, hyphens and kind codes are ignored.',
        },
        query: {
          type: 'string',
          description: 'Free text or a sequence accession, used when no patent number is given (e.g. "glucagon", "AAA00053").',
        },
        database: {
          type: 'string',
          enum: DATABASES.filter((entry) => entry.source !== 'family').map((entry) => entry.id),
          description: 'Sequence database; default auto resolves the patent across all sources.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 2000,
          description: `Records fetched per source per patent, default ${settings.defaultLimit}. The merged result can be larger because EBI and NCBI are both queried.`,
        },
        seqIds: {
          type: 'string',
          description: 'Keep only these sequence numbers (SEQ ID), written as a list or ranges: "7-10,18,22". The filter is pushed into EBI Search and applied to NCBI rows locally.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: { text: { type: 'string' } },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
    },
    async execute(args) {
      if (!args.patent && !args.query) throw new Error('Give a patent number or a search term.');
      const database = args.database ?? 'auto';
      const entry = databaseById(database);
      if (!entry) throw new Error(`Unknown database: ${database}`);
      if (entry.source === 'family') throw new Error('Use patent_seq_family for the patent family database.');
      const limit = Math.min(Number(args.limit) || settings.defaultLimit, settings.maxRows);
      const result = await search({ patent: args.patent, query: args.query, database, limit, seqIds: args.seqIds });
      const filter = args.seqIds ? ` · SEQ IDs ${args.seqIds}` : '';
      const heading = args.patent
        ? `Patent ${parsePatent(args.patent)?.display ?? args.patent}${filter} · ${result.rows.length} sequence record(s)`
        : `Search "${args.query}"${filter} · ${result.rows.length} sequence record(s)`;
      return { text: `${heading}\n\n${renderHits(result.rows, { warnings: result.warnings })}` };
    },
  };

  const fetchTool = {
    name: 'patent_seq_fetch',
    description: [
      'Download patent sequences and write them to a file.',
      'Give either a patent number (all of its sequences are resolved and downloaded) or accessions from patent_seq_search plus the database they came from.',
      'Formats: fasta (default), embl, genbank, annot, entrysize, seqxml. NCBI records are returned as FASTA or GenBank flat files; EBI patent databases have no GenBank output, so EMBL is written instead.',
      'Writes into the session working directory unless outPath says otherwise, and reports the path, record count and the first records.',
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        patent: {
          type: 'string',
          description: 'Patent number to resolve and download completely, e.g. US10517942 or WO2010138675.',
        },
        accessions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Sequence accessions returned by patent_seq_search. Requires database.',
        },
        database: {
          type: 'string',
          enum: DATABASES.filter((entry) => entry.source !== 'family').map((entry) => entry.id),
          description: 'Source database id, shown as `[source:db]` in patent_seq_search results (e.g. uspto_prt for EBI rows, wipo for NCBI rows). With accessions this is required; with a patent it restricts the search (default auto).',
        },
        molecule: {
          type: 'string',
          enum: ['auto', 'protein', 'dna'],
          description: 'With accessions from the WIPO database: which NCBI records to look up; default auto tries protein then nucleotide.',
        },
        format: {
          type: 'string',
          enum: FORMATS.map((entry) => entry.id),
          description: 'Output format, default fasta.',
        },
        outPath: {
          type: 'string',
          description: 'Write here instead of the session directory; a directory may be given, in which case the default file name is used.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 2000,
          description: `Records fetched per source when resolving a patent, default ${settings.maxRows} (the whole patent).`,
        },
        seqIds: {
          type: 'string',
          description: 'With a patent: download only these sequence numbers, written as a list or ranges such as "7-10,18,22".',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: { text: { type: 'string' } },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
    },
    async execute(args, exec) {
      if (!args.patent && (!Array.isArray(args.accessions) || args.accessions.length === 0)) {
        throw new Error('Give a patent number or a list of accessions.');
      }
      const format = args.format ?? 'fasta';
      if (!formatById(format)) throw new Error(`Unknown format: ${format}`);
      const database = args.database ?? 'auto';
      const entry = databaseById(database);
      if (!entry) throw new Error(`Unknown database: ${database}`);
      if (entry.source === 'family') throw new Error('The patent family database has no sequences to download.');

      let rows;
      if (args.patent) {
        const limit = Math.min(Number(args.limit) || settings.maxRows, settings.maxRows);
        const result = await search({ patent: args.patent, database, limit, seqIds: args.seqIds });
        if (result.rows.length === 0) {
          return { text: `No sequence records found for ${args.patent}.` };
        }
        rows = result.rows;
      } else {
        if (!args.database || args.database === 'auto') {
          throw new Error('With accessions, set database to the id shown in brackets by patent_seq_search (for example uspto_prt, or wipo for NCBI records).');
        }
        rows = await rowsForAccessions(args.accessions, entry, args.molecule);
      }

      const output = await fetchRows(rows, format);
      if (!output.text.trim()) {
        return { text: `No records were returned (missing: ${output.missing.join(', ') || 'none'}).` };
      }
      const dir = sessionDirectory(ctx, exec);
      const requested = resolvePath(args.outPath, dir);
      const name = defaultFileName({ rows, format, formats: output.formats });
      const target = requested
        ? (/\.[A-Za-z0-9]+$/.test(basename(requested)) ? requested : join(requested, name))
        : join(dir, name);
      const written = writeOutput(target, output.text);
      const preview = output.text.split('\n').slice(0, 10).join('\n');
      const lines = [
        `Downloaded ${output.count} record(s) for ${patentsOf(rows).join(', ') || 'the selection'}.`,
        `File: ${written.path} (${(written.bytes / 1024).toFixed(1)} KB, ${format}, produced as ${output.formats.join(' + ') || format})`,
      ];
      if (output.missing.length > 0) lines.push(`Not found: ${output.missing.join(', ')}`);
      for (const warning of output.warnings) lines.push(`Note: ${warning}`);
      lines.push('', 'Preview:', '```', preview, '```');
      return { text: lines.join('\n') };
    },
  };

  const familyTool = {
    name: 'patent_seq_family',
    description: 'Look up the WIPO simple patent family and classifications for a patent number (EBI patentdata patent equivalents), e.g. to find equivalent US, EP, JP or KR publications.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['patent'],
      properties: {
        patent: {
          type: 'string',
          description: 'Patent number, e.g. US10517942, EP0054331 or a bare number such as 10517942.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: { text: { type: 'string' } },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
    },
    async execute(args) {
      const result = await family(args.patent);
      return { text: `Patent family for ${result.patent}\n\n${result.text}` };
    },
  };

  ctx.effect(() => ctx.tools.register(searchTool), 'patent-seq: search tool');
  ctx.effect(() => ctx.tools.register(fetchTool), 'patent-seq: fetch tool');
  ctx.effect(() => ctx.tools.register(familyTool), 'patent-seq: family tool');

  const web = ctx.get('webServer');
  if (!web) return;

  const send = (res, status, body) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(body));
  };

  const readBody = (req) => new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      try {
        resolveBody(chunks.length === 0 ? {} : JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Request body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });

  const route = (path, method, handler) => web.register({
    kind: 'exact',
    path,
    handler: async (req, res) => {
      if (req.method !== method) {
        send(res, 405, { ok: false, error: `Expected ${method}` });
        return;
      }
      try {
        const body = method === 'POST' ? await readBody(req) : {};
        const payload = await handler(body, req);
        send(res, 200, { ok: true, ...payload });
      } catch (error) {
        send(res, 400, { ok: false, error: String(error?.message ?? error) });
      }
    },
  });

  ctx.effect(() => route(`${API}/catalog`, 'GET', () => ({
    plugin: { name: 'dsh-patent-seq', version: '1.0.0' },
    databases: DATABASES,
    formats: FORMATS,
    defaults: settings,
  })), 'patent-seq: catalog route');

  ctx.effect(() => route(`${API}/search`, 'POST', async (body) => {
    const database = body.database ?? 'auto';
    const entry = databaseById(database);
    if (!entry) throw new Error(`Unknown database: ${database}`);
    if (entry.source === 'family') throw new Error('Use the family route for the patent family database.');
    const limit = Math.min(Number(body.limit) || settings.defaultLimit, settings.maxRows);
    const result = await search({ patent: body.patent, query: body.query, database, limit, seqIds: body.seqIds });
    return result;
  }), 'patent-seq: search route');

  ctx.effect(() => route(`${API}/family`, 'POST', async (body) => {
    if (!body.patent) throw new Error('Missing patent');
    return family(body.patent);
  }), 'patent-seq: family route');

  ctx.effect(() => route(`${API}/fetch`, 'POST', async (body) => {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) throw new Error('No rows to fetch');
    const format = body.format ?? 'fasta';
    const output = await fetchRows(rows, format);
    const ext = extensionFor(output.formats, format);
    const mime = output.formats.length > 1 ? 'text/plain' : (formatById(output.formats[0] ?? format).mime);
    return {
      ...output,
      filename: defaultFileName({ rows, format, formats: output.formats }),
      mime,
      ext,
    };
  }), 'patent-seq: fetch route');
}

/** Build rows for a direct accession download. */
async function rowsForAccessions(accessions, entry, molecule = 'auto') {
  const list = [...new Set((accessions ?? []).map((value) => String(value ?? '').trim()).filter(Boolean))];
  if (list.length === 0) throw new Error('No accessions given.');
  if (entry.source === 'ebi') {
    return list.map((accession) => ({ accession, source: 'ebi', db: entry.db, patents: [], molecule: entry.molecule === 'dna' ? 'dna' : 'protein' }));
  }
  if (entry.source === 'ncbi') {
    const databases = molecule === 'dna' ? ['nuccore'] : molecule === 'protein' ? ['protein'] : ['protein', 'nuccore'];
    const found = [];
    const missing = new Set(list);
    for (const db of databases) {
      if (missing.size === 0) break;
      const foundRows = await lookUpAccessions(db, [...missing]);
      for (const row of foundRows) {
        found.push(row);
        missing.delete(row.accession);
      }
    }
    if (missing.size > 0) {
      throw new Error(`Accessions not found at NCBI: ${[...missing].join(', ')}`);
    }
    return found;
  }
  throw new Error('This database cannot be downloaded by accession.');
}

/** Resolve accessions in one NCBI database via ESearch on the accession field. */
async function lookUpAccessions(db, accessions) {
  const phrase = accessions.map((accession) => `"${accession}"`).join(' OR ');
  const found = await ncbiSearch(db, phrase, accessions.length);
  if (found.ids.length === 0) return [];
  return ncbiSummaries(db, found.ids);
}
