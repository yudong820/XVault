'use strict';
// 离线集成测试。所有更新写入一次性的测试目录，不改用户的脚本。
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { update, compare, commit, validate, metaFile, JS, META, TXT, TOOL, BASELINE } = require('../tools/update.cjs');
const { inspect, needsRelease } = require('../tools/ci.cjs');
const patches = require('../tools/patches.cjs');
const { history: priorVersions, withHistory, makePackage } = require('../tools/rollback.cjs');
const parent = fs.realpathSync(__dirname);
const here = path.dirname(parent);
const tmp = fs.mkdtempSync(path.join(parent, 'test-'));
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const replace = (s, a, b) => { assert.ok(s.includes(a), a); return s.replace(a, b); };
const baseFile = path.join(tmp, BASELINE);
const script = path.join(tmp, JS);
const mirror = path.join(tmp, TXT);
const meta = path.join(tmp, META);
const run = opts => update(tmp, { log() {}, ...opts });
const snapshot = () => [script, mirror, meta, baseFile].map(f => fs.existsSync(f) ? read(f) : null);
const requireUnchanged = fn => {
  const before = snapshot();
  fn();
  assert.deepEqual(snapshot(), before);
};
try {
  fs.mkdirSync(path.join(tmp, TOOL));
  fs.copyFileSync(path.join(here, JS), script);
  fs.mkdirSync(path.dirname(baseFile), {recursive:true});
  const saved = path.join(here, BASELINE);
  fs.copyFileSync(saved, baseFile);
  const local = read(script);
  assert.equal(read(path.join(here, META)), metaFile(local));
  assert.match(metaFile(local), /^\/\/[ \t]+@author[ \t]+yudong820 \(XVault\)$/m);
  assert.throws(() => validate(local.replace('yudong820 (XVault)', 'other'), true), /@author/);
  const required = ['installVaultWindow();', 'function createVaultWorker(', 'id="BetterX-list-mode"',
    'id="BetterX-record-mode"', 'function updateDwell(', 'confirmPostNavigation();', 'manualRead: true',
    'installReadingMarks();', 'function setFilterPause(', 'function compileVaultQuery(',
    'function writeFavoriteTags(', 'function openRollback(', 'function logDownloads(',
    'function composePhotos(', 'function markdownEntry('];
  for (const fragment of required) {
    assert.throws(() => validate(local.replaceAll(fragment, ''), true), /未找到本地修改/);
  }
  const base = read(baseFile);
  const stripped = patches.strip(local);
  assert.equal(patches.assemble(stripped),local);
  assert.throws(()=>patches.assemble(local),/重复应用/);
  assert.throws(()=>patches.assemble(stripped+'\nfunction exportPosts() {'),/不唯一/);
  const modulesDir = path.join(here,'src','modules');
  const sources = fs.readdirSync(modulesDir).filter(f=>f.endsWith('.js')).sort();
  const blocks = [...local.matchAll(/^\/\/ XVault:begin ([\w-]+) /gm)].map(m=>m[1]+'.js').sort();
  assert.deepEqual(blocks,sources,'模块源文件和发布脚本的内嵌模块必须一一对应');
  for (const file of sources) {
    const body = read(path.join(modulesDir,file)).trimEnd();
    assert(body && local.includes(body),file);
    const modified = local.replace(body,()=>'// modified '+file+'\n'+body);
    assert.throws(()=>patches.strip(modified),/模块缺失/,file);
    assert.throws(()=>patches.strip(modified,true),/模块缺失/,file);
    assert.throws(()=>patches.strip(replace(local,body,'')),/模块缺失/,file);
  }
  console.log('通过：逐个校验模块源文件、修改保护和缺失拦截',sources.length);
  assert.throws(()=>patches.strip(replace(local,'installExportMenu();','')),/定位失败/);
  console.log('通过：模块重建、拒绝重复注入、模块内容和挂接点检查');
  assert.throws(() => validate(local.replace('github.com/yudong820/XVault', 'example.com'), true), /命名空间/);
  for (const key of ['updateURL', 'downloadURL']) {
    assert.throws(() => validate(local.replace('@' + key + ' https:', '@' + key + ' http:'), true), /自动更新/);
  }
  assert.throws(() => validate(local, false), /命名空间/);
  const prev = base.match(/^\/\/\s+@version\s+(\S+)/m)[1];
  if (process.cwd() === here) {
    const {version, checksum} = inspect();
    assert.match(checksum, /^[a-f0-9]{64}$/);
    assert.equal(needsRelease(version, null), true);
    assert.equal(needsRelease(version, local), false);
    assert.throws(() => needsRelease(version, local + '\n'), /Bump REV/);
    assert.throws(() => needsRelease('0.1.0', local), /downgrade/);
    assert.equal(needsRelease('999999999.0.0', local), true);
  }
  const next = (Number(prev.split('.')[0]) + 1) + '.0.0';
  const next2 = next.slice(0, -1) + '1';
  const version = (s, v) => s.split('\n').map(line => line.startsWith('const XV_PRIOR_VERSIONS =')
    ? line : line.replaceAll(prev, v)).join('\n');
  const current = validate(local,true);
  const future = version(local,next);
  const nextVersion = validate(future,true);
  assert.deepEqual(priorVersions(withHistory(future,local)),[current,...priorVersions(local)].slice(0,5));
  const pkg = makePackage(local,current,nextVersion);
  assert.equal(pkg.replace(nextVersion+'.1',current),local);
  assert(compare(nextVersion+'.1',nextVersion)>0 && compare(nextVersion+'.1',nextVersion.replace(next,next2))<0);
  assert.throws(()=>makePackage(local,current,current));
  assert.throws(()=>makePackage(local.replace('@updateURL https:', '@updateURL http:'),current,nextVersion));
  console.log('通过：回退版本列表、脚本原文、更新地址和下一版升级顺序');
  const remote = text => ({ fetchSource: () => text });
  const changed = text => {
    text = replace(text, 'BetterX-title-sub', 'BetterX-title-sub upstream-title');
    text = replace(text, "listEl: 'list',", "newEl: 'sample', listEl: 'list',");
    text = replace(text, 'position: fixed; display: flex; left: 16px;', 'position: fixed; display: flex; left: 17px;');
    text = replace(text, "'Toggle with Alt+X'", "'Toggle via Alt+X'");
    return replace(text, 'function boot() {', 'function boot() {\n  // 模拟新功能');
  };
  const incoming = changed(version(base, next));
  assert.ok(compare('4.10.0', '4.9.9') > 0);
  assert.equal(compare('4.5.0', '4.5'), 0);
  requireUnchanged(() => {
    assert.equal(run(remote(base)), 'same');
    assert.throws(() => run(remote(version(base, '0.1.0'))), /降级/);
    assert.throws(() => run(remote('<html>')), /油猴/);
    assert.throws(() => run(remote(incoming.replace('Iskongkongyo', 'someone'))), /命名空间/);
    for (const field of ['grant GM_download', 'require https://example.com/a.js', 'connect example.com', 'match https://example.com/*']) {
      assert.throws(() => run(remote(incoming.replace('// ==/UserScript==', '// @' + field + '\n// ==/UserScript=='))), /人工复核/);
    }
    assert.throws(() => run(remote(incoming.replace('function boot()', 'function boot(;)'))));
    assert.throws(() => run(remote(replace(incoming,'function exportPosts() {','function exportPosts(options) {'))),/定位失败/);
    assert.throws(() => run({fetchSource: ext => ext === 'meta' ? incoming : base}), /版本不同/);
    assert.throws(() => run({fetchSource: () => { throw Error('offline'); }}), /offline/);
    assert.equal(run({ ...remote(incoming), preview: true }), 'preview');
  });
  console.log('通过：版本判断、错误输入、断网、试合并不写入');
  assert.equal(run(remote(incoming)), 'updated');
  assert.equal(read(baseFile), incoming);
  assert.equal(read(script), changed(version(local, next)));
  assert.equal(read(meta), metaFile(read(script)));
  assert.equal(read(mirror), read(script));
  const history = path.join(tmp, TOOL, 'history');
  const initial = path.join(history, fs.readdirSync(history)[0]);
  assert.equal(read(path.join(initial, 'local.txt')), local);
  assert.equal(read(path.join(initial, 'base.txt')), base);
  console.log('通过：自动三方合并，长行内 HTML、CSS、词典和控件绑定的修改均完整保留');
  const manual = path.join(tmp, '原作者 新版.user.js');
  const edited = replace(read(script), 'function debugLog(', '// 后续新增的本地修改\nfunction debugLog(');
  for (const file of [script, mirror]) fs.writeFileSync(file, edited);
  const second = incoming.replaceAll(next, next2).replace('模拟新功能', '模拟第二次升级');
  fs.writeFileSync(manual, '\uFEFF' + second.replaceAll('\n', '\r\n'));
  assert.equal(run({from:manual}), 'updated');
  assert.equal(read(script), edited.replaceAll(next, next2).replace('模拟新功能', '模拟第二次升级'));
  assert.equal(read(baseFile), second);
  assert.equal(read(meta), metaFile(read(script)));
  assert.match(read(script), /@name\s+XVault\n/);
  assert.ok(read(script).includes('https://github.com/yudong820/XVault'));
  for (const fragment of required) assert.ok(read(script).includes(fragment), fragment);
  assert.equal(read(mirror), read(script));
  console.log('通过：手动导入、连续第二次升级、未来本地改动保留、备份还原材料');
  const conflict = replace(second.replaceAll(next2, next.slice(0,-1)+'2'),
    'function renderPostList(html, snapshot) {', 'function renderPostList(html, snapshot, sort) {');
  requireUnchanged(() => assert.throws(() => run(remote(conflict)), /同一处/));
  const dir = fs.readdirSync(history).find(d => d.endsWith('_conflict'));
  const report = read(path.join(history, dir, 'conflict.txt'));
  for (const mark of ['<<<<<<< LOCAL', '||||||| BASE', '>>>>>>> UPSTREAM']) assert.ok(report.includes(mark));
  const lock = path.join(tmp, TOOL, 'running.lock');
  fs.writeFileSync(lock, '123');
  requireUnchanged(() => assert.throws(() => run(remote(second)), /另一个更新/));
  fs.unlinkSync(lock);
  requireUnchanged(() => assert.throws(() => commit([
    {file:script, old:fs.readFileSync(script), text:'test'},
    {file:mirror, old:Buffer.from('stale'), text:'test'}
  ], tmp), /文件被改动/));
  const beforeRestore = snapshot();
  for (const file of [script,mirror]) fs.writeFileSync(file,replace(read(file),'模拟第二次升级','升级后编辑'));
  requireUnchanged(() => assert.throws(()=>run({rollback:true}),/没有与当前脚本/));
  fs.writeFileSync(script,beforeRestore[0]);
  fs.writeFileSync(mirror,beforeRestore[1]);
  const savedDir = path.join(history,fs.readdirSync(history).find(d=>d.endsWith('_to_'+next2)));
  const savedLocal = path.join(savedDir,'local.txt');
  fs.appendFileSync(savedLocal,' // damaged');
  requireUnchanged(()=>assert.throws(()=>run({rollback:true}),/备份校验失败/));
  fs.writeFileSync(savedLocal,edited);
  assert.equal(run({rollback:true}),'restored');
  assert.deepEqual(snapshot(),[edited,edited,metaFile(edited),incoming]);
  assert.equal(run({from:manual}),'updated');
  assert.deepEqual(snapshot(),beforeRestore);
  console.log('通过：一键回退、改动保护、损坏备份拦截和再次升级');
  fs.appendFileSync(mirror, ' // 单独编辑');
  requireUnchanged(() => assert.throws(() => run(remote(second)), /内容不同/));
  console.log('通过：真实代码冲突、并发锁、替换失败回滚、双文件不一致保护');
} finally {
  if (path.dirname(fs.realpathSync(tmp)) === parent && path.basename(tmp).startsWith('test-')) {
    fs.rmSync(tmp, {recursive:true, force:true});
  }
}
