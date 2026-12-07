import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeRecord,
  buildIndex,
  classifyChainLabel,
  compareCandidate,
  detectSeqType,
  groupEntries,
  normalizeSequence,
  parseFasta,
  parseInput,
  parseTable,
  splitHeader,
} from '../src/core.js';
import { FASTA_FOUR, FASTA_TWO, NT, TABLE, TABLE_FOUR, VH, VH_CLONE, VH_M, VH_SHORT, VH_SIMILAR, VL, VL_N } from './fixtures.mjs';

/** Analyze one group into a stored-looking record. */
function recordOf(name, chains) {
  const analysis = analyzeRecord({ name, chains });
  assert.equal(analysis.ok, true, JSON.stringify(analysis.problems));
  return analysis.record;
}

/** Index a few records the way the store does. */
function databaseOf(records) {
  return { records, index: buildIndex(records) };
}

test('chain labels collapse heavy and light variants', () => {
  for (const label of ['H', 'h', 'HC', 'heavy', 'VH', 'VHH']) assert.equal(classifyChainLabel(label), 'H');
  for (const label of ['L', 'lc', 'light', 'VL', 'kappa', 'LAMBDA']) assert.equal(classifyChainLabel(label), 'L');
  assert.equal(classifyChainLabel('M'), 'M');
  assert.equal(classifyChainLabel('NP'), null);
  assert.equal(classifyChainLabel('2'), null);
  assert.equal(classifyChainLabel(''), null);
});

test('FASTA headers split name, chain and description', () => {
  assert.deepEqual(splitHeader('GPC3-1A7.H'), { name: 'GPC3-1A7', chain: 'H', description: '' });
  assert.deepEqual(splitHeader('GPC3-1A7_L'), { name: 'GPC3-1A7', chain: 'L', description: '' });
  assert.deepEqual(splitHeader('GPC3-1A7|VL'), { name: 'GPC3-1A7', chain: 'L', description: '' });
  assert.deepEqual(splitHeader('GPC3-1A7 heavy chain'), { name: 'GPC3-1A7', chain: 'H', description: 'chain' });
  assert.equal(splitHeader('NP_000517.2').chain, null);
  assert.equal(splitHeader('GPC3-1A7').chain, null);
  assert.equal(splitHeader('1A7_H').name, '1A7');
});

test('sequence normalization strips separators and trailing stops', () => {
  const result = normalizeSequence(' qvql 123vqs* ');
  assert.equal(result.seq, 'QVQLVQS');
  assert.deepEqual(result.unknown, []);
  assert.equal(result.stops, 1);
  assert.equal(result.internalStop, false);

  const internal = normalizeSequence('QVQL*VQS');
  assert.equal(internal.seq, 'QVQLVQS');
  assert.equal(internal.internalStop, true);

  const bad = normalizeSequence('QVQL?VQS');
  assert.deepEqual(bad.unknown, ['?']);
});

test('sequence type detection prefers nucleotide only for long nucleotide alphabets', () => {
  assert.equal(detectSeqType(NT), 'nt');
  assert.equal(detectSeqType('ACGTACGTAC'), 'aa');
  assert.equal(detectSeqType(VH), 'aa');
});

test('FASTA entries group into one record per antibody', () => {
  const parsed = parseFasta(FASTA_TWO);
  assert.equal(parsed.entries.length, 3);
  const grouped = groupEntries(parsed.entries);
  assert.equal(grouped.groups.length, 2);
  const antibody = grouped.groups.find((group) => group.name === 'GPC3-1A7');
  assert.deepEqual(antibody.chains.map((chain) => chain.label), ['H', 'L']);

  const record = recordOf('GPC3-1A7', antibody.chains);
  assert.equal(record.layout, 'H+L');
  assert.equal(record.seqType, 'aa');
  assert.equal(record.totalLength, VH.length + VL.length);
  assert.equal(record.chains.find((chain) => chain.label === 'L').length, VL.length);
});

test('table parsing maps heavy, light and tag columns', () => {
  const parsed = parseTable(TABLE);
  assert.equal(parsed.recognized, true);
  assert.equal(parsed.entries.length, 2);
  const grouped = groupEntries(parsed.entries);
  const antibody = grouped.groups.find((group) => group.name === 'GPC3-1A7');
  assert.deepEqual(antibody.chains.map((chain) => chain.label), ['H', 'L']);
  assert.deepEqual(antibody.tags, ['GPC3', 'lead']);
  assert.deepEqual(grouped.groups.find((group) => group.name === 'VHH-9').chains.map((chain) => chain.label), ['H']);
});

test('input detection picks FASTA, table and raw forms', () => {
  assert.equal(parseInput(FASTA_TWO).format, 'fasta');
  assert.equal(parseInput(TABLE).format, 'table');
  assert.equal(parseInput(`${VH}\n${VL}\n`).format, 'raw');
  assert.equal(parseInput('').format, 'empty');
});

test('table headers with units and full-width parentheses are recognized', () => {
  const withUnits = `名称\tVH (aa)\tVL (aa)\nGPC3-1A7\t${VH}\t${VL}\n`;
  const parsed = parseTable(withUnits);
  assert.equal(parsed.recognized, true);
  assert.equal(parsed.entries[0].chains.length, 2);
  assert.deepEqual(groupEntries(parsed.entries).groups[0].chains.map((chain) => chain.label), ['H', 'L']);

  const fullWidth = `名称\t重链（氨基酸）\t轻链（氨基酸）\nGPC3-1A7\t${VH}\t${VL}\n`;
  assert.equal(parseTable(fullWidth).recognized, true);

  const unrecognized = 'foo\tbar\tbaz\n1\t2\t3\n';
  const detected = parseInput(unrecognized);
  assert.equal(detected.format, 'table');
  assert.ok(detected.issues.some((issue) => issue.code === 'table-header'));
});

test('a four-chain record keeps H, L, M and N in layout order', () => {
  const grouped = groupEntries(parseFasta(FASTA_FOUR).entries);
  assert.equal(grouped.groups.length, 1);
  assert.deepEqual(grouped.groups[0].chains.map((chain) => chain.label), ['H', 'L', 'M', 'N']);
  const record = recordOf('BI-1', grouped.groups[0].chains);
  assert.equal(record.layout, 'H+L+M+N');
  assert.equal(record.totalLength, VH.length + VL.length + VH_M.length + VL_N.length);
  assert.equal(record.chains.length, 4);
  assert.equal(record.chains.find((chain) => chain.label === 'M').length, VH_M.length);
  assert.equal(record.chains.find((chain) => chain.label === 'N').length, VL_N.length);
  assert.deepEqual(FASTA_FOUR.split('\n')[0], '>BI-1.H');
});

test('a four-column table produces four chains and skips empty cells', () => {
  const parsed = parseTable(TABLE_FOUR);
  assert.equal(parsed.recognized, true);
  assert.equal(parsed.entries[0].chains.length, 4);
  assert.equal(parsed.entries[1].chains.length, 2);
  const record = recordOf('BI-1', parsed.entries[0].chains);
  assert.equal(record.layout, 'H+L+M+N');
});

test('a four-chain record only duplicates itself, not a two-chain subset', () => {
  const full = recordOf('BI-1', [
    { label: 'H', sequence: VH },
    { label: 'L', sequence: VL },
    { label: 'M', sequence: VH_M },
    { label: 'N', sequence: VL_N },
  ]);
  const database = databaseOf([{ ...full, id: 'AB-000001', name: 'BI-1' }]);
  assert.equal(compareCandidate(full, database, {}).status, 'duplicate');

  const subset = recordOf('BI-2', [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }]);
  assert.equal(compareCandidate(subset, database, {}).status, 'new');
});

test('注释 and 项目 table headers map to comments and project', () => {
  const table = `名称\tH\tL\t注释\t项目\nGPC3-1A7\t${VH}\t${VL}\tlead;round2\tBsIgG\n`;
  const entry = parseTable(table).entries[0];
  assert.deepEqual(entry.tags, ['lead', 'round2']);
  assert.equal(entry.source, 'BsIgG');
  const group = groupEntries([entry]).groups[0];
  assert.equal(group.source, 'BsIgG');
});

test('quoted cells may span physical lines in TSV and CSV', () => {
  const tsv = 'ID\tH\nZ261201-01\t"EVQLVESGG\nGGSLRLSC"\n';
  const entry = parseTable(tsv).entries[0];
  assert.equal(entry.name, 'Z261201-01');
  assert.equal(entry.chains.length, 1);
  assert.equal(entry.chains[0].sequence.replace(/\s/g, ''), 'EVQLVESGGGGSLRLSC');

  const csv = 'name,H,notes\nA1,"QVQL\nVQSG","line1\nline2, with comma"\n';
  const csvEntry = parseTable(csv).entries[0];
  assert.equal(csvEntry.chains[0].sequence.replace(/\s/g, ''), 'QVQLVQSG');
  assert.equal(csvEntry.notes, 'line1\nline2, with comma');
});

test('escaped quotes survive a quoted cell', () => {
  const csv = 'name,H,notes\nA1,"QVQLVQSG","a""b"\n';
  assert.equal(parseTable(csv).entries[0].notes, 'a"b');
});

test('a quoted multi-line sequence is ingested as one record', () => {
  const sequence = 'EVQLVESGGGLVQPGGSLRLSCAASNFTFTDYGMNWFRQAPGKEREGVGWINTYTGEPTYAADFKRRFTFSLDTSKSTAYLQMNSLRAEDTAVYYC';
  const wrapped = `${sequence.slice(0, 30)}\n${sequence.slice(30, 60)}\n${sequence.slice(60)}`;
  const table = `ID\tH\nZ261201-01\t"${wrapped}"\n`;
  const parsed = parseInput(table);
  assert.equal(parsed.format, 'table');
  const grouped = groupEntries(parsed.entries);
  assert.equal(grouped.groups.length, 1);
  const analysis = analyzeRecord(grouped.groups[0]);
  assert.equal(analysis.ok, true, JSON.stringify(analysis.problems));
  assert.equal(analysis.record.chains[0].length, sequence.length);
});

test('validation rejects short chains, internal stops and mixed types', () => {
  const short = analyzeRecord({ name: 'x', chains: [{ label: 'H', sequence: 'QVQLVQSGAEV' }] });
  assert.equal(short.ok, false);
  assert.equal(short.problems[0].code, 'too-short');

  const stop = analyzeRecord({ name: 'x', chains: [{ label: 'H', sequence: `${VH.slice(0, 60)}*${VH.slice(60)}` }] });
  assert.equal(stop.ok, false);
  assert.equal(stop.problems[0].code, 'internal-stop');

  const mixed = analyzeRecord({ name: 'x', chains: [{ label: 'H', sequence: VH }, { label: 'L', sequence: NT }] });
  assert.equal(mixed.ok, false);
  assert.equal(mixed.problems[0].code, 'mixed-types');

  const none = analyzeRecord({ name: 'x', chains: [] });
  assert.equal(none.ok, false);
  assert.equal(none.problems[0].code, 'no-chain');
});

test('ambiguous residues warn without rejecting', () => {
  const analysis = analyzeRecord({ name: 'x', chains: [{ label: 'H', sequence: VH.replace(/[A-Z]/g, (ch, index) => (index < 20 ? 'X' : ch)) }] });
  assert.equal(analysis.ok, true);
  assert.ok(analysis.warnings.some((warning) => warning.code === 'ambiguous-heavy'));
});

test('matching is exact: one different residue is a new record', () => {
  const antibody = recordOf('GPC3-1A7', [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }]);
  const database = databaseOf([{ ...antibody, id: 'AB-000001', name: 'GPC3-1A7' }]);

  const exact = compareCandidate(antibody, database, {});
  assert.equal(exact.status, 'duplicate');
  assert.equal(exact.existingId, 'AB-000001');

  // A single substitution, a truncation, or a different framework is not a duplicate.
  for (const sequence of [VH_SIMILAR, VH_SHORT, VH_CLONE]) {
    const single = recordOf('other', [{ label: 'H', sequence }]);
    assert.equal(compareCandidate(single, database, {}).status, 'new');
  }

  // Only a complete chain-set match counts: a subset is a different record.
  const heavyOnly = recordOf('heavy-only', [{ label: 'H', sequence: VH }]);
  assert.equal(compareCandidate(heavyOnly, database, {}).status, 'new');
});

test('chain order never changes the duplicate key', () => {
  const forward = recordOf('x', [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }]);
  const backward = recordOf('x', [{ label: 'L', sequence: VL }, { label: 'H', sequence: VH }]);
  assert.equal(forward.key, backward.key);
  assert.equal(forward.layout, backward.layout);

  const database = databaseOf([{ ...forward, id: 'AB-000001', name: 'x' }]);
  assert.equal(compareCandidate(backward, database, {}).status, 'duplicate');

  // The same holds for a four-chain record supplied in any order.
  const four = recordOf('bi', [
    { label: 'H', sequence: VH },
    { label: 'L', sequence: VL },
    { label: 'M', sequence: VH_M },
    { label: 'N', sequence: VL_N },
  ]);
  const shuffled = recordOf('bi', [
    { label: 'N', sequence: VL_N },
    { label: 'M', sequence: VH_M },
    { label: 'L', sequence: VL },
    { label: 'H', sequence: VH },
  ]);
  assert.equal(four.key, shuffled.key);
  assert.equal(compareCandidate(shuffled, databaseOf([{ ...four, id: 'AB-000002', name: 'bi' }]), {}).status, 'duplicate');
});

test('FASTA and table chain order both produce the same key', () => {
  const fastaForward = groupEntries(parseFasta(FASTA_FOUR).entries).groups[0];
  const reordered = `>BI-1.N\n${VL_N}\n>BI-1.M\n${VH_M}\n>BI-1.L\n${VL}\n>BI-1.H\n${VH}\n`;
  const fastaBackward = groupEntries(parseFasta(reordered).entries).groups[0];
  assert.equal(recordOf('BI-1', fastaForward.chains).key, recordOf('BI-1', fastaBackward.chains).key);

  const table = `name\tL\tH\nBI-2\t${VL}\t${VH}\n`;
  const entry = parseTable(table).entries[0];
  assert.equal(recordOf('BI-2', entry.chains).key, recordOf('BI-2', [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }]).key);
});

test('chain labels never participate in the duplicate key', () => {
  const labelled = recordOf('a', [{ label: 'H', sequence: VH }, { label: 'L', sequence: VL }]);
  const relabelled = recordOf('b', [{ label: 'M', sequence: VH }, { label: 'N', sequence: VL }]);
  assert.equal(labelled.key, relabelled.key);
  assert.notEqual(labelled.layout, relabelled.layout);
  assert.equal(compareCandidate(relabelled, databaseOf([{ ...labelled, id: 'AB-000001', name: 'a' }]), {}).status, 'duplicate');
});

test('a repeat inside one paste is an in-paste duplicate even when the database has it', () => {
  const stored = recordOf('a', [{ label: 'H', sequence: VH }]);
  const database = databaseOf([{ ...stored, id: 'AB-000001', name: 'a' }]);
  const repeatInPaste = recordOf('b', [{ label: 'H', sequence: VH }]);

  const first = compareCandidate(stored, database, { seenKeys: new Map() });
  assert.equal(first.status, 'duplicate');
  assert.equal(first.inBatch, undefined);
  assert.equal(first.existingId, 'AB-000001');

  const second = compareCandidate(repeatInPaste, database, { seenKeys: new Map([[stored.key, 1]]) });
  assert.equal(second.status, 'duplicate');
  assert.equal(second.inBatch, true);
  assert.equal(second.existingId, 'AB-000001');
});
