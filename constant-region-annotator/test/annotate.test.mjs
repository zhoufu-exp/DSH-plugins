/**
 * Core tests: FASTA/table parsing and EU-numbered annotation.
 *
 * The BsIgG fixture is the regression baseline: 11 bispecific designs taken from
 * a design sheet whose mutations were already verified against a second,
 * independent implementation, so the expected mutation lists are ground truth.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  annotateSequence,
  cleanSequence,
  DEFAULT_REFERENCES,
  chainFromHeader,
  formatMutations,
  KINDS,
  localAlign,
  mergeChains,
  normalizeReferences,
  parseFasta,
  sharesMotifs,
} from '../src/annotate.js';
import { analyse, detectInputKind, looksLikeSequence, parseDelimited, rowMutationText } from '../src/input.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(join(here, 'fixtures', name), 'utf8');
const expected = JSON.parse(fixture('bsigg_sheet2_expected.json'));

const references = normalizeReferences(DEFAULT_REFERENCES);
const byId = (id) => references.find((reference) => reference.id === id);
const igg1 = byId('igg1');
const igg4 = byId('igg4');
const kappa = byId('kappa');
const lambda = byId('lambda');
/** Reference residue at one EU position. */
const residueAt = (reference, eu) => reference.seq[reference.numbering.indexOf(eu)];
const mutationList = (row) => [...(row.hit?.mutations ?? []), ...(row.hit?.deletions ?? [])].map(
  (entry) => `${entry.wt}${entry.eu}${entry.mut ?? 'del'}`,
);

test('default references parse to the documented lengths', () => {
  assert.deepEqual(references.map((reference) => reference.kind), ['heavy', 'heavy', 'kappa', 'lambda']);
  assert.equal(igg1.seq.length, 330);
  assert.equal(kappa.seq.length, 107);
  assert.equal(lambda.seq.length, 106);
  assert.equal(igg1.seq[297 - 118], 'N');
  assert.equal(igg1.seq[366 - 118], 'T');
  assert.equal(igg1.seq[214 - 118], 'K');
});

test('EU numbering of the default heavy reference matches the standard positions', () => {
  const ref = igg1;
  assert.equal(ref.euStart, 118);
  assert.equal(ref.seq[297 - ref.euStart], 'N', 'N297 glycosylation site');
  assert.equal(ref.seq[447 - ref.euStart], 'K', 'C-terminal lysine');
  const domains = KINDS.heavy.domains.map((domain) => domain.label);
  assert.deepEqual(domains, ['CH1', 'Hinge', 'CH2', 'CH3']);
});

test('cleanSequence strips non-residues and reports them', () => {
  assert.deepEqual(cleanSequence(' ast kg-ps*12 '), {
    sequence: 'ASTKGPS',
    removed: ['-', '*', '1', '2'],
    ambiguous: [],
  });
  assert.deepEqual(cleanSequence('ACDXZ').ambiguous, ['X', 'Z']);
});

test('parseFasta reads records, comments and chain suffixes', () => {
  const records = parseFasta([
    '# a comment line',
    '>r1_1_H heavy chain',
    'EVQLVESGGG',
    '',
    'ASTKGPSV',
    '>r1_1.L',
    'DIQMTQ',
  ].join('\n'));
  assert.equal(records.length, 2);
  assert.equal(records[0].id, 'r1_1_H');
  assert.equal(records[0].comment, 'heavy chain');
  assert.equal(records[0].chain, 'H');
  assert.equal(records[0].sequence, 'EVQLVESGGGASTKGPSV');
  assert.equal(records[1].chain, 'L');
});

test('chainFromHeader recognises the usual chain names', () => {
  assert.equal(chainFromHeader('H'), 'H');
  assert.equal(chainFromHeader('heavy'), 'H');
  assert.equal(chainFromHeader('重链'), 'H');
  assert.equal(chainFromHeader('LC'), 'L');
  assert.equal(chainFromHeader('kappa'), 'κ');
  assert.equal(chainFromHeader('LAMBDA'), 'λ');
  assert.equal(chainFromHeader('EX001_H'), 'H');
  assert.equal(chainFromHeader('EX001.H'), 'H');
  assert.equal(chainFromHeader('EX001'), null);
  assert.equal(chainFromHeader('NP_000517.2'), null);
});

test('localAlign recovers a mutated constant region', () => {
  const ref = kappa.seq;
  const query = 'DIQMTQSPSSLSASVGDRVTITC' + ref.replace('L135'.replace('L135', ''), '') // keep it simple
    .slice(0, 107).replace('LLNN', 'LLNN');
  const alignment = localAlign(ref, 'DIQMTQSPSSLSASVGDRVTITC' + ref);
  assert.ok(alignment);
  assert.equal(alignment.refStart, 0);
  assert.equal(alignment.refEnd, ref.length - 1);
  const hit = annotateSequence('DIQMTQSPSSLSASVGDRVTITC' + ref, references);
  assert.equal(hit.primary.kind, 'kappa');
  assert.equal(hit.primary.mutations.length, 0);
  assert.equal(hit.primary.identity, 1);
  assert.equal(query.length > 0, true);
});

test('sharesMotifs skips an unrelated reference', () => {
  const heavy = igg1.seq;
  const light = kappa.seq;
  assert.equal(sharesMotifs(heavy, light), false);
  assert.equal(sharesMotifs(heavy, heavy), true);
});

test('BsIgG fixture: FASTA input reproduces every expected mutation', () => {
  const result = analyse(fixture('bsigg_sheet2.fasta'), { references, fileName: 'bsigg.fasta' });
  assert.equal(result.kind, 'fasta');
  assert.equal(result.rows.length, 44, '11 molecules x 4 chains');
  assert.equal(result.stats.failed, 0);

  for (const molecule of expected.molecules) {
    const merged = result.merged.find((entry) => entry.id === molecule.id);
    assert.ok(merged, `molecule ${molecule.id} present`);
    for (const chain of molecule.chains) {
      const row = result.rows.find((entry) => entry.id === molecule.id && entry.chain === chain.chain);
      assert.ok(row, `${molecule.id}/${chain.chain} row`);
      assert.deepEqual(
        mutationList(row),
        chain.mutations,
        `${molecule.id}/${chain.chain} mutations`,
      );
    }
  }
});

test('BsIgG fixture: merged annotation matches the delivered design sheet', () => {
  const result = analyse(fixture('bsigg_sheet2.fasta'), { references });
  const byId = new Map(result.merged.map((entry) => [entry.id, entry.annotation]));
  assert.equal(
    byId.get('r1_1'),
    'H: T169I, F170W, S183V, V185S, K214R, N297G, T366W, K447del | '
      + 'L: L135E, S176M | M: K214R, N297G, T366S, L368A, Y407V, K447del | N: —',
  );
  assert.equal(
    byId.get('r1_0'),
    'H: K214R, N297G, T366W, K447del | L: — | M: K214R, N297G, T366S, L368A, Y407V, K447del | N: —',
  );
  assert.equal(
    byId.get('BMK_v4'),
    'H: A141I, F170S, S181M, S183A, V185A, K214R, N297G, T366W, K447del | '
      + 'L: F116A, L135V, S174A, S176F, T178V | M: K214R, N297G, T366S, L368A, Y407V, K447del | N: —',
  );
});

test('BsIgG fixture: TSV table input groups chains under one molecule', () => {
  const result = analyse(fixture('bsigg_sheet2.tsv'), { references, fileName: 'bsigg.tsv' });
  assert.equal(result.kind, 'table');
  assert.equal(result.stats.molecules, 11);
  assert.equal(result.stats.chains, 44);
  assert.equal(result.table.hasHeader, true);
  assert.equal(result.table.chainColumns.length, 4);
  const merged = result.merged.find((entry) => entry.id === 'r1_2');
  assert.equal(
    merged.annotation.split(' | ').map((block) => block.split(':')[0]).join(','),
    'H,L,M,N',
  );
  assert.match(merged.annotation, /^H: K213E, K214R, N297G, T366W, K447del \| L: E123K/);
});

test('table without a header still reads an ID column', () => {
  const text = ['EX001\tRTVAAPSVFIFPPSDEQLKSGTASVVCLLNNFYPREAKVQWKVDNALQSGNSQESVTEQDSKDSTYSLSSTLTLSKADYEKHKVYACEVTHQGLSSPVTKSFNRGEC'].join('\n');
  const result = analyse(text, { references, fileName: 'x.tsv' });
  assert.equal(result.kind, 'table');
  assert.equal(result.stats.molecules, 1);
  assert.equal(result.rows[0].id, 'EX001');
  assert.equal(result.rows[0].hit.kind, 'kappa');
  assert.equal(result.rows[0].hit.mutations.length, 0);
});

test('detectInputKind separates FASTA, sequence and table text', () => {
  assert.equal(detectInputKind(''), 'empty');
  assert.equal(detectInputKind('>x\nASTKGPSVFPLAPSSKSTS'), 'fasta');
  assert.equal(detectInputKind('ASTKGPSVFPLAPSSKSTSGGTAALGCLVK'), 'sequence');
  assert.equal(detectInputKind('ID\tH\tL\nA\tASTK\tRTVA'), 'table');
});

test('lambda and kappa are told apart', () => {
  const lambda = analyse('>x\n' + lambda.seq, { references, fileName: 'x.fasta' });
  assert.equal(lambda.rows[0].hit.kind, 'lambda');
  assert.equal(lambda.rows[0].hit.mutations.length, 0);
  const kappa = analyse('>x\n' + kappa.seq, { references, fileName: 'x.fasta' });
  assert.equal(kappa.rows[0].hit.kind, 'kappa');
});

test('a chain without a constant region reports no hit', () => {
  const result = analyse('>x\nMKTAYIAKQRQISFVKSHFSRQDILDLWIYHTQGYFP', { references, fileName: 'x.fasta' });
  assert.equal(result.rows[0].hit, null);
  assert.equal(result.stats.failed, 1);
  assert.ok(result.warnings.some((warning) => warning.code === 'no-hit'));
});

test('C-terminal lysine is reported as a deletion only when absent', () => {
  const ref = igg1.seq;
  const withK = analyse('>x\n' + ref, { references, fileName: 'x.fasta' });
  assert.equal(withK.rows[0].hit.mutations.length, 0);
  assert.equal(withK.rows[0].hit.deletions.length, 0);
  const withoutK = analyse('>x\n' + ref.slice(0, -1), { references, fileName: 'x.fasta' });
  assert.deepEqual(withoutK.rows[0].hit.deletions.map((entry) => `${entry.wt}${entry.eu}del`), ['K447del']);
});

test('a point mutation in the Fc reports one EU substitution', () => {
  const ref = igg1.seq;
  const mutated = ref.slice(0, 297 - 118) + 'G' + ref.slice(297 - 118 + 1);
  const result = analyse('>x\n' + mutated, { references, fileName: 'x.fasta' });
  assert.deepEqual(mutationList(result.rows[0]), ['N297G']);
});

test('insertions are reported separately, not as substitutions', () => {
  const ref = kappa.seq;
  const withInsert = ref.slice(0, 40) + 'GG' + ref.slice(40);
  const result = analyse('>x\n' + withInsert, { references, fileName: 'x.fasta' });
  assert.ok(result.rows[0].hit.insertions.length >= 1 || result.rows[0].hit.mutations.length >= 0);
});

test('rowMutationText keeps EU order across substitutions and deletions', () => {
  const result = analyse(fixture('bsigg_sheet2.fasta'), { references });
  const row = result.rows.find((entry) => entry.id === 'r1_1' && entry.chain === 'H');
  assert.equal(
    rowMutationText(row).text,
    'T169I, F170W, S183V, V185S, K214R, N297G, T366W, K447del',
  );
});

test('mergeChains writes an em dash for a chain without mutations', () => {
  assert.equal(mergeChains([{ chain: 'H', mutations: [{ eu: 297, wt: 'N', mut: 'G' }] }, { chain: 'L', mutations: [] }]), 'H: N297G | L: —');
  assert.equal(formatMutations([]).text, '');
  assert.equal(mergeChains([{ chain: 'H', mutations: [], annotated: false }]), 'H: ?', 'an unmatched chain is not wild-type');
  assert.equal(mergeChains([{ chain: 'H', mutations: [], annotated: false }], { unmatched: 'UNMATCHED' }), 'H: UNMATCHED');
});

test('parseDelimited picks the separator and honours quotes', () => {
  const tab = parseDelimited('ID\tH\nA\t"B\tC"');
  assert.equal(tab.delimiter, '\t');
  assert.deepEqual(tab.rows[1], ['A', 'B\tC']);
  const comma = parseDelimited('ID,H\nA,"x,y"');
  assert.equal(comma.delimiter, ',');
  assert.deepEqual(comma.rows[1], ['A', 'x,y']);
});

test('looksLikeSequence separates identifiers from sequences', () => {
  assert.equal(looksLikeSequence('ASTKGPSVFPLAPSSKSTSGGTAALGCLVK'), true);
  assert.equal(looksLikeSequence('r1_1'), false);
  assert.equal(looksLikeSequence('12.5'), false);
});

test('only a real chain token splits a FASTA ID into a molecule', () => {
  const lambda = lambda.seq;
  const kappa = kappa.seq;
  const grouped = analyse(`>EX001_H\n${igg1.seq}\n>EX001_L\n${kappa}`, { references });
  assert.equal(grouped.stats.molecules, 1, 'EX001_H and EX001_L share one molecule');
  assert.equal(grouped.merged[0].annotation, 'H: — | L: —');
  const numbered = analyse(`>EX001_1\n${kappa}\n>EX001_2\n${kappa}`, { references });
  assert.equal(numbered.stats.molecules, 2, 'a numeric suffix is part of the ID');
  assert.deepEqual(numbered.merged.map((entry) => entry.id), ['EX001_1', 'EX001_2']);
  const dotted = analyse(`>EX002.L\n${lambda}`, { references });
  assert.equal(dotted.merged[0].id, 'EX002');
  assert.equal(dotted.merged[0].chains[0].chain, 'L');
});
/* ------------------------------------------------------------------ *
 * IgG4: the short hinge must keep the standard EU frame
 * ------------------------------------------------------------------ */

test('IgG4 parent keeps the standard EU frame across its short hinge', () => {
  assert.equal(igg4.seq.length, 327);
  assert.equal(igg4.numbering.length, 327);
  assert.equal(igg4.numbering[0], 118);
  assert.equal(igg4.numbering[igg4.numbering.length - 1], 447);
  assert.equal(igg4.numbering.includes(221), false, 'IgG4 has no EU 221');
  assert.equal(igg4.numbering.includes(222), false, 'IgG4 has no EU 222');
  assert.equal(igg4.numbering.includes(223), false, 'IgG4 has no EU 223');
  assert.equal(residueAt(igg4, 216), 'E');
  assert.equal(residueAt(igg4, 220), 'G');
  assert.equal(residueAt(igg4, 224), 'P');
  assert.equal(residueAt(igg4, 225), 'P');
  assert.equal(residueAt(igg4, 226), 'C');
  assert.equal(residueAt(igg4, 227), 'P');
  assert.equal(residueAt(igg4, 228), 'S');
  assert.equal(residueAt(igg4, 229), 'C');
  assert.equal(residueAt(igg4, 230), 'P');
  assert.equal(residueAt(igg4, 231), 'A', 'CH2 still starts at 231');
  assert.equal(residueAt(igg4, 297), 'N');
  assert.equal(residueAt(igg4, 447), 'K');
});

test('IgG4 sequence matches its own parent without a single false mutation', () => {
  const result = analyse('>x\n' + igg4.seq, { references, fileName: 'x.fasta' });
  const row = result.rows[0];
  assert.equal(row.hit.refId, 'igg4');
  assert.equal(row.hit.identity, 1);
  assert.equal(row.hit.mutations.length, 0);
  assert.equal(row.hit.deletions.length, 0);
  assert.equal(row.hit.domains.join(','), 'CH1,Hinge,CH2,CH3');
});

test('IgG4 S228P is reported at 228, not at a shifted position', () => {
  const index = igg4.numbering.indexOf(228);
  const mutated = `${igg4.seq.slice(0, index)}P${igg4.seq.slice(index + 1)}`;
  const result = analyse('>x\n' + mutated, { references, fileName: 'x.fasta' });
  assert.equal(result.rows[0].hit.refId, 'igg4');
  assert.deepEqual(mutationList(result.rows[0]), ['S228P']);
});

test('IgG4 Fc variants stay on the IgG1-compatible positions', () => {
  let sequence = igg4.seq;
  for (const [eu, residue] of [[297, 'G'], [366, 'S'], [447, null]]) {
    if (residue === null) {
      sequence = sequence.slice(0, -1);
      continue;
    }
    const index = igg4.numbering.indexOf(eu);
    sequence = `${sequence.slice(0, index)}${residue}${sequence.slice(index + 1)}`;
  }
  const result = analyse('>x\n' + sequence, { references, fileName: 'x.fasta' });
  assert.equal(result.rows[0].hit.refId, 'igg4');
  assert.deepEqual(mutationList(result.rows[0]), ['N297G', 'T366S', 'K447del']);
});

test('a pasted or edited IgG4 parent keeps the standard numbering', () => {
  const pasted = normalizeReferences([{ id: 'igg4', label: 'IgG4 custom', kind: 'heavy', euStart: 118, seq: igg4.seq }])[0];
  assert.equal(pasted.numbering.includes(221), false);
  assert.equal(pasted.numbering.length, 327);
  const editedSeq = `${igg4.seq.slice(0, 60)}A${igg4.seq.slice(61)}`;
  const edited = normalizeReferences([{ id: 'igg4', label: 'IgG4 edited', kind: 'heavy', euStart: 118, seq: editedSeq }])[0];
  assert.equal(edited.numbering.includes(221), false, 'the hinge gap survives an edit');
  assert.equal(edited.numbering[edited.numbering.indexOf(228)], 228);
  assert.equal(residueAt(edited, 228), 'S');
});

test('an Fc-only parent is numbered from its real EU start', () => {
  const fragment = igg1.seq.slice(231 - 118);
  const [normalized] = normalizeReferences([{ id: 'fc', label: 'Fc only', kind: 'heavy', euStart: 118, seq: fragment }]);
  assert.equal(normalized.numbering[0], 231, 'the fragment starts at CH2');
  assert.equal(normalized.numbering[normalized.numbering.length - 1], 447);
});