import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DATABASES,
  FORMATS,
  compactPatent,
  databaseById,
  formatById,
  mergeHits,
  parsePatent,
  patentCandidates,
  patentMatches,
  patentSortKey,
  parseSeqIdSpec,
  seqIdFromDescription,
  seqIdFromNcbi,
  selectionName,
  sortHits,
} from '../src/shared.js';

test('parses the five office formats and ignores separators and kind codes', () => {
  assert.deepEqual(parsePatent('US 10,517,942-B2'), {
    office: 'US', digits: '10517942', normalized: 'US10517942', display: 'US 10517942',
  });
  assert.equal(parsePatent('WO2010138675A1').office, 'WO');
  assert.equal(parsePatent('EP 0054331 A1').digits, '0054331');
  assert.equal(parsePatent('JP2006-516089').digits, '2006516089');
  assert.equal(parsePatent('KR10-2004-7013665').office, 'KR');
  assert.equal(parsePatent('10517942').office, null);
  assert.equal(parsePatent('not a patent'), null);
  assert.equal(parsePatent(''), null);
});

test('compacts patent identifiers', () => {
  assert.equal(compactPatent('US 10,517,942-B2'), 'US10517942B2');
  assert.equal(compactPatent('  wo/2010/138675 '), 'WO2010138675');
});

test('matches a record patent number against office-prefixed input', () => {
  const us = parsePatent('US10517942');
  assert.equal(patentMatches(['US10517942-B2'], us), true);
  assert.equal(patentMatches(['US10517943-B2'], us), false);
  assert.equal(patentMatches(['EP0054331-A1'], us), false);
  assert.equal(patentMatches([], us), false);
});

test('matches KIPO numbers written with the 10- prefix', () => {
  const kr = parsePatent('KR10-2004-7013665');
  assert.ok(patentCandidates(kr).includes('KR20047013665'));
  assert.equal(patentMatches(['KR20047013665-A'], kr), true);
});

test('merges EBI and NCBI hits on accession and keeps EBI metadata', () => {
  const merged = mergeHits([
    { accession: 'QHZ62676', source: 'ncbi', db: 'protein', patents: ['US10517942'], description: 'NCBI title' },
    { accession: 'QHZ62676', source: 'ebi', db: 'uspto_prt', patents: ['US10517942-B2', 'US10517942'], description: 'Sequence 16' },
    { accession: 'AA000001', source: 'ncbi', db: 'nuccore', patents: ['US10517942'], description: '' },
  ]);
  assert.equal(merged.length, 2);
  const ebi = merged.find((row) => row.accession === 'QHZ62676');
  assert.equal(ebi.source, 'ebi');
  assert.equal(ebi.description, 'Sequence 16');
  assert.ok(ebi.patents.includes('US10517942-B2'));
});

test('sorts proteins before DNA', () => {
  const sorted = sortHits([
    { accession: 'B', molecule: 'dna', patents: ['US1'] },
    { accession: 'A', molecule: 'protein', patents: ['US1'] },
  ]);
  assert.deepEqual(sorted.map((row) => row.accession), ['A', 'B']);
});

test('builds a file stem from patents', () => {
  assert.equal(selectionName(['US10517942', 'US10517942']), 'US10517942');
  assert.equal(selectionName(['US1', 'EP2']), 'US1_EP2');
  assert.equal(selectionName(['US1', 'EP2', 'JP3']), 'US1_and_2_more');
  assert.equal(selectionName([]), 'patent-sequences');
});

test('catalog is internally consistent', () => {
  const ids = DATABASES.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of DATABASES) {
    assert.equal(typeof entry.name.en, 'string');
    assert.equal(typeof entry.name.zh, 'string');
    assert.ok(['auto', 'ebi', 'ncbi', 'family'].includes(entry.source));
  }
  for (const entry of DATABASES.filter((item) => item.source === 'ebi')) {
    assert.ok(entry.db && entry.domain, `${entry.id} needs db and domain`);
  }
  assert.equal(databaseById('uspto_prt').office, 'US');
  assert.equal(databaseById('missing'), null);
  assert.equal(formatById('missing').id, 'fasta');
  assert.ok(FORMATS.some((entry) => entry.id === 'genbank'));
});

test('groups patents by kind-code-free sort key', () => {
  assert.equal(patentSortKey('US10517942-B2'), 'US10517942');
  assert.equal(patentSortKey('EP0054331 A1'), 'EP0054331');
  assert.equal(patentSortKey('WO2010138675A1'), 'WO2010138675');
  assert.equal(patentSortKey('KR20047013665-A'), 'KR20047013665');
});

test('parses SEQ ID lists and ranges', () => {
  assert.deepEqual(parseSeqIdSpec('7-10,18,22').ids, [7, 8, 9, 10, 18, 22]);
  assert.deepEqual(parseSeqIdSpec('10-7').ids, [7, 8, 9, 10]);
  assert.deepEqual(parseSeqIdSpec('7，10；12 14、16').ids, [7, 10, 12, 14, 16]);
  assert.equal(parseSeqIdSpec('7-x').error, '7-x');
  assert.equal(parseSeqIdSpec('').size, 0);
  assert.equal(parseSeqIdSpec('7-10').max, 10);
});

test('reads SEQ IDs from EBI descriptions and NCBI records', () => {
  assert.equal(seqIdFromDescription('Sequence 16 from patent US 10517942.'), 16);
  assert.equal(seqIdFromDescription('JP 2006516089-A/3882: COMPOSITIONS'), 3882);
  assert.equal(seqIdFromDescription('KR 1020047013665-A/4: ANTIBODIES'), 4);
  assert.equal(seqIdFromDescription('proprothaumatine protein'), null);
  assert.equal(seqIdFromNcbi('gi|1|gb|Q.1||pat|US|10517942|35', ''), 35);
  assert.equal(seqIdFromNcbi('', 'Sequence 7 from Patent WO2010138675'), 7);
  assert.equal(seqIdFromNcbi('', 'unnamed protein product'), null);
});
