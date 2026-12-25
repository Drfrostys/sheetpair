'use strict';
const { statSync, readFileSync } = require('node:fs');
const { parse, diff, report } = require('./engine.js');
function read(file) {
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 6000000) throw Error('Expected a file no larger than 6 MB.');
  return parse(new TextDecoder('utf-8', {fatal:true}).decode(readFileSync(file)));
}
function run(args) {
  if (args.includes('--help')) {
    console.log('node cli.js BEFORE AFTER --key COLUMN [--key SECOND] [--trim] [--decimals] [--full] [--check]');
    console.log('Default output is counts only. --full includes row data. --check exits 1 for differences or ambiguous keys.');
    return 0;
  }
  const [before, after, ...flags] = args;
  const keys = [], options = {};
  for (let i=0; i<flags.length; i++) {
    if (flags[i] === '--key' && flags[i+1]) keys.push(flags[++i]);
    else if (['--trim','--decimals','--full','--check'].includes(flags[i])) options[flags[i].slice(2)] = true;
    else throw Error('Unknown option or missing value. See --help.');
  }
  if (!keys.length || !before || !after) throw Error('Pass two CSV files and a --key. See --help.');
  const result = diff(read(before), read(after), keys, options);
  console.log(JSON.stringify(report(result,!options.full), null, 2));
  const {changed, added, removed, review} = result.counts;
  const count = changed + added + removed + review + result.schema.added.length + result.schema.removed.length;
  return options.check && count > 0 ? 1 : 0;
}
try { process.exitCode = run(process.argv.slice(2)); }
catch (error) {
  console.error(error.code ? 'Unable to read input. Use regular UTF-8 files.' : error.message);
  process.exitCode = 2;
}
