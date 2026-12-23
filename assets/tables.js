/* Reads and writes Markdown (GFM) tables for the table editor.
   A table is { rows: [[cell]], align: ['', 'left', 'center', 'right'], header: boolean }. When header is true, rows[0] is the
   heading row. Cells hold Markdown with real "|" characters and line breaks; escaping happens only in the source. */
(function (root) {
  'use strict';
  const DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
  // Things that end a table without a blank line, as in GitHub's Markdown.
  const INTERRUPT = /^ {0,3}(?:#{1,6}(?:\s|$)|>|`{3,}|~{3,}|(?:[-*+]|\d{1,9}[.)])\s|(?:[-*_]\s*){3,}$)/;

  /* Splits a source line on pipes that are not escaped. */
  function splitRow(line) {
    const cells = ['']; let text = line.trim(); if (text.startsWith('|')) text = text.slice(1);
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '\\' && i + 1 < text.length) { cells[cells.length - 1] += text[i + 1] === '|' ? '|' : text[i] + text[i + 1]; i++; }
      else if (text[i] === '|') cells.push(''); else cells[cells.length - 1] += text[i];
    }
    if (cells.length > 1 && !cells.at(-1).trim()) cells.pop();
    return cells.map(cell => cell.trim());
  }
  const readCell = text => text.replace(/\s*<br\s*\/?>\s*/gi, '\n');
  function writeCell(text) {
    const maths = root.MathText?.find(text) || []; let out = '', at = 0;
    // A "\|" cannot be written inside a table: in a formula it means a norm bar, elsewhere just a "|".
    const tidy = (part, formula) => part.replace(/(?<!\\)((?:\\\\)*)\\\|/g, formula ? '$1\\Vert ' : '$1|').replace(/\s*\n\s*/g, formula ? ' ' : '<br>');
    for (const { start, end, tex } of maths) { out += tidy(text.slice(at, start), false) + (root.MathText.isChemistry(tex) ? text.slice(start, end).replace(/\s*\n\s*/g, ' ') : tidy(text.slice(start, end), true)); at = end; }
    out = (out + tidy(text.slice(at), false)).trim().replace(/^(?:<br>)+|(?:<br>)+$/g, '');
    // A lone backslash at the end would escape the cell's closing pipe.
    return out.replace(/\|/g, '\\|').replace(/(?<!\\)(?:\\\\)*\\$/, '$&\\');
  }

  function parse(source) {
    const lines = source.split('\n').filter(line => line.trim()), head = splitRow(lines[0]), columns = head.length;
    const align = splitRow(lines[1]).map(cell => cell.startsWith(':') ? cell.endsWith(':') ? 'center' : 'left' : cell.endsWith(':') ? 'right' : '');
    const rows = lines.slice(2).map(splitRow).map(row => Array.from({ length:columns }, (_, i) => readCell(row[i] || ''))), header = head.some(cell => cell);
    return { header, align, rows:header || !rows.length ? [head.map(readCell), ...rows] : rows };
  }
  function serialize({ rows, align, header }) {
    const cells = rows.map(row => row.map(writeCell)), columns = align.length; if (!header) cells.unshift(Array(columns).fill(''));
    // Pads short columns so the source lines up; a long cell would only push everything apart.
    const widths = align.map((_, i) => { const longest = Math.max(3, ...cells.map(row => row[i].length)); return longest > 32 ? 3 : longest; });
    const line = row => `| ${row.map((cell, i) => align[i] === 'right' ? cell.padStart(widths[i]) : cell.padEnd(widths[i])).join(' | ')} |`;
    const rule = align.map((side, i) => (side === 'left' || side === 'center' ? ':' : '-') + '-'.repeat(widths[i] - 2) + (side === 'right' || side === 'center' ? ':' : '-'));
    return [line(cells[0]), `| ${rule.join(' | ')} |`, ...cells.slice(1).map(line)].join('\n');
  }

  /* Lists tables in a document with their positions, skipping code blocks. */
  function find(markdown) {
    const lines = markdown.split('\n'), starts = []; let offset = 0, fence = null; for (const line of lines) { starts.push(offset); offset += line.length + 1; }
    const found = []; let listed = false; // inside a list, four spaces are an indent rather than a code block
    for (let i = 0; i < lines.length; i++) {
      const mark = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]);
      if (fence) { if (mark && !mark[2].trim() && mark[1][0] === fence[0] && mark[1].length >= fence.length) fence = null; continue; }
      if (mark && !(mark[1][0] === '`' && mark[2].includes('`'))) { fence = mark[1]; continue; }
      if (/^\s*(?:[-*+]|\d{1,9}[.)])\s/.test(lines[i])) listed = true; else if (/^\S/.test(lines[i])) listed = false;
      if (!listed && /^(?: {4}|\t)/.test(lines[i])) continue;
      const next = lines[i + 1]; if (!lines[i].trim() || !next || !DELIMITER.test(next) || !(lines[i] + next).includes('|')) continue;
      // The first row may share its line with a list marker, as in "1. | a | b |".
      const lead = /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+(?=\|))?/.exec(lines[i])[0], first = lines[i].slice(lead.length), indent = ' '.repeat(lead.length);
      if (splitRow(first).length !== splitRow(next).length) continue;
      let last = i + 1; while (last + 1 < lines.length && lines[last + 1].trim() && !INTERRUPT.test(lines[last + 1].slice(Math.min(indent.length, /^\s*/.exec(lines[last + 1])[0].length)))) last++;
      found.push({ start:starts[i] + lead.length, end:starts[last] + lines[last].length, indent, source:[first, ...lines.slice(i + 1, last + 1).map(line => line.trim())].join('\n') }); i = last;
    }
    return found;
  }

  /* Cells copied from Excel, Google Sheets or Word arrive as tab-separated lines; a cell with a line break is quoted.
     Returns null for ordinary text. A Markdown table is accepted too. */
  function readClipboard(text) {
    const clean = text.replace(/\r\n?/g, '\n').replace(/\n$/, ''); if (!/[\t\n]/.test(clean)) return null;
    const [table] = find(clean); if (table && !clean.includes('\t') && table.source.length > clean.trim().length * .8) return parse(table.source).rows;
    const rows = [['']]; let quoted = false;
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i], cell = rows.at(-1);
      if (quoted) { if (c === '"' && clean[i + 1] === '"') { cell[cell.length - 1] += '"'; i++; } else if (c === '"') quoted = false; else cell[cell.length - 1] += c; }
      else if (c === '"' && cell.at(-1) === '' && /"(?:\t|\n|$)/.test(clean.slice(i + 1))) quoted = true;
      else if (c === '\t') cell.push(''); else if (c === '\n') rows.push(['']); else cell[cell.length - 1] += c;
    }
    return rows.map(row => row.map(cell => cell.trim()));
  }

  /* Orders rows by a column: numbers (with currency signs, commas or %) by value, everything else as text. Blanks go last. */
  function sortRows(rows, column, descending = false) {
    const number = text => { const plain = text.replace(/[\s,$£€₹%*_]/g, ''); return plain && !isNaN(plain) ? Number(plain) : NaN; }, compare = new Intl.Collator(undefined, { numeric:true, sensitivity:'base' }).compare;
    const filled = rows.filter(row => row[column].trim()), numeric = filled.every(row => !isNaN(number(row[column])));
    return [...rows].sort((a, b) => { const x = a[column], y = b[column]; if (!x.trim() || !y.trim()) return !x.trim() - !y.trim(); return (numeric ? number(x) - number(y) : compare(x, y)) * (descending ? -1 : 1); });
  }
  root.MarkdownTables = Object.freeze({ parse, serialize, find, readClipboard, sortRows });
})(globalThis);
