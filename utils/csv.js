// utils/csv.js — pure CSV helpers for spreadsheet-style editors (PR31.12).
// No DOM or state access, so the parser is covered by Node tests.

/**
 * RFC-4180-style parser with trimmed unquoted cells. Returns { rows, error }:
 * an unterminated quoted cell is an error, so callers can refuse the whole file
 * instead of applying a partial table.
 */
/** @param {string} text */
export function parseCsvDetailed(text) {
  const out = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); out.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) {
    return { rows: [], error: `Unterminated quoted cell after row ${out.length + 1}.` };
  }
  if (cell || row.length) { row.push(cell.trim()); out.push(row); }
  return { rows: out.filter(r => r.some(v => v !== '')), error: null };
}

/** @param {string} text */
export function parseCsv(text) {
  return parseCsvDetailed(text).rows;
}

/** @param {Array<Array<unknown>>} rows */
export function toCsv(rows) {
  return rows.map(r => r.map(v => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\n');
}
