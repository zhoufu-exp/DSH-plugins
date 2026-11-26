import assert from 'node:assert/strict';
import {
  alignAll, alignPair, buildNumberingView, cdrRanges, cleanSequence, columnDifferences, columnIdentity,
  consensusRow, identityToMaster, parseFasta, pickCenter, residueColor, toFasta,
} from '../src/core.js';

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed += 1; console.log('ok   ' + name); }
  catch (error) { console.error('FAIL ' + name); console.error(error); process.exitCode = 1; }
};

test('parse multi-fasta', () => {
  const parsed = parseFasta('>a\nACD-E\n>b\nGGG\n');
  assert.equal(parsed.sequences.length, 2);
  assert.equal(parsed.sequences[0].name, 'a');
  assert.equal(parsed.sequences[0].seq, 'ACDE');
  assert.deepEqual(parsed.errors, []);
});

test('parse headerless text as one sequence', () => {
  const parsed = parseFasta('acd e\nff');
  assert.equal(parsed.sequences.length, 1);
  assert.equal(parsed.sequences[0].seq, 'ACDEFF');
});

test('parse empty header message', () => {
  const parsed = parseFasta('>only\n');
  assert.equal(parsed.sequences.length, 0);
  assert.equal(parsed.errors.length, 1);
});

test('toFasta roundtrip', () => {
  const parsed = parseFasta(toFasta([{ name: 'x y', seq: 'ACDE' }]));
  assert.equal(parsed.sequences[0].name, 'x y');
  assert.equal(parsed.sequences[0].seq, 'ACDE');
});

test('alignPair identical sequences is ungapped', () => {
  const a = 'EVQLVESGGGLVQPGG';
  const pair = alignPair(a, a);
  assert.equal(pair.a, a);
  assert.equal(pair.b, a);
  assert.ok(pair.score > 0);
});

test('alignPair keeps every residue', () => {
  const a = 'EVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQ';
  const b = 'EVQLVESGGGLVQPGGSLLRLSCAASGFTFSSYAMSWVRQ';
  const pair = alignPair(a, b);
  assert.equal(pair.a.replace(/-/g, ''), a);
  assert.equal(pair.b.replace(/-/g, ''), b);
  assert.equal(pair.a.length, pair.b.length);
});

test('alignPair free end gaps keep truncated prefix', () => {
  const pair = alignPair('EVQLVESGGG', 'QLVESGGG');
  assert.equal(pair.a.replace(/-/g, ''), 'EVQLVESGGG');
  assert.equal(pair.b.replace(/-/g, ''), 'QLVESGGG');
});

test('center picks a shared sequence', () => {
  const center = pickCenter([{ id: '1', seq: 'AAABBB' }, { id: '2', seq: 'AAACCC' }, { id: '3', seq: 'FFFFF' }]);
  assert.notEqual(center.id, '3');
});

test('alignAll projects to one width and keeps residues', () => {
  const parsed = parseFasta(`>a\nEVQLVESGGGLVQPG\n>b\nEVQLVESGGGLVQPG\n>c\nEVQLVESGGGGLVQPG\n>d\nVQLVESGGGLVQPG`);
  const result = alignAll(parsed.sequences);
  assert.equal(result.rows.length, 4);
  for (const row of result.rows) assert.equal(row.aligned.length, result.columns);
  for (const row of result.rows) assert.equal(row.aligned.replace(/-/g, ''), row.raw);
  assert.equal(result.centerId, 'a');
});

test('alignAll handles divergent and short sequences', () => {
  const parsed = parseFasta('>a\nACDEFGHIK\n>b\nWWWWW\n>c\nACD');
  const result = alignAll(parsed.sequences);
  for (const row of result.rows) assert.equal(row.aligned.length, result.columns);
  for (const row of result.rows) assert.equal(row.aligned.replace(/-/g, ''), row.raw);
});

test('alignAll single sequence', () => {
  const result = alignAll([{ id: 'x', name: 'x', seq: 'ACDE' }]);
  assert.equal(result.columns, 4);
  assert.equal(result.rows[0].aligned, 'ACDE');
});

test('identity and conservation', () => {
  const rows = [{ id: 'a', aligned: 'ACDE' }, { id: 'b', aligned: 'AC-E' }];
  const identity = identityToMaster(rows, 'a');
  assert.equal(identity.get('a'), 1);
  assert.equal(identity.get('b'), 0.75);
  assert.deepEqual(columnIdentity(rows, 'a'), [1, 1, 1, 1]);
  assert.equal(consensusRow(rows), 'AC E');
});

test('column differences', () => {
  const rows = [{ id: 'a', aligned: 'ACDE' }, { id: 'b', aligned: 'AC-E' }, { id: 'c', aligned: 'ACDF' }];
  assert.deepEqual(columnDifferences(rows, 'a'), [false, false, true, true]);
  assert.deepEqual(columnDifferences([{ id: 'a', aligned: 'ACDE' }], 'a'), [false, false, false, false]);
});

test('cdr ranges by chain', () => {
  assert.deepEqual(cdrRanges('imgt', 'H')[2], ['CDR3', 105, 117]);
  assert.deepEqual(cdrRanges('kabat', 'L')[0], ['CDR1', 24, 34]);
  assert.equal(cdrRanges('imgt', 'X'), null);
});

test('numbering view sorts positions and inserts gaps', () => {
  const results = [
    { id: 'a', name: 'a', ok: true, sequence: 'ABC', chainType: 'H', positions: [
      { pos: 1, ins: '', aa: 'A' }, { pos: 27, ins: '', aa: 'B' }, { pos: 111, ins: 'A', aa: 'C' }] },
    { id: 'b', name: 'b', ok: true, sequence: 'AC', chainType: 'H', positions: [
      { pos: 1, ins: '', aa: 'A' }, { pos: 111, ins: 'A', aa: 'C' }] },
  ];
  const view = buildNumberingView(results, 'imgt');
  assert.equal(view.columns.length, 3);
  assert.deepEqual(view.columns.map((column) => [column.pos, column.ins]), [[1, ''], [27, ''], [111, 'A']]);
  assert.equal(view.rows[1].aligned, 'A-C');
  assert.ok(view.bands.some((band) => band.name === 'CDR1'));
});

test('residue colours', () => {
  assert.equal(residueColor('none', 'A'), null);
  assert.ok(residueColor('clustalx', 'A').background);
  assert.ok(residueColor('chemistry', 'D').background);
  assert.equal(residueColor('clustalx', '-'), null);
});

test('cleanSequence strips non letters', () => {
  assert.equal(cleanSequence(' ac-de 12 \n'), 'ACDE');
});

test('performance: 20 sequences of 130 residues', () => {
  const base = 'EVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQAPGKGLEWVSAISGSGGSTYYADSVKGRFTISRDNSKNTLYLQMNSLRAEDTAVYYCAKDRLSITIRPRYYGLDVWGQGTLVTVSS';
  const sequences = Array.from({ length: 20 }, (_, index) => ({
    id: 'seq-' + (index + 1), name: 's' + index,
    seq: index === 0 ? base : base.slice(0, 40) + 'A'.repeat(index) + base.slice(40),
  }));
  const started = Date.now();
  const result = alignAll(sequences);
  const elapsed = Date.now() - started;
  assert.equal(result.rows.length, 20);
  console.log('     aligned 20 sequences in ' + elapsed + ' ms, ' + result.columns + ' columns');
  assert.ok(elapsed < 2000, 'alignment took ' + elapsed + ' ms');
});
console.log('\n' + passed + ' checks passed');
