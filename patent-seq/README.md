# dsh-patent-seq — patent sequence query and download

Find and download the DNA or protein sequences disclosed in a patent, across the
five big patent offices, from inside DeepSeek Harness.

- Agent tools: `patent_seq_search`, `patent_seq_fetch`, `patent_seq_family`.
- Web panel **Patent sequences** in the sidebar: type one or more patent numbers,
  choose a database and format, search, then download the selected records.
- Outputs: FASTA, EMBL, GenBank (NCBI rows; EBI rows fall back to EMBL),
  annotated text, entry sizes and SeqXML.

## Data sources

| Source | What it covers | Used for |
|---|---|---|
| [EBI patentdata](https://www.ebi.ac.uk/patentdata/) via [dbfetch](https://www.ebi.ac.uk/Tools/dbfetch/) | USPTO, EPO, JPO and KIPO patent proteins; non-redundant patent DNA (`nrnl1/2`) and protein (`nrpl1/2`) sets; patent family equivalents | Searching by patent number or text, retrieving records in all dbfetch formats |
| [NCBI GenBank patent division](https://www.ncbi.nlm.nih.gov/genbank/patent.shtml) via E-utilities | PCT/WO records, plus USPTO and EPO nucleotide and protein records | WIPO/PCT search, DNA records, cross-checking EBI hits |

EBI patentdata has no WIPO/PCT record set, so WO numbers are resolved through the
NCBI GenBank patent division. JPO and KIPO coverage is strongest in EBI
patentdata; a US or EP patent usually has both protein and nucleotide records,
while JP/KR patents often return protein records only.

## Agent tools

```
patent_seq_search  patent="US10517942"            → list of sequence accessions
patent_seq_search  patent="US10517942" seqIds="7-10,18,22"
patent_seq_search  patent="WO2010138675" database="wipo"
patent_seq_fetch   patent="US10517942" format="fasta"     → writes US10517942.fasta
patent_seq_fetch   patent="US10517942" seqIds="7-10,18,22" format="fasta"
patent_seq_fetch   accessions=["QHZ62676","QHZ62693"] database="uspto_prt"
patent_seq_family  patent="US10517942"             → WIPO simple family + classifications
```

Accepted patent formats include `US 10,517,942-B2`, `WO2010138675A1`,
`EP 0054331 A1`, `JP2006-516089` and `KR10-2004-7013665`. With `database="auto"`
(default) the plugin queries EBI patentdata and NCBI in parallel and merges the
hits by accession.

## Web panel

Open **Patent sequences** in the sidebar panel list. The left card takes the
patent numbers (one per line), the database, the record cap and the output
format, and shows the sequence preview with a copy button under the data-source
note. The right side shows the merged hits; the **SEQ ID filter** above the
table keeps only the requested sequence numbers and accepts lists and ranges
such as `7-10,18,22`. **Download** writes the selected records through the
browser; the copy button puts the same payload on the clipboard.

The panel talks to the Host at `/patent-seq/api`, so it uses the same source
code and returns the same records as the agent tools.

## Limits and behaviour

- `limit` caps how many records are fetched per patent per source (default 50,
  maximum 2000); the panel's "Max records per patent" uses the same cap. A
  patent with more matches than the cap reports how many were listed, and the
  merged list is not re-sliced, so DNA records are not hidden by a protein-heavy
  page.
- The panel renders the first 300 rows; selection and download still cover
  every returned row.
- Requests go to `www.ebi.ac.uk` and `eutils.ncbi.nlm.nih.gov`. No API key is
  required; NCBI requests are spaced to respect its rate limit.
- EBI patentdata's per-office databases are keyed by **granted patent numbers**:
  US pre-grant application publications such as `US20240209113A1` return no
  records there, and the NCBI GenBank patent division may not carry a recent
  application yet. When an empty result looks like a US application, the plugin
  says so and points to the granted number or the USPTO ST.26 listing.
- The SEQ ID filter accepts lists and ranges (`7-10,18,22`). EBI office records
  carry the sequence number in the description, so the filter is pushed into
  EBI Search; records that carry no sequence number (some EPO entries and older
  NCBI protein records) are excluded and counted in a warning.
- EBI dbfetch has no GenBank output for the patent databases, so a GenBank
  request for EBI rows returns EMBL instead and the file is named `.embl`;
  a mixed EBI/NCBI selection is written as `.txt` with both record styles and a
  note in the result.

## Development

```sh
node scripts/build.mjs       # rebuild client.js from src/shared.js + src/ui.js
node --test                  # unit tests (auto-discovery)
node scripts/smoke.mjs       # live search/download smoke test (network)
```

Files: `index.js` (Host tools + HTTP routes), `src/shared.js` (catalog and
patent-number helpers, inlined into the browser bundle), `src/sources.js`
(EBI Search, dbfetch, NCBI E-utilities), `src/ui.js` (panel), `client.js`
(generated bundle).
