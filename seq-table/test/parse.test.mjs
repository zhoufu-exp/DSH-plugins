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
  assert.deepEqual(splitHeader('2601B001.H'), { id: '2601B001', type: 'H', description: '' });
  assert.deepEqual(splitHeader('2601B001.l'), { id: '2601B001', type: 'L', description: '' });
  assert.deepEqual(splitHeader('sp|P69905|HBA_HUMAN'), { id: 'sp|P69905|HBA_HUMAN', type: '', description: '' });
  assert.deepEqual(splitHeader('NP_000517.2'), { id: 'NP_000517.2', type: '', description: '' });
});

test('splitHeader keeps a FASTA description apart from the identifier', () => {
  assert.deepEqual(splitHeader('rank02_design_086_seed95042_lin129'), {
    id: 'rank02_design_086_seed95042_lin129', type: '', description: '',
  });
  assert.deepEqual(splitHeader('seq1 Homo sapiens VHH'), {
    id: 'seq1', type: '', description: 'Homo sapiens VHH',
  });
  assert.deepEqual(splitHeader('EX001.H some note'), {
    id: 'EX001', type: 'H', description: 'some note',
  });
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

test('plain FASTA (no chain suffix anywhere) fills the H column', () => {
  const parsed = parseConstructs(`>rank02_design_086_seed95042_lin129
EVQLVESGGGLVQPGGSLRLSCAASNFTFTDYGMNW
>d110_s119042_l22_nomotif_s10042
EVQLVESGGGLVQPGGSLRLSCAASNYDFTTYAMNW
`);
  assert.deepEqual(parsed.columns, BASE_CHAIN_ORDER);
  assert.equal(parsed.constructs.length, 2);
  assert.equal(parsed.constructs[0].id, 'rank02_design_086_seed95042_lin129');
  assert.equal(parsed.constructs[0].chains.H, 'EVQLVESGGGLVQPGGSLRLSCAASNFTFTDYGMNW');
  assert.equal(parsed.constructs[1].chains.H, 'EVQLVESGGGLVQPGGSLRLSCAASNYDFTTYAMNW');
  assert.equal(parsed.constructs[0].chains.L, undefined);
  const table = buildTable(parsed);
  assert.deepEqual(table.header, ['注释', 'ID', 'H', 'L', 'M', 'N']);
  assert.deepEqual(table.rows[0], [
    '', 'rank02_design_086_seed95042_lin129',
    'EVQLVESGGGLVQPGGSLRLSCAASNFTFTDYGMNW', '', '', '',
  ]);
  // A plain FASTA file is not a "missing chain" case and must not be a warning.
  assert.equal(parsed.warnings.filter((warning) => warning.level === 'warn').length, 0);
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('链后缀')));
});

test('a # comment line does not merge suffix-less records', () => {
  // A plain FASTA export may start with a `#` banner; every record must still be
  // its own row instead of one concatenated construct.
  const parsed = parseConstructs('# generated by pipeline\n>P1\nACDE\n>P2\nFGHI\n');
  assert.equal(parsed.constructs.length, 2);
  assert.equal(parsed.constructs[0].id, 'P1');
  assert.equal(parsed.constructs[0].comment, 'generated by pipeline');
  assert.equal(parsed.constructs[0].chains.H, 'ACDE');
  assert.equal(parsed.constructs[1].chains.H, 'FGHI');
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('链后缀')));
  assert.ok(!parsed.warnings.some((warning) => warning.code === 'duplicate-chain'));

  // One `#` comment per record keeps each record's own comment.
  const commented = parseConstructs('#one\n>P1\nACDE\n#two\n>P2\nFGHI\n');
  assert.equal(commented.constructs.length, 2);
  assert.equal(commented.constructs[1].comment, 'two');
  assert.equal(commented.constructs[1].chains.H, 'FGHI');
  // The 未标注 column stays out of a suffix-less file.
  assert.ok(!commented.columns.includes('未标注'));
});

test('a header description belongs to the record that carries it', () => {
  // An empty header must not label the record that follows it.
  const noSuffix = parseConstructs('>X first heavy\n>Y second heavy\nACDE\n');
  assert.equal(noSuffix.constructs.length, 1);
  assert.equal(noSuffix.constructs[0].id, 'Y');
  assert.equal(noSuffix.constructs[0].comment, 'second heavy');
  const suffixed = parseConstructs('>X.H first heavy\n>Y.H second heavy\nACDE\n');
  assert.equal(suffixed.constructs[0].id, 'Y');
  assert.equal(suffixed.constructs[0].comment, 'second heavy');
});

test('consecutive # lines above one header are a single banner', () => {
  const parsed = parseConstructs('# generated by pipeline\n# date 2026\n>X\nACDE\n');
  assert.equal(parsed.constructs.length, 1);
  assert.equal(parsed.constructs[0].comment, 'generated by pipeline date 2026');
  assert.ok(!parsed.warnings.some((warning) => warning.code === 'empty-record'));
});

test('trailing comments and comment-only input are not skipped records', () => {
  const trailing = parseConstructs('>X\nACDE\n# tail note\n');
  assert.equal(trailing.constructs.length, 1);
  assert.ok(!trailing.warnings.some((warning) => warning.code === 'empty-record'));
  const onlyComments = parseConstructs('# one\n# two\n');
  assert.equal(onlyComments.constructs.length, 0);
  assert.ok(!onlyComments.warnings.some((warning) => warning.code === 'empty-record'));
  assert.deepEqual(buildTable(onlyComments).rows, []);
});

test('a record without a sequence is skipped instead of becoming a blank row', () => {
  const parsed = parseConstructs('>X\n>Y\nACDE\n');
  assert.equal(parsed.constructs.length, 1);
  assert.equal(parsed.constructs[0].id, 'Y');
  assert.equal(parsed.stats.constructs, 1);
  assert.equal(buildTable(parsed).rows.length, 1);
  assert.ok(parsed.warnings.some((warning) => warning.message.includes('没有序列')));
});

test('no empty-comment note when a header description filled the comment', () => {
  const parsed = parseConstructs('>P1.H heavy chain note\nACDE\n>P1.L light chain note\nFGHI\n');
  assert.equal(parsed.constructs[0].comment, 'heavy chain note');
  const notes = parsed.warnings.filter((warning) => warning.code === 'header-without-comment');
  assert.equal(notes.length, 0);
  // A header with neither # comment nor description is still reported.
  const bare = parseConstructs('>P1.H\nACDE\n');
  assert.ok(bare.warnings.some((warning) => warning.code === 'header-without-comment'));
});

test('plain FASTA honours the requested default chain', () => {
  const parsed = parseConstructs('>P1\nACDE\n>P2\nFGHI\n', { defaultChain: 'L' });
  assert.deepEqual(parsed.columns, BASE_CHAIN_ORDER);
  assert.equal(parsed.constructs[0].chains.L, 'ACDE');
  assert.equal(parsed.constructs[1].chains.L, 'FGHI');
  assert.equal(parsed.constructs[1].chains.H, undefined);
  // An unusable label falls back to H instead of inventing a column.
  const fallback = parseConstructs('>P1\nACDE\n', { defaultChain: 'H L' });
  assert.equal(fallback.constructs[0].chains.H, 'ACDE');
});

test('a FASTA description becomes the comment when no # comment is present', () => {
  const parsed = parseConstructs('>VHH01 Nanobody against HER2\nACDE\n');
  assert.equal(parsed.constructs[0].id, 'VHH01');
  assert.equal(parsed.constructs[0].comment, 'Nanobody against HER2');
  assert.equal(parsed.stats.comments, 1);
  // A real # comment wins over the header description.
  const withComment = parseConstructs('#chosen\n>VHH01 header text\nACDE\n');
  assert.equal(withComment.constructs[0].comment, 'chosen');
});

test('mixed text keeps suffix-less chains in the unlabeled column', () => {
  const parsed = parseConstructs('#c\n>X.H\nACDE\n>single\nFGHI\n');
  assert.ok(parsed.columns.includes('未标注'));
  assert.equal(parsed.constructs[0].chains.H, 'ACDE');
  assert.equal(parsed.constructs[0].chains['未标注'], 'FGHI');
  assert.ok(parsed.warnings.some((warning) => (
    warning.level === 'warn' && warning.message.includes('链后缀')
  )));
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
