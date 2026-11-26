/**
 * Minimal SpreadsheetML reader and writer.
 *
 * The reader unpacks a `.xlsx`/`.xlsm` package in the browser (ZIP central
 * directory + raw DEFLATE through `DecompressionStream`) and returns every
 * worksheet as rows of text, so an uploaded workbook can be turned into the
 * TSV the panel annotates. The writer produces a single-sheet workbook without
 * any dependency: a stored-only ZIP plus the XML parts Excel needs.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

/* ------------------------------------------------------------------ *
 * Writer
 * ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

/**
 * CRC-32 (IEEE 802.3) of a byte array.
 * @param {Uint8Array} bytes input.
 * @returns {number} checksum.
 */
function crc32(bytes) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * MS-DOS packed time and date for one instant.
 * @param {Date} date instant.
 * @returns {{time: number, date: number}} packed fields.
 */
function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: day };
}

/**
 * Build a ZIP archive with stored (uncompressed) entries.
 * @param {Array<{name: string, data: Uint8Array}>} entries files in order.
 * @param {Date} date timestamp written into every entry.
 * @returns {Uint8Array} archive bytes.
 */
function zipStore(entries, date) {
  const stamp = dosDateTime(date);
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, stamp.time, true);
    localView.setUint16(12, stamp.date, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, name.length, true);
    localView.setUint16(28, 0, true);
    local.set(name, 30);

    chunks.push(local, data);

    const header = new Uint8Array(46 + name.length);
    const headerView = new DataView(header.buffer);
    headerView.setUint32(0, 0x02014b50, true);
    headerView.setUint16(4, 20, true);
    headerView.setUint16(6, 20, true);
    headerView.setUint16(8, 0x0800, true);
    headerView.setUint16(10, 0, true);
    headerView.setUint16(12, stamp.time, true);
    headerView.setUint16(14, stamp.date, true);
    headerView.setUint32(16, crc, true);
    headerView.setUint32(20, data.length, true);
    headerView.setUint32(24, data.length, true);
    headerView.setUint16(28, name.length, true);
    headerView.setUint32(42, offset, true);
    header.set(name, 46);
    central.push(header);

    offset += local.length + data.length;
  }

  const centralSize = central.reduce((total, part) => total + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  const total = offset + centralSize + end.length;
  const archive = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    archive.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const part of central) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(end, cursor);
  return archive;
}

/**
 * Escape text for XML character data and drop control characters XML forbids.
 * @param {string} text raw text.
 * @returns {string} escaped text.
 */
export function escapeXml(text) {
  return String(text)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Spreadsheet column name for a 1-based index (1 → A, 27 → AA).
 * @param {number} index 1-based column.
 * @returns {string} column letters.
 */
export function columnName(index) {
  let name = '';
  let value = index;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

/**
 * Sanitise a worksheet name to Excel's rules (31 chars, no []:*?/\).
 * @param {string} name proposed name.
 * @returns {string} usable name.
 */
function sheetName(name) {
  const cleaned = String(name ?? '').replace(/[[\]:*?/\\]/g, ' ').trim();
  return (cleaned || 'Sheet1').slice(0, 31);
}

/**
 * Build one worksheet row.
 * @param {number} number 1-based row number.
 * @param {string[]} values cell values.
 * @param {number} style style index for every cell.
 * @returns {string} XML row.
 */
function rowXml(number, values, style) {
  const cells = values.map((value, index) => {
    const text = value == null ? '' : String(value);
    if (text.length === 0) return '';
    const reference = `${columnName(index + 1)}${number}`;
    const preserve = /^\s|\s$|[\r\n\t]/.test(text) ? ' xml:space="preserve"' : '';
    return `<c r="${reference}" s="${style}" t="inlineStr"><is><t${preserve}>${escapeXml(text)}</t></is></c>`;
  });
  return `<row r="${number}"${style === 1 ? ' ht="22" customHeight="1"' : ''}>${cells.join('')}</row>`;
}

/**
 * Build a single-sheet workbook.
 * @param {{
 *   sheetName?: string,
 *   header: string[],
 *   rows: string[][],
 *   widths?: number[],
 *   title?: string,
 *   creator?: string,
 *   created?: Date,
 * }} input table and metadata.
 * @returns {Uint8Array} `.xlsx` bytes.
 */
export function buildXlsx(input) {
  const header = Array.isArray(input.header) ? input.header : [];
  const rows = Array.isArray(input.rows) ? input.rows : [];
  const columnCount = Math.max(header.length, ...rows.map((row) => row.length), 1);
  const totalRows = rows.length + 1;
  const lastCell = `${columnName(columnCount)}${totalRows}`;

  const limit = 32767;
  const tooLong = [...header, ...rows.flat()].find((value) => String(value ?? '').length > limit);
  if (tooLong !== undefined) {
    throw new Error(`cell exceeds Excel's 32767-character limit (${String(tooLong).length})`);
  }

  const widths = input.widths && input.widths.length > 0
    ? input.widths
    : header.map((label) => (label === '注释' ? 30 : label === 'ID' ? 14 : 58));
  const cols = widths.slice(0, columnCount).map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${Number(width) || 14}" customWidth="1"/>`).join('');

  const created = input.created instanceof Date ? input.created : new Date();
  const creator = input.creator ?? 'Constant-region annotator';
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rowXml(1, header, 1)}${rows.map((row, index) => rowXml(index + 2, row, 0)).join('')}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName(input.sheetName))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/></styleSheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const iso = created.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(input.title ?? 'Constant-region annotation')}</dc:title><dc:creator>${escapeXml(creator)}</dc:creator><cp:lastModifiedBy>${escapeXml(creator)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created></cp:coreProperties>`;

  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>${escapeXml(creator)}</Application></Properties>`;

  return zipStore([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rootRels) },
    { name: 'docProps/core.xml', data: encoder.encode(coreXml) },
    { name: 'docProps/app.xml', data: encoder.encode(appXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRels) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml) },
  ], created);
}

/* ------------------------------------------------------------------ *
 * Reader
 * ------------------------------------------------------------------ */

/**
 * Decode the XML entities a spreadsheet can contain.
 * @param {string} text raw XML text.
 * @returns {string} decoded text.
 */
export function unescapeXml(text) {
  return String(text)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Inflate a raw DEFLATE stream.
 * @param {Uint8Array} bytes compressed bytes.
 * @returns {Promise<Uint8Array>} inflated bytes.
 */
async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('this browser cannot decompress xlsx parts');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Read the ZIP central directory.
 * @param {Uint8Array} bytes workbook bytes.
 * @returns {Map<string, {method: number, size: number, offset: number}>} entries by name.
 */
function readZipDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65558); index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a ZIP container (no central directory)');
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const size = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    entries.set(name, { method, size, offset: localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Extract one entry from a workbook package.
 * @param {Uint8Array} bytes workbook bytes.
 * @param {Map<string, object>} directory central directory.
 * @param {string} name part name.
 * @returns {Promise<string|null>} part text, or null when absent.
 */
async function readPart(bytes, directory, name) {
  const entry = directory.get(name);
  if (!entry) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(entry.offset, true) !== 0x04034b50) return null;
  const nameLength = view.getUint16(entry.offset + 26, true);
  const extraLength = view.getUint16(entry.offset + 28, true);
  const start = entry.offset + 30 + nameLength + extraLength;
  const raw = bytes.subarray(start, start + entry.size);
  if (entry.method === 0) return decoder.decode(raw);
  if (entry.method === 8) return decoder.decode(await inflateRaw(raw));
  throw new Error(`unsupported ZIP compression method ${entry.method}`);
}

/**
 * Parse the shared string table.
 * @param {string|null} xml sharedStrings part.
 * @returns {string[]} strings by index.
 */
function parseSharedStrings(xml) {
  if (!xml) return [];
  const strings = [];
  const itemRe = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;
  let match;
  while ((match = itemRe.exec(xml)) !== null) {
    const body = match[1] ?? '';
    const parts = [];
    const textRe = /<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g;
    let text;
    while ((text = textRe.exec(body)) !== null) parts.push(unescapeXml(text[1] ?? ''));
    strings.push(parts.join(''));
  }
  return strings;
}

/**
 * Convert column letters to a zero-based index.
 * @param {string} letters `A`, `AB`.
 * @returns {number} index.
 */
function columnIndex(letters) {
  let value = 0;
  for (const char of String(letters).toUpperCase()) {
    value = value * 26 + (char.charCodeAt(0) - 64);
  }
  return Math.max(0, value - 1);
}

/**
 * Parse one worksheet part into rows of text.
 * @param {string} xml worksheet part.
 * @param {string[]} shared shared strings.
 * @returns {string[][]} rows.
 */
function parseSheet(xml, shared) {
  const rows = [];
  const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rowMatch;
  while ((rowMatch = rowRe.exec(xml)) !== null) {
    const attributes = rowMatch[1] ?? '';
    const body = rowMatch[2] ?? '';
    const rowNumber = Number((attributes.match(/\br="(\d+)"/) ?? [])[1] ?? rows.length + 1);
    const cells = [];
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;
    while ((cellMatch = cellRe.exec(body)) !== null) {
      const cellAttributes = cellMatch[1] ?? '';
      const cellBody = cellMatch[2] ?? '';
      const ref = (cellAttributes.match(/\br="([A-Z]+)\d+"/) ?? [])[1];
      const type = (cellAttributes.match(/\bt="([^"]+)"/) ?? [])[1] ?? 'n';
      const index = ref ? columnIndex(ref) : cells.length;
      let value = '';
      if (type === 'inlineStr') {
        const parts = [];
        const textRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let text;
        while ((text = textRe.exec(cellBody)) !== null) parts.push(unescapeXml(text[1]));
        value = parts.join('');
      } else {
        const raw = (cellBody.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) ?? [])[1];
        if (raw !== undefined) {
          if (type === 's') value = shared[Number(raw)] ?? '';
          else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
          else value = unescapeXml(raw);
        }
      }
      cells[index] = value;
    }
    rows[rowNumber - 1] = cells;
  }
  for (let index = 0; index < rows.length; index += 1) {
    if (!rows[index]) rows[index] = [];
  }
  // Drop trailing empty rows and shrink every row to the widest populated column.
  let last = rows.length - 1;
  while (last >= 0 && rows[last].every((cell) => cell === undefined || cell === '')) last -= 1;
  const trimmed = rows.slice(0, last + 1).map((row) => row.map((cell) => (cell === undefined ? '' : String(cell))));
  let width = 0;
  for (const row of trimmed) {
    let index = row.length - 1;
    while (index >= 0 && row[index] === '') index -= 1;
    width = Math.max(width, index + 1);
  }
  return trimmed.map((row) => row.slice(0, width));
}

/**
 * Read every worksheet of a workbook.
 * @param {ArrayBuffer|Uint8Array} input workbook bytes.
 * @returns {Promise<Array<{name: string, rows: string[][]}>>} worksheets.
 */
export async function readXlsx(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 4) throw new Error('empty file');
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    throw new Error('legacy .xls is not supported; save the sheet as .xlsx or .csv');
  }
  const directory = readZipDirectory(bytes);
  const workbook = await readPart(bytes, directory, 'xl/workbook.xml');
  if (!workbook) throw new Error('not an Excel workbook (xl/workbook.xml missing)');
  const rels = (await readPart(bytes, directory, 'xl/_rels/workbook.xml.rels')) ?? '';
  const shared = parseSharedStrings(await readPart(bytes, directory, 'xl/sharedStrings.xml'));

  const targets = new Map();
  const relRe = /<Relationship\b([^>]*)\/?>/g;
  let relMatch;
  while ((relMatch = relRe.exec(rels)) !== null) {
    const attributes = relMatch[1];
    const id = (attributes.match(/\bId="([^"]+)"/) ?? [])[1];
    const target = (attributes.match(/\bTarget="([^"]+)"/) ?? [])[1];
    if (id && target) targets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''));
  }

  const sheets = [];
  const sheetRe = /<sheet\b([^>]*)\/>/g;
  let sheetMatch;
  while ((sheetMatch = sheetRe.exec(workbook)) !== null) {
    const attributes = sheetMatch[1];
    const name = unescapeXml((attributes.match(/\bname="([^"]*)"/) ?? [])[1] ?? `Sheet${sheets.length + 1}`);
    const relationId = (attributes.match(/\br:id="([^"]+)"/) ?? [])[1];
    const target = relationId ? targets.get(relationId) : null;
    if (!target) continue;
    const xml = await readPart(bytes, directory, `xl/${target}`);
    if (!xml) continue;
    sheets.push({ name, rows: parseSheet(xml, shared) });
  }
  if (sheets.length === 0) throw new Error('the workbook has no readable worksheet');
  return sheets;
}

/**
 * Serialise worksheet rows as TSV, the text the panel annotates.
 * @param {string[][]} rows worksheet rows.
 * @returns {string} TSV text.
 */
export function rowsToTsv(rows) {
  return rows.map((row) => row.map((cell) => String(cell ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}
