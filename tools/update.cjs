'use strict';
// 仅依赖 Node.js、Git 和 curl。下载的脚本只做静态检查，不在 Node 中运行。
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Script } = require('node:vm');
const { createHash, randomUUID } = require('node:crypto');

const JS = 'XVault.user.js';
const META = 'XVault.meta.js';
const RELEASE_ROOT = 'https://raw.githubusercontent.com/yudong820/XVault/stable/';
const TXT = 'XVault.txt';
const TOOL = 'tools';
const BASELINE = 'src/upstream.txt';
const AUTHOR = 'yudong820 (XVault)';
const NAMESPACE = 'https://github.com/yudong820/XVault';
const FIRST_HASH = 'b1855d2ee4054ee6431a767df182fb1c6e2b3e0e12204aee69e6669ae76a194e';
const ORIGIN = 'https://update.greasyfork.org/scripts/588748/' + encodeURIComponent('更好的 X（BetterX）');
const MAX = 8 * 1024 * 1024;
const REV = '9';
const patches = require('./patches.cjs');
const HEADER_END = '// ==/UserScript==';
const urls = /^\/\/[ \t]+@(?:downloadURL|updateURL)[ \t]+[^\n]*\n/gmi;
const normalize = s => s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const digest = s => createHash('sha256').update(normalize(s)).digest('hex');
const crlf = s => process.platform === 'win32' ? normalize(s).replaceAll('\n', '\r\n') : normalize(s);
function check(ok, message) { if (!ok) throw new Error(message); }
function decode(bytes) {
  check(bytes.length <= MAX, '源码超过 8 MB，已停止。');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  check(!text.includes('\0') && !text.includes('\x1f'), '源码包含异常控制字符。');
  return normalize(text);
}
function read(file) {
  check(fs.statSync(file).size <= MAX, '文件超过 8 MB，已停止。');
  return decode(fs.readFileSync(file));
}
function download(ext) {
  const url = ORIGIN + '.' + ext + '.js';
  const curl = process.platform === 'win32'
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe') : 'curl';
  const r = spawnSync(curl, ['-q', '--silent', '--show-error', '--fail', '--proto', '=https',
    '--connect-timeout', '10', '--max-time', '35', '--max-filesize', String(MAX),
    '--retry', '1', '--retry-delay', '1', '--write-out', '\n%{response_code}', url],
    { maxBuffer: MAX + 1024, timeout: 80000, windowsHide: true });
  check(!r.error && r.status === 0, '下载失败。' + (r.error?.message || r.stderr.toString().trim())
    + '\n可以把手动下载的原版 .user.js 拖到更新工具上。');
  check(r.stdout.subarray(-4).toString() === '\n200', '更新站点未直接返回 HTTP 200，请检查更新地址。');
  return decode(r.stdout.subarray(0, -4));
}
function metadata(text, local = false, checkAuthor = false) {
  const end = text.indexOf(HEADER_END);
  check(text.startsWith('// ==UserScript==\n') && end > 0 && end < 256000, '不是有效的油猴脚本，可能下载到了网页。');
  const header = text.slice(0, end);
  function field(key) {
    const matches = [...header.matchAll(new RegExp('^//[ \\t]+@' + key + '[ \\t]+(.+)$', 'gmi'))];
    check(matches.length === 1, '缺少或重复的字段 @' + key);
    return matches[0][1].trim();
  }
  if (local) {
    if (checkAuthor) check(field('author') === AUTHOR, 'XVault 作者栏不匹配，请核对 @author。');
    check(field('namespace') === NAMESPACE && field('name') === 'XVault', 'XVault 名称或命名空间不匹配。');
    check(field('downloadURL') === RELEASE_ROOT + JS && field('updateURL') === RELEASE_ROOT + META,
      'XVault 自动更新设置被更改。');
    for (const locale of ['zh-CN', 'zh-TW', 'ja', 'en']) {
      check(field('name:' + locale) === 'XVault', '多语言脚本名称未保留。');
    }
  } else {
    check(field('namespace') === 'https://github.com/Iskongkongyo' && field('name') === '更好的 X（BetterX）',
      '脚本名称或命名空间不匹配，请确认是原作者的 BetterX。');
  }
  const version = field('version');
  check(/^\d{1,9}(?:\.\d{1,9}){1,7}$/.test(version), '无法安全比较版本号，请检查 @version。');
  return version;
}
function compare(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff;
  }
  return 0;
}
function validate(text, local) {
  const version = metadata(text, local, true);
  check(!/^(?:<<<<<<<|\|{7}|=======|>>>>>>>)/m.test(text), '发现未处理的冲突标记。');
  check(text.length > 100000 && /function boot\(/.test(text) && /\}\)\(\);\s*$/.test(text),
    '文件不完整或脚本结构已有较大变化，请人工检查。');
  if (local) {
    for (const fragment of ['id="BetterX-vault-toolbar"', 'function refreshVaultToolbar(',
      'state.vaultToolbarEl.open = false', 'const renderedCards = new WeakMap()',
      'renderedCards.get(card)', 'const processArticles =', 'pendingViewCounts', 'filterArticlesPreservingScroll(',
      'function renderPostList(scrollTop, force = false)', 'installVaultWindow();', 'function buildVaultRows(',
      'store.getAll(range, size)', 'function createVaultWorker(', 'state.queuePageArticles?.();',
      'id="BetterX-perf-data"', 'id="BetterX-list-mode"', 'function renderCompactPost(',
      "vaultView: setting('compact'", "'toggle-card':", "'toggle-day':", 'id="BetterX-record-mode"',
      "recordMode: setting('all'", 'const VIEW_DWELL_MS = 800', 'function updateDwell(',
      'qualifiedAt: timestamp', 'manualRead: true', 'confirmPostNavigation();', 'function stopArticleView(',
      'installReadingMarks();', 'function restoreReadingMark(', 'syncFilterNotice(article, statusId,',
      'function setFilterPause(', 'function compileVaultQuery(', 'compileVaultQuery.toString()',
      'function writeFavoriteTags(', 'favoriteTags: normalizeFavoriteTags(raw.favoriteTags)',
      'installVaultActions(panel);', 'function openRollback(', 'const XV_PRIOR_VERSIONS = [',
      'function logDownloads(', 'function openDownloadHistory(', 'function composePhotos(',
      'function enhanceMediaPicker(', 'function markdownEntry(', 'function openMarkdown(',
      "const XV_BUILD = '" + version + "';",
      '<span>XVault</span>', "const DB_NAME = 'x_post_vault_db'", 'function isSessionApiUrl(',
      'if (!isSessionApiUrl(url)) throw', 'Copyright (c) 2026 流萤可爱捏']) {
      check(text.includes(fragment), '未找到本地修改，已停止。缺少 ' + fragment);
    }
    check(!/<details\b[^>]*\bid="BetterX-vault-toolbar"[^>]*\bopen\b|<details\b[^>]*\bopen\b[^>]*\bid="BetterX-vault-toolbar"/.test(text),
      '统计与筛选不再默认折叠，请检查。');
    patches.verify(text);
  } else {
    check(!text.includes('id="BetterX-vault-toolbar"') && !/^\/\/\s+@downloadURL\s+none\s*$/mi.test(text),
      '请提供原作者的源码，不能用本地优化版作为上游。');
  }
  new Script(text, { filename: 'BetterX-' + version + '.js' });
  return version;
}

// 版本及更新地址由工具管理，不参与代码冲突判定。只处理已知的诊断版本位置。
function setVersion(text, from, to) {
  return text.replace(/^(\/\/[ \t]+@version[ \t]+).+$/m, (_, prefix) => prefix + to)
    .replace(/^const XV_BUILD = '[0-9.]+';$/m, "const XV_BUILD = '" + to + "';")
    .replaceAll("const report = { version: '" + from + "'", "const report = { version: '" + to + "'")
    .replace(/^[ \t]*scriptVersion: .*$/gm, line => line.replace("'" + from + "'", "'" + to + "'"))
    .replaceAll("debugLog('v" + from + " started')", "debugLog('v" + to + " started')");
}
function stripUrls(text) {
  const end = text.indexOf(HEADER_END);
  return text.slice(0, end).replace(urls, '') + text.slice(end);
}
function brand(text) {
  // 仅改可见名称。保留 BetterX-* 选择器、数据库、跨标签页和持久化键。
  return text.replace(/^(\/\/[ \t]+@name(?::[^ \t\r\n]+)?[ \t]+).+$/gm, '$1XVault')
    .replace(/^(\/\/[ \t]+@namespace[ \t]+).+$/m, '$1' + NAMESPACE)
    .replace(/^(\/\/[ \t]+@author[ \t]+).+$/m, '$1' + AUTHOR)
    .replaceAll('更好的 X（BetterX）', 'XVault')
    .replace(/更好的 X|もっと便利な X|Better X/g, 'XVault')
    .replace(/\bBetterX(?![-\w)])/g, 'XVault');
}
function localize(text, upstream) {
  return brand(setVersion(stripUrls(text), upstream, upstream + '.' + REV))
    .replace(HEADER_END, '// @downloadURL ' + RELEASE_ROOT + JS + '\n// @updateURL ' + RELEASE_ROOT + META + '\n' + HEADER_END);
}
function metaFile(text) {
  const normalized = normalize(text);
  metadata(normalized, true);
  return normalized.slice(0, normalized.indexOf(HEADER_END) + HEADER_END.length) + '\n';
}
// 新增权限、外部依赖、注入方式和未知指令均需人工复核。忽略版本和展示文案。
function manifest(text) {
  return normalize(text).split(HEADER_END)[0].split('\n')
    .filter(line => !/^\/\/[ \t]+@(?:version|description(?::[\w-]+)?|name(?::[\w-]+)?|icon|author|downloadURL|updateURL)[ \t]+/i.test(line))
    .map(line => line.trim().replace(/[ \t]+/g, ' ')).filter(Boolean).sort().join('\n');
}
function checkPolicy(base, next) {
  check(manifest(base) === manifest(next), '脚本权限、依赖或元数据变动，请人工复核后再发布。');
}
// HTML、样式和词典有数万字符的单行。用保留标记标识临时换行，合并后精确还原。
function splitLongLines(text) {
  return text.split('\n').map(line => line.length < 500 ? line :
    line.replace(/([>,;{}])(?= )/g, '$1\n\x1f')).join('\n');
}
function merge(base, local, incoming) {
  const tmp = fs.mkdtempSync(path.join(__dirname, 'merge-'));
  const files = ['local.txt', 'base.txt', 'incoming.txt'];
  try {
    const inputs = [setVersion(patches.strip(local), metadata(local, true), metadata(base)), brand(base), brand(incoming)];
    inputs.forEach((s, i) => fs.writeFileSync(path.join(tmp, files[i]), splitLongLines(stripUrls(s))));
    const r = spawnSync('git', ['merge-file', '-p', '--diff3', '--diff-algorithm=histogram',
      '-L', 'LOCAL', '-L', 'BASE', '-L', 'UPSTREAM', ...files],
      { cwd: tmp, maxBuffer: MAX * 4, timeout: 30000, windowsHide: true });
    check(!r.error && r.status >= 0 && r.status <= 127, 'Git 合并失败，请检查 Git 安装。'
      + (r.error?.message || r.stderr.toString().trim()));
    const output = normalize(new TextDecoder('utf-8', { fatal: true }).decode(r.stdout));
    if (r.status !== 0) return { conflict: output.replaceAll('\x1f', '') };
    const merged = output.replaceAll('\n\x1f', '');
    check(!merged.includes('\x1f'), '临时换行无法还原。');
    return { text: patches.assemble(localize(merged, metadata(incoming))) };
  } finally {
    for (const f of files) fs.rmSync(path.join(tmp, f), { force: true });
    fs.rmdirSync(tmp);
  }
}

// 所有文件先在同一目录写好再替换。写入失败时回滚本次已替换的文件。
function commit(changes, dir) {
  const staged = [], done = [];
  try {
    for (const entry of changes) {
      entry.tmp = entry.file + '.' + randomUUID() + '.tmp';
      staged.push(entry);
      fs.writeFileSync(entry.tmp, crlf(entry.text), { flag: 'wx' });
    }
    for (const entry of staged) {
      const current = fs.existsSync(entry.file) ? fs.readFileSync(entry.file) : null;
      check(entry.old ? current?.equals(entry.old) : !current, '更新过程中有文件被改动，请重新运行。');
      fs.renameSync(entry.tmp, entry.file);
      done.push(entry);
    }
  } catch (error) {
    const failed = [];
    for (const item of done.reverse()) {
      try {
        if (item.old) fs.writeFileSync(item.file, item.old);
        else fs.unlinkSync(item.file);
      } catch { failed.push(item.file); }
    }
    if (failed.length) throw new Error('回滚不完整，请用备份恢复 ' + failed.join(', ') + '\n' + dir);
    throw error;
  } finally {
    for (const item of staged) fs.rmSync(item.tmp, { force: true });
  }
}

function findBackup(tool, local, base) {
  const history = path.join(tool, 'history');
  const dirs = fs.existsSync(history) ? fs.readdirSync(history, {withFileTypes:true}) : [];
  for (const dir of dirs.filter(d => d.isDirectory() && /^\d{4}-.*_to_[\d.]+$/.test(d.name))
    .sort((a,b) => b.name.localeCompare(a.name))) {
    const folder = path.join(history,dir.name);
    const manifest = path.join(folder,'restore.json');
    if (!fs.existsSync(manifest)) continue;
    const hashes = JSON.parse(read(manifest));
    if (hashes.result !== digest(local) || hashes.incoming !== digest(base)) continue;
    const previous = read(path.join(folder,'local.txt')), upstream = read(path.join(folder,'base.txt'));
    check(hashes.local === digest(previous) && hashes.base === digest(upstream), '备份校验失败，未执行回退。');
    const v = validate(upstream,false);
    check(validate(previous,true) === v + '.' + REV && compare(metadata(base),v)>0, '备份版本不匹配。');
    if (v === '4.5.0') check(digest(upstream)===FIRST_HASH, '原版基准校验失败。');
    checkPolicy(local,previous);
    checkPolicy(base,upstream);
    return { previous, upstream };
  }
  throw new Error('没有与当前脚本和基准完全匹配的更新备份。未改动文件。');
}
function update(root, { from, preview = false, rollback = false, fetchSource = download, log = console.log } = {}) {
  const script = path.join(root, JS), mirror = path.join(root, TXT), meta = path.join(root, META);
  const tool = path.join(root, TOOL), baseline = path.join(root, BASELINE);
  const lock = path.join(tool, 'running.lock');
  try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); }
  catch (e) {
    if (e.code === 'EEXIST') throw new Error('另一个更新正在进行。若上次异常退出，请确认没有更新进程后移除 ' + lock);
    throw e;
  }
  try {
    const oldJS = fs.readFileSync(script), oldTXT = fs.existsSync(mirror) ? fs.readFileSync(mirror) : null;
    const oldMeta = fs.existsSync(meta) ? fs.readFileSync(meta) : null;
    const local = decode(oldJS);
    check(!oldTXT || local === decode(oldTXT), '两份优化版内容不同，为防止丢失修改，请先核对并同步 .user.js 和 .txt。');
    const oldBase = fs.readFileSync(baseline);
    const base = decode(oldBase);
    const v = validate(base, false), current = validate(local, true);
    if (v === '4.5.0') check(digest(base) === FIRST_HASH, '原版 4.5.0 基准已变动，请恢复 upstream.txt。');
    check(current === v + '.' + REV, '本地版本和原版基准不匹配，请核对备份。');
    log('当前优化版 ' + current + '，对应原版 ' + v);
    if (rollback) {
      check(!preview && !from && (!oldMeta || decode(oldMeta)===metaFile(local)), '请核对回退参数和本地元数据。');
      const {previous,upstream} = findBackup(tool,local,base);
      const folder = path.join(tool,'history','before-rollback-' + randomUUID());
      fs.mkdirSync(folder);
      fs.writeFileSync(path.join(folder,'local.txt'),oldJS);
      fs.writeFileSync(path.join(folder,'base.txt'),oldBase);
      commit([
        {file:script, text:previous, old:oldJS},
        {file:mirror, text:previous, old:oldTXT},
        {file:meta, text:metaFile(previous), old:oldMeta},
        {file:baseline, text:upstream, old:oldBase}
      ],folder);
      log('已回退本地文件至 ' + metadata(previous,true) + '。油猴中的安装未改动。\n回退前备份 ' + folder);
      return 'restored';
    }
    log(from ? '读取本地原版文件…' : '正在检查 Greasy Fork 上的 BetterX…');
    const incomingFile = from ? read(from) : null;
    const next = metadata(from ? incomingFile : fetchSource('meta'));
    const direction = compare(next, v);
    if (!direction) {
      if (from) check(incomingFile.trim() === base.trim(), '版本号相同但内容不同，未覆盖现有脚本。');
      log('上游仍为 ' + next + '，无需更新。');
      return 'same';
    }
    check(direction > 0, '上游版本 ' + next + ' 早于 ' + v + '，未执行降级。');
    log('发现原版 ' + next + '，正在校验并合并…');
    const incoming = from ? incomingFile : fetchSource('user');
    check(validate(incoming, false) === next, '更新信息与下载到的版本不同，请稍后重试。');
    checkPolicy(base, incoming);
    check(compare(next + '.' + REV, current) > 0, '合并版本号未递增，请人工调整版本。');
    const result = merge(base, local, incoming);
    const history = path.join(tool, 'history', new Date().toISOString().replaceAll(':', '-')
      + '_' + v + '_to_' + next + (result.conflict ? '_conflict' : ''));
    if (!preview || result.conflict) {
      fs.mkdirSync(history, { recursive: true });
      fs.writeFileSync(path.join(history, 'local.txt'), oldJS, { flag: 'wx' });
      fs.writeFileSync(path.join(history, 'base.txt'), crlf(base), { flag: 'wx' });
      fs.writeFileSync(path.join(history, 'incoming.txt'), crlf(incoming), { flag: 'wx' });
      log('备份目录 ' + history);
    }
    if (result.conflict) {
      fs.writeFileSync(path.join(history, 'conflict.txt'), crlf(result.conflict), { flag: 'wx' });
      throw new Error('本地和原作者修改了同一处，已停止，现有脚本未改动。\n请核对备份目录中的 conflict.txt，不要直接安装该文件。');
    }
    const version = validate(result.text, true);
    checkPolicy(local, result.text);
    check(version === next + '.' + REV, '合并后的版本号异常。');
    if (preview) { log('试合并通过，没有替换文件。'); return 'preview'; }
    fs.writeFileSync(path.join(history,'restore.json'),JSON.stringify({
      result:digest(result.text), incoming:digest(incoming), local:digest(local), base:digest(base)
    }),{flag:'wx'});
    commit([
      { file: script, text: result.text, old: oldJS },
      { file: meta, text: metaFile(result.text), old: oldMeta },
      { file: mirror, text: result.text, old: oldTXT },
      { file: baseline, text: incoming, old: oldBase }
    ], history);
    log('更新成功，已生成优化版 ' + version + '。\n' + script
      + '\n请将生成的脚本替换到油猴中并保存，然后刷新 X 页面。');
    return 'updated';
  } finally { fs.unlinkSync(lock); }
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const preview = args[0] === '--preview';
    if (preview) args.shift();
    const rollback = !preview && args.length === 1 && args[0] === '--rollback';
    check(rollback || !args.length || (args.length === 2 && args[0] === '--from' && args[1]),
      '用法：node update.cjs [--preview] [--from 原版文件路径] 或 node update.cjs --rollback');
    update(path.dirname(__dirname), { preview, rollback, from: args[1] });
  } catch (error) {
    console.error('\n更新未完成。' + error.message);
    process.exitCode = 1;
  }
}
module.exports = { update, merge, localize, validate, metadata, compare, commit, JS, META, TXT, TOOL, BASELINE, REV, metaFile, read, digest };
