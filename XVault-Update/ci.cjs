'use strict';
// Run from repository root. Only the read-only job executes the candidate in a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { update, validate, metadata, metaFile, read, compare, digest, REV, JS, META, TOOL, TXT } = require('./update.cjs');
const { withHistory, buildPackages } = require('./rollback.cjs');
const base = TOOL + '/upstream.txt';
function inspect() {
  const script = read(JS), header = read(META), upstream = read(base);
  const version = validate(script, true);
  assert.equal(header, metaFile(script), 'XVault.meta.js must be the exact userscript header');
  assert.equal(version, validate(upstream, false) + '.' + REV, 'Unexpected XVault version');
  return { version, checksum: digest([script, header, upstream].map(digest).join(':')) };
}
function needsRelease(version, stable) {
  if (!stable) return true;
  const previous = metadata(stable, true);
  const direction = compare(version, previous);
  assert(direction >= 0, 'Refusing to downgrade the stable version');
  if (direction === 0) assert.equal(digest(read(JS)), digest(stable), 'Bump REV before changing a published script');
  return direction > 0;
}
function build(mode) {
  const env = process.env;
  const replay = mode === 'verify';
  assert(replay || mode === 'prepare');
  if (replay) {
    // Rebuild using only the tested upstream input, never execute files from the artifact.
    update('.', {from: 'candidate/upstream.txt'});
  } else if (env.GITHUB_EVENT_NAME !== 'push') {
    update('.');
  }
  const git = (...args) => execFileSync('git', args, {encoding:'utf8', maxBuffer: 10 * 1024 * 1024});
  const ref = git('branch', '--remotes', '--list', 'origin/stable').trim();
  const stable = ref ? git('show', 'refs/remotes/origin/stable:' + JS).replace(/\r\n/g, '\n') : null;
  const original = read(JS);
  const release = needsRelease(validate(original,true), stable);
  if (release && stable) {
    const updated = withHistory(original,stable);
    if (original !== updated) {
      if (fs.existsSync(TXT)) {
        assert(read(TXT) === original,'Local mirror differs from candidate');
        fs.writeFileSync(TXT,updated);
      }
      fs.writeFileSync(JS,updated);
    }
    buildPackages(updated);
  }
  const {version, checksum} = inspect();
  if (replay) assert.equal(checksum, env.TESTED_CHECKSUM, 'Rebuild differs from the tested files');
  if (replay) assert(release, 'Release already published or stale run');
  console.log('XVault ' + version + (release ? ' ready for verification' : ' already published'));
  if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT,
    'version=' + version + '\nrelease=' + release + '\nchecksum=' + checksum + '\n');
}
if (require.main === module) build(process.argv[2]);
module.exports = {inspect, needsRelease};
