/**
 * Patent sequence plugin — network sources.
 *
 * Two public backends are used:
 *   - EBI patentdata: EBI Search resolves patent numbers to sequence
 *     accessions, and dbfetch retrieves the records. Covers USPTO, EPO, JPO
 *     and KIPO proteins plus the non-redundant patent DNA/protein sets.
 *   - NCBI GenBank patent division: E-utilities search the patent-number
 *     phrase (`"WO 2010138675"`) and return protein and nucleotide records.
 *     This is the public path for PCT (WO) sequences.
 *
 * Everything here is plain `fetch`, so the HTTP routes, the agent tools and
 * the tests can share it. Results are bounded and carry their source so the
 * caller can retrieve them later.
 */
import {
  databaseById,
  mergeHits,
  ncbiPhrase,
  parsePatent,
  parseSeqIdSpec,
  patentCandidates,
  patentMatches,
  seqIdFromDescription,
  seqIdFromNcbi,
  sortHits,
} from './shared.js';

const USER_AGENT = 'dsh-patent-seq/1.0 (+https://www.ebi.ac.uk/Tools/dbfetch/)';
const DEFAULT_TIMEOUT = 30000;
const EBI_SEARCH = 'https://www.ebi.ac.uk/ebisearch/ws/rest';
const EBI_DBFETCH = 'https://www.ebi.ac.uk/Tools/dbfetch/dbfetch';
const NCBI_EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';

/** Fetch text with a timeout and a readable HTTP failure. */
async function getText(url, { timeout = DEFAULT_TIMEOUT, accept = 'text/plain, application/json' } = {}) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept },
    signal: AbortSignal.timeout(timeout),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  }
  return text;
}

/** One EBI Search page. */
export async function ebiSearch(domain, query, { size = 50, start = 0, fields = 'PATENT_NUMBER,description,length' } = {}) {
  const url = new URL(`${EBI_SEARCH}/${encodeURIComponent(domain)}`);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('fields', fields);
  url.searchParams.set('size', String(Math.max(1, Math.min(size, 1000))));
  url.searchParams.set('start', String(Math.max(0, start)));
  let data;
  try {
    data = JSON.parse(await getText(url, { accept: 'application/json' }));
  } catch (error) {
    throw new Error(`EBI Search (${domain}) failed: ${error?.message ?? error}`);
  }
  if (!data || !Array.isArray(data.entries)) {
    const message = data?.diagnostics?.message || 'unexpected response';
    throw new Error(`EBI Search (${domain}): ${message}`);
  }
  return {
    hitCount: Number(data.hitCount) || 0,
    entries: data.entries.map((entry) => ({
      id: String(entry.id ?? entry.acc ?? ''),
      acc: String(entry.acc ?? entry.id ?? ''),
      fields: entry.fields ?? {},
    })),
  };
}

/** Paginate an EBI Search query, stopping at `limit` entries. */
async function ebiSearchAll(domain, query, limit, fields) {
  const first = await ebiSearch(domain, query, { size: Math.min(limit, 1000), fields });
  const entries = [...first.entries];
  while (entries.length < Math.min(limit, first.hitCount) && entries.length < 5000) {
    const page = await ebiSearch(domain, query, {
      size: Math.min(1000, Math.min(limit, first.hitCount) - entries.length),
      start: entries.length,
      fields,
    });
    if (page.entries.length === 0) break;
    entries.push(...page.entries);
  }
  return { hitCount: first.hitCount, entries };
}

/** Retrieve records from dbfetch. */
export async function dbfetch(db, ids, format = 'fasta', style = 'raw') {
  const list = [...new Set((ids ?? []).map((id) => String(id ?? '').trim()).filter(Boolean))];
  if (list.length === 0) return '';
  const url = new URL(EBI_DBFETCH);
  url.searchParams.set('db', db);
  url.searchParams.set('id', list.join(','));
  url.searchParams.set('format', format);
  url.searchParams.set('style', style);
  const text = await getText(url);
  const error = /^ERROR\s+\d+[^\n]*/m.exec(text);
  if (error && !looksLikeRecords(text)) throw new Error(error[0].trim());
  return text;
}

/** True when a payload actually carries sequence records. */
function looksLikeRecords(text) {
  return /^>/m.test(text) || /^ID\s{2,}/m.test(text) || /^LOCUS\s/m.test(text) || /^<\?xml/m.test(text);
}

/** Count records in a payload for the requested format. */
export function countRecords(text, format) {
  const value = String(text ?? '');
  if (format === 'fasta') return (value.match(/^>/gm) ?? []).length;
  if (format === 'embl') return (value.match(/^ID\s{2,}/gm) ?? []).length;
  if (format === 'genbank') return (value.match(/^LOCUS\s/gm) ?? []).length;
  if (format === 'seqxml') return (value.match(/<entry\b/g) ?? []).length;
  if (format === 'entrysize') return (value.match(/^\S+\t\d+/gm) ?? []).length;
  return (value.match(/^>/gm) ?? []).length || (value.trim() ? 1 : 0);
}

/** Retrieve one EBI record set, isolating a bad accession. */
async function dbfetchIsolated(db, ids, format) {
  const requested = [...new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean))];
  if (requested.length === 0) return { text: '', missing: [] };
  const pieces = [];
  const missing = [];
  // dbfetch stops at the first unknown identifier, and a very long GET URL is
  // rejected, so request in bounded chunks and retry a short chunk one by one.
  for (let index = 0; index < requested.length; index += 80) {
    const chunk = requested.slice(index, index + 80);
    let text = '';
    try {
      text = await dbfetch(db, chunk, format);
      if (countRecords(text, format) < chunk.length) text = '';
    } catch {
      text = '';
    }
    if (text) {
      pieces.push(text.trimEnd());
      continue;
    }
    for (const id of chunk) {
      try {
        const one = await dbfetch(db, [id], format);
        if (one && looksLikeRecords(one)) pieces.push(one.trimEnd());
        else missing.push(id);
      } catch {
        missing.push(id);
      }
    }
  }
  return { text: pieces.join('\n') + (pieces.length > 0 ? '\n' : ''), missing };
}

/** One NCBI E-utilities call. */
async function eutils(path, params, { timeout = DEFAULT_TIMEOUT } = {}) {
  const url = new URL(`${NCBI_EUTILS}/${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  url.searchParams.set('tool', 'dsh-patent-seq');
  return getText(url, { timeout, accept: 'application/json, text/plain' });
}

/** Search one NCBI database, returning UIDs. */
export async function ncbiSearch(db, term, retmax = 100) {
  const raw = await eutils('esearch.fcgi', {
    db,
    term,
    retmode: 'json',
    retmax: Math.max(1, Math.min(Number(retmax) || 100, 5000)),
    sort: 'relevance',
  });
  const data = JSON.parse(raw);
  const result = data?.esearchresult;
  if (!result) throw new Error('NCBI ESearch returned an unexpected response');
  return {
    count: Number(result.count) || 0,
    ids: (result.idlist ?? []).map(String),
  };
}

/** Summaries for NCBI UIDs, as hit rows. */
export async function ncbiSummaries(db, ids) {
  const list = (ids ?? []).map(String).filter(Boolean);
  if (list.length === 0) return [];
  const rows = [];
  // ESummary is a GET; large id lists overflow the URL, so ask in bounded
  // chunks and keep every returned row.
  for (let index = 0; index < list.length; index += 150) {
    const chunk = list.slice(index, index + 150);
    const raw = await eutils('esummary.fcgi', { db, id: chunk.join(','), retmode: 'json' });
    const data = JSON.parse(raw);
    const result = data?.result;
    if (!result) throw new Error('NCBI ESummary returned an unexpected response');
    for (const uid of result.uids ?? []) {
      const item = result[uid];
      if (!item) continue;
      rows.push({
        accession: String(item.accessionversion ?? item.caption ?? uid).replace(/\.\d+$/, ''),
        source: 'ncbi',
        db,
        domain: db,
        patents: parseNcbiExtra(item.extra),
        description: String(item.title ?? ''),
        length: Number(item.slen) || null,
        molecule: db === 'nuccore' ? 'dna' : 'protein',
        seqId: seqIdFromNcbi(item.extra, item.title),
        uid: String(uid),
      });
    }
    if (list.length > 150) await sleep(350);
  }
  return rows;
}

/** Read the patent number from an NCBI `extra` string such as `...|pat|US|10517942|35`. */
export function parseNcbiExtra(extra) {
  const parts = String(extra ?? '').split('|');
  const index = parts.indexOf('pat');
  if (index >= 0 && parts[index + 1] && parts[index + 2]) {
    return [`${parts[index + 1]}${parts[index + 2]}`];
  }
  return [];
}

/** Fetch NCBI records in FASTA or GenBank format. */
export async function ncbiFetch(db, ids, rettype = 'fasta') {
  const list = (ids ?? []).map(String).filter(Boolean);
  if (list.length === 0) return '';
  const chunks = [];
  for (let index = 0; index < list.length; index += 150) {
    chunks.push(list.slice(index, index + 150));
  }
  const pieces = [];
  for (const chunk of chunks) {
    const raw = await eutils('efetch.fcgi', {
      db,
      id: chunk.join(','),
      rettype,
      retmode: 'text',
    }, { timeout: 60000 });
    if (raw.trim()) pieces.push(raw.trimEnd());
    if (chunks.length > 1) await sleep(350);
  }
  return pieces.join('\n') + (pieces.length > 0 ? '\n' : '');
}

/** Small delay used between NCBI requests. */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Explain an empty result for a pre-grant US application publication. */
function emptyResultHints(parsed, rows) {
  if (rows.length > 0 || !parsed) return [];
  if (parsed.office === 'US' && /^20\d{9}$/.test(parsed.digits)) {
    return [
      `${parsed.display} looks like a US pre-grant application publication (US 20xx/xxxxxxx). `
      + 'EBI patentdata indexes granted patent numbers, and the NCBI GenBank patent division may not carry this application yet. '
      + 'Try the granted patent number after issuance, or download the ST.26 sequence listing from USPTO Patent Center.',
    ];
  }
  return [];
}

/** Keep rows whose SEQ ID is in the filter, and report what was hidden. */
function filterBySeqId(rows, seqSpec) {
  if (!seqSpec || seqSpec.size === 0) return { rows, warnings: [] };
  const wanted = new Set(seqSpec.ids);
  const kept = [];
  let unknown = 0;
  for (const row of rows) {
    if (row.seqId == null) unknown += 1;
    else if (wanted.has(row.seqId)) kept.push(row);
  }
  const warnings = [];
  if (unknown > 0) warnings.push(`${unknown} record(s) have no SEQ ID and were excluded by the filter.`);
  return { rows: kept, warnings };
}

/** Convert one EBI Search entry to a hit row. */
function ebiRow(database, entry) {
  const values = entry.fields ?? {};
  const patents = Array.isArray(values.PATENT_NUMBER) ? values.PATENT_NUMBER : [];
  const description = Array.isArray(values.description) ? values.description[0] ?? '' : String(values.description ?? '');
  const length = Number(Array.isArray(values.length) ? values.length[0] : values.length) || null;
  const molecule = database.molecule === 'dna' ? 'dna' : 'protein';
  return {
    accession: entry.acc || entry.id,
    source: 'ebi',
    db: database.db,
    domain: database.domain,
    patents: patents.map(String),
    description: String(description),
    length,
    molecule,
    seqId: seqIdFromDescription(description),
  };
}

/** Search one EBI patent domain, filtered to the requested patent when given. */
async function searchEbiDomain(database, { parsed, query, limit, seqSpec }) {
  // Patent numbers are indexed with their kind code, so each candidate is used
  // as a prefix. KIPO also stores a hyphen-less variant (KR20047013665) for
  // numbers usually written KR10-2004-7013665.
  let term = parsed
    ? patentCandidates(parsed).map((value) => `${value}*`).join(' OR ')
    : String(query ?? '').trim();
  // The sequence number is part of the indexed description, so a bounded SEQ ID
  // filter can be pushed into EBI Search (`... AND (7 OR 8 OR 9)`).
  const pushSeq = parsed && seqSpec && seqSpec.size > 0 && seqSpec.size <= 200;
  if (pushSeq) term = `(${term}) AND (${seqSpec.ids.join(' OR ')})`;
  if (!term) return { rows: [], hitCount: 0, warnings: [] };
  const { hitCount, entries } = await ebiSearchAll(database.domain, term, limit, 'PATENT_NUMBER,description,length');
  const rows = entries
    .filter((entry) => (parsed ? patentMatches(entry.fields?.PATENT_NUMBER, parsed) : true))
    .map((entry) => ebiRow(database, entry));
  const warnings = [];
  if (parsed && hitCount > entries.length) {
    warnings.push(`EBI Search reported ${hitCount} hits; the first ${entries.length} were inspected.`);
  }
  return { rows, hitCount, warnings };
}

/** Search NCBI GenBank patent division for one patent. */
async function searchNcbiPatent(parsed, limit, seqSpec) {
  const phrase = `"${ncbiPhrase(parsed)}"`;
  const rows = [];
  const warnings = [];
  let total = 0;
  // NCBI has no SEQ ID field; when a filter asks for high numbers, fetch up to
  // the largest requested id before filtering locally.
  const fetchLimit = Math.min(Math.max(limit, seqSpec?.max ?? 0), 2000);
  for (const db of ['protein', 'nuccore']) {
    try {
      const found = await ncbiSearch(db, phrase, fetchLimit);
      total += found.count;
      if (found.ids.length > 0) {
        const summaries = await ncbiSummaries(db, found.ids);
        // Older GenBank patent records omit the `pat` block from `extra`; the
        // quoted search already established which patent they belong to.
        rows.push(...summaries.map((row) => (
          row.patents.length > 0 ? row : { ...row, patents: [parsed.normalized] }
        )));
      }
      if (found.count > found.ids.length) {
        warnings.push(`NCBI ${db}: ${found.count} records, ${found.ids.length} listed.`);
      }
    } catch (error) {
      warnings.push(`NCBI ${db}: ${error?.message ?? error}`);
    }
    await sleep(350);
  }
  return { rows, warnings, total };
}

/**
 * Search for sequences by patent number or free text.
 *
 * @param {object} options
 * @param {string} [options.patent] patent number, any office format.
 * @param {string} [options.query] free text or sequence accession.
 * @param {string} [options.database] catalog id; defaults to `auto`.
 * @param {number} [options.limit] records fetched per source, default 50.
 * @param {string} [options.seqIds] SEQ ID filter such as `7-10,18,22`.
 * @returns {Promise<{rows: object[], warnings: string[], hitCount: number, database: string, seqFilter: object|null}>}
 */
export async function search({ patent, query, database = 'auto', limit = 50, seqIds = '' }) {
  const entry = databaseById(database) ?? databaseById('auto');
  const parsed = patent ? parsePatent(patent) : (query ? parsePatent(query) : null);
  // `patent` is only a patent number when it parses; otherwise the same text
  // is a free-text query.
  const patentText = patent && parsed ? patent : '';
  const textQuery = String(query ?? (patent && !parsed ? patent : '')).trim();
  const max = Math.max(1, Math.min(Number(limit) || 50, 2000));
  const seqSpec = parseSeqIdSpec(seqIds);
  if (seqSpec.error) {
    throw new Error(`Invalid SEQ ID filter: "${seqSpec.error}" is not a number or range.`);
  }
  const seqFilter = seqSpec.size > 0 ? seqSpec : null;

  if (entry.source === 'family') {
    throw new Error('The patent family database is a lookup; use the family action instead of search.');
  }

  if (entry.source === 'ncbi') {
    if (!parsed || parsed.office !== 'WO') {
      throw new Error('The WIPO / PCT database needs a WO patent number, for example WO2010138675.');
    }
    const found = await searchNcbiPatent(parsed, max, seqFilter);
    const filtered = filterBySeqId(found.rows, seqFilter);
    const rows = sortHits(mergeHits(filtered.rows));
    return {
      rows,
      warnings: [...found.warnings, ...filtered.warnings, ...emptyResultHints(parsed, rows)].filter(Boolean),
      hitCount: Math.max(rows.length, found.total),
      database: entry.id,
      seqFilter,
    };
  }

  if (entry.source === 'ebi') {
    const found = await searchEbiDomain(entry, {
      parsed: patentText ? parsed : null,
      query: patentText ? undefined : textQuery,
      limit: max,
      seqSpec: seqFilter,
    });
    const filtered = filterBySeqId(found.rows, seqFilter);
    const rows = sortHits(mergeHits(filtered.rows));
    return {
      rows,
      warnings: [...found.warnings, ...filtered.warnings, ...emptyResultHints(parsed, rows)].filter(Boolean),
      hitCount: Math.max(rows.length, found.hitCount),
      database: entry.id,
      seqFilter,
    };
  }

  // auto: resolve by patent number across EBI offices and NCBI, or by text
  // across the four office protein domains.
  const warnings = [];
  const parts = [];
  if (patentText) {
    if (!parsed) throw new Error(`Not a patent number: ${patentText}`);
    const officeDatabase = {
      US: databaseById('uspto_prt'),
      EP: databaseById('epo_prt'),
      JP: databaseById('jpo_prt'),
      KR: databaseById('kipo_prt'),
    }[parsed.office];
    if (officeDatabase) {
      try {
        parts.push(...(await searchEbiDomain(officeDatabase, { parsed, limit: max, seqSpec: seqFilter })).rows);
      } catch (error) {
        warnings.push(`EBI ${officeDatabase.id}: ${error?.message ?? error}`);
      }
    }
    try {
      const ncbi = await searchNcbiPatent(parsed, max, seqFilter);
      parts.push(...ncbi.rows);
      warnings.push(...ncbi.warnings);
    } catch (error) {
      warnings.push(`NCBI: ${error?.message ?? error}`);
    }
  } else if (textQuery) {
    for (const id of ['uspto_prt', 'epo_prt', 'jpo_prt', 'kipo_prt']) {
      const officeDatabase = databaseById(id);
      try {
        parts.push(...(await searchEbiDomain(officeDatabase, { parsed: null, query: textQuery, limit: Math.min(50, max), seqSpec: seqFilter })).rows);
      } catch (error) {
        warnings.push(`EBI ${id}: ${error?.message ?? error}`);
      }
    }
  } else {
    throw new Error('Provide a patent number or a search term.');
  }

  const filtered = filterBySeqId(parts, seqFilter);
  const rows = sortHits(mergeHits(filtered.rows));
  return {
    rows,
    warnings: [...warnings, ...filtered.warnings, ...emptyResultHints(parsed, rows)].filter(Boolean),
    hitCount: rows.length,
    database: entry.id,
    seqFilter,
  };
}

/** Look up the patent family (equivalents) for a patent number. */
export async function family(patent) {
  const parsed = parsePatent(patent);
  if (!parsed) throw new Error(`Not a patent number: ${patent}`);
  let text = '';
  try {
    text = await dbfetch('patent_equivalents', [parsed.digits], 'default');
  } catch {
    text = '';
  }
  if (!text.trim() || /^ERROR/m.test(text.trim())) {
    throw new Error(`No patent family found for ${parsed.display}.`);
  }
  return { text: text.trim(), patent: parsed.display };
}

/**
 * Download sequence records for a selection of hits.
 *
 * @param {object[]} rows hit rows from `search`.
 * @param {string} format one of the catalog formats.
 * @returns {Promise<{text: string, count: number, missing: string[], warnings: string[], format: string}>}
 */
export async function fetchRows(rows, format = 'fasta') {
  const warnings = [];
  const missing = [];
  const pieces = [];
  const formats = new Set();
  let count = 0;
  const groups = new Map();
  for (const row of rows ?? []) {
    if (!row?.accession) continue;
    const key = `${row.source}:${row.db}`;
    const group = groups.get(key) ?? { source: row.source, db: row.db, accessions: [] };
    group.accessions.push(String(row.accession));
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    if (group.source === 'ebi') {
      let effective = format;
      if (format === 'genbank') effective = 'embl';
      const result = await dbfetchIsolated(group.db, group.accessions, effective);
      if (result.text.trim()) {
        pieces.push(result.text.trimEnd());
        count += countRecords(result.text, effective);
        formats.add(effective);
      }
      missing.push(...result.missing);
      if (format === 'genbank') warnings.push('EBI dbfetch has no GenBank output for patent databases; EMBL was returned.');
    } else if (group.source === 'ncbi') {
      const rettype = format === 'fasta' ? 'fasta' : 'gb';
      const text = await ncbiFetch(group.db, group.accessions, rettype);
      if (text.trim()) {
        pieces.push(text.trimEnd());
        count += rettype === 'fasta'
          ? (text.match(/^>/gm) ?? []).length
          : (text.match(/^LOCUS\s/gm) ?? []).length;
        formats.add(rettype === 'fasta' ? 'fasta' : 'genbank');
      }
      if (format !== 'fasta' && format !== 'genbank') {
        warnings.push(`NCBI has no ${format} output; GenBank flat files were returned.`);
      }
    } else {
      warnings.push(`Unknown source for ${group.accessions.join(', ')}.`);
    }
  }

  return {
    text: pieces.join('\n') + (pieces.length > 0 ? '\n' : ''),
    count,
    missing,
    warnings: [...new Set(warnings)],
    format,
    formats: [...formats],
  };
}
