'use strict';

const SheetPair = (() => {
  function detect(source) {
    const counts = new Map([[',',0], [';',0], ['\t',0], ['|',0]]);
    let quoted = false;
    for (const c of source.trimStart()) {
      if (c === '"') quoted = !quoted;
      if (!quoted && c === '\n') break;
      if (!quoted && counts.has(c)) counts.set(c, counts.get(c)+1);
    }
    return [...counts].sort((a,b) => b[1]-a[1])[0][0];
  }

  function parse(input, delimiter = '') {
    if (typeof input !== 'string' || input.length > 3000000) throw Error('Use a file under 3 million characters.');
    const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    // A spreadsheet may put its separator on a line before the column names.
    // Skip only an exact declaration and preserve physical lines for diagnostics.
    const directive = /^(?:sep=([,;|\t])|"sep=([,;|\t])")\n/i.exec(text);
    const sep = delimiter || directive?.[1] || directive?.[2] || detect(text);
    if (![',',';','\t','|'].includes(sep)) throw Error('Choose a supported delimiter.');
    let row = [], field = '', state = 'start';
    let line = directive ? 2 : 1, start = line;
    let columns = null;
    const rows = [];
    function pushField() {
      if (row.length >= 150) throw Error('Use 150 columns or fewer.');
      row.push(field);
      field = '';
      state = 'start';
    }
    function finish() {
      if (state === 'start' && !row.length) return;
      pushField();
      if (!columns) {
        columns = row.map(s => s.trim());
        if (columns.some(c => c.length > 128)) throw Error('Use headings up to 128 characters.');
        if (columns.includes('') || new Set(columns).size !== columns.length)
          throw Error('Use unique, nonempty column headings.');
      } else {
        if (row.length !== columns.length)
          throw Error('Line ' + start + ' has ' + row.length + ' fields. Expected ' + columns.length + '.');
        if (rows.length >= 20000 || (rows.length+1) * row.length > 300000)
          throw Error('Limit each input to 20,000 records and 300,000 cells.');
        rows.push({ line:start, values:row });
      }
      row = [];
    }
    for (let i=directive?.[0].length ?? 0; i<text.length; i++) {
      const ch = text[i];
      if (state === 'quoted') {
        if (ch === '"') {
          if (text[i+1] === '"') { field += '"'; i++; }
          else state = 'closed';
        } else {
          field += ch;
          if (ch === '\n') line++;
        }
      } else if (ch === '\n') {
        finish();
        start = ++line;
      } else if (ch === sep) pushField();
      else if (state === 'closed') {
        throw Error('Unexpected text after a closing quote at line ' + line + '.');
      } else if (ch === '"') {
        if (state !== 'start') throw Error('Unexpected quote at line ' + line + '.');
        state = 'quoted';
      } else {
        state = 'open';
        field += ch;
      }
    }
    if (state === 'quoted') throw Error('Unclosed quoted field starting in record at line ' + start + '.');
    finish();
    if (!columns) throw Error('Add a header row to the file.');
    return {columns, rows, delimiter:sep};
  }

  function shared(a, b) {
    return a.columns.filter(col => b.columns.includes(col));
  }

  // Suggestions are heuristics. Score overlap and uniqueness on a bounded sample.
  function suggest(a, b) {
    const id = col => /(^|[ _-])(id|sku|ref|code|uuid|email|isbn|key|number|matricule)([ _-]|$)/i.test(col);
    const cols = shared(a,b).sort((x,y) => Number(id(y))-Number(id(x))).slice(0,10);
    if (!cols.length) return [];
    function keys(table, names) {
      const indexes = names.map(k => table.columns.indexOf(k));
      const values = new Set();
      let missing = 0;
      for (const {values:record} of table.rows.slice(0,500)) {
        const parts = indexes.map(i => record[i]);
        if (parts.some(v => !v.trim() || v.length > 128)) { missing++; continue; }
        values.add(JSON.stringify(parts));
      }
      return {values, total:Math.min(500, table.rows.length), missing};
    }
    let best = -Infinity, result = [];
    function assess(names) {
      const x = keys(a, names), y = keys(b, names);
      const total = x.total+y.total || 1;
      let common = 0;
      for (const v of x.values) if (y.values.has(v)) common++;
      const score = (2*common+x.values.size+y.values.size-x.missing-y.missing)/total
        + (id(names[0]) ? .16 : 0) - (names.length-1)*.1;
      if (score > best) { best = score; result = names; }
    }
    for (const c of cols) assess([c]);
    for (let i=0;i<cols.length;i++) for (const c of cols.slice(i+1)) assess([cols[i],c]);
    return result;
  }

  // Compare simple decimals as strings, preserving precision beyond Number.MAX_SAFE_INTEGER.
  function decimal(value) {
    const found = /^([+-]?)(0|[1-9]\d*)(?:[.,](\d+))?$/.exec(value);
    if (!found) return null;
    const fractional = (found[3] || '').replace(/0+$/, '');
    const sign = found[1] === '-' && (found[2] !== '0' || fractional) ? '-' : '';
    return sign + found[2] + '.' + fractional;
  }

  function diff(a, b, key, options = {}) {
    const common = shared(a,b);
    if (!Array.isArray(key) || !key.length || key.length > 2 ||
        new Set(key).size !== key.length || key.some(k => !common.includes(k)))
      throw Error('Choose one or two different columns present in both files.');
    const schema = {
      added:b.columns.filter(col => !common.includes(col)),
      removed:a.columns.filter(col => !common.includes(col))
    };
    const columns = common.filter(c => !key.includes(c)).map(name =>
      ({name, left:a.columns.indexOf(name), right:b.columns.indexOf(name)}));
    const buckets = new Map();
    const items = [];
    for (const [table, side] of [[a,'before'],[b,'after']]) {
      const indexes = key.map(k => table.columns.indexOf(k));
      for (const row of table.rows) {
        const parts = indexes.map(i => row.values[i]);
        const missing = parts.some(v => v.trim() === '');
        const label = missing ? side + ':' + row.line : JSON.stringify(parts);
        if (!buckets.has(label)) buckets.set(label, {key:parts, before:[], after:[], missing});
        buckets.get(label)[side].push(row);
      }
    }
    const counts = {changed:0, added:0, removed:0, review:0, same:0};
    function equal(x,y) {
      if (options.trim) { x=x.trim(); y=y.trim(); }
      if (x === y) return true;
      if (!options.decimals) return false;
      const value = decimal(x);
      return value !== null && value === decimal(y);
    }
    for (const group of buckets.values()) {
      const {before, after, missing} = group;
      const changes = [];
      let status, reason = '';
      if (missing || before.length > 1 || after.length > 1) {
        status = 'review';
        reason = missing ? 'Missing key' : 'Duplicate key';
      } else if (!before.length) status = 'added';
      else if (!after.length) status = 'removed';
      else {
        for (const col of columns) {
          const from = before[0].values[col.left], to = after[0].values[col.right];
          if (!equal(from,to)) changes.push({column:col.name, from, to});
        }
        status = changes.length ? 'changed' : 'same';
      }
      counts[status]++;
      items.push({key:group.key, status, reason, before, after, changes});
    }
    return {key:[...key], counts, schema, beforeColumns:a.columns, afterColumns:b.columns,
      options:{trim:!!options.trim, decimals:!!options.decimals}, items};
  }

  function report(result, summaryOnly = false) {
    if (summaryOnly) return {counts:result.counts, addedColumns:result.schema.added.length,
      removedColumns:result.schema.removed.length};
    return {...result, items:result.items.filter(row => row.status !== 'same')};
  }
  return {parse, shared, suggest, diff, report};
})();
if (typeof module !== 'undefined') module.exports = SheetPair;
