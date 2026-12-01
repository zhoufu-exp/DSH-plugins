/**
 * Durable store for the antibody database.
 *
 * One JSON document holds every record, the batch log and the id counter. Writes
 * are serialized, go through a temporary file and a rename, and keep one `.bak`
 * copy of the previous document, so a crashed write cannot truncate the database.
 */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { exactKey } from './core.js';

/** Document layout version; a newer version refuses to load instead of guessing. */
export const SCHEMA_VERSION = 2;
const HISTORY_LIMIT = 10;
const BATCH_LIMIT = 200;
/** How many deleted-record log entries are kept. */
const DELETION_LIMIT = 200;
/** How many write-time snapshots are kept. */
export const SNAPSHOT_KEEP = 10;
/** How many rollback audit entries are kept. */
const RESTORE_LIMIT = 50;
/** Snapshot file name: local time with milliseconds plus a short random tag. */
const SNAPSHOT_RE = /^db-\d{8}-\d{6}-\d{3}-[a-z0-9]{4}\.json$/;

/** Whether a name is one of this plugin's snapshot files. */
export function isSnapshotName(name) {
  return typeof name === 'string' && SNAPSHOT_RE.test(name);
}

/** `YYYYMMDD-HHmmss-SSS` in local time. */
function snapshotStamp(date) {
  const pad = (value, size = 2) => String(value).padStart(size, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}-${pad(date.getMilliseconds(), 3)}`;
}

/** Versions this build can read; older ones are migrated on load. */
const READABLE_VERSIONS = new Set([undefined, 1, 2]);

/** Empty database document. */
function emptyDocument(now) {
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    nextId: 1,
    records: [],
    batches: [],
    deletions: [],
    restores: [],
  };
}

/** Accept an older/partial document without losing records. */
function normalizeDocument(parsed) {
  const now = new Date().toISOString();
  const document = {
    schemaVersion: SCHEMA_VERSION,
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : now,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : now,
    nextId: Number.isInteger(parsed.nextId) && parsed.nextId > 0 ? parsed.nextId : 1,
    records: Array.isArray(parsed.records) ? parsed.records : [],
    batches: Array.isArray(parsed.batches) ? parsed.batches : [],
    deletions: Array.isArray(parsed.deletions) ? parsed.deletions : [],
    restores: Array.isArray(parsed.restores) ? parsed.restores : [],
  };
  // Records written by earlier versions also carried heuristic CDR3 fields and
  // a key that included chain labels. Keys are derived data, so recompute them
  // from the stored sequences; the next write persists the migrated form.
  for (const record of document.records) {
    if (!record || typeof record !== 'object') continue;
    delete record.cdr3Key;
    if (!Array.isArray(record.chains)) continue;
    for (const chain of record.chains) {
      if (chain && typeof chain === 'object') {
        delete chain.cdr3;
        delete chain.cdr3Start;
      }
    }
    if (record.chains.length > 0 && record.chains.every((chain) => typeof chain?.seq === 'string')) {
      record.key = exactKey(record.chains.map((chain) => chain.seq));
      record.hash = fingerprint(record.key);
    }
  }
  const highest = document.records.reduce((max, record) => {
    const match = /^AB-(\d+)$/.exec(String(record?.id ?? ''));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  if (document.nextId <= highest) document.nextId = highest + 1;
  return document;
}

/** Stable 16-hex fingerprint for display and external joins. */
function fingerprint(key) {
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/** Zero-padded record id. */
export function formatId(sequence) {
  return `AB-${String(sequence).padStart(6, '0')}`;
}

export class AntibodyStore {
  /**
   * @param {string} dbPath absolute path of the JSON document.
   */
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.document = null;
    this.loading = null;
    this.writing = Promise.resolve();
  }

  /** Read the document once; concurrent callers share the load. */
  async load() {
    if (this.document !== null) return this.document;
    if (this.loading === null) this.loading = this.#read();
    return this.loading;
  }

  async #read() {
    let raw;
    try {
      raw = await readFile(this.dbPath, 'utf8');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      this.document = emptyDocument(new Date().toISOString());
      return this.document;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`数据库文件 ${this.dbPath} 不是合法 JSON，请恢复备份或把它移走。`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`数据库文件 ${this.dbPath} 的内容不是 JSON 对象，请恢复备份或把它移走。`);
    }
    if (parsed.schemaVersion !== undefined && !READABLE_VERSIONS.has(parsed.schemaVersion)) {
      throw new Error(`数据库文件 ${this.dbPath} 的 schema version 为 ${parsed.schemaVersion}，本插件读取 version ${SCHEMA_VERSION}；请先升级插件或移走该文件。`);
    }
    this.document = normalizeDocument(parsed);
    return this.document;
  }

  /** Current in-memory records. */
  get records() {
    return this.document?.records ?? [];
  }

  /** Current in-memory batch log. */
  get batches() {
    return this.document?.batches ?? [];
  }

  /** Deletion log, newest first. Metadata only: no sequences are kept. */
  get deletions() {
    return this.document?.deletions ?? [];
  }

  /** Rollback log, newest first. */
  get restores() {
    return this.document?.restores ?? [];
  }

  /** Allocate the next permanent record id. */
  nextId() {
    const id = formatId(this.document.nextId);
    this.document.nextId += 1;
    return id;
  }

  /**
   * Insert one already-validated record.
   * @param {object} record normalized record from the core.
   * @param {{source: string, batch: string}} meta origin of this insert.
   * @returns {object} the stored record.
   */
  insert(record, meta) {
    const now = new Date().toISOString();
    const id = this.nextId();
    const stored = {
      id,
      name: record.name,
      layout: record.layout,
      chains: record.chains,
      seqType: record.seqType,
      totalLength: record.totalLength,
      key: record.key,
      hash: fingerprint(record.key),
      tags: record.tags,
      notes: record.notes,
      source: { label: record.source || meta.source || 'manual', batch: meta.batch },
      createdAt: now,
      updatedAt: now,
      seen: 1,
      history: [{ at: now, batch: meta.batch, source: record.source || meta.source || 'manual' }],
    };
    this.document.records.push(stored);
    this.document.updatedAt = now;
    return stored;
  }

  /**
   * Merge a duplicate submission into its stored record: count the sighting,
   * union the metadata, and never touch the sequences.
   * @param {object} existing stored record.
   * @param {object} candidate incoming normalized record.
   * @param {{source: string, batch: string}} meta origin of this submission.
   * @returns {object} the updated record.
   */
  mergeDuplicate(existing, candidate, meta) {
    const now = new Date().toISOString();
    existing.seen = (existing.seen ?? 1) + 1;
    existing.updatedAt = now;
    if (!existing.name || existing.name === 'Untitled') existing.name = candidate.name;
    if (candidate.notes && !existing.notes) existing.notes = candidate.notes;
    else if (candidate.notes && !existing.notes.includes(candidate.notes)) existing.notes = `${existing.notes}\n${candidate.notes}`;
    existing.tags = [...new Set([...(existing.tags ?? []), ...(candidate.tags ?? [])])];
    existing.history = [
      { at: now, batch: meta.batch, source: candidate.source || meta.source || 'manual' },
      ...(existing.history ?? []),
    ].slice(0, HISTORY_LIMIT);
    this.document.updatedAt = now;
    return existing;
  }

  /**
   * Remove records by id and append one audit entry per removed record. The log
   * keeps ids and shape only, so a later "why is this id missing" question has
   * an answer without retaining sequence data.
   * @param {string[]} ids record ids.
   * @returns {string[]} the ids actually removed.
   */
  remove(ids) {
    const wanted = new Set(ids);
    const removed = [];
    const remaining = [];
    for (const record of this.document.records) {
      if (wanted.has(record.id)) removed.push(record);
      else remaining.push(record);
    }
    if (removed.length > 0) {
      const at = new Date().toISOString();
      for (const record of removed) {
        this.document.deletions.unshift({
          id: record.id,
          name: record.name,
          layout: record.layout,
          seqType: record.seqType,
          totalLength: record.totalLength,
          chains: (record.chains ?? []).map((chain) => ({ label: chain.label, length: chain.length })),
          tags: record.tags ?? [],
          at,
        });
      }
      if (this.document.deletions.length > DELETION_LIMIT) this.document.deletions.length = DELETION_LIMIT;
      this.document.records = remaining;
      this.document.updatedAt = at;
    }
    return removed.map((record) => record.id);
  }

  /**
   * Update mutable metadata of one record. Sequences are immutable by design.
   * @param {string} id record id.
   * @param {{name?: string, notes?: string, tags?: string[], addTags?: string[], removeTags?: string[]}} patch metadata change.
   * @returns {object|null} the updated record, or null when the id is unknown.
   */
  update(id, patch) {
    const record = this.document.records.find((entry) => entry.id === id);
    if (!record) return null;
    if (typeof patch.name === 'string') record.name = patch.name.trim() || record.name;
    if (typeof patch.notes === 'string') record.notes = patch.notes;
    if (Array.isArray(patch.tags)) record.tags = [...new Set(patch.tags.map((tag) => String(tag).trim()).filter(Boolean))];
    if (Array.isArray(patch.addTags)) record.tags = [...new Set([...(record.tags ?? []), ...patch.addTags.map((tag) => String(tag).trim()).filter(Boolean)])];
    if (Array.isArray(patch.removeTags)) {
      const drop = new Set(patch.removeTags.map((tag) => String(tag).trim()));
      record.tags = (record.tags ?? []).filter((tag) => !drop.has(tag));
    }
    if (typeof patch.project === 'string' && patch.project.trim()) {
      record.source = { ...(record.source ?? {}), label: patch.project.trim() };
    }
    record.updatedAt = new Date().toISOString();
    this.document.updatedAt = record.updatedAt;
    return record;
  }

  /**
   * Append one import summary to the batch log, keeping the newest entries.
   * @param {object} entry batch summary.
   */
  appendBatch(entry) {
    this.document.batches.unshift(entry);
    if (this.document.batches.length > BATCH_LIMIT) this.document.batches.length = BATCH_LIMIT;
  }

  /**
   * Persist the document: temporary file, previous copy to `.bak` and to the
   * snapshot directory, then rename. Concurrent saves are serialized in order.
   * @returns {Promise<void>} settlement of this save.
   */
  save() {
    const run = async () => {
      await this.load();
      const directory = dirname(this.dbPath);
      await mkdir(directory, { recursive: true });
      this.document.updatedAt = new Date().toISOString();
      const payload = `${JSON.stringify(this.document, null, 2)}\n`;
      const temporary = `${this.dbPath}.${process.pid}.tmp`;
      await writeFile(temporary, payload, 'utf8');
      try {
        const exists = await stat(this.dbPath).then(() => true).catch(() => false);
        if (exists) {
          await copyFile(this.dbPath, `${this.dbPath}.bak`);
          await this.#captureSnapshot();
        }
      } catch {
        // A failed backup must not block the write.
      }
      await rename(temporary, this.dbPath);
    };
    this.writing = this.writing.then(run, run);
    return this.writing;
  }

  /** Directory holding the rolling write-time snapshots. */
  get backupsDir() {
    return join(dirname(this.dbPath), 'backups');
  }

  /**
   * Copy the current file into the snapshot directory and prune old ones.
   * Snapshots are named `db-YYYYMMDD-HHmmss-SSS.json` in local time.
   */
  async #captureSnapshot() {
    try {
      const directory = this.backupsDir;
      await mkdir(directory, { recursive: true });
      const stamp = snapshotStamp(new Date());
      const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
      await copyFile(this.dbPath, join(directory, `db-${stamp}-${suffix}.json`));
      const names = (await readdir(directory)).filter((name) => SNAPSHOT_RE.test(name)).sort();
      while (names.length > SNAPSHOT_KEEP) {
        const oldest = names.shift();
        if (oldest !== undefined) await unlink(join(directory, oldest)).catch(() => {});
      }
    } catch {
      // Snapshots are a safety net; a failure must not block the write.
    }
  }

  /**
   * Replace the current document with one snapshot, keeping the current version
   * as a new snapshot and recording the rollback in the document itself.
   * @param {string} snapshotPath absolute path of a snapshot file.
   * @returns {Promise<{records: number, batches: number, deletions: number, from: string}>} outcome.
   */
  async restoreFrom(snapshotPath) {
    await this.load();
    let raw;
    try {
      raw = await readFile(snapshotPath, 'utf8');
    } catch {
      throw new Error('快照文件不存在或不可读。');
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('快照不是合法 JSON。');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('快照内容不是 JSON 对象。');
    }
    if (parsed.schemaVersion !== undefined && !READABLE_VERSIONS.has(parsed.schemaVersion)) {
      throw new Error(`快照的 schema version 为 ${parsed.schemaVersion}，无法用当前版本恢复。`);
    }
    const from = basename(snapshotPath);
    const restored = normalizeDocument(parsed);
    restored.restores = [
      { at: new Date().toISOString(), from },
      ...(Array.isArray(parsed.restores) ? parsed.restores : []),
    ].slice(0, RESTORE_LIMIT);
    // save() snapshots the still-current file first, so a rollback is itself
    // reversible and the pre-restore version is never lost.
    this.document = restored;
    await this.save();
    return {
      records: this.document.records.length,
      batches: this.document.batches.length,
      deletions: this.document.deletions.length,
      from,
    };
  }

  /** Remove the temporary file left by a failed write, when present. */
  async cleanup() {
    try {
      await unlink(`${this.dbPath}.${process.pid}.tmp`);
    } catch {
      // nothing to clean
    }
  }
}
