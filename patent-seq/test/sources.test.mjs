import assert from 'node:assert/strict';
import test from 'node:test';

import { countRecords, parseNcbiExtra } from '../src/sources.js';

test('counts records per output format', () => {
  assert.equal(countRecords('>a\nMKT\n>b\nAAA\n', 'fasta'), 2);
  assert.equal(countRecords('ID   A1; SV 1; linear; mRNA;\nID   A2; SV 1; linear; mRNA;\n', 'embl'), 2);
  assert.equal(countRecords('LOCUS       A1  10 bp\nLOCUS       A2  20 bp\n', 'genbank'), 2);
  assert.equal(countRecords('<entry id="a"/><entry id="b"/>', 'seqxml'), 2);
  assert.equal(countRecords('', 'fasta'), 0);
});

test('reads the patent number from an NCBI extra string', () => {
  assert.deepEqual(parseNcbiExtra('gi|1|gb|QHZ1.1||pat|US|10517942|35'), ['US10517942']);
  assert.deepEqual(parseNcbiExtra('gi|1|gb|X.1||'), []);
  assert.deepEqual(parseNcbiExtra(undefined), []);
});
