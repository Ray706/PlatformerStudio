// Transient loader diagnostics, keyed by source file. A reload replaces old
// issues instead of accumulating duplicate warnings in long editor sessions.
const sheets = new Map();
const MAX_ISSUES_PER_SHEET = 200;

/**
 * @param {string} sheetId
 * @param {string} sourceFile
 * @param {Array<{ level?: string, id?: string | null, message: string }>} [issues]
 */
export function recordSheetDiagnostics(sheetId, sourceFile, issues = []) {
  sheets.set(sheetId, issues.filter(issue => issue.level !== 'info')
    .slice(0, MAX_ISSUES_PER_SHEET).map(issue => ({
      severity: issue.level === 'error' ? 'error' : 'warning',
      code: 'sheet-metadata',
      source: sourceFile,
      sheetId,
      tileId: issue.id || null,
      message: issue.message
    })));
}

export function getAssetDiagnostics() {
  return [...sheets.values()].flat().map(issue => ({ ...issue }));
}
