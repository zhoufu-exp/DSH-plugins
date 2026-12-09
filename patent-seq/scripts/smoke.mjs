/**
 * Live smoke test against EBI patentdata and NCBI.
 *
 * Run with `node scripts/smoke.mjs`. It hits the real services, so it needs
 * network access and a few seconds. Failures are reported, not thrown.
 */
import { family, fetchRows, search } from '../src/sources.js';

const checks = [];
const check = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

try {
  const us = await search({ patent: 'US10517942', limit: 100 });
  const protein = us.rows.filter((row) => row.molecule !== 'dna');
  const dna = us.rows.filter((row) => row.molecule === 'dna');
  check('US10517942 resolves', us.rows.length > 30, `${protein.length} protein, ${dna.length} DNA`);

  const wo = await search({ patent: 'WO2010138675', database: 'wipo', limit: 100 });
  check('WO2010138675 resolves through NCBI', wo.rows.length > 30, `${wo.rows.length} rows`);
  check('WO rows carry a WO patent', wo.rows.every((row) => row.patents.some((value) => value.startsWith('WO'))));

  const ep = await search({ patent: 'EP0054331', limit: 50 });
  check('EP0054331 resolves', ep.rows.length > 0, `${ep.rows.length} rows`);

  const kr = await search({ patent: 'KR20047013665', limit: 20 });
  check('KR20047013665 resolves through KIPO', kr.rows.length > 0, `${kr.rows.length} rows`);

  const text = await search({ query: 'glucagon', database: 'uspto_prt', limit: 3 });
  check('free-text search works', text.rows.length > 0, `${text.rows.length} rows`);

  const seq = await search({ patent: 'US10517942', limit: 40, seqIds: '7-10,18,22' });
  const wanted = [7, 8, 9, 10, 18, 22];
  check('SEQ ID filter keeps only requested records', seq.rows.length === 6 && seq.rows.every((row) => wanted.includes(row.seqId)), seq.rows.map((row) => row.seqId).join(','));

  const fam = await family('US10517942');
  check('patent family lookup works', fam.text.includes('FAMN'), fam.text.split('\n')[0]);

  const payload = await fetchRows(us.rows.slice(0, 3), 'fasta');
  check('FASTA download works', payload.count === 3, `${payload.count} records, ${(payload.text.length / 1024).toFixed(1)} KB`);

  const embl = await fetchRows(us.rows.slice(0, 1), 'genbank');
  check('GenBank request falls back to EMBL', embl.text.startsWith('ID '), embl.warnings[0] ?? '');
} catch (error) {
  check('smoke run', false, String(error?.stack ?? error));
}

const failed = checks.filter((entry) => !entry.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
