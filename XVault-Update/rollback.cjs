'use strict';
// A rollback changes only the local installation. Use a newer package version
// so automatic updates wait for the following release instead of undoing it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Script } = require('node:vm');
const { metadata, compare, read, JS, validate } = require('./update.cjs');
const pattern = /^const XV_PRIOR_VERSIONS = (\[.*\]);$/m;
function history(text) {
  const values = JSON.parse(text.match(pattern)?.[1] || 'null');
  assert(Array.isArray(values) && values.length > 0 && values.length <= 5, 'Missing rollback versions');
  let previous = metadata(text,true);
  for (const v of values) {
    assert(typeof v === 'string' && /^\d{1,9}(?:\.\d{1,9}){1,6}$/.test(v) && compare(previous,v)>0, 'Invalid rollback target');
    previous = v;
  }
  return values;
}
function withHistory(text, stable) {
  // Derive history only from the last published branch, never from a preview or a local merge.
  const versions = [metadata(stable,true), ...(pattern.test(stable) ? history(stable) : [])].slice(0,5);
  const updated = text.replace(pattern, 'const XV_PRIOR_VERSIONS = ' + JSON.stringify(versions) + ';');
  assert.deepEqual(history(updated),versions);
  return updated;
}
function makePackage(old, target, version) {
  assert.equal(metadata(old,true),target);
  assert(compare(version,target)>0, 'Invalid rollback direction');
  const packaged = old.replace(/^(\/\/[ \t]+@version[ \t]+).+$/m, (_,prefix)=>prefix + version + '.1');
  assert.equal(metadata(packaged,true),version + '.1');
  new Script(packaged);
  return packaged;
}
function buildPackages(script, output) {
  const version = validate(script,true);
  const git = (...args) => execFileSync('git',args,{encoding:'utf8',maxBuffer:10*1024*1024});
  for (const target of history(script)) {
    const tag = 'refs/tags/v' + target;
    git('merge-base','--is-ancestor',tag,'HEAD');
    const old = git('show',tag+':'+JS).replace(/\r\n/g,'\n');
    const pkg = makePackage(old,target,version);
    if (output) {
      fs.mkdirSync(output,{recursive:true});
      fs.writeFileSync(path.join(output,'v'+target+'.user.js'),pkg,{flag:'wx'});
    }
    console.log('Verified rollback',version,'->',target);
  }
}
if (require.main === module) buildPackages(read(JS), process.argv[2]);
module.exports = {history, withHistory, makePackage, buildPackages};
