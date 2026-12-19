// PR61.2: packaged limitations and preflight consume the same subtype diagnostics.
import { collectExportSubtypeIssues } from '../utils/export-subtypes.js';

// Authored names must stay inside their table cell, even if they contain Markdown/HTML.
export function limitationCell(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\|/g, '&#124;').replace(/\x60/g, '&#96;').replace(/[\r\n]+/g, ' ')
    .replace(/\*/g, '&#42;').replace(/_/g, '&#95;').replace(/\\/g, '&#92;');
}

export function buildExportLimitations(mapData, format, scope = '') {
  const issues = collectExportSubtypeIssues(mapData, format);
  const lines = ['# Export limitations', '', scope.trim(), '', '## Entity subtype review', '',
    'Generated from the same diagnostics as export preflight. Each row names one affected subtype in one level; repeated entities in that level share a row.', '',
    '| Subtype | Level ID | Status | Limitation |', '| --- | --- | --- | --- |'];
  for (const issue of issues) {
    lines.push('| ' + [issue.subtype, issue.levelId || '(unnamed)', issue.support, issue.message].map(limitationCell).join(' | ') + ' |');
  }
  if (!issues.length) lines.push('| — | — | — | No named subtype warnings in this project. |');
  lines.push('', 'No row is not a guarantee of full runtime parity. Review the target-wide limitations above and test your exported game.', '');
  return lines.join('\n');
}

export function buildLuaLimitations(mapData) {
  return buildExportLimitations(mapData, 'lua',
    'The LÖVE / Lua export implements a subset of the HTML runtime. Level cutscene deferral, overworld navigation and its screen, persistent progression, and some player and entity behaviours remain incomplete. Custom scripts require review. Session-only progress is lost on restart. Named partial implementations below still need parity review; missing behaviour may be replaced by generic behaviour rather than the entity being omitted.');
}
