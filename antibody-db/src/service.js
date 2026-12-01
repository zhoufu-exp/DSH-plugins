/**
 * Antibody database service: the operations shared by the agent tool and the
 * Web panel. It parses input, validates records, applies the duplicate rules and
 * writes the JSON store.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  analyzeRecord,
  buildIndex,
  compareCandidate,
  DEFAULT_LIMITS,
  groupEntries,
  parseInput,
} from './core.js';
import { AntibodyStore, isSnapshotName, SNAPSHOT_KEEP } from './store.js';

/** Config defaults; the bundle row may override them. */
export const DEFAULT_CONFIG = {
  onDuplicate: 'merge',
  minLength: DEFAULT_LIMITS.minLength,
  maxLength: DEFAULT_LIMITS.maxLength,
  minNtLength: DEFAULT_LIMITS.minNtLength,
  maxNtLength: DEFAULT_LIMITS.maxNtLength,
  maxAmbiguous: DEFAULT_LIMITS.maxAmbiguous,
};

const DUP_POLICIES = new Set(['merge', 'skip']);
const ITEM_LIMIT = 2000;

/** Two-digit pad. */
const pad = (value) => String(value).padStart(2, '0');

/** `YYYYMMDD-HHmmss` in local time, used by batch ids and export names. */
export function stamp(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/** Public summary of one stored record (no sequences). */
export function summarize(record) {
  return {
    id: record.id,
    name: record.name,
    layout: record.layout,
    seqType: record.seqType,
    totalLength: record.totalLength,
    chains: record.chains.map((chain) => ({ label: chain.label, length: chain.length })),
    tags: record.tags ?? [],
    source: record.source?.label ?? '',
    batch: record.source?.batch ?? '',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    seen: record.seen ?? 1,
  };
}

/** Normalize user config and reject unknown duplicate policies loudly. */
export function resolveConfig(raw = {}) {
  const settings = { ...DEFAULT_CONFIG };
  if (typeof raw.onDuplicate === 'string' && DUP_POLICIES.has(raw.onDuplicate)) settings.onDuplicate = raw.onDuplicate;
  for (const key of ['minLength', 'maxLength', 'minNtLength', 'maxNtLength']) {
    if (Number.isFinite(raw[key]) && raw[key] > 0) settings[key] = Math.round(raw[key]);
  }
  if (Number.isFinite(raw.maxAmbiguous) && raw.maxAmbiguous >= 0 && raw.maxAmbiguous <= 1) settings.maxAmbiguous = raw.maxAmbiguous;
  return settings;
}

/**
 * Create the service bound to one database file.
 * @param {{dbPath: string, config?: object}} options absolute path and settings.
 * @returns {object} service operations.
 */
export function createService({ dbPath, config = {} }) {
  const settings = resolveConfig(config);
  const store = new AntibodyStore(dbPath);
  const limits = {
    minLength: settings.minLength,
    maxLength: settings.maxLength,
    minNtLength: settings.minNtLength,
    maxNtLength: settings.maxNtLength,
    maxAmbiguous: settings.maxAmbiguous,
  };

  /** Analyze input into a plan, without writing anything. */
  const analyze = async ({ content, format, source = '' }) => {
    await store.load();
    const parsed = parseInput(content, format);
    const grouped = groupEntries(parsed.entries);
    const records = store.records;
    const index = buildIndex(records);
    const seenKeys = new Map();
    const items = [];
    const candidates = [];
    const issues = [...parsed.issues, ...grouped.issues];
    const counts = { total: 0, new: 0, duplicate: 0, invalid: 0 };

    for (const group of grouped.groups) {
      counts.total += 1;
      const analysis = analyzeRecord(group, limits);
      const item = {
        index: items.length + 1,
        name: group.name,
        status: 'invalid',
        layout: null,
        seqType: null,
        totalLength: null,
        chains: [],
        existingId: null,
        existingName: null,
        inBatch: false,
        batchIndex: null,
        batchName: null,
        problems: [],
        warnings: analysis.warnings ?? [],
      };

      if (!analysis.ok) {
        item.problems = analysis.problems;
        counts.invalid += 1;
        items.push(item);
        candidates.push(null);
        continue;
      }

      const record = analysis.record;
      item.layout = record.layout;
      item.seqType = record.seqType;
      item.totalLength = record.totalLength;
      item.chains = record.chains.map((chain) => ({ label: chain.label, length: chain.length }));
      item.name = record.name;

      // Exact matching only: one hash-map lookup against the stored keys and one
      // against the keys already accepted in this paste.
      const comparison = compareCandidate(record, { index }, { seenKeys });
      item.status = comparison.status;
      item.inBatch = comparison.inBatch === true;
      if (comparison.status === 'duplicate') {
        item.existingId = comparison.existingId;
        item.existingName = comparison.existingName;
        if (item.inBatch) {
          item.batchIndex = seenKeys.get(record.key) ?? null;
          item.batchName = item.batchIndex ? (items[item.batchIndex - 1]?.name ?? null) : null;
        }
        counts.duplicate += 1;
      } else {
        counts.new += 1;
      }
      if (!seenKeys.has(record.key)) seenKeys.set(record.key, item.index);

      items.push(item);
      candidates.push(record);
    }

    return {
      format: parsed.format,
      source,
      counts,
      items,
      candidates,
      issues,
      empty: grouped.groups.length === 0,
    };
  };

  /** Strip candidate payloads from a plan before sending it out. */
  const publicPlan = (plan) => ({
    format: plan.format,
    counts: plan.counts,
    items: plan.items.slice(0, ITEM_LIMIT),
    truncated: plan.items.length > ITEM_LIMIT,
    issues: plan.issues,
    empty: plan.empty,
    rules: { ...settings, dbPath },
  });

  /** Apply a plan to the store and persist once. */
  const commit = async (plan, { source = '', strict = false } = {}) => {
    await store.load();
    const batchId = `IMP-${stamp()}`;
    const meta = { source: source || plan.source || 'manual', batch: batchId };
    const blocked = strict && (plan.counts.invalid > 0 || plan.items.some((item) => item.status === 'duplicate' && !item.inBatch));
    const applied = { inserted: [], merged: [], skipped: 0, blocked };

    if (!blocked) {
      const index = buildIndex(store.records);
      plan.items.forEach((item, position) => {
        if (item.status === 'invalid') return;
        const candidate = plan.candidates[position];
        if (item.status === 'duplicate') {
          if (item.inBatch) {
            applied.skipped += 1;
            return;
          }
          const existing = index.byKey.get(candidate.key) ?? store.records.find((record) => record.id === item.existingId);
          if (settings.onDuplicate === 'merge' && existing) {
            store.mergeDuplicate(existing, candidate, meta);
            applied.merged.push(existing.id);
          } else {
            applied.skipped += 1;
          }
          return;
        }
        const stored = store.insert(candidate, meta);
        applied.inserted.push(stored.id);
        index.byKey.set(stored.key, stored);
      });
      store.appendBatch({
        id: batchId,
        at: new Date().toISOString(),
        source: meta.source,
        format: plan.format,
        total: plan.counts.total,
        inserted: applied.inserted.length,
        merged: applied.merged.length,
        skipped: applied.skipped,
        invalid: plan.counts.invalid,
        ids: applied.inserted.slice(0, 20),
      });
      await store.save();
    }

    return {
      applied: !blocked,
      blocked,
      batchId: blocked ? null : batchId,
      counts: plan.counts,
      inserted: applied.inserted,
      merged: applied.merged,
      skipped: applied.skipped,
      total: store.records.length,
    };
  };

  /** Full state for the panel: summaries plus aggregate counts. */
  const state = async () => {
    await store.load();
    const records = store.records;
    const layouts = {};
    const tags = new Map();
    const projects = new Map();
    let chains = 0;
    let aa = 0;
    let nt = 0;
    for (const record of records) {
      layouts[record.layout] = (layouts[record.layout] ?? 0) + 1;
      chains += record.chains.length;
      if (record.seqType === 'nt') nt += 1;
      else aa += 1;
      for (const tag of record.tags ?? []) tags.set(tag, (tags.get(tag) ?? 0) + 1);
      const project = record.source?.label || 'manual';
      projects.set(project, (projects.get(project) ?? 0) + 1);
    }
    let bytes = 0;
    try {
      bytes = (await stat(dbPath)).size;
    } catch {
      bytes = 0;
    }
    const stats = {
      total: records.length,
      chains,
      aa,
      nt,
      layouts,
      tags: [...tags.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count })),
      projects: [...projects.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([project, count]) => ({ project, count })),
      batches: store.batches.length,
      lastBatch: store.batches[0] ?? null,
      createdAt: store.document.createdAt,
      updatedAt: store.document.updatedAt,
      bytes,
    };
    return {
      dbPath,
      stats,
      records: records.map(summarize),
      deletions: store.deletions.slice(0, 50),
      restores: store.restores.slice(0, 50),
      rules: { ...settings },
    };
  };

  /** List the rolling write-time snapshots, newest first. */
  const snapshots = async () => {
    const directory = store.backupsDir;
    let names;
    try {
      names = await readdir(directory);
    } catch {
      return { snapshots: [], keep: SNAPSHOT_KEEP };
    }
    const entries = [];
    for (const name of names.filter(isSnapshotName).sort().reverse()) {
      try {
        const path = join(directory, name);
        const info = await stat(path);
        const parsed = JSON.parse(await readFile(path, 'utf8'));
        entries.push({
          name,
          size: info.size,
          records: Array.isArray(parsed.records) ? parsed.records.length : 0,
          batches: Array.isArray(parsed.batches) ? parsed.batches.length : 0,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
          at: info.mtime.toISOString(),
        });
      } catch {
        // A corrupt snapshot stays on disk but is not offered for rollback.
      }
    }
    return { snapshots: entries, keep: SNAPSHOT_KEEP };
  };

  /** Roll the database back to one snapshot; the current version is kept. */
  const restore = async (name) => {
    if (!isSnapshotName(String(name ?? ''))) throw new Error('无效的快照名称。');
    const result = await store.restoreFrom(join(store.backupsDir, String(name)));
    return { ...result, total: store.records.length };
  };

  /** Whether one stored record matches a free-text query. */
  const matchesQuery = (record, needle) => {
    if (record.id.toLowerCase().startsWith(needle)) return true;
    if (record.name.toLowerCase().includes(needle)) return true;
    if ((record.tags ?? []).some((entry) => entry.toLowerCase().includes(needle))) return true;
    if (needle.length >= 5) {
      for (const chain of record.chains) {
        if (chain.seq.toLowerCase().includes(needle)) return true;
      }
    }
    return false;
  };

  /** Search and filter the stored records. */
  const search = async ({ query = '', tag = '', project = '', layout = '', seqType = '', limit = 50, offset = 0 } = {}) => {
    await store.load();
    const needle = String(query).trim().toLowerCase();
    const matches = store.records.filter((record) => {
      if (tag && !(record.tags ?? []).includes(tag)) return false;
      if (project && (record.source?.label || 'manual') !== project) return false;
      if (layout && record.layout !== layout) return false;
      if (seqType && record.seqType !== seqType) return false;
      if (!needle) return true;
      return matchesQuery(record, needle);
    });
    const size = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const start = Math.max(Number(offset) || 0, 0);
    return {
      total: matches.length,
      offset: start,
      limit: size,
      records: matches.slice(start, start + size).map(summarize),
    };
  };

  /** Full records by id. */
  const get = async (ids) => {
    await store.load();
    const wanted = ids.map((id) => String(id).trim().toUpperCase());
    const records = wanted
      .map((id) => store.records.find((record) => record.id.toUpperCase() === id || record.hash === id.toLowerCase()))
      .filter(Boolean);
    return { records: records.map((record) => ({ ...record })), missing: wanted.filter((id) => !records.some((record) => record.id.toUpperCase() === id)) };
  };

  /** Delete records by id. */
  const remove = async (ids) => {
    await store.load();
    const removed = store.remove(ids.map((id) => String(id).trim().toUpperCase()));
    if (removed.length > 0) await store.save();
    const missing = ids.map((id) => String(id).trim().toUpperCase()).filter((id) => !removed.includes(id));
    return { removed, missing, total: store.records.length };
  };

  /** Update metadata; sequences are immutable. */
  const update = async (id, patch) => {
    await store.load();
    const record = store.update(String(id).trim().toUpperCase(), patch);
    if (!record) return null;
    await store.save();
    return summarize(record);
  };

  /**
   * Add or remove comments (tags) and/or set the project on many records in one write.
   * @param {{ids?: string[], all?: boolean, addTags?: string[], removeTags?: string[], project?: string}} request target and change.
   * @returns {{updated: string[], missing: string[], total: number}} outcome.
   */
  const updateTags = async ({ ids = [], all = false, addTags = [], removeTags = [], project } = {}) => {
    await store.load();
    const wanted = new Set((ids ?? []).map((id) => String(id).trim().toUpperCase()));
    const targets = all ? [...store.records] : store.records.filter((record) => wanted.has(record.id));
    const updated = [];
    for (const record of targets) {
      store.update(record.id, { addTags, removeTags, ...(typeof project === 'string' ? { project } : {}) });
      updated.push(record.id);
    }
    if (updated.length > 0) await store.save();
    const missing = all ? [] : [...wanted].filter((id) => !store.records.some((record) => record.id === id));
    return { updated, missing, total: store.records.length };
  };

  /** Serialize matching records into one of the export formats. */
  const exportRecords = async ({ format = 'fasta', ids = [], tag = '', project = '', layout = '', query = '' } = {}) => {
    await store.load();
    let selected = store.records;
    if (ids.length > 0) {
      const wanted = new Set(ids.map((id) => String(id).trim().toUpperCase()));
      selected = selected.filter((record) => wanted.has(record.id));
    }
    if (tag) selected = selected.filter((record) => (record.tags ?? []).includes(tag));
    if (project) selected = selected.filter((record) => (record.source?.label || 'manual') === project);
    if (layout) selected = selected.filter((record) => record.layout === layout);
    if (query) {
      const needle = String(query).trim().toLowerCase();
      selected = selected.filter((record) => matchesQuery(record, needle));
    }
    const name = `antibody-db-${stamp()}`;
    if (format === 'tsv' || format === 'csv') {
      const delimiter = format === 'tsv' ? '\t' : ',';
      const escape = (value) => (delimiter === ',' && /[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));
      const header = ['id', 'name', 'H', 'L', 'M', 'N', 'layout', 'seq_type', 'length', 'comments', 'project', 'added'];
      const rows = selected.map((record) => {
        const chain = (label) => record.chains.find((entry) => entry.label === label)?.seq ?? '';
        return [record.id, record.name, chain('H'), chain('L'), chain('M'), chain('N'), record.layout, record.seqType, record.totalLength, (record.tags ?? []).join(';'), record.source?.label ?? '', record.createdAt.slice(0, 10)]
          .map(escape).join(delimiter);
      });
      return { filename: `${name}.${format}`, mime: format === 'tsv' ? 'text/tab-separated-values' : 'text/csv', text: [header.join(delimiter), ...rows].join('\n'), count: selected.length };
    }
    if (format === 'json') {
      const document = {
        schemaVersion: store.document.schemaVersion,
        exportedAt: new Date().toISOString(),
        records: selected,
      };
      return { filename: `${name}.json`, mime: 'application/json', text: `${JSON.stringify(document, null, 2)}\n`, count: selected.length };
    }
    const chunks = [];
    for (const record of selected) {
      for (const chain of record.chains) {
        const header = `>${record.id}_${chain.label} ${record.name}`;
        chunks.push(`${header}\n${chain.seq.match(/.{1,60}/g)?.join('\n') ?? chain.seq}`);
      }
    }
    return { filename: `${name}.fasta`, mime: 'text/plain', text: `${chunks.join('\n')}\n`, count: selected.length };
  };

  /** Validate a whole import in one call: analyze, then optionally commit. */
  const importContent = async ({ content, format, source = '', strict = false, dryRun = false }) => {
    const plan = await analyze({ content, format, source });
    if (dryRun) return { applied: false, dryRun: true, plan: publicPlan(plan), total: store.records.length };
    if (plan.empty) return { applied: false, empty: true, plan: publicPlan(plan), counts: plan.counts };
    const result = await commit(plan, { source, strict });
    return { ...result, plan: publicPlan(plan) };
  };

  /** Read-only duplicate check. */
  const check = async ({ content, format, source = '' }) => {
    const plan = await analyze({ content, format, source });
    return publicPlan(plan);
  };

  return {
    dbPath,
    settings,
    state,
    search,
    get,
    remove,
    update,
    updateTags,
    snapshots,
    restore,
    exportRecords,
    importContent,
    check,
    store,
  };
}
