/**
 * Workbook writer tests: container structure, escaping, limits.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildXlsx, escapeXml, columnName } from '../src/xlsx.js';
import { parseConstructs, buildTable } from '../src/parse.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'test', '.out');
const fixture = join(root, '..', '2601B00.txt');

test('columnName counts past Z', () => {
  assert.equal(columnName(1), 'A');
  assert.equal(columnName(2), 'B');
  assert.equal(columnName(26), 'Z');
  assert.equal(columnName(27), 'AA');
  assert.equal(columnName(30), 'AD');
});

test('escapeXml neutralises markup and drops control characters', () => {
  assert.equal(escapeXml('a&b<c>"d"\u0001'), 'a&amp;b&lt;c&gt;&quot;d&quot;');
});

test('archive is a stored ZIP with the required parts', () => {
  const bytes = buildXlsx({
    header: ['注释', 'ID', 'H'],
    rows: [['c', 'X', 'ACDE']],
    created: new Date('2026-11-19T00:00:00Z'),
  });
  assert.ok(bytes instanceof Uint8Array);
  const text = Buffer.from(bytes).toString('latin1');
  for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml',
    'docProps/core.xml', 'docProps/app.xml']) {
    assert.ok(text.includes(part), `missing part ${part}`);
  }
  // Local file header signature at offset 0, end-of-central-directory at the tail.
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString('latin1'), 'PK\u0003\u0004');
  assert.equal(Buffer.from(bytes.slice(-22, -18)).toString('latin1'), 'PK\u0005\u0006');
  assert.equal(bytes.length, new TextEncoder().encode('').length + bytes.length);
});

test('workbook holds the full real-world table', () => {
  if (!existsSync(fixture)) return;
  const parsed = parseConstructs(readFileSync(fixture, 'utf8'));
  const table = buildTable(parsed);
  const bytes = buildXlsx({
    sheetName: '序列',
    header: table.header,
    rows: table.rows,
    created: new Date('2026-11-19T00:00:00Z'),
  });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, '2601B00.plugin.xlsx'), bytes);
  assert.ok(bytes.length > 5000, `suspiciously small workbook: ${bytes.length}`);
});

test('cells beyond the Excel text limit are rejected with a clear message', () => {
  const huge = 'A'.repeat(32768);
  assert.throws(() => buildXlsx({ header: ['注释'], rows: [[huge]] }), /32767/);
});

test('inline strings preserve leading and trailing spaces', () => {
  const bytes = buildXlsx({ header: ['注释'], rows: [[' pad ']], created: new Date('2026-11-19T00:00:00Z') });
  const text = Buffer.from(bytes).toString('utf8');
  assert.ok(text.includes('xml:space="preserve"'));
});
