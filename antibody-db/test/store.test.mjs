import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { analyzeRecord, exactKey } from '../src/core.js';
import { AntibodyStore, formatId, isSnapshotName, SNAPSHOT_KEEP } from '../src/store.js';
import { VH, VL } from './fixtures.mjs';

/** Fresh temporary directory for one test. */
async function temporary(t) {
  const directory = await mkdtemp(join(tmpdir(), 'antibody-db-store-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

/** Build a normalized record for storage. */
function record() {
  const analysis = analyzeRecord({ name: 'GPC3-1A7', chains: [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }] });
  assert.equal(analysis.ok, true);
  return analysis.record;
}

test('record ids are zero padded and monotonic', () => {
  assert.equal(formatId(1), 'AB-000001');
  assert.equal(formatId(1234567), 'AB-1234567');
});

test('store persists records, keeps a backup and reloads', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'antibody-db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  const stored = store.insert(record(), { source: 'test', batch: 'IMP-1' });
  assert.equal(stored.id, 'AB-000001');
  assert.match(stored.hash, /^[0-9a-f]{16}$/);
  await store.save();
  assert.equal(existsSync(dbPath), true);

  const second = new AntibodyStore(dbPath);
  await second.load();
  assert.equal(second.records.length, 1);
  assert.equal(second.records[0].name, 'GPC3-1A7');
  assert.equal(second.document.nextId, 2);

  second.insert(record(), { source: 'test', batch: 'IMP-2' });
  await second.save();
  assert.equal(existsSync(`${dbPath}.bak`), true);
  const document = JSON.parse(await readFile(dbPath, 'utf8'));
  assert.equal(document.records.length, 2);
  assert.equal(document.records[1].id, 'AB-000002');
});

test('duplicate merge counts sightings and unions metadata', async (t) => {
  const directory = await temporary(t);
  const store = new AntibodyStore(join(directory, 'db.json'));
  await store.load();
  const first = store.insert(record(), { source: 'a', batch: 'IMP-1' });
  const candidate = record();
  candidate.tags = ['GPC3', 'lead'];
  candidate.notes = 'second submission';
  const merged = store.mergeDuplicate(first, candidate, { source: 'b', batch: 'IMP-2' });
  assert.equal(merged.seen, 2);
  assert.deepEqual(merged.tags, ['GPC3', 'lead']);
  assert.equal(merged.notes, 'second submission');
  assert.equal(merged.history[0].batch, 'IMP-2');
  assert.equal(merged.history.length, 2);
  assert.equal(merged.seq, undefined);
  assert.equal(merged.key, first.key);
});

test('metadata updates never touch the sequences', async (t) => {
  const directory = await temporary(t);
  const store = new AntibodyStore(join(directory, 'db.json'));
  await store.load();
  const stored = store.insert(record(), { source: 'a', batch: 'IMP-1' });
  const before = JSON.stringify(stored.chains);
  const updated = store.update(stored.id, { name: 'renamed', tags: ['x'], addTags: ['y'], removeTags: ['x'], notes: 'n', project: 'proj-X' });
  assert.equal(updated.name, 'renamed');
  assert.deepEqual(updated.tags, ['y']);
  assert.equal(updated.notes, 'n');
  assert.equal(updated.source.label, 'proj-X');
  assert.equal(updated.source.batch, 'IMP-1');
  assert.equal(JSON.stringify(updated.chains), before);
  assert.equal(store.update('AB-999999', { name: 'x' }), null);
});

test('removal returns the ids it removed and writes an audit entry', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  const first = store.insert(record(), { source: 'a', batch: 'IMP-1' });
  const second = store.insert(record(), { source: 'a', batch: 'IMP-1' });
  assert.deepEqual(store.remove([first.id, 'AB-999999']), [first.id]);
  assert.equal(store.records.length, 1);
  assert.equal(store.records[0].id, second.id);

  assert.equal(store.deletions.length, 1);
  const entry = store.deletions[0];
  assert.equal(entry.id, first.id);
  assert.equal(entry.name, 'GPC3-1A7');
  assert.equal(entry.layout, 'H+L');
  assert.equal(entry.chains.length, 2);
  assert.equal('seq' in entry.chains[0], false);
  assert.equal(Number.isNaN(Date.parse(entry.at)), false);

  await store.save();
  const reopened = new AntibodyStore(dbPath);
  await reopened.load();
  assert.equal(reopened.deletions[0].id, first.id);
  assert.equal(reopened.records.length, 1);
});

test('legacy CDR3 fields are dropped when a document is loaded', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  store.insert(record(), { source: 'a', batch: 'IMP-1' });
  await store.save();
  const document = JSON.parse(await readFile(dbPath, 'utf8'));
  document.records[0].cdr3Key = 'LEGACY';
  document.records[0].chains[0].cdr3 = 'LEGACYCdr3';
  document.records[0].chains[0].cdr3Start = 92;
  const { writeFile } = await import('node:fs/promises');
  await writeFile(dbPath, JSON.stringify(document), 'utf8');

  const reopened = new AntibodyStore(dbPath);
  await reopened.load();
  assert.equal('cdr3Key' in reopened.records[0], false);
  assert.equal('cdr3' in reopened.records[0].chains[0], false);
  assert.equal('cdr3Start' in reopened.records[0].chains[0], false);
});

test('a legacy label-based key is recomputed on load', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  store.insert(record(), { source: 'a', batch: 'IMP-1' });
  await store.save();
  const document = JSON.parse(await readFile(dbPath, 'utf8'));
  document.schemaVersion = 1;
  document.records[0].key = `H=${VH}|L=${VL}`;
  document.records[0].hash = 'legacy-hash';
  const { writeFile } = await import('node:fs/promises');
  await writeFile(dbPath, JSON.stringify(document), 'utf8');

  const reopened = new AntibodyStore(dbPath);
  await reopened.load();
  assert.equal(reopened.records[0].key, exactKey([VH, VL]));
  assert.notEqual(reopened.records[0].hash, 'legacy-hash');
  assert.equal(reopened.document.schemaVersion, 2);
});

test('every write keeps a rolling snapshot and prunes to ten', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  store.insert(record(), { source: 'a', batch: 'IMP-1' });
  await store.save();
  for (let index = 0; index < 12; index += 1) {
    store.update(store.records[0].id, { notes: `note ${index}` });
    await store.save();
  }
  const names = (await readdir(join(directory, 'backups'))).filter(isSnapshotName);
  assert.equal(names.length, SNAPSHOT_KEEP);
});

test('restoreFrom rolls back one snapshot and records the rollback', async (t) => {
  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  store.insert(record(), { source: 'a', batch: 'IMP-1' });
  await store.save();
  store.insert(record(), { source: 'a', batch: 'IMP-2' });
  await store.save();
  store.insert(record(), { source: 'a', batch: 'IMP-3' });
  await store.save();

  const names = (await readdir(join(directory, 'backups'))).filter(isSnapshotName).sort();
  assert.ok(names.length >= 2);
  const target = names[0];
  const result = await store.restoreFrom(join(directory, 'backups', target));
  assert.equal(result.records, 1);
  assert.equal(result.from, target);
  assert.equal(store.records.length, 1);
  assert.equal(store.restores[0].from, target);

  const reopened = new AntibodyStore(dbPath);
  await reopened.load();
  assert.equal(reopened.records.length, 1);
  assert.equal(reopened.restores[0].from, target);

  // The pre-rollback version was snapshotted too, so the rollback is reversible.
  const after = (await readdir(join(directory, 'backups'))).filter(isSnapshotName);
  assert.ok(after.length > names.length);
});

test('a future schema version refuses to load', async (t) => {  const directory = await temporary(t);
  const dbPath = join(directory, 'db.json');
  const store = new AntibodyStore(dbPath);
  await store.load();
  store.insert(record(), { source: 'a', batch: 'IMP-1' });
  await store.save();
  const document = JSON.parse(await readFile(dbPath, 'utf8'));
  document.schemaVersion = 99;
  const { writeFile } = await import('node:fs/promises');
  await writeFile(dbPath, JSON.stringify(document), 'utf8');
  const broken = new AntibodyStore(dbPath);
  await assert.rejects(() => broken.load(), /schema version/);
});
