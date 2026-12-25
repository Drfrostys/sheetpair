'use strict';
const demo = ["SKU,Item,Stock,Price,Location\nC-101,Stoneware mug,42,14.00,North\nC-102,Linen towel,36,9.50,North\nC-103,Pour-over set,18,32,South\nC-104,Glass carafe,21,24.00,South\nC-105,Walnut tray,8,18.50,North\nC-105,Walnut tray,7,18.50,South\nC-106,Tea strainer,12,6.50,North\nC-107,Espresso cup,38,8.00,South\nC-108,Milk pitcher,3,19.00,North\nC-109,Coaster set,17,12.00,North\n","Item;SKU;Location;Price;Stock\nGlass carafe;C-104;South;24.00;21\nStoneware mug;C-101;North;14.00;38\nLinen towel;C-102;North;10.50;36\nPour-over set;C-103;South;32;18\nWalnut tray;C-105;South;18.50;6\nWalnut tray;C-105;North;18.50;8\nEspresso cup;C-107;South;8.00;38\nMilk pitcher;C-108;North;21.00;9\nCoaster set;C-109;North;12.00;17\nOlive spoon;C-110;South;7.00;26\nWooden scoop;C-111;North;8.50;11\n"];
const $ = id => document.getElementById(id);
const kinds = {all:'All groups',changed:'Changed',added:'Added',removed:'Removed',review:'Review',same:'Unchanged'};
const labels = ['Before','After'];
let sources = [], result, visible = [], active, page = 0, filter = 'all', revision = 0;
const limit = 25;
function node(tag,text,cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function quantity(n, unit) {
  return n.toLocaleString() + ' ' + unit + (n === 1 ? '' : 's');
}
function source(text, delimiter = '') {
  return {text, delimiter, table:SheetPair.parse(text,delimiter)};
}
function keys() {
  return [$('first').value,$('second').value].filter(Boolean);
}
function choose(names) {
  const columns = SheetPair.shared(sources[0].table, sources[1].table);
  $('first').replaceChildren(...columns.map(col=>new Option(col,col)));
  if (columns.includes(names[0])) $('first').value = names[0];
  $('second').replaceChildren(new Option('+ Second key',''),
    ...columns.filter(c=>c !== $('first').value).map(col=>new Option(col,col)));
  if (names[1] !== $('first').value && columns.includes(names[1])) $('second').value = names[1];
}
function refresh(names) {
  revision++;
  result = null;
  $('message').textContent = $('hint').textContent = $('search').value = '';
  $('export').disabled = $('results').hidden = $('config').hidden = true;
  $('table').replaceChildren();
  $('record').replaceChildren();
  for (const [i,id] of ['a-info','b-info'].entries()) {
    const table = sources[i]?.table;
    const size = table && quantity(table.rows.length,'row') + ' · ' + quantity(table.columns.length,'column');
    $(id).textContent = table ? size + ' · ' + ({',':'Comma',';':'Semicolon','\t':'Tab','|':'Pipe'})[table.delimiter] : 'Open, paste or drop a file';
  }
  $('swap').disabled = !sources[0] && !sources[1];
  if (!sources[0] || !sources[1]) {
    $('message').textContent = 'Choose both exports to start comparing. Drop one file on each slot or click to paste.';
    return;
  }
  const [a,b] = sources.map(s=>s.table);
  if (!SheetPair.shared(a,b).length) {
    $('message').textContent = 'No shared column headings. Check the spelling, capitalization and delimiters.';
    return;
  }
  $('config').hidden = false;
  choose(names || SheetPair.suggest(a,b));
  calculate();
}
function calculate() {
  const [a,b] = sources.map(s=>s.table);
  result = SheetPair.diff(a,b,keys(),{trim:$('trim').checked, decimals:$('decimal').checked});
  $('export').disabled = $('results').hidden = false;
  const {schema,counts} = result;
  const notes = [];
  if (schema.added.length) notes.push('New columns · ' + schema.added.join(', '));
  if (schema.removed.length) notes.push('Removed columns · ' + schema.removed.join(', '));
  if (counts.review) notes.push(counts.review + (counts.review===1?' group needs':' groups need') + ' review. Check blank or duplicate keys.');
  if (SheetPair.shared(a,b).length === keys().length) notes.push('No shared non-key columns to compare.');
  $('message').textContent = notes.join('  ');
  $('hint').textContent = 'Confirm that the selected key identifies a record in both files. Keys always match exactly.';
  const totals = {all:result.items.length,...counts};
  $('tabs').replaceChildren();
  for (const [key,label] of Object.entries(kinds)) {
    const button = node('button',undefined,'stat '+key);
    button.id = 'filter-'+key;
    button.append(node('span',label),node('b',totals[key].toLocaleString()));
    button.onclick = () => select(key);
    $('tabs').append(button);
  }
  select('all');
}
function select(key) {
  filter = key;
  for (const k of Object.keys(kinds)) $('filter-'+k).setAttribute('aria-pressed',String(k===key));
  page = 0;
  const term = $('search').value.toLowerCase();
  visible = result.items.filter(group => {
    if (filter !== 'all' && group.status !== filter) return false;
    return !term || [...group.before,...group.after].some(row => row.values.some(val=>val.toLowerCase().includes(term)));
  });
  display();
}
function title(group) {
  return group.key.map(v=>v.trim() ? v : '(blank)').join(' · ');
}
function display() {
  const table = $('table');
  const header = node('div',undefined,'titles');
  for (const value of [keys().join(' + '),'Status','Field','Before','After']) header.append(node('span',value,'cell'));
  table.replaceChildren(header);
  const start = page*limit;
  const end = Math.min(start+limit, visible.length);
  $('count').textContent = visible.length.toLocaleString() + (visible.length === 1 ? ' record group' : ' record groups');
  $('page').textContent = visible.length ? (start+1)+'–'+end+' of '+visible.length : '0 groups';
  $('prev').disabled = !page;
  $('next').disabled = end >= visible.length;
  if (!visible.length) table.append(node('p','No records match this filter.','empty'));
  for (const g of visible.slice(start,end)) {
    const row = node('button',undefined,'record '+g.status);
    const badge = node('span',undefined,'cell');
    badge.append(node('span',kinds[g.status],'badge'));
    const change = g.changes[0];
    const field = change ? change.column + (g.changes.length>1 ? ' +'+(g.changes.length-1) : '') :
      g.reason || (g.status==='same' ? 'No changes' : 'Entire row');
    const value = entries => entries.length === 1 ? 'Line '+entries[0].line : entries.length ? entries.length+' rows' : '—';
    const old = change ? change.from || '(empty)' : value(g.before);
    const next = change ? change.to || '(empty)' : value(g.after);
    row.append(node('span',title(g),'cell key'),badge,node('span',field,'cell field'),
      node('span',old,'cell old'),node('span',next,'cell new'),node('span','›','chev'));
    row.onclick = () => inspect(g);
    table.append(row);
  }
}
function inspect(g) {
  const block = $('record');
  block.replaceChildren(node('h3',title(g)),node('p',g.reason || kinds[g.status]));
  const changed = new Set(g.changes.map(c => c.column));
  for (const [i,records] of [g.before,g.after].entries()) {
    for (const row of records.slice(0,25)) {
      block.append(node('h3',labels[i]+' · Line '+row.line));
      const list = node('dl');
      sources[i].table.columns.forEach((col,j)=>{
        const highlight = changed.has(col) ? 'diff' : '';
        list.append(node('dt',col,highlight),node('dd',row.values[j] || '(empty)',highlight));
      });
      block.append(list);
    }
    if (records.length > 25) block.append(node('p','Showing 25 of '+records.length+' rows. The full export includes every row in the group.'));
  }
  $('detail').showModal();
  $('detail').scrollTop = 0;
}
function openEditor(i) {
  active = i;
  revision++;
  $('edit-title').textContent = labels[i]+' export';
  $('problem').textContent = '';
  $('input').value = sources[i]?.text ?? '';
  const sep = sources[i]?.delimiter || '';
  $('sep').value = sep === '\t' ? 'tab' : sep;
  $('edit').showModal();
}
async function fileInput(file) {
  if (!file) return;
  const token = ++revision;
  try {
    if (file.size > 6000000) throw Error();
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if (text.length > 3000000) throw Error();
    if (revision !== token) return;
    $('input').value = text;
    $('sep').value = '';
    $('problem').textContent = '';
  } catch {
    if (token === revision) $('problem').textContent = 'Choose a UTF-8 file up to 6 MB and 3 million characters.';
  }
}
['before','after'].forEach((id,i)=>{
  const area = $(id);
  area.onclick = () => openEditor(i);
  area.ondragover = e => { e.preventDefault(); area.classList.add('drag'); };
  area.ondragleave = () => area.classList.remove('drag');
  area.ondrop = e => {
    e.preventDefault(); area.classList.remove('drag');
    openEditor(i); fileInput(e.dataTransfer.files[0]);
  };
});
$('file').onclick = () => $('upload').click();
$('upload').onchange = e => { fileInput(e.target.files[0]); e.target.value=''; };
$('input').oninput = () => revision++;
$('edit').onclose = () => { revision++; $('input').value = ''; };
$('apply').onclick = () => {
  try {
    const delimiter = $('sep').value;
    sources[active] = source($('input').value,delimiter==='tab'?'\t':delimiter);
  } catch (e) { $('problem').textContent = e.message; return; }
  $('edit').close();
  refresh();
};
$('swap').onclick = () => { const old = result && keys(); sources=[sources[1],sources[0]]; refresh(old); };
$('first').onchange = () => { choose(keys()); calculate(); };
$('second').onchange = $('trim').onchange = $('decimal').onchange = calculate;
$('suggest').onclick = () => { choose(SheetPair.suggest(...sources.map(s=>s.table))); calculate(); };
$('prev').onclick = () => { page--; display(); };
$('next').onclick = () => { page++; display(); };
$('search').oninput = () => select(filter);
$('about').onclick = () => $('guide').showModal();
$('export').onclick = () => $('download').showModal();
for (const btn of document.querySelectorAll('.close')) btn.onclick = () => btn.closest('dialog').close();
for (const id of ['summary','full']) $(id).onclick = () => {
  const text = JSON.stringify(SheetPair.report(result,id==='summary'),null,2);
  const url = URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link = node('a');
  link.href = url; link.download = 'sheetpair-'+id+'.json';
  link.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
  $('download').close();
};
function reset(example) {
  $('trim').checked = $('decimal').checked = false;
  $('first').replaceChildren(); $('second').replaceChildren(); $('tabs').replaceChildren();
  sources = example ? demo.map(text=>source(text)) : [];
  visible = [];
  refresh(example ? ['SKU'] : null);
}
$('demo').onclick = () => reset(true);
$('reset').onclick = () => reset(false);
reset(true);
