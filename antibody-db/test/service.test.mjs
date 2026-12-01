import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createService } from '../src/service.js';
import { FASTA_FOUR, FASTA_TWO, NT, TABLE, TABLE_FOUR, VH, VH_SIMILAR, VL } from './fixtures.mjs';

/** Service over a throwaway database file. */
async function serviceFor(t, config = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'antibody-db-service-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const dbPath = join(directory, 'antibody-db.json');
  return { service: createService({ dbPath, config }), dbPath };
}

test('a four-chain antibody is stored, deduplicated and exported as four chains', async (t) => {
  const { service } = await serviceFor(t);
  const first = await service.importContent({ content: FASTA_FOUR, source: 'bispecific' });
  assert.equal(first.counts.invalid, 0);
  assert.equal(first.inserted.length, 1);
  const record = (await service.get(first.inserted)).records[0];
  assert.equal(record.layout, 'H+L+M+N');
  assert.equal(record.chains.length, 4);

  const state = await service.state();
  assert.equal(state.stats.chains, 4);

  const again = await service.importContent({ content: FASTA_FOUR, source: 'bispecific' });
  assert.equal(again.inserted.length, 0);
  assert.deepEqual(again.merged, first.inserted);

  const fasta = await service.exportRecords({ format: 'fasta' });
  assert.equal((fasta.text.match(/^>AB-/gm) ?? []).length, 4);
  assert.match(fasta.text, />AB-000001_M /);
  assert.match(fasta.text, />AB-000001_N /);

  const tsv = await service.exportRecords({ format: 'tsv' });
  const row = tsv.text.trim().split('\n')[1].split('\t');
  assert.equal(row.length, 12);
  assert.equal(row[4], VH.replace('DYYGSSYWYFDV', 'DGYSSGWYFDV'));
  assert.equal(row[6], 'H+L+M+N');
});

test('a four-column table imports all four chains per row', async (t) => {
  const { service } = await serviceFor(t);
  const result = await service.importContent({ content: TABLE_FOUR, source: 'table' });
  assert.equal(result.inserted.length, 2);
  const records = (await service.get(result.inserted)).records;
  const full = records.find((record) => record.name === 'BI-1');
  const trimmed = records.find((record) => record.name === 'BI-2');
  assert.equal(full.layout, 'H+L+M+N');
  assert.equal(trimmed.layout, 'H+L');
});

test('check reports without writing anything', async (t) => {
  const { service, dbPath } = await serviceFor(t);
  const plan = await service.check({ content: FASTA_TWO, source: 'unit' });
  assert.equal(plan.counts.total, 2);
  assert.equal(plan.counts.new, 2);
  assert.equal(plan.counts.invalid, 0);
  assert.equal(plan.counts.duplicate, 0);
  assert.equal(existsSync(dbPath), false);
});

test('import stores new records and merges exact duplicates', async (t) => {
  const { service } = await serviceFor(t);
  const first = await service.importContent({ content: FASTA_TWO, source: 'round-1' });
  assert.equal(first.applied, true);
  assert.deepEqual(first.inserted, ['AB-000001', 'AB-000002']);
  assert.equal(first.total, 2);
  assert.match(first.batchId, /^IMP-\d{8}-\d{6}$/);

  const second = await service.importContent({ content: FASTA_TWO, source: 'round-2', format: 'fasta' });
  assert.equal(second.applied, true);
  assert.equal(second.inserted.length, 0);
  assert.deepEqual(second.merged.slice().sort(), ['AB-000001', 'AB-000002']);
  assert.equal(second.total, 2);

  const state = await service.state();
  assert.equal(state.stats.total, 2);
  assert.equal(state.stats.chains, 3);
  assert.equal(state.records[0].seen, 2);
  assert.match(state.records[0].batch, /^IMP-/);
  assert.equal(state.stats.batches, 2);
});

test('strict mode blocks the whole batch on an exact duplicate', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: FASTA_TWO, source: 'round-1' });
  const blocked = await service.importContent({ content: FASTA_TWO, source: 'round-2', strict: true });
  assert.equal(blocked.applied, false);
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.batchId, null);
  const state = await service.state();
  assert.equal(state.records[0].seen, 1);
});

test('invalid records are counted and never stored', async (t) => {
  const { service } = await serviceFor(t);
  const shortFasta = `>too-short.H\n${VH.slice(0, 30)}\n`;
  const result = await service.importContent({ content: shortFasta });
  assert.equal(result.counts.invalid, 1);
  assert.equal(result.inserted.length, 0);
  assert.equal(result.total, 0);
});

test('a table import keeps tags and notes', async (t) => {
  const { service } = await serviceFor(t);
  const table = `name\tH\tL\ttags\tnotes\nGPC3-1A7\t${VH}\t${VL}\tGPC3;lead\tfrom round 1\n`;
  const result = await service.importContent({ content: table, source: 'table' });
  assert.equal(result.inserted.length, 1);
  const record = (await service.get([result.inserted[0]])).records[0];
  assert.deepEqual(record.tags, ['GPC3', 'lead']);
  assert.equal(record.notes, 'from round 1');
  assert.equal(record.layout, 'H+L');
});

test('a one-residue change is stored as a new record, not flagged as similar', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>a.H\n${VH}\n` });
  const plan = await service.check({ content: `>b.H\n${VH_SIMILAR}\n` });
  assert.equal(plan.items[0].status, 'new');
  assert.equal(plan.counts.similar, undefined);
  const result = await service.importContent({ content: `>b.H\n${VH_SIMILAR}\n` });
  assert.deepEqual(result.inserted, ['AB-000002']);
});

test('two different sequences inside one paste are both new', async (t) => {
  const { service } = await serviceFor(t);
  const paste = `>a.H\n${VH}\n>b.H\n${VH_SIMILAR}\n`;
  const plan = await service.check({ content: paste });
  assert.equal(plan.counts.new, 2);
  assert.equal(plan.items[1].inBatch, false);
  const result = await service.importContent({ content: paste });
  assert.equal(result.inserted.length, 2);
});

test('chain order in the input never changes the stored key or the duplicate result', async (t) => {
  const { service } = await serviceFor(t);
  const forward = `>BI.H\n${VH}\n>BI.L\n${VL}\n>BI.M\n${VH}\n>BI.N\n${VL}\n`;
  const backward = `>BI.N\n${VL}\n>BI.M\n${VH}\n>BI.L\n${VL}\n>BI.H\n${VH}\n`;
  await service.importContent({ content: forward });
  const plan = await service.check({ content: backward });
  assert.equal(plan.counts.duplicate, 1);
  assert.equal(plan.items[0].existingId, 'AB-000001');
});

test('duplicate reports name the existing record', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>GPC3-1A7.H\n${VH}\n` });

  const stored = await service.check({ content: `>other-name.H\n${VH}\n` });
  assert.equal(stored.items[0].status, 'duplicate');
  assert.equal(stored.items[0].existingId, 'AB-000001');
  assert.equal(stored.items[0].existingName, 'GPC3-1A7');

  const paste = `>first.H\n${VL}\n>second.H\n${VL}\n`;
  const plan = await service.check({ content: paste });
  assert.equal(plan.items[1].inBatch, true);
  assert.equal(plan.items[1].batchIndex, 1);
  assert.equal(plan.items[1].batchName, 'first');
});

test('relabelled chains still match the stored record', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>a.H\n${VH}\n>a.L\n${VL}\n` });
  const plan = await service.check({ content: `>b.M\n${VH}\n>b.N\n${VL}\n` });
  assert.equal(plan.items[0].status, 'duplicate');
  assert.equal(plan.items[0].existingId, 'AB-000001');
  assert.equal(plan.items[0].existingName, 'a');
});

test('one paste merges a stored record only once', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>a.H\n${VH}\n` });
  const twice = `>copy-1.H\n${VH}\n>copy-2.H\n${VH}\n`;
  const result = await service.importContent({ content: twice, source: 'dup-paste' });
  assert.equal(result.merged.length, 1);
  assert.equal(result.skipped, 1);
  const record = (await service.get(['AB-000001'])).records[0];
  assert.equal(record.seen, 2);
});

test('snapshots list and rollback work through the service', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>a.H\n${VH}\n` });
  await service.updateTags({ all: true, addTags: ['keep'] });
  await service.importContent({ content: `>b.H\n${VL}\n` });

  const list = await service.snapshots();
  assert.equal(list.snapshots.length, 2);
  assert.equal(list.keep, 10);
  const older = list.snapshots[1];
  assert.equal(older.records, 1);
  assert.ok(older.size > 0);

  const result = await service.restore(older.name);
  assert.equal(result.records, 1);
  assert.equal(result.from, older.name);

  const state = await service.state();
  assert.equal(state.records.length, 1);
  assert.equal(state.records[0].tags.length, 0);
  assert.equal(state.restores[0].from, older.name);

  await assert.rejects(() => service.restore('../evil.json'), /无效/);
});

test('export honours the same search filter as the table', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: TABLE, source: 'table' });
  const filtered = await service.exportRecords({ format: 'fasta', query: 'GPC3' });
  assert.equal(filtered.count, 1);
  assert.match(filtered.text, />AB-000001_H GPC3-1A7/);
  const none = await service.exportRecords({ format: 'fasta', query: 'no-such-record' });
  assert.equal(none.count, 0);
});

test('an input with no recognizable sequence imports nothing and says so', async (t) => {
  const { service } = await serviceFor(t);
  const result = await service.importContent({ content: 'foo\tbar\n1\t2\n' });
  assert.equal(result.applied, false);
  assert.equal(result.empty, true);
  assert.equal(result.plan.items.length, 0);
});

test('search filters by id, name, tag and sequence fragment', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: TABLE, source: 'table' });
  assert.equal((await service.search({ query: 'AB-000001' })).total, 1);
  assert.equal((await service.search({ query: 'GPC3' })).total, 1);
  assert.equal((await service.search({ query: 'lead' })).total, 1);
  assert.equal((await service.search({ query: 'DYYGSS' })).total, 2);
  assert.equal((await service.search({ query: 'nothing' })).total, 0);
  assert.equal((await service.search({ tag: 'VHH' })).total, 1);
  assert.equal((await service.search({ layout: 'H+L' })).total, 1);
});

test('projects group records and filter search and export', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: `>a.H\n${VH}\n`, source: 'proj-A' });
  await service.importContent({ content: `>b.H\n${VL}\n`, source: 'proj-B' });

  const state = await service.state();
  assert.deepEqual(
    Object.fromEntries(state.stats.projects.map((entry) => [entry.project, entry.count])),
    { 'proj-A': 1, 'proj-B': 1 },
  );
  assert.equal((await service.search({ project: 'proj-A' })).total, 1);
  assert.equal((await service.exportRecords({ format: 'fasta', project: 'proj-B' })).count, 1);

  const changed = await service.updateTags({ all: true, project: 'BsIgG_design' });
  assert.equal(changed.updated.length, 2);
  const after = await service.state();
  assert.deepEqual(after.stats.projects, [{ project: 'BsIgG_design', count: 2 }]);
});

test('batch tagging adds and removes tags in one write', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: TABLE, source: 'table' });
  const all = await service.updateTags({ all: true, addTags: ['BsIgG_design'] });
  assert.deepEqual(all.updated.sort(), ['AB-000001', 'AB-000002']);
  assert.equal(all.total, 2);

  const one = await service.updateTags({ ids: ['AB-000001', 'AB-999999'], removeTags: ['BsIgG_design'] });
  assert.deepEqual(one.updated, ['AB-000001']);
  assert.deepEqual(one.missing, ['AB-999999']);

  const state = await service.state();
  const first = state.records.find((record) => record.id === 'AB-000001');
  const second = state.records.find((record) => record.id === 'AB-000002');
  assert.equal(first.tags.includes('BsIgG_design'), false);
  assert.deepEqual(second.tags, ['VHH', 'BsIgG_design']);
});

test('update edits metadata and remove deletes', async (t) => {
  const { service } = await serviceFor(t);
  const imported = await service.importContent({ content: `>a.H\n${VH}\n` });
  const id = imported.inserted[0];
  const updated = await service.update(id, { name: 'renamed', addTags: ['new'], notes: 'note' });
  assert.equal(updated.name, 'renamed');
  assert.deepEqual(updated.tags, ['new']);
  assert.equal(await service.update('AB-999999', { name: 'x' }), null);
  const removed = await service.remove([id, 'AB-999999']);
  assert.deepEqual(removed.removed, [id]);
  assert.deepEqual(removed.missing, ['AB-999999']);
  assert.equal(removed.total, 0);
  const state = await service.state();
  assert.equal(state.deletions.length, 1);
  assert.equal(state.deletions[0].id, id);
  assert.equal(state.deletions[0].name, 'renamed');
});

test('exports produce FASTA, table and JSON documents', async (t) => {
  const { service } = await serviceFor(t);
  await service.importContent({ content: TABLE, source: 'table' });
  const fasta = await service.exportRecords({ format: 'fasta' });
  assert.equal(fasta.count, 2);
  assert.match(fasta.text, />AB-000001_H GPC3-1A7/);
  assert.match(fasta.filename, /^antibody-db-\d{8}-\d{6}\.fasta$/);

  const tsv = await service.exportRecords({ format: 'tsv' });
  assert.match(tsv.text.split('\n')[0], /^id\tname\tH\tL/);
  assert.equal(tsv.text.trim().split('\n').length, 3);

  const json = await service.exportRecords({ format: 'json', tag: 'lead' });
  const parsed = JSON.parse(json.text);
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].id, 'AB-000001');
});

test('nucleotide records are accepted and typed as nt', async (t) => {
  const { service } = await serviceFor(t);
  const result = await service.importContent({ content: `>const.H\n${NT}\n` });
  assert.equal(result.counts.invalid, 0);
  const record = (await service.get([result.inserted[0]])).records[0];
  assert.equal(record.seqType, 'nt');
  const state = await service.state();
  assert.equal(state.stats.nt, 1);
});
