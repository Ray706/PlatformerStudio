// Pure Lua serialization and source compaction.
export function hexToRgbLua(hex) {
  const r = parseInt(hex.slice(1,3),16)/255;
  const g = parseInt(hex.slice(3,5),16)/255;
  const b = parseInt(hex.slice(5,7),16)/255;
  return `${r.toFixed(2)}, ${g.toFixed(2)}, ${b.toFixed(2)}`;
}

export function escapeLuaString(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\x00-\x1f\x7f]/g, character => '\\' + character.charCodeAt(0).toString().padStart(3, '0'));
}

export function luaTableFromJson(obj, indent = 0) {
  const pad = '  '.repeat(indent);
  if (Array.isArray(obj)) {
    if (!obj.length) return '{}';
    const items = obj.map(v => pad + '  ' + luaTableFromJson(v, indent+1));
    return `{\n${items.join(',\n')}\n${pad}}`;
  } else if (obj !== null && typeof obj === 'object') {
    const entries = Object.entries(obj).map(([k,v]) => {
      // Bracket every key: Lua keywords (end, local, repeat) are legal JSON
      // keys but not bare Lua identifiers. Escaping also prevents source injection.
      const key = `["${escapeLuaString(k)}"]`;
      return `${pad}  ${key}=${luaTableFromJson(v, indent+1)}`;
    });
    if (!entries.length) return '{}';
    return `{\n${entries.join(',\n')}\n${pad}}`;
  } else if (typeof obj === 'string') {
    return `"${escapeLuaString(obj)}"`;
  } else if (typeof obj === 'boolean') {
    return obj ? 'true' : 'false';
  } else if (obj == null || (typeof obj === 'number' && !Number.isFinite(obj))) {
    return 'nil';
  }
  return String(obj);
}

/**
 * E19: Conservative Lua minifier.
 *
 * Generated Lua is intentionally simple, but comments and whitespace can
 * still dominate small exports. This scanner removes line/block comments and
 * collapses whitespace without touching quoted or long-bracket strings.
 */
export function minifyLua(source) {
  let output = '';
  let i = 0;
  let pendingSpace = false;
  const append = text => {
    // Keep one separator wherever the source had whitespace or a comment.
    // Removing it can create a Lua comment (a - -b), number, or operator.
    if (pendingSpace && output) output += ' ';
    pendingSpace = false;
    output += text;
  };
  const longEnd = start => {
    const open = source.slice(start).match(/^\[(=*)\[/);
    if (!open) return null;
    const close = ']' + open[1] + ']';
    const end = source.indexOf(close, start + open[0].length);
    return end < 0 ? source.length : end + close.length;
  };
  while (i < source.length) {
    if (/\s/.test(source[i])) { pendingSpace = true; i++; continue; }
    if (source[i] === '-' && source[i + 1] === '-') {
      const blockEnd = longEnd(i + 2);
      const lineEnd = source.indexOf('\n', i + 2);
      i = blockEnd ?? (lineEnd < 0 ? source.length : lineEnd + 1);
      pendingSpace = true;
      continue;
    }
    if (source[i] === '"' || source[i] === "'") {
      const start = i;
      const quote = source[i++];
      while (i < source.length) {
        if (source[i] === '\\') { i += 2; continue; }
        if (source[i++] === quote) break;
      }
      append(source.slice(start, i));
      continue;
    }
    const end = longEnd(i);
    if (end !== null) { append(source.slice(i, end)); i = end; continue; }
    append(source[i++]);
  }
  return output.trim();
}
