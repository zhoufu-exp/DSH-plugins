/**
 * Unit tests for the TSV → FASTA core. Run with `node test/parse.test.mjs`.
 */
import assert from 'node:assert/strict';
import * as P from '../src/parse.js';

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
};

const H = 'QVQLVQSGAEVKKPGSSVMVSCQASGGLLEDYIINWVRQAPGQGPEWMGGIIPVLGTVHYGPKFQGRVTITADESTDTAYMELSSLRSEDTAMYYCATETALVVSETYLPHYFDNWGQGTLVTVSS';
const L = 'DIQMTQSPSSLSAAVGDRVTITCQASQDIVNYLNWYQQKPGKAPKLLIYVASNLETGVPSRFSGSGSGTDFSLTISSLQPEDVATYYCQQYDNLPLTFGGGTKVEIK';
const H2 = 'EVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQAPGKGLEWVSAINASGTRTYYADSVKGRFTISRDNSKNTLYLQMNSLRAEDTAVYYCARGKGNTHKPYGYVRYFDVWGQGTLVTVSS';
const L2 = 'EIVLTQSPATLSLSPGERATLSCRASQSVSYLAWYQQKPGQAPRLLIYDASNRATGIPARFSGSGSGTDFTLTISSLEPEDFAVYYCQQRSNWPLTFGGGTKVEIK';

const TSV = [
  '注释\tID\tH\tL',
  `Nirsevimab\tEX001\t${H}\t${L}`,
  `Test mAb\tEX002\t${H2}\t${L2}`,
].join('\n');

const wrap = (sequence, width = 60) => {
  const lines = [];
  for (let index = 0; index < sequence.length; index += width) lines.push(sequence.slice(index, index + width));
  return lines;
};

const convert = (text, options = {}, shapeOptions = {}) => {
  const table = P.analyse(text, options);
  const shape = P.describeColumns(table, shapeOptions);
  return { table, shape, fasta: P.buildFasta(table, shape, options) };
};

/* ---------------------------------------------------------------- *
 * Delimiters and cells
 * ---------------------------------------------------------------- */

check('detects tab, comma, semicolon and single-column text', () => {
  assert.equal(P.detectDelimiter('a\tb\nc\td'), '\t');
  assert.equal(P.detectDelimiter('a,b\nc,d'), ',');
  assert.equal(P.detectDelimiter('a;b\nc;d'), ';');
  assert.equal(P.detectDelimiter('>EX001_H\nQVQLVQ'), null);
});

check('parses a BOM, CRLF rows and a trailing newline', () => {
  assert.deepEqual(P.parseDelimited('\uFEFFID\tH\r\nEX1\tACDE\r\n'), [['ID', 'H'], ['EX1', 'ACDE']]);
});

check('keeps delimiters and newlines inside quotes', () => {
  const rows = P.parseDelimited('ID,注释\n"1,2","a ""b"" c"\n', ',');
  assert.deepEqual(rows, [['ID', '注释'], ['1,2', 'a "b" c']]);
});

/* ---------------------------------------------------------------- *
 * Chain labels
 * ---------------------------------------------------------------- */

check('maps chain headers to their letter', () => {
  assert.equal(P.chainLabel('H'), 'H');
  assert.equal(P.chainLabel('L'), 'L');
  assert.equal(P.chainLabel('VH'), 'H');
  assert.equal(P.chainLabel('Heavy chain'), 'H');
  assert.equal(P.chainLabel('heavy-chain'), 'H');
  assert.equal(P.chainLabel('轻链'), 'L');
  assert.equal(P.chainLabel('κ'), 'K');
  assert.equal(P.chainLabel('Lambda'), 'LAM');
  assert.equal(P.chainLabel('M'), 'M');
  assert.equal(P.chainLabel('N'), 'N');
});

check('keeps an unknown header name and falls back to position', () => {
  assert.equal(P.chainLabel('scFv'), 'scFv');
  assert.equal(P.chainLabel('CDR-H3'), 'CDRH3');
  assert.equal(P.chainLabel(''), 'H');
  assert.equal(P.chainLabel('', 1), 'L');
  assert.equal(P.chainLabel('', 9), 'C10');
  assert.equal(P.headerSeparator('.'), '.');
  assert.equal(P.headerSeparator('_'), '_');
  assert.equal(P.headerSeparator(''), '_');
  assert.equal(P.headerSeparator('~'), '_');
});

check('recognises sequence cells but not IDs, prose or numbers', () => {
  assert.equal(P.isSequenceLike('ACDEFGHIK'), true);
  assert.equal(P.isSequenceLike('acde-fgh.ik'), true);
  assert.equal(P.isSequenceLike('2601B001'), false);
  assert.equal(P.isSequenceLike('12.3'), false);
  assert.equal(P.isSequenceLike('AC'), false);
  assert.equal(P.isSequenceLike('CDR3'), false);
  assert.equal(P.isSequenceLike('Nirsevimab'), false);
  assert.equal(P.isSequenceLike('Example antibody'), false);
});

/* ---------------------------------------------------------------- *
 * Table analysis
 * ---------------------------------------------------------------- */

check('finds the header, the ID column and the description column', () => {
  const { table, shape } = convert(TSV);
  assert.equal(table.delimiter, '\t');
  assert.equal(table.hasHeader, true);
  assert.equal(table.width, 4);
  assert.equal(table.dataRows.length, 2);
  assert.equal(table.suggestedIdIndex, 1);
  assert.equal(table.suggestedCommentIndex, 0);
  assert.deepEqual(shape.columns.map((column) => [column.label, column.chain]), [['H', 'H'], ['L', 'L']]);
  assert.equal(shape.columns[0].cells, 2);
  assert.ok(shape.columns[0].sample.startsWith('QVQLVQSGAEV'));
  assert.equal(shape.columns[0].sample.length, 29, 'sample is truncated with an ellipsis');
});

check('skips a column that holds no sequences and says why', () => {
  const text = 'ID\tH\t浓度\nEX1\tACDEFG\t12.3\nEX2\tMKTAYI\t34.5';
  const { shape } = convert(text);
  assert.deepEqual(shape.columns.map((column) => column.label), ['H']);
  const note = shape.warnings.find((warning) => warning.code === 'skipped-column');
  assert.ok(note, 'skipped column is reported');
  assert.equal(note.params.label, '浓度');
});

check('accepts a comma table with quoted headers', () => {
  const text = 'ID,注释,H\r\nEX1,"a, b",ACDEFGHIKL';
  const { table, fasta } = convert(text);
  assert.equal(table.delimiter, ',');
  assert.equal(table.suggestedIdIndex, 0);
  assert.equal(table.suggestedCommentIndex, 1);
  assert.equal(fasta.records[0].header, 'EX1_H');
});

check('treats an all-sequence first row as data and numbers the rows', () => {
  const text = 'ACDEFGHIKL\tMKTAYIAKQR\nMNPQRSTVWY\tGGGGSGGGGS';
  const { table, shape, fasta } = convert(text);
  assert.equal(table.hasHeader, false);
  assert.equal(table.suggestedIdIndex, -1);
  assert.deepEqual(shape.columns.map((column) => column.chain), ['H', 'L']);
  assert.deepEqual(fasta.records.map((record) => record.header), ['row1_H', 'row1_L', 'row2_H', 'row2_L']);
  assert.ok(table.warnings.some((warning) => warning.code === 'no-header'));
});

check('honours a forced header decision', () => {
  const text = P.analyse('ID\tH\nEX1\tACDEFGHIKL', { hasHeader: false });
  assert.equal(text.hasHeader, false);
  assert.equal(text.dataRows.length, 2);
});

/* ---------------------------------------------------------------- *
 * FASTA output
 * ---------------------------------------------------------------- */

check('writes the expected FASTA for the sample table', () => {
  const { fasta } = convert(TSV);
  const expected = [
    '>EX001_H', ...wrap(H),
    '>EX001_L', ...wrap(L),
    '>EX002_H', ...wrap(H2),
    '>EX002_L', ...wrap(L2),
    '',
  ].join('\n');
  assert.equal(fasta.text, expected);
  assert.equal(fasta.stats.rows, 2);
  assert.equal(fasta.stats.records, 4);
  assert.equal(fasta.stats.residues, H.length + L.length + H2.length + L2.length);
});

check('writes ID.chain and ID_chain headers from the same table', () => {
  const underscore = convert(TSV);
  assert.deepEqual(underscore.shape.columns.map((column) => column.chain), ['H', 'L']);
  assert.deepEqual(
    underscore.fasta.records.map((record) => record.header),
    ['EX001_H', 'EX001_L', 'EX002_H', 'EX002_L'],
  );
  const dotted = convert(TSV, { separator: '.' });
  assert.deepEqual(
    dotted.fasta.records.map((record) => record.header),
    ['EX001.H', 'EX001.L', 'EX002.H', 'EX002.L'],
  );
  assert.equal(dotted.fasta.text.split('\n')[0], '>EX001.H');
  const unknownSeparator = convert(TSV, { separator: '~' });
  assert.equal(unknownSeparator.fasta.records[0].header, 'EX001_H');
});

check('supports no wrapping and a wider wrap', () => {
  const unwrapped = convert(TSV, { width: 0 }).fasta.text;
  assert.ok(unwrapped.split('\n').includes(H));
  const wide = convert(TSV, { width: 80 }).fasta.text;
  assert.deepEqual(wide.split('\n').slice(1, 1 + wrap(H, 80).length), wrap(H, 80));
});

check('keeps the original case when uppercase is off', () => {
  const text = 'ID\tH\nEX1\tacdefghikl';
  const { fasta } = convert(text, { uppercase: false });
  assert.equal(fasta.records[0].sequence, 'acdefghikl');
  const upper = convert(text).fasta;
  assert.equal(upper.records[0].sequence, 'ACDEFGHIKL');
});

check('appends the description when asked', () => {
  const { fasta } = convert(TSV, { width: 70, includeComment: true });
  assert.equal(fasta.records[0].header, 'EX001_H Nirsevimab');
  assert.equal(fasta.records[2].header, 'EX002_H Test mAb');
  const dotted = convert(TSV, { separator: '.', includeComment: true });
  assert.equal(dotted.fasta.records[0].header, 'EX001.H Nirsevimab');
});

check('skips empty cells and reports them', () => {
  const text = 'ID\tH\tL\nEX1\tACDEFGHIKL\t\nEX2\t\tMKTAYIAKQR';
  const { fasta } = convert(text);
  assert.deepEqual(fasta.records.map((record) => record.header), ['EX1_H', 'EX2_L']);
  assert.equal(fasta.stats.emptyCells, 2);
  assert.ok(fasta.warnings.some((warning) => warning.code === 'empty-cells' && warning.params.count === 2));
});

check('names a row without an ID and warns', () => {
  const text = 'ID\tH\n\tACDEFGHIKL';
  const { fasta } = convert(text);
  assert.equal(fasta.records[0].header, 'row2_H');
  assert.ok(fasta.warnings.some((warning) => warning.code === 'missing-id' && warning.params.count === 1));
});

check('replaces whitespace inside an ID', () => {
  const text = 'ID\tH\n"clone 1"\tACDEFGHIKL';
  const { fasta } = convert(text);
  assert.equal(fasta.records[0].header, 'clone_1_H');
  assert.ok(fasta.warnings.some((warning) => warning.code === 'spaced-id'));
});

check('warns about a duplicated FASTA header', () => {
  const text = 'ID\tH\nEX1\tACDEFGHIKL\nEX1\tMKTAYIAKQR';
  const { fasta } = convert(text);
  assert.equal(fasta.records.length, 2);
  const warning = fasta.warnings.find((entry) => entry.code === 'duplicate-headers');
  assert.ok(warning);
  assert.equal(warning.params.count, 1);
});

check('warns when two columns map to the same chain', () => {
  const text = 'ID\tH\tHeavy\nEX1\tACDEFGHIKL\tMKTAYIAKQR';
  const { shape, fasta } = convert(text);
  assert.deepEqual(shape.columns.map((column) => column.chain), ['H', 'H']);
  assert.ok(fasta.warnings.some((warning) => warning.code === 'chain-collision'));
});

check('strips stop characters and non-letter characters', () => {
  const text = 'ID\tH\nEX1\tACDEF*G123HI-KL\nEX2\tACDEFGHIKL';
  const { fasta } = convert(text);
  assert.equal(fasta.records[0].sequence, 'ACDEFGHIKL');
  assert.ok(fasta.warnings.some((warning) => warning.code === 'stop-codons' && warning.params.count === 1));
  const cleaned = fasta.warnings.find((warning) => warning.code === 'cleaned-chars');
  assert.ok(cleaned);
  for (const char of ['1', '2', '3', '-']) assert.ok(cleaned.params.chars.includes(char));
});

check('keeps ambiguous residues and notes them', () => {
  const text = 'ID\tH\nEX1\tACDEFGHIKL\nEX2\tACDEFGHIKLO';
  const { fasta } = convert(text);
  assert.equal(fasta.records[1].sequence, 'ACDEFGHIKLO');
  const warning = fasta.warnings.find((entry) => entry.code === 'ambiguous-residues');
  assert.ok(warning, 'a non-standard letter is noted');
  assert.ok(warning.params.chars.includes('O'));
});

check('says so when a table has no sequence column', () => {
  const { shape, fasta } = convert('ID\t浓度\nEX1\t12.3');
  assert.equal(shape.columns.length, 0);
  assert.ok(shape.warnings.some((warning) => warning.code === 'no-sequence-column'));
  assert.equal(fasta.text, '');
  assert.ok(fasta.warnings.some((warning) => warning.code === 'no-records'));
});

check('reports an empty table without throwing', () => {
  const table = P.analyse('   \n\n');
  assert.equal(table.empty, true);
  assert.equal(table.width, 0);
  const shape = P.describeColumns(table);
  assert.deepEqual(shape.columns, []);
  const fasta = P.buildFasta(table, shape, {});
  assert.equal(fasta.text, '');
  assert.equal(fasta.stats.records, 0);
});

check('analyses the ID column chosen by the user', () => {
  const text = 'ID\t克隆\tH\nEX1\tC9\tACDEFGHIKL';
  const table = P.analyse(text);
  const shape = P.describeColumns(table, { idIndex: 1, commentIndex: 0 });
  assert.equal(shape.idIndex, 1);
  assert.equal(shape.commentIndex, 0);
  assert.deepEqual(shape.columns.map((column) => column.label), ['H']);
  const fasta = P.buildFasta(table, shape, {});
  assert.equal(fasta.records[0].header, 'C9_H');
});

check('pads rows that have fewer cells than the header', () => {
  const text = 'ID\tH\tL\nEX1\tACDEFGHIKL\nEX2\tMKTAYIAKQR\tGGGGSGGGGS';
  const { table, fasta } = convert(text);
  assert.equal(table.width, 3);
  assert.equal(table.raggedRows, 1);
  assert.deepEqual(fasta.records.map((record) => record.header), ['EX1_H', 'EX2_H', 'EX2_L']);
  assert.ok(table.warnings.some((warning) => warning.code === 'ragged-rows'));
});

check('never turns a description column into a chain', () => {
  const english = `Comment\tID\tH\tL\nExample antibody\tEX001\t${H}\t${L}`;
  const englishTable = P.analyse(english);
  assert.equal(englishTable.suggestedCommentIndex, 0);
  const englishShape = P.describeColumns(englishTable, { commentIndex: -1 });
  assert.deepEqual(englishShape.columns.map((column) => column.label), ['H', 'L']);
  const chinese = `注释\tID\tH\tL\n示例抗体\tEX001\t${H}\t${L}`;
  const chineseShape = P.describeColumns(P.analyse(chinese), { commentIndex: -1 });
  assert.deepEqual(chineseShape.columns.map((column) => column.label), ['H', 'L']);
});

check('gives duplicate headers distinct keys', () => {
  assert.equal(P.columnKey(['H', 'H', 'L'], 0), 'H');
  assert.equal(P.columnKey(['H', 'H', 'L'], 1), 'H#2');
  assert.equal(P.columnKey(['H', 'H', 'L'], 2), 'L');
  assert.equal(P.columnKey(['', ''], 0), '#1');
  const text = `ID\tH\tH\nEX1\t${H}\t${L}`;
  const table = P.analyse(text);
  const shape = P.describeColumns(table);
  assert.deepEqual(shape.columns.map((column) => [column.key, column.chain]), [['H', 'H'], ['H#2', 'H']]);
  const fasta = P.buildFasta(table, shape, {});
  assert.deepEqual(fasta.records.map((record) => record.header), ['EX1_H', 'EX1_H']);
  assert.ok(fasta.warnings.some((warning) => warning.code === 'chain-collision'));
});

check('converts the panel example into exactly H and L records', () => {
  const text = [
    'Comment\tID\tH\tL',
    `Example antibody\tEX001\t${H}\t${L}`,
    `Heavy chain only\tEX002\t${H2}\t`,
  ].join('\n');
  const table = P.analyse(text);
  const shape = P.describeColumns(table, { commentIndex: -1 });
  assert.deepEqual(shape.columns.map((column) => column.label), ['H', 'L']);
  const fasta = P.buildFasta(table, shape, { width: 60 });
  assert.deepEqual(fasta.records.map((record) => record.header), ['EX001_H', 'EX001_L', 'EX002_H']);
  assert.deepEqual(fasta.warnings.map((warning) => warning.code), ['empty-cells']);
});

console.log(`\n${passed} tests passed`);
