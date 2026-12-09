/**
 * Patent sequence plugin — environment-free shared code.
 *
 * Patent-number parsing, result merging and the source catalog live here so
 * the Host tools, the HTTP routes and the browser panel all agree on the same
 * identifiers. Nothing in this file touches Node, fetch or the DOM, so
 * `scripts/build.mjs` can inline it into the browser bundle as well.
 */

/** Office codes the plugin understands. */
export const OFFICES = ['US', 'WO', 'EP', 'JP', 'KR'];

/** Human labels for each office. */
export const OFFICE_LABELS = {
  US: { en: 'USPTO', zh: 'USPTO' },
  WO: { en: 'WIPO / PCT', zh: 'WIPO / PCT' },
  EP: { en: 'EPO', zh: 'EPO' },
  JP: { en: 'JPO', zh: 'JPO' },
  KR: { en: 'KIPO', zh: 'KIPO' },
};

/**
 * Sequence databases the plugin can query and retrieve.
 *
 * `source: 'ebi'` databases are resolved through EBI Search and retrieved with
 * dbfetch. `source: 'ncbi'` databases are resolved through E-utilities against
 * the GenBank patent division, which is the only public source for PCT (WO)
 * records. `source: 'family'` is a lookup, not a sequence database.
 */
export const DATABASES = [
  {
    id: 'auto',
    source: 'auto',
    office: null,
    molecule: 'both',
    name: { en: 'Auto — resolve by patent number', zh: '自动 — 按专利号解析' },
    note: {
      en: 'Searches EBI patentdata and NCBI GenBank patent division, then merges the hits.',
      zh: '同时检索 EBI patentdata 与 NCBI GenBank 专利分部，再合并结果。',
    },
  },
  {
    id: 'uspto_prt',
    source: 'ebi',
    domain: 'uspto',
    db: 'uspto_prt',
    office: 'US',
    molecule: 'protein',
    name: { en: 'USPTO proteins', zh: 'USPTO 蛋白序列' },
    note: { en: 'Protein sequences in USPTO patents (EBI patentdata).', zh: 'USPTO 专利中的蛋白序列（EBI patentdata）。' },
  },
  {
    id: 'epo_prt',
    source: 'ebi',
    domain: 'epo',
    db: 'epo_prt',
    office: 'EP',
    molecule: 'protein',
    name: { en: 'EPO proteins', zh: 'EPO 蛋白序列' },
    note: { en: 'Protein sequences in EPO patents (EBI patentdata).', zh: 'EPO 专利中的蛋白序列（EBI patentdata）。' },
  },
  {
    id: 'jpo_prt',
    source: 'ebi',
    domain: 'jpo',
    db: 'jpo_prt',
    office: 'JP',
    molecule: 'protein',
    name: { en: 'JPO proteins', zh: 'JPO 蛋白序列' },
    note: { en: 'Protein sequences in JPO patents (EBI patentdata).', zh: 'JPO 专利中的蛋白序列（EBI patentdata）。' },
  },
  {
    id: 'kipo_prt',
    source: 'ebi',
    domain: 'kipo',
    db: 'kipo_prt',
    office: 'KR',
    molecule: 'protein',
    name: { en: 'KIPO proteins', zh: 'KIPO 蛋白序列' },
    note: { en: 'Protein sequences in KIPO patents (EBI patentdata).', zh: 'KIPO 专利中的蛋白序列（EBI patentdata）。' },
  },
  {
    id: 'wipo',
    source: 'ncbi',
    db: 'protein+nuccore',
    office: 'WO',
    molecule: 'both',
    name: { en: 'WIPO / PCT (GenBank PAT)', zh: 'WIPO / PCT（GenBank 专利分部）' },
    note: {
      en: 'PCT sequences in the NCBI GenBank patent division, protein and nucleotide.',
      zh: 'NCBI GenBank 专利分部中的 PCT 序列，含蛋白与核酸。',
    },
  },
  {
    id: 'nrnl1',
    source: 'ebi',
    domain: 'nrnl1',
    db: 'nrnl1',
    office: null,
    molecule: 'dna',
    name: { en: 'Patent DNA — non-redundant level 1', zh: '专利 DNA — 非冗余 1 级' },
    note: {
      en: 'Nucleotide sequences from patents clustered by 100% identity; covers US, EP, JP, KR and WO filings.',
      zh: '专利核酸序列，按 100% 一致性聚类；覆盖 US、EP、JP、KR 与 WO。',
    },
  },
  {
    id: 'nrnl2',
    source: 'ebi',
    domain: 'nrnl2',
    db: 'nrnl2',
    office: null,
    molecule: 'dna',
    name: { en: 'Patent DNA — non-redundant level 2', zh: '专利 DNA — 非冗余 2 级' },
    note: {
      en: 'Patent nucleotide clusters grouped by patent family and then by identity.',
      zh: '专利核酸聚类：先按专利族、再按一致性归并。',
    },
  },
  {
    id: 'nrpl1',
    source: 'ebi',
    domain: 'nrpl1',
    db: 'nrpl1',
    office: null,
    molecule: 'protein',
    name: { en: 'Patent proteins — non-redundant level 1', zh: '专利蛋白 — 非冗余 1 级' },
    note: {
      en: 'Protein sequences from EPO, JPO, KIPO and USPTO patents clustered by 100% identity.',
      zh: '来自 EPO、JPO、KIPO、USPTO 专利的蛋白序列，按 100% 一致性聚类。',
    },
  },
  {
    id: 'nrpl2',
    source: 'ebi',
    domain: 'nrpl2',
    db: 'nrpl2',
    office: null,
    molecule: 'protein',
    name: { en: 'Patent proteins — non-redundant level 2', zh: '专利蛋白 — 非冗余 2 级' },
    note: {
      en: 'Patent protein clusters grouped by patent family and then by identity.',
      zh: '专利蛋白聚类：先按专利族、再按一致性归并。',
    },
  },
  {
    id: 'patent_family',
    source: 'family',
    office: null,
    molecule: null,
    name: { en: 'Patent family equivalents', zh: '专利族等同项' },
    note: {
      en: 'WIPO simple patent family and classifications for a patent number (EBI patentdata).',
      zh: '按专利号查 WIPO 简单专利族与分类号（EBI patentdata）。',
    },
  },
];

/** Output formats. EBI offers all of them; NCBI falls back to FASTA or GenBank. */
export const FORMATS = [
  { id: 'fasta', name: { en: 'FASTA', zh: 'FASTA' }, ext: 'fasta', mime: 'text/plain' },
  { id: 'embl', name: { en: 'EMBL flat file', zh: 'EMBL 平文件' }, ext: 'embl', mime: 'text/plain' },
  { id: 'genbank', name: { en: 'GenBank flat file', zh: 'GenBank 平文件' }, ext: 'gb', mime: 'text/plain' },
  { id: 'annot', name: { en: 'Annotated text', zh: '注释文本' }, ext: 'txt', mime: 'text/plain' },
  { id: 'entrysize', name: { en: 'Entry size', zh: '条目大小' }, ext: 'txt', mime: 'text/plain' },
  { id: 'seqxml', name: { en: 'SeqXML', zh: 'SeqXML' }, ext: 'xml', mime: 'application/xml' },
];

/** Find a catalog entry by id. */
export function databaseById(id) {
  return DATABASES.find((entry) => entry.id === id) ?? null;
}

/** Find a format entry by id, defaulting to FASTA. */
export function formatById(id) {
  return FORMATS.find((entry) => entry.id === id) ?? FORMATS[0];
}

/**
 * Strip separators from a patent identifier while keeping its letters.
 * `US 10,517,942-B2` → `US10517942B2`.
 */
export function compactPatent(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Parse a patent identifier into office, publication number and a display form.
 *
 * Accepts `US10517942`, `US 10,517,942-B2`, `WO2010138675A1`,
 * `EP 0054331 A1`, `JP2006-516089`, `KR10-2004-7013665` and bare numbers.
 * A bare number is returned with `office: null`; the caller may still pass it
 * to the patent-family lookup.
 *
 * @param {string} raw user input.
 * @returns {{office: string|null, digits: string, normalized: string, display: string}|null}
 */
export function parsePatent(raw) {
  const compact = compactPatent(raw);
  if (!compact) return null;
  const match = /^(US|WO|EP|JP|KR)(\d{4,}?)([A-Z]\d{0,2})?$/.exec(compact);
  if (!match) {
    const bare = /^(\d{4,})$/.exec(compact);
    if (!bare) return null;
    return { office: null, digits: bare[1], normalized: bare[1], display: bare[1] };
  }
  const office = match[1];
  const digits = match[2];
  return { office, digits, normalized: `${office}${digits}`, display: `${office} ${digits}` };
}

/**
 * Numeric variants worth matching for one parsed patent.
 *
 * KIPO numbers are often written `KR10-2004-7013665` while records store
 * `KR20047013665`; both forms are tried. A bare number keeps its digits only.
 */
export function patentCandidates(parsed) {
  if (!parsed) return [];
  if (!parsed.office) return [parsed.digits];
  const values = [parsed.normalized];
  if (parsed.office === 'KR' && parsed.digits.startsWith('10') && parsed.digits.length > 12) {
    values.push(`KR${parsed.digits.slice(2)}`);
  }
  return [...new Set(values)];
}

/** True when a record's patent number belongs to the parsed patent. */
export function patentMatches(recordNumbers, parsed) {
  if (!parsed) return true;
  const candidates = patentCandidates(parsed).map((value) => value.toUpperCase());
  for (const raw of recordNumbers ?? []) {
    const compact = compactPatent(raw);
    if (!compact) continue;
    for (const candidate of candidates) {
      if (compact === candidate || compact.startsWith(candidate)) return true;
    }
  }
  return false;
}

/** The phrase NCBI indexes for one patent, e.g. `US 10517942`. */
export function ncbiPhrase(parsed) {
  if (!parsed || !parsed.office) return '';
  return `${parsed.office} ${parsed.digits}`;
}

/**
 * Merge EBI and NCBI hits, keeping one row per accession.
 * EBI rows win because they carry dbfetch metadata and all output formats.
 */
export function mergeHits(rows) {
  const seen = new Map();
  for (const row of rows) {
    if (!row || !row.accession) continue;
    const key = String(row.accession).toUpperCase();
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, { ...row });
      continue;
    }
    if (existing.source !== 'ebi' && row.source === 'ebi') {
      seen.set(key, { ...row, alsoIn: [...(existing.alsoIn ?? []), existing.source] });
      continue;
    }
    const patentSet = new Set([...(existing.patents ?? []), ...(row.patents ?? [])]);
    existing.patents = [...patentSet];
    if (!existing.description && row.description) existing.description = row.description;
    if (!existing.length && row.length) existing.length = row.length;
  }
  return [...seen.values()];
}

/** Patent key without a kind code, so US10517942-B2 and US10517942 group together. */
export function patentSortKey(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/([A-Z]\d{0,2})$/, '');
}

/** Sort hits by molecule type, then patent, then source (EBI first), then accession. */
export function sortHits(rows) {
  const moleculeRank = (row) => (row.molecule === 'protein' ? 0 : 1);
  const sourceRank = (row) => (row.source === 'ebi' ? 0 : 1);
  return [...rows].sort((a, b) => (
    moleculeRank(a) - moleculeRank(b)
    || patentSortKey(a.patents?.[0]).localeCompare(patentSortKey(b.patents?.[0]))
    || sourceRank(a) - sourceRank(b)
    || String(a.accession).localeCompare(String(b.accession))
  ));
}

/** A URL-safe description of one selection, used for file names. */
export function selectionName(patents, fallback = 'patent-sequences') {
  const values = [...new Set((patents ?? []).filter(Boolean))].map((value) => String(value).replace(/[^A-Za-z0-9_-]+/g, ''));
  if (values.length === 0) return fallback;
  if (values.length <= 2) return values.join('_');
  return `${values[0]}_and_${values.length - 1}_more`;
}

/**
 * Parse a SEQ ID filter such as `7-10,18,22`.
 *
 * Accepts commas (also full-width and Chinese enumeration marks), semicolons
 * and whitespace as separators, and `a-b` ranges in either order.
 *
 * @param {string} text user input.
 * @returns {{ids: number[], max: number, size: number, error: string|null}}
 */
export function parseSeqIdSpec(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { ids: [], max: 0, size: 0, error: null };
  const tokens = raw.split(/[,\uFF0C;；、\s]+/).filter(Boolean);
  const seen = new Set();
  for (const token of tokens) {
    const match = /^(\d+)(?:\s*[-~–—]\s*(\d+))?$/.exec(token);
    if (!match) return { ids: [], max: 0, size: 0, error: token };
    let from = Number(match[1]);
    let to = match[2] === undefined ? from : Number(match[2]);
    if (from > to) [from, to] = [to, from];
    if (to - from > 5000) return { ids: [], max: 0, size: 0, error: token };
    for (let value = from; value <= to; value += 1) seen.add(value);
  }
  const ids = [...seen].sort((a, b) => a - b);
  return { ids, max: ids[ids.length - 1], size: ids.length, error: null };
}

/** SEQ ID carried by an EBI patent-sequence description, when present. */
export function seqIdFromDescription(description) {
  const value = String(description ?? '');
  const named = /Sequence\s+(\d+)\s+from\s+patent/i.exec(value);
  if (named) return Number(named[1]);
  const seqIdNo = /SEQ\s*ID\s*NO[.:\s]*(\d+)/i.exec(value);
  if (seqIdNo) return Number(seqIdNo[1]);
  // JPO and KIPO entries start with `<patent>/<number>:`.
  const office = /\/\s*(\d+)\s*:/.exec(value);
  if (office) return Number(office[1]);
  return null;
}

/** SEQ ID carried by an NCBI patent `extra` block or title. */
export function seqIdFromNcbi(extra, title) {
  const parts = String(extra ?? '').split('|');
  const index = parts.indexOf('pat');
  if (index >= 0) {
    const tail = parts[index + 3];
    if (tail && /^\d+$/.test(tail)) return Number(tail);
  }
  const named = /Sequence\s+(\d+)\s+from\s+patent/i.exec(String(title ?? ''));
  return named ? Number(named[1]) : null;
}
