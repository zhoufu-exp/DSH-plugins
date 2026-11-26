/**
 * Parser tests against the real 2601B00 construct file plus synthetic edge cases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  splitHeader, parseConstructs, buildTable, toTsv, toCsv, BASE_CHAIN_ORDER,
} from '../src/parse.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = join(root, '..', '2601B00.txt');

test('splitHeader separates identifier and chain', () => {
  assert.deepEqual(splitHeader('2601B001.H'), { id: '2601B001', type: 'H' });
  assert.deepEqual(splitHeader('2601B001.l'), { id: '2601B001', type: 'L' });
  assert.deepEqual(splitHeader('sp|P69905|HBA_HUMAN'), { id: 'sp|P69905|HBA_HUMAN', type: '' });
  assert.deepEqual(splitHeader('NP_000517.2'), { id: 'NP_000517.2', type: '' });
});

test('blank lines inside one chain are joined, `#` starts a new construct', () => {
  const parsed = parseConstructs(`#first
>X.H
ACDE

FGHI
>X.L
LMNP
#second
>Y.H
QRST
`);
  assert.equal(parsed.constructs.length, 2);
  assert.equal(parsed.constructs[0].comment, 'first');
  assert.equal(parsed.constructs[0].id, 'X');
  assert.equal(parsed.constructs[0].chains.H, 'ACDEFGHI');
  assert.equal(parsed.constructs[0].chains.L, 'LMNP');
  assert.deepEqual(parsed.columns, BASE_CHAIN_ORDER);
  const table = buildTable(parsed);
  assert.deepEqual(table.header, ['注释', 'ID', 'H', 'L', 'M', 'N']);
  assert.deepEqual(table.rows[1], ['second', 'Y', 'QRST', '', '', '']);
  assert.deepEqual(parsed.stats, { constructs: 2, chains: 3, residues: 16, comments: 2 });
});

test('real file: 16 constructs, 49 chains, 22106 residues', () => {
  if (!existsSync(fixture)) return;
  const parsed = parseConstructs(readFileSync(fixture, 'utf8'));
  assert.equal(parsed.constructs.length, 16);
  assert.equal(parsed.stats.chains, 49);
  assert.equal(parsed.stats.residues, 22106);
  assert.deepEqual(parsed.columns, ['H', 'L', 'M', 'N']);
  assert.equal(parsed.constructs[0].id, '2601B001');
  assert.equal(parsed.constructs[0].comment, 'Nirsevimab + TfR_Roche_scFv');
  assert.equal(parsed.constructs[0].chains.H.length, 710);
  assert.equal(parsed.constructs[0].chains.M.length, 456);
  assert.equal(parsed.constructs[0].chains.L.length, 214);
  assert.equal(parsed.constructs[15].comment, 'Trontinemab+LALAPG+ scFv');
  // Wrapped lines and blank-line separated fragments must be joined, not cut.
  assert.equal(parsed.constructs[14].chains.H.length, 702);
  assert.equal(parsed.constructs[14].chains.N.length, 215);
  assert.equal(parsed.constructs[15].chains.L.length, 215);
  assert.equal(parsed.constructs[14].chains.N.slice(0, 20), 'AIQLTQSPSSLSASVGDRVT');
  assert.equal(parsed.constructs[14].chains.H.slice(-8), 'KSFNRGEC');
  assert.equal(parsed.warnings.filter((w) => w.level === 'warn').length, 0);
});

test('real file keeps every residue character of the source', () => {
  if (!existsSync(fixture)) return;
  const raw = readFileSync(fixture, 'utf8');
  const expected = raw.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('>'))
    .reduce((total, line) => total + line.length, 0);
  const parsed = parseConstructs(raw);
  assert.equal(parsed.stats.residues, expected);
});

test('headers without # produce rows with an empty comment', () => {
  const parsed = parseConstructs('>P1.H\nACDE\n>P1.L\nFGHI\n');
  assert.equal(parsed.constructs.length, 1);
  assert.equal(parsed.constructs[0].comment, '');
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('注释')));
});

test('dirty sequence lines are cleaned and reported once', () => {
  const parsed = parseConstructs('#c\n>X.H\nAC-DE 12\nFGHI*\n');
  assert.equal(parsed.constructs[0].chains.H, 'ACDEFGHI');
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('非字母字符')));
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('终止符')));
});

test('duplicate chain headers are concatenated with a warning', () => {
  const parsed = parseConstructs('#c\n>X.H\nACDE\n>X.H\nFGHI\n');
  assert.equal(parsed.constructs[0].chains.H, 'ACDEFGHI');
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('重复')));
});

test('mismatched chain identifiers are reported', () => {
  const parsed = parseConstructs('#c\n>A.H\nACDE\n>B.H\nFGHI\n');
  assert.equal(parsed.constructs[0].id, 'A');
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('不同编号')));
});

test('chain types outside H/L/M/N become extra columns', () => {
  const parsed = parseConstructs('#c\n>X.H\nACDE\n>X.VH\nFGHI\n');
  assert.deepEqual(parsed.columns, ['H', 'L', 'M', 'N', 'VH']);
  const table = buildTable(parsed);
  assert.deepEqual(table.header, ['注释', 'ID', 'H', 'L', 'M', 'N', 'VH']);
  assert.deepEqual(table.rows[0], ['c', 'X', 'ACDE', '', '', '', 'FGHI']);
});

test('unlabeled headers keep their sequence in a dedicated column', () => {
  const parsed = parseConstructs('#c\n>single\nACDE\n');
  assert.deepEqual(parsed.columns, ['H', 'L', 'M', 'N', '未标注']);
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('链后缀')));
});

test('TSV and CSV escape separators and quotes', () => {
  const table = {
    header: ['注释', 'ID', 'H'],
    rows: [['a\tb', 'X"1', 'ACDE'], ['line\nbreak', 'Y', 'FGHI']],
  };
  const tsv = toTsv(table);
  assert.equal(tsv.split('\r\n')[1], 'a b\tX"1\tACDE');
  const csv = toCsv(table);
  assert.equal(csv.split('\r\n')[1], '"a\tb","X""1",ACDE');
  assert.ok(csv.split('\r\n')[2].startsWith('"line\nbreak"'));
});

test('empty input yields an empty table, not a crash', () => {
  const parsed = parseConstructs('');
  assert.equal(parsed.constructs.length, 0);
  const table = buildTable(parsed);
  assert.deepEqual(table.header, ['注释', 'ID', 'H', 'L', 'M', 'N']);
  assert.deepEqual(table.rows, []);
  assert.equal(toTsv(table), '注释\tID\tH\tL\tM\tN');
});
