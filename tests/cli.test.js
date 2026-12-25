'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const run = args => spawnSync(process.execPath,['cli.js',...args],{encoding:'utf8'});
const sample = ['examples/before.csv','examples/after.csv','--key','SKU'];
test('default CLI includes counts only and flags the duplicate', () => {
  const r=run(sample);
  assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(r.stdout).counts.review,1);
  assert.doesNotMatch(r.stdout,/SKU|Walnut|North/);
});
test('composite key, full report and CI exit codes', () => {
  const r=run([...sample,'--key','Location','--full','--check']);
  assert.equal(r.status,1,r.stderr);
  const out=JSON.parse(r.stdout);
  assert.equal(out.counts.review,0);
  assert.equal(out.counts.changed,4);
  assert.equal(out.items.length,7);
  assert.equal(run([sample[0],sample[0],'--key','SKU','--key','Location','--check']).status,0);
  assert.equal(run([...sample,'--unsupported']).status,2);
  assert.equal(run([...sample.slice(0,2),'--key','not-present']).status,2);
});

test('CLI accepts different spreadsheet separators and keeps physical line numbers', t => {
  const fs = require('node:fs');
  const {join} = require('node:path');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'sheetpair-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const before = join(dir,'a.csv'), after = join(dir,'b.csv');
  fs.writeFileSync(before, 'sep=;\r\nid;amount\r\n7;20');
  fs.writeFileSync(after, '"sep=|"\nid|amount\n7|30');
  const result = run([before,after,'--key','id','--check','--full']);
  assert.equal(result.status,1,result.stderr);
  const {items} = JSON.parse(result.stdout);
  assert.deepEqual(items[0].changes,[{column:'amount',from:'20',to:'30'}]);
  assert.equal(items[0].before[0].line,3);
  assert.equal(items[0].after[0].line,3);
});
