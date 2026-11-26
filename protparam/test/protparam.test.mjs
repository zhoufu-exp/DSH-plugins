import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  analyzeAll,
  analyzeChains,
  cleanSequence,
  parseFasta,
  parseTsv,
  toCsv,
  toTsv,
} from '../src/protparam.js';

const reference = JSON.parse(
  readFileSync(new URL('./reference.json', import.meta.url), 'utf8'),
);

const close = (actual, expected, tolerance, label) => {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, got ${actual}`,
  );
};

test('single-chain metrics match Biopython 1.88', () => {
  for (const [name, expected] of Object.entries(reference.single)) {
    const sequence = reference.sequences[name];
    const metrics = analyzeChains([{ name, sequence }]);
    assert.equal(metrics.numAa, expected.numAa, `${name} Num_AA`);
    close(metrics.mw, expected.mw, 1e-6, `${name} MW`);
    close(metrics.pi, expected.pi, 1e-6, `${name} pI`);
    close(metrics.absReduced, expected.absReduced, 1e-12, `${name} Abs (Reduced)`);
    close(metrics.absNonReduced, expected.absNonReduced, 1e-12, `${name} Abs (Non-Reduced)`);
  }
});

test('multi-chain metrics use per-chain termini and summed mass', () => {
  for (const [name, entry] of Object.entries(reference.multi)) {
    const chains = entry.chains.map((key) => ({ name: key, sequence: reference.sequences[key] }));
    const metrics = analyzeChains(chains);
    const expected = entry.expected;
    assert.equal(metrics.numAa, expected.numAa, `${name} Num_AA`);
    close(metrics.mw, expected.mw, 1e-6, `${name} MW`);
    close(metrics.pi, expected.pi, 1e-6, `${name} pI`);
    close(metrics.absReduced, expected.absReduced, 1e-12, `${name} Abs (Reduced)`);
    close(metrics.absNonReduced, expected.absNonReduced, 1e-12, `${name} Abs (Non-Reduced)`);
  }
});

test('cleanSequence drops safe punctuation and reports unsupported letters', () => {
  const cleaned = cleanSequence(' ac de* fg-12.x\u00a0');
  assert.equal(cleaned.sequence, 'ACDEFGX');
  assert.deepEqual(cleaned.invalid, ['X']);
  assert.deepEqual(cleaned.removed, { stop: 1, gap: 2, digit: 2, other: 0 });
});

test('FASTA records stay separate molecules', () => {
  const parsed = parseFasta(`
    >first  a description
    ACDE
    FGHI

    >second
    K LM
  `);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].id, 'first');
  assert.equal(parsed.records[0].sequence, 'ACDEFGHI');
  assert.equal(parsed.records[1].sequence, 'KLM');
  assert.equal(parsed.warnings.length, 0);
});

test('FASTA ignores # comment lines and inline comments', () => {
  const parsed = parseFasta(`# comment with letters ACDE
>first
ACDE
  # another comment
FGHI # trailing comment
>second
KLMN`);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].sequence, 'ACDEFGHI');
  assert.equal(parsed.records[1].sequence, 'KLMN');
  assert.equal(parsed.warnings.length, 0);
});

test('FASTA reports duplicates, stray lines and unsupported residues', () => {
  const parsed = parseFasta(`
    ACDE
    >dup
    ACDE
    >dup
    ACXE
    >empty
  `);
  const codes = parsed.warnings.map((item) => item.code);
  assert.ok(codes.includes('stray-lines'));
  assert.ok(codes.includes('duplicate-ids'));
  assert.ok(codes.includes('invalid-residues'));
  assert.ok(codes.includes('empty-sequence'));
  assert.equal(parsed.records[1].invalid.join(''), 'X');
});

test('TSV groups repeated IDs into one molecule', () => {
  const parsed = parseTsv(`ID\tChain\tSequence
mol-1\tA\tACDE
mol-1\tB\tFGHI
mol-2\tA\tKLMN`);
  assert.equal(parsed.molecules.length, 2);
  assert.equal(parsed.molecules[0].chains.length, 2);
  assert.equal(parsed.molecules[0].chains[1].name, 'B');
  assert.equal(parsed.warnings.length, 0);
});

test('wide TSV parses Comment/ID/H/L/M/N with one molecule per row', () => {
  const parsed = parseTsv(`注释\tID\tH\tL\tM\tN
note A\tmol-1\tACDEFGHIK\tKLMNPQRST\t\t
note B\tmol-2\tGGGG`);
  assert.equal(parsed.molecules.length, 2);
  assert.equal(parsed.molecules[0].comment, 'note A');
  assert.deepEqual(parsed.molecules[0].chains.map((chain) => chain.name), ['H', 'L']);
  assert.equal(parsed.molecules[0].chains[1].sequence, 'KLMNPQRST');
  assert.equal(parsed.molecules[1].chains.length, 1);
  assert.equal(parsed.molecules[1].chains[0].name, 'H');
});

test('headerless wide TSV is detected with and without a comment column', () => {
  const withComment = parseTsv(`example\tmol-1\tACDEFGHIK\tKLMNPQRST\t\t
\tmol-2\tGGGG`);
  assert.equal(withComment.molecules.length, 2);
  assert.equal(withComment.molecules[0].comment, 'example');
  assert.equal(withComment.molecules[0].chains.length, 2);

  const withoutComment = parseTsv(`mol-1\tACDEFGHIK\tKLMNPQRST\t\t
mol-2\tGGGG`);
  assert.equal(withoutComment.molecules.length, 2);
  assert.equal(withoutComment.molecules[0].comment, '');
  assert.deepEqual(withoutComment.molecules[0].chains.map((chain) => chain.name), ['H', 'L']);
});

test('wide TSV combines repeated IDs and keeps the first comment', () => {
  const parsed = parseTsv(`注释\tID\tH\tL\tM\tN
first\tmol-1\tACDE\t\t\t
second\tmol-1\t\tFGHI\t\t`);
  assert.equal(parsed.molecules.length, 1);
  assert.equal(parsed.molecules[0].comment, 'first');
  assert.equal(parsed.molecules[0].chains.length, 2);
  assert.ok(parsed.warnings.some((item) => item.code === 'repeated-molecules'));
});

test('wide TSV row with no chain cell stays visible as an error row', () => {
  const result = analyzeAll('', '注释\tID\tH\tL\tM\tN\nnote\tmol-1\t\t\t\t');
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].comment, 'note');
  assert.equal(result.rows[0].error.code, 'no-sequences');
  assert.equal(result.rows[0].numAa, 0);
  assert.ok(result.warnings.some((item) => item.code === 'no-chains'));
});

test('wide TSV H+L metrics match the chain sums', () => {
  const result = analyzeAll('', '注释\tID\tH\tL\tM\tN\nnote\tmol-1\tACDEFGHIK\tKLMNPQRST\t\t');
  const expected = analyzeChains([
    { name: 'H', sequence: 'ACDEFGHIK' },
    { name: 'L', sequence: 'KLMNPQRST' },
  ]);
  const row = result.rows[0];
  assert.equal(row.comment, 'note');
  assert.equal(row.numAa, 18);
  close(row.mw, expected.mw, 1e-9, 'wide MW');
  close(row.pi, expected.pi, 1e-9, 'wide pI');
  close(row.absReduced, expected.absReduced, 1e-12, 'wide Abs (Reduced)');
  close(row.absNonReduced, expected.absNonReduced, 1e-12, 'wide Abs (Non-Reduced)');
});

test('headerless TSV guesses the sequence column', () => {
  const parsed = parseTsv(`mol-1\tA\tACDEFGHIKL
mol-1\tB\tMNPQRSTVWY
mol-2\tA\tGGGG`);
  assert.equal(parsed.molecules.length, 2);
  assert.equal(parsed.molecules[0].chains.length, 2);
  assert.equal(parsed.molecules[1].chains[0].sequence, 'GGGG');
});

test('headerless TSV with a notes column keeps notes out of the sequence', () => {
  const parsed = parseTsv(`mol-1\tACDEFGHIKL\tfirst batch
mol-2\tMNPQRSTVWY\tsecond batch`);
  assert.equal(parsed.molecules.length, 2);
  assert.equal(parsed.molecules[0].chains[0].sequence, 'ACDEFGHIKL');
});

test('common protein ID headers are recognized', () => {
  for (const header of ['Protein ID', 'protein_id', 'Accession', 'UniProt', 'Entry']) {
    const parsed = parseTsv(`${header}\tChain\tSequence\nP12345\tA\tACDEFGHIK`);
    assert.equal(parsed.molecules.length, 1, header);
    assert.equal(parsed.molecules[0].id, 'P12345', header);
  }
});

test('missing header columns are fatal', () => {
  const parsed = parseTsv('ID\tNote\nmol-1\thello');
  assert.equal(parsed.fatal, true);
  assert.equal(parsed.warnings[0].code, 'header-missing-columns');
});

test('analyzeAll merges FASTA and TSV rows with source statistics', () => {
  const result = analyzeAll('>u\nMQIFVKTLTGKTITLEVEPSDTIENVKAKIQDKEGIPPDQQRLIFAGKQLEDGRTLSDYNIQKESTLHLVLRLRGG\n',
    'ID\tChain\tSequence\nInsulin\tA\tGIVEQCCTSICSLYQLENYCN\nInsulin\tB\tFVNQHLCGSHLVEALYLVCGERGFFYTPKT\n');
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].source, 'fasta');
  assert.equal(result.rows[1].source, 'tsv');
  assert.equal(result.rows[1].chains.length, 2);
  assert.equal(result.stats.bySource.fasta.molecules, 1);
  assert.equal(result.stats.bySource.tsv.chains, 2);
  close(result.rows[1].mw, reference.multi.INSULIN.expected.mw, 1e-6, 'insulin MW');
});

test('TSV export keeps the six requested columns', () => {
  const result = analyzeAll('>u\nACDEFGHIK', '');
  const lines = toTsv(result.rows).split('\n');
  assert.equal(lines[0], 'ID\tNum_AA\tMW\tPI\tAbs (Non-Reduced)\tAbs (Reduced)');
  const cells = lines[1].split('\t');
  assert.equal(cells[0], 'u');
  assert.equal(cells[1], '9');
  assert.match(cells[2], /^\d+\.\d{2}$/);
  assert.match(cells[3], /^\d+\.\d{2}$/);
  assert.match(cells[4], /^\d+\.\d{3}$/);
  assert.match(cells[5], /^\d+\.\d{3}$/);
});

test('an unsupported residue fails the whole TSV molecule without NaN', () => {
  const result = analyzeAll('', 'ID\tChain\tSequence\nmol-1\tA\tACDEX\nmol-1\tB\tFGHIK');
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].error.code, 'invalid-residues');
  assert.equal(result.rows[0].numAa, 10);
  assert.equal(result.rows[0].mw, null);
  assert.ok(result.warnings.some((item) => item.code === 'invalid-residues'));
});

test('selenocysteine and pyrrolysine count toward mass only', () => {
  const result = analyzeAll('>sel\nUUU\n', '');
  const row = result.rows[0];
  assert.equal(row.error, null);
  close(row.mw, reference.single.UUU.mw, 1e-6, 'UUU MW');
  assert.ok(result.warnings.some((item) => item.code === 'mass-only-residues'));
});

test('empty FASTA records stay visible as error rows', () => {
  const result = analyzeAll('>empty\n\n>ok\nACDE\n', '');
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].error.code, 'empty-sequence');
  assert.equal(result.rows[0].numAa, 0);
  assert.equal(result.rows[1].error, null);
});

test('CSV export quotes commas in IDs', () => {
  const result = analyzeAll('>a,b\nACDEFGHIK', '');
  const csv = toCsv(result.rows);
  assert.match(csv, /"a,b",9,/);
});
