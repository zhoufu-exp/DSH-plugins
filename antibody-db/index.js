/**
 * Antibody database Host half.
 *
 * Owns one JSON database file and exposes it twice:
 *   - the `antibody_db` agent tool, so a chat can check, import, search,
 *     update, export and delete records;
 *   - a small JSON HTTP API under `/antibody-db/api` for the Web panel.
 *
 * The store is the single source of truth: the panel and the tool call the same
 * service, so a rule change applies to both.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { createService } from './src/service.js';
import { problemText } from './src/core.js';

/** Route prefix of the panel API. */
const API = '/antibody-db/api';
/** Largest accepted paste or import file. */
const MAX_BYTES = 8 * 1024 * 1024;
/** Tool results stay bounded; the panel and `list` show more. */
const TOOL_ITEMS = 25;

export const name = 'antibody-db';
export const inject = ['tools', 'webServer'];

/**
 * Resolve the configured database path against `$DSH_HOME`.
 * @param {object} config plugin row config.
 * @returns {string} absolute database path.
 */
function resolveDbPath(config) {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  const configured = typeof config.dbPath === 'string' ? config.dbPath.trim() : '';
  if (!configured) return join(home, 'antibody-db', 'antibody-db.json');
  const expanded = configured.startsWith('~') ? join(homedir(), configured.slice(1)) : configured;
  return isAbsolute(expanded) ? expanded : join(home, expanded);
}

/** Best-effort session working directory for relative file paths. */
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

/** Resolve one input path against the session directory. */
function resolveInput(path, base) {
  const raw = String(path ?? '').trim();
  if (!raw) return '';
  if (isAbsolute(raw)) return raw;
  if (raw.startsWith('~')) return join(homedir(), raw.slice(1));
  return resolve(base, raw);
}

/** Read a UTF-8 file with a size bound and a readable failure. */
function readTextFile(path) {
  if (!existsSync(path)) throw new Error(`找不到文件：${path}`);
  const buffer = readFileSync(path);
  if (buffer.length > MAX_BYTES) throw new Error(`文件超过 ${Math.round(MAX_BYTES / 1024 / 1024)} MB：${path}`);
  return buffer.toString('utf8');
}

/** Two-digit pad. */
const pad2 = (value) => String(value).padStart(2, '0');

/** ISO timestamp as local `YYYY-MM-DD HH:mm`. */
function localStamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso ?? '');
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** ISO timestamp as a local `YYYY-MM-DD` date. */
function localDate(iso) {
  return localStamp(iso).slice(0, 10);
}

/** One-line description of an item's size and layout. */
function describeItem(item) {
  const parts = [];
  if (item.layout) parts.push(item.layout);
  if (item.totalLength) parts.push(`${item.totalLength} ${item.seqType === 'nt' ? 'nt' : 'aa'}`);
  return parts.join('，');
}

/** Render the check/import item list as text. */
function renderItems(items, limit = TOOL_ITEMS) {
  const lines = [];
  for (const item of items.slice(0, limit)) {
    const head = `- 第${item.index}条 ${item.name}`;
    const size = describeItem(item);
    if (item.status === 'new') lines.push(`${head}（${size}）→ 新增`);
    else if (item.status === 'duplicate') {
      lines.push(item.inBatch
        ? `${head}（${size}）→ 与本次粘贴第 ${item.batchIndex ?? '?'} 条${item.batchName ? `「${item.batchName}」` : ''}完全重复，不入库`
        : `${head}（${size}）→ 与 ${item.existingId}${item.existingName ? `「${item.existingName}」` : ''}完全重复`);
    } else {
      const reason = item.problems.map((problem) => problemText(problem, 'zh')).join('；');
      lines.push(`${head} → 无效：${reason}`);
    }
    const notes = (item.warnings ?? []).slice(0, 2).map((warning) => problemText(warning, 'zh'));
    if (notes.length > 0 && item.status === 'new') lines.push(`  · ${notes.join('；')}`);
  }
  if (items.length > limit) lines.push(`- 其余 ${items.length - limit} 条略（用 list 查看全部记录）`);
  return lines.join('\n');
}

/** One-line count summary. */
function renderCounts(counts) {
  return `共 ${counts.total} 条：新增 ${counts.new}，完全重复 ${counts.duplicate}，无效 ${counts.invalid}`;
}

/**
 * Register the tool and the panel routes.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host context.
 * @param {object} [config] plugin row config.
 */
export function apply(ctx, config = {}) {
  const dbPath = resolveDbPath(config);
  const service = createService({ dbPath, config });
  const settings = service.settings;
  /** Browser-side crash reports, kept in memory for the panel log route. */
  const diagnostics = [];

  const tool = {
    name: 'antibody_db',
    description: [
      'Deduplicate antibody sequences and keep them in a local JSON database.',
      'Actions: check (dry-run duplicate report), import (check then store), search, list, get, update, remove, stats, export.',
      'update edits name, notes, comments (tags) or project; addTags/removeTags/project accept ids to change several records at once, or all=true to change every record.',
      'A record is one antibody with one to four chains in the H/L/M/N convention, e.g. a bispecific H+L+M+N or a VHH `H`. Input: FASTA (`>name.H`, `_L`, `_M`, `_N`), a TSV/CSV table with H/L/M/N (or VH/VL) columns, or one plain sequence line.',
      'Ingestion rules: sequences are upper-cased and stripped of separators; at least one chain must survive; amino-acid chains need the configured minimum length; internal stops and unknown characters reject the record.',
      'Duplicate detection is exact and based on sequences only: a record matches when its chain sequences match exactly, regardless of the chain labels (H/L/M/N are human annotations) and regardless of the order they appear in. A single different residue is a new record. No similarity matching is performed.',
      `The database file is ${dbPath} unless the plugin row sets dbPath.`,
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['check', 'import', 'search', 'list', 'get', 'update', 'remove', 'stats', 'export'],
          description: 'Operation to run. check and import need content or path.',
        },
        content: { type: 'string', description: 'Sequence input (FASTA, TSV/CSV with a header row, or one plain sequence per line).' },
        path: { type: 'string', description: 'Read the input from this file instead of content; relative paths resolve against the session working directory.' },
        format: { type: 'string', enum: ['fasta', 'table', 'raw'], description: 'Input format; omit to detect it.' },
        source: { type: 'string', description: 'Provenance label stored with the batch, e.g. a project or file name.' },
        strict: { type: 'boolean', description: 'With import: write nothing when any record is invalid or exactly duplicates a stored one.' },
        ids: { type: 'array', items: { type: 'string' }, description: 'Record ids for get, remove, export or update; with addTags/removeTags this tags several records at once.' },
        id: { type: 'string', description: 'One record id for update.' },
        all: { type: 'boolean', description: 'With update and addTags/removeTags: apply the tag change to every record.' },
        name: { type: 'string', description: 'With update: new display name.' },
        notes: { type: 'string', description: 'With update: replace the notes.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'With update: replace all comments (tags).' },
        addTags: { type: 'array', items: { type: 'string' }, description: 'With update: add comments (tags).' },
        removeTags: { type: 'array', items: { type: 'string' }, description: 'With update: remove comments (tags).' },
        project: { type: 'string', description: 'With update: set the project label. With search/list/export: keep only records of this project.' },
        query: { type: 'string', description: 'For search/list: match id, name, comment or a sequence fragment of 5+ residues.' },
        tag: { type: 'string', description: 'For search/list/export: keep only records with this comment (tag).' },
        layout: { type: 'string', description: 'For search/list/export: chain layout such as H+L or H.' },
        limit: { type: 'integer', description: 'For search/list: page size, default 50, maximum 500.' },
        offset: { type: 'integer', description: 'For search/list: page offset.' },
        exportFormat: { type: 'string', enum: ['fasta', 'tsv', 'csv', 'json'], description: 'For export: output format, default fasta.' },
        outPath: { type: 'string', description: 'For export: write here instead of the session directory.' },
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
      const dir = sessionDirectory(ctx, exec);
      const action = String(args.action ?? '');
      const content = () => {
        if (typeof args.content === 'string' && args.content.trim()) return args.content;
        if (typeof args.path === 'string' && args.path.trim()) return readTextFile(resolveInput(args.path, dir));
        throw new Error('这个操作需要 content 或 path。');
      };

      if (action === 'check') {
        const plan = await service.check({ content: content(), format: args.format, source: args.source });
        const text = [
          `查重完成（未写入）：${renderCounts(plan.counts)}`,
          renderItems(plan.items),
          plan.issues.length > 0 ? `另有 ${plan.issues.length} 条解析提示：${plan.issues.slice(0, 5).map((issue) => problemText(issue, 'zh')).join('；')}` : '',
          `入库策略：按序列完全匹配（任一残基不同即视为新记录；链标签与输入顺序不影响判定）；完全重复时 ${settings.onDuplicate === 'merge' ? '合并元数据' : '跳过'}；最短长度 ${settings.minLength} aa。`,
        ].filter(Boolean).join('\n');
        return { text };
      }

      if (action === 'import') {
        const result = await service.importContent({ content: content(), format: args.format, source: args.source, strict: args.strict === true });
        if (result.empty) return { text: '这批输入里没有识别到抗体序列。' };
        const counts = result.counts ?? result.plan.counts;
        const lines = [];
        if (!result.applied) {
          lines.push(result.blocked
            ? `严格模式未入库：${renderCounts(counts)}`
            : `未写入：${renderCounts(counts)}`);
        } else {
          lines.push(`入库完成（批次 ${result.batchId}）：${renderCounts(counts)}`);
          if (result.inserted.length > 0) lines.push(`新增 ${result.inserted.length} 条：${result.inserted.join('、')}`);
          if (result.merged.length > 0) lines.push(`合并重复 ${result.merged.length} 条：${result.merged.join('、')}`);
          if (result.skipped > 0) lines.push(`跳过 ${result.skipped} 条（批内重复或策略为 skip）`);
          lines.push(`库内合计 ${result.total} 条记录。`);
        }
        lines.push(renderItems(result.plan.items));
        return { text: lines.filter(Boolean).join('\n') };
      }

      if (action === 'stats') {
        const state = await service.state();
        const { stats } = state;
        const layouts = Object.entries(stats.layouts ?? {}).map(([layout, count]) => `${layout} ${count}`).join('，') || '无';
        const deleted = (state.deletions ?? []).slice(0, 5).map((entry) => `${entry.id} ${entry.name}（${localDate(entry.at)}）`);
        const restored = (state.restores ?? []).slice(0, 3).map((entry) => `${localStamp(entry.at)} ← ${entry.from}`);
        const text = [
          `抗体库：${stats.total} 条记录，${stats.chains} 条链；布局 ${layouts}。`,
          `氨基酸序列 ${stats.aa} 条，核苷酸序列 ${stats.nt} 条；导入批次 ${stats.batches} 次。`,
          stats.tags.length > 0 ? `注释：${stats.tags.map((entry) => `${entry.tag}(${entry.count})`).join('，')}` : '注释：无',
          stats.projects.length > 0 ? `项目：${stats.projects.map((entry) => `${entry.project}(${entry.count})`).join('，')}` : '项目：无',
          stats.lastBatch ? `最近批次 ${stats.lastBatch.id}（${localStamp(stats.lastBatch.at)}，新增 ${stats.lastBatch.inserted}，合并 ${stats.lastBatch.merged}）` : '尚无导入批次',
          deleted.length > 0 ? `最近删除：${deleted.join('，')}${(state.deletions ?? []).length > 5 ? ' …' : ''}` : '最近删除：无',
          restored.length > 0 ? `最近回滚：${restored.join('，')}` : '最近回滚：无',
          `数据库文件：${state.dbPath}（${(stats.bytes / 1024).toFixed(1)} KB）`,
        ].join('\n');
        return { text };
      }

      if (action === 'search' || action === 'list') {
        const result = await service.search({
          query: args.query,
          tag: args.tag,
          project: args.project,
          layout: args.layout,
          limit: args.limit,
          offset: args.offset,
        });
        if (result.records.length === 0) return { text: `没有匹配的记录（库内共 ${result.total} 条）。` };
        const lines = [`${action === 'search' ? '搜索结果' : '记录列表'}：${result.total} 条，显示 ${result.records.length} 条（偏移 ${result.offset}）。`];
        for (const record of result.records) {
          lines.push(`${record.id}  ${record.name}  [${record.layout} ${record.totalLength}${record.seqType === 'nt' ? 'nt' : 'aa'}]  项目 ${record.source || 'manual'}${record.tags.length ? `  注释 ${record.tags.join('、')}` : ''}`);
        }
        return { text: lines.join('\n') };
      }

      if (action === 'get') {
        const ids = Array.isArray(args.ids) && args.ids.length > 0 ? args.ids : (args.id ? [args.id] : []);
        if (ids.length === 0) throw new Error('get 需要 ids。');
        const result = await service.get(ids);
        if (result.records.length === 0) return { text: `没有找到：${result.missing.join('、')}` };
        const blocks = result.records.slice(0, 5).map((record) => {
          const chains = record.chains.map((chain) => `  ${chain.label} (${chain.length}): ${chain.seq}`).join('\n');
          return `${record.id} ${record.name} [${record.layout}]\n${chains}\n  项目 ${record.source?.label ?? ''}，批次 ${record.source?.batch ?? ''}，出现 ${record.seen} 次，加入 ${localDate(record.createdAt)}${record.tags.length ? `，注释 ${record.tags.join('、')}` : ''}${record.notes ? `\n  备注：${record.notes}` : ''}`;
        });
        const tail = result.records.length > 5 ? `\n其余 ${result.records.length - 5} 条未展开。` : '';
        const missing = result.missing.length > 0 ? `\n未找到：${result.missing.join('、')}` : '';
        return { text: `${blocks.join('\n\n')}${tail}${missing}` };
      }

      if (action === 'update') {
        const patch = {};
        for (const key of ['name', 'notes', 'tags', 'addTags', 'removeTags', 'project']) {
          if (args[key] !== undefined) patch[key] = args[key];
        }
        const ids = Array.isArray(args.ids) && args.ids.length > 0 ? args.ids : (args.id ? [args.id] : []);
        const bulkSafe = patch.name === undefined && patch.notes === undefined && patch.tags === undefined
          && (patch.addTags !== undefined || patch.removeTags !== undefined || patch.project !== undefined);
        const addTags = Array.isArray(patch.addTags) ? patch.addTags : [];
        const removeTags = Array.isArray(patch.removeTags) ? patch.removeTags : [];
        const project = typeof patch.project === 'string' ? patch.project : undefined;
        const describeBulk = (count) => {
          const parts = [];
          if (addTags.length > 0) parts.push(`添加注释 ${addTags.map((tag) => `#${tag}`).join('、')}`);
          if (removeTags.length > 0) parts.push(`移除注释 ${removeTags.map((tag) => `#${tag}`).join('、')}`);
          if (project !== undefined) parts.push(`把项目设为「${project}」`);
          return `已更新 ${count} 条记录${parts.length ? `：${parts.join('；')}` : ''}`;
        };

        if (ids.length > 0 && bulkSafe) {
          const result = await service.updateTags({ ids, addTags, removeTags, project });
          if (result.updated.length === 0) return { text: `没有找到：${result.missing.join('、')}` };
          return { text: `${describeBulk(result.updated.length)}。${result.missing.length ? `\n未找到：${result.missing.join('、')}` : ''}` };
        }

        if (ids.length === 0) {
          if (!args.all || !bulkSafe) throw new Error('update 需要 id 或 ids；对全部记录改注释/项目请加 all=true。');
          const result = await service.updateTags({ all: true, addTags, removeTags, project });
          return { text: `${describeBulk(result.updated.length)}。` };
        }

        if (ids.length > 1) throw new Error('批量修改只支持注释与项目；改名称或备注请一次指定一个 id。');
        const record = await service.update(ids[0], patch);
        if (!record) return { text: `没有找到 ${ids[0]}。` };
        return { text: `${record.id} 已更新：${record.name}（项目 ${record.source ?? ''}）${record.tags.length ? `  注释 ${record.tags.join('、')}` : ''}${record.notes ? `\n备注：${record.notes}` : ''}` };
      }

      if (action === 'remove') {
        const ids = Array.isArray(args.ids) ? args.ids : (args.id ? [args.id] : []);
        if (ids.length === 0) throw new Error('remove 需要 ids。');
        const result = await service.remove(ids);
        return {
          text: `已删除 ${result.removed.length} 条：${result.removed.join('、') || '无'}${result.missing.length ? `\n未找到：${result.missing.join('、')}` : ''}\n库内剩余 ${result.total} 条。`,
        };
      }

      if (action === 'export') {
        const result = await service.exportRecords({
          format: args.exportFormat,
          ids: Array.isArray(args.ids) ? args.ids : [],
          tag: args.tag,
          project: args.project,
          layout: args.layout,
          query: args.query,
        });
        if (result.count === 0) return { text: '没有匹配的记录可导出。' };
        const target = args.outPath
          ? resolveInput(args.outPath, dir)
          : join(dir, result.filename);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, result.text, 'utf8');
        return { text: `已导出 ${result.count} 条记录到 ${target}（${(Buffer.byteLength(result.text) / 1024).toFixed(1)} KB，${basename(target)}）。` };
      }

      throw new Error(`未知操作：${action}`);
    },
  };

  ctx.effect(() => ctx.tools.register(tool), 'antibody-db: tool');

  // A hard dependency: the panel API must exist whenever the Web host does.
  // Declaring it in `inject` also makes Cordis wait for the service to start,
  // instead of silently skipping route registration when `apply` runs early.
  const web = ctx.webServer;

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
      if (size > MAX_BYTES) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      try {
        resolveBody(chunks.length === 0 ? {} : JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });

  /** Wrap a JSON handler with method, body and error handling. */
  const route = (path, method, handler) => web.register({
    kind: 'exact',
    path,
    handler: async (req, res) => {
      if (req.method !== method) {
        send(res, 405, { ok: false, error: `需要 ${method}` });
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

  ctx.effect(() => route(`${API}/state`, 'GET', () => service.state()), 'antibody-db: state route');
  ctx.effect(() => route(`${API}/snapshots`, 'GET', () => service.snapshots()), 'antibody-db: snapshots route');
  ctx.effect(() => route(`${API}/restore`, 'POST', (body) => service.restore(body.name)), 'antibody-db: restore route');
  ctx.effect(() => route(`${API}/check`, 'POST', (body) => service.check({ content: body.content ?? '', format: body.format, source: body.source })), 'antibody-db: check route');
  ctx.effect(() => route(`${API}/import`, 'POST', async (body) => {
    const content = typeof body.content === 'string' && body.content.trim() ? body.content : '';
    if (!content) throw new Error('没有可入库的内容');
    const result = await service.importContent({ content, format: body.format, source: body.source, strict: body.strict === true });
    return { result };
  }), 'antibody-db: import route');
  ctx.effect(() => route(`${API}/update`, 'POST', async (body) => {
    if (!body.id) throw new Error('缺少 id');
    const record = await service.update(body.id, body.patch ?? {});
    return { record };
  }), 'antibody-db: update route');
  ctx.effect(() => route(`${API}/remove`, 'POST', (body) => service.remove(Array.isArray(body.ids) ? body.ids : [])), 'antibody-db: remove route');
  ctx.effect(() => route(`${API}/record`, 'GET', async (_body, req) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const id = url.searchParams.get('id') ?? '';
    return service.get([id]);
  }), 'antibody-db: record route');

  ctx.effect(() => web.register({
    kind: 'exact',
    path: `${API}/export`,
    handler: async (req, res) => {
      if (req.method !== 'GET') {
        send(res, 405, { ok: false, error: '需要 GET' });
        return;
      }
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const format = url.searchParams.get('format') ?? 'fasta';
        const tag = url.searchParams.get('tag') ?? '';
        const project = url.searchParams.get('project') ?? '';
        const layout = url.searchParams.get('layout') ?? '';
        const query = url.searchParams.get('query') ?? '';
        const result = await service.exportRecords({ format, tag, project, layout, query });
        res.statusCode = 200;
        res.setHeader('content-type', `${result.mime}; charset=utf-8`);
        res.setHeader('content-disposition', `attachment; filename="${result.filename}"`);
        res.setHeader('cache-control', 'no-store');
        res.end(result.text);
      } catch (error) {
        send(res, 400, { ok: false, error: String(error?.message ?? error) });
      }
    },
  }), 'antibody-db: export route');

  ctx.effect(() => web.register({
    kind: 'exact',
    path: `${API}/log`,
    handler: async (req, res) => {
      if (req.method === 'GET') {
        send(res, 200, { ok: true, entries: diagnostics });
        return;
      }
      if (req.method !== 'POST') {
        res.statusCode = 204;
        res.end();
        return;
      }
      try {
        const entry = await readBody(req);
        diagnostics.push({
          at: Number(entry?.at) || Date.now(),
          event: String(entry?.event ?? 'unknown').slice(0, 60),
          message: String(entry?.message ?? '').slice(0, 4000),
          componentStack: String(entry?.componentStack ?? '').slice(0, 4000),
        });
        if (diagnostics.length > 20) diagnostics.shift();
      } catch {
        // Diagnostics never fail loudly.
      }
      res.statusCode = 204;
      res.end();
    },
  }), 'antibody-db: diagnostics route');
}
