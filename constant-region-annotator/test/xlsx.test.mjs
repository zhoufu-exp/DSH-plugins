/**
 * SpreadsheetML tests: the reader must unpack a real workbook (shared strings,
 * DEFLATE parts, several worksheets) and the writer must round-trip through it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { buildXlsx, columnName, readXlsx, rowsToTsv, unescapeXml } from '../src/xlsx.js';
import { analyse } from '../src/input.js';
import { DEFAULT_REFERENCES, normalizeReferences } from '../src/annotate.js';

const here = dirname(fileURLToPath(import.meta.url));
const references = normalizeReferences(DEFAULT_REFERENCES);

test('columnName walks past Z', () => {
  assert.equal(columnName(1), 'A');
  assert.equal(columnName(26), 'Z');
  assert.equal(columnName(27), 'AA');
  assert.equal(columnName(703), 'AAA');
});

test('unescapeXml decodes entities', () => {
  assert.equal(unescapeXml('a &amp; b &lt;x&gt; &#65; &#x42; &quot;q&quot;'), 'a & b <x> A B "q"');
});

test('reader unpacks a real two-sheet workbook', async () => {
  const bytes = readFileSync(join(here, 'fixtures', 'table_two_sheets.xlsx'));
  const sheets = await readXlsx(bytes);
  assert.equal(sheets.length, 2);
  assert.equal(sheets[0].name, '设计表');
  assert.equal(sheets[1].name, '备注');
  assert.deepEqual(sheets[0].rows[0], ['注释', 'ID', 'H', 'L', 'M', 'N']);
  assert.equal(sheets[0].rows.length, 3);
  assert.equal(sheets[0].rows[1][1], 'EX001');
  assert.ok(sheets[0].rows[1][2].startsWith('ASTKGPSVFPLAP'));
  assert.equal(sheets[0].rows[1][3].startsWith('RTVAAPSVFIFPP'), true);
  assert.equal(sheets[0].rows[2][4].startsWith('GQPKAAPSVTLFPP'), true);
  assert.deepEqual(sheets[1].rows, [['说明'], ['第二个工作表']]);
});

test('uploaded workbook feeds the annotator through TSV', async () => {
  const bytes = readFileSync(join(here, 'fixtures', 'table_two_sheets.xlsx'));
  const sheets = await readXlsx(bytes);
  const text = rowsToTsv(sheets[0].rows);
  const result = analyse(text, { references, fileName: 'table_two_sheets.xlsx' });
  assert.equal(result.kind, 'table');
  assert.equal(result.stats.molecules, 2);
  assert.equal(result.table.chainColumns.length, 4);
  const first = result.merged.find((entry) => entry.id === 'EX001');
  assert.equal(first.annotation, 'H: — | L: —', 'the fixture parent matches the reference exactly');
  const second = result.merged.find((entry) => entry.id === 'EX002');
  assert.equal(second.annotation, 'M: —', 'only the populated chains appear');
});

test('a workbook written here reads back with the same rows', async () => {
  const header = ['ID', '链', '突变（EU 编号）'];
  const rows = [
    ['r1_0', 'H', 'N297G, T366W, K447del'],
    ['r1_1', 'L', '—'],
    ['带 空格', 'κ', 'L135E'],
  ];
  const bytes = buildXlsx({ sheetName: '注释结果', header, rows, title: 'test' });
  const sheets = await readXlsx(bytes);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].name, '注释结果');
  assert.deepEqual(sheets[0].rows, [header, ...rows]);
});

test('reader rejects a legacy .xls container', async () => {
  const bytes = new Uint8Array(600);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await assert.rejects(() => readXlsx(bytes), /legacy \.xls/);
});

test('writer rejects a cell beyond the Excel limit', () => {
  assert.throws(() => buildXlsx({ header: ['x'], rows: [['y'.repeat(32768)]] }), /32767/);
});
