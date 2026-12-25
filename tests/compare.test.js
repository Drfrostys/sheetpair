'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parse,shared,suggest,diff,report} = require('../engine.js');
const compare = (x,y,key=['id'],options={}) => diff(parse(x),parse(y),key,options);

test('BOM, quoted separator, line numbers, escaped quotes and blank records', () => {
  const table = parse('\uFEFFid;"Name, given";notes\r\n1;"A;B";"one\r\ntwo"\r\n\r\n2;"say ""Hi""";');
  assert.deepEqual(table.columns,['id','Name, given','notes']);
  assert.deepEqual(table.rows,[{line:2,values:['1','A;B','one\ntwo']},{line:5,values:['2','say "Hi"','']}]);
});
test('tab, pipe, comma, semicolon and explicit separators', () => {
  for (const sep of ['\t','|',',',';']) {
    const data = 'id'+sep+'nombre\n1'+sep+'صباح';
    assert.equal(parse(data).delimiter,sep);
    assert.deepEqual(parse(data,sep).rows[0].values,['1','صباح']);
  }
});
test('rejects duplicate headers, missing cells and malformed quotes', () => {
  for (const data of ['', 'x, x', 'id,', 'id,name\nx', 'id\n"bad', 'id\nx"y', 'id\n"a"z','A'.repeat(129)]) {
    assert.throws(()=>parse(data));
  }
  assert.throws(()=>parse('i,v\n1,"long\nname"\n2'), /Line 4/);
});
test('row order, column order and delimiter differences do not change values', () => {
  const result = compare('id,v\n1,A\n2,B', 'v;id\nB;2\nA;1');
  assert.equal(result.counts.same,2);
  assert.deepEqual(report(result).items,[]);
});
test('keeps removed, added and changed fields separate', () => {
  const out = compare('id,a,b,c\n1,x,y,m\n2,a,b,c','a,id,b,d\nz,1,w,n\nb,3,a,q');
  assert.deepEqual(out.schema,{added:['d'],removed:['c']});
  assert.deepEqual(out.counts,{changed:1,added:1,removed:1,review:0,same:0});
  assert.deepEqual(out.items[0].changes,[{column:'a',from:'x',to:'z'},{column:'b',from:'y',to:'w'}]);
});
test('duplicate key buckets never invent pairs, even with repeated identical rows', () => {
  const out = compare('id,v\n1,A\n1,A\n2,A','id,v\n1,B\n2,A\n2,B');
  assert.equal(out.counts.review,2);
  assert.equal(out.items[0].before.length,2);
  assert.equal(out.items[1].after.length,2);
  assert.deepEqual(out.items[0].changes,[]);
});
test('blank keys are separate even if the other record looks the same', () => {
  const x='id,v\n,A\n ,B';
  assert.equal(compare(x,x).counts.review,4);
});
test('a second key resolves ambiguity without conflating different tuples', () => {
  const a=parse('id,store,q\nA,N,4\nA,S,2\nB,X,1'), b=parse('id,store,q\nA,S,3\nB,X,1\nA,N,4');
  assert.deepEqual(suggest(a,b),['id','store']);
  assert.equal(diff(a,b,['id','store']).counts.changed,1);
  const input='x,y\nA|B,C\nA,B|C';
  assert.equal(compare(input,input,['x','y']).counts.same,2);
});
test('exact key matching survives numeric and whitespace options', () => {
  const result = compare('id;x\n007;4\n 9;3','id;x\n7;4\n9;3',['id'],{trim:true,decimals:true});
  assert.equal(result.counts.added,2);
  assert.equal(result.counts.removed,2);
});
test('decimal comparisons avoid float precision loss and preserve leading zero codes', () => {
  const opts={trim:true,decimals:true};
  const a='id;v\n1; 3,70 \n2;9007199254740992\n3;-0.00\n4;007';
  const b='id;v\n1;3.7\n2;9007199254740993\n3;0\n4;7';
  assert.equal(compare(a,b).counts.changed,4);
  assert.equal(compare(a,b,['id'],opts).counts.changed,2);
});
test('headers can be object property names without modifying prototypes', () => {
  const x='__proto__,constructor\nfoo,bar';
  assert.equal(compare(x,x,['__proto__']).counts.same,1);
});
test('requires shared keys and refuses repeated columns', () => {
  const a=parse('id,v'), b=parse('x,y');
  assert.deepEqual(shared(a,b),[]);
  assert.deepEqual(suggest(a,b),[]);
  for (const key of [[],['missing'],['id','id'],['id','v','w']]) assert.throws(()=>diff(a,a,key));
});
test('summary omits all column names, identifiers and data', () => {
  const result = compare('id,private\nsecret,hello','id,other\ninside,world');
  const summary = report(result,true);
  assert.doesNotMatch(JSON.stringify(summary),/id|secret|hello|private|other|inside|world/);
  assert.equal(summary.removedColumns,1);
});
test('all input rows are accounted for across a shuffled dataset', () => {
  const rows=Array.from({length:350},(_,i) => (i%71)+','+i);
  const result=compare('id,v\n'+rows.join('\n'),'v,id\n'+rows.reverse().map(s=>s.split(',').reverse().join(',')).join('\n'));
  for(const side of ['before','after']) {
    const lines=result.items.flatMap(g=>g[side].map(r=>r.line));
    assert.equal(lines.length,350);
    assert.equal(new Set(lines).size,350);
  }
});

test('spreadsheet separator lines precede the real header and keep source line numbers', () => {
  for (const sep of [',',';','|','\t']) {
    for (const first of ['sep='+sep, '"SEP='+sep+'"']) {
      const input = '\uFEFF'+first+'\r\nid'+sep+'comment\r\n001'+sep+'"a\r\nb"\r\n002'+sep+'c';
      const result = parse(input);
      assert.equal(result.delimiter, sep);
      assert.deepEqual(result.columns, ['id','comment']);
      assert.deepEqual(result.rows, [
        {line:3, values:['001','a\nb']}, {line:5, values:['002','c']}
      ]);
    }
  }
  assert.throws(()=>parse('sep=;\nid;amount\n123'), /Line 3/);
  assert.throws(()=>parse('sep=;\n'), /header/);
});

test('separator declarations are restricted to the first complete line', () => {
  assert.deepEqual(parse('sep=;,amount\nx,1').columns, ['sep=;','amount']);
  assert.deepEqual(parse('note\nsep=;').rows[0].values, ['sep=;']);
  assert.deepEqual(parse('sep=;\nid,amount\n1,20', ',').rows[0].values, ['1','20']);
  const out = compare('sep=;\nid;price\n7;3,20','id,price\n7,3.20',['id'],{decimals:true});
  assert.equal(out.counts.same, 1);
});
