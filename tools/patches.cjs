'use strict';
// Named modules are shipped inline. Strip verified patches before a three-way
// merge, then apply each hook exactly once against the merged upstream code.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {Script} = require('node:vm');
const anchors = {
  library:'function filterPosts(posts) {',
  query:'function orderPosts(result, q, sortBy) {',
  reading:'function getTopVisibleStatusAnchor() {',
  filtering:'function setAdultSpamHidden(article, decision) {',
  downloads:'function recordDownloadedPost(statusId) {',
  collage:'function closeDownloadMediaPicker() {',
  markdown:'function exportPosts() {'
};
const hooks = [];
const replace = (id,base,patched)=>hooks.push({id,base,patched});
const after = (id,base,code)=>replace(id,base,base+'\n'+code);
after('menu','  state.menuEl.prepend(rollback);','  installExportMenu();');
after('styles','function installStyles() {','  installMediaStyles();');
replace('save-focus',"  a.href = url; a.download = filename;\n  document.body.appendChild(a); a.click(); a.remove();",
  "  a.href = url; a.download = filename;\n  (state.rootEl || document.body).appendChild(a); a.click(); a.remove();");
after('actions','function dispatchPanelAction(action, actionEl, id) {',
  "  if (action === 'xv-history') { openDownloadHistory(); return true; }\n"+
  "  if (action === 'xv-markdown') { openMarkdown(); return true; }");
for (const n of [2,6]) {
  const indent='\n'+' '.repeat(n);
  replace('individual-'+n,indent+'saveBlob(result.blob, getDownloadItemFilename(job, result));',
    indent+'saveMediaResult(job,result,result.blob);');
}
after('zip','      saveBlob(content, getDownloadZipFilename(job));',
  '      job.xvPacked = true;\n      job.xvSaved = files.map(file=>file.resultIndex);');
replace('zip-fallback','saveBlob(fallbackBlob, getDownloadItemFilename(job, result));',
  'saveMediaResult(job,result,fallbackBlob);');
replace('job','  });\n  return job;\n}\nfunction retryDownloadJob',
  '  }).finally(()=>logDownloadJob(job));\n  return job;\n}\nfunction retryDownloadJob');
after('screenshot','    saveBlob(result.blob, result.filename);',
  "    logDownloads(statusId,extractAuthor(article)?.username,[{key:'screenshot',type:'screenshot',ext:result.filename.split('.').pop(),bytes:result.blob.size}]);");
replace('duplicates','  if (isDownloadedPostRecorded(statusId)\n    && !uiConfirm(\'该帖子内媒体文件曾下载过，是否继续下载？\')) return;',
  '  if (!selectMedia && isDownloadedPostRecorded(statusId)\n    && !uiConfirm(\'该帖子内媒体文件曾下载过，是否继续下载？\')) return;');
replace('selection','      items = await showDownloadMediaPicker(items, article);',
  '      const known = await knownMedia(id);\n'+
  '      if (!downloadSourcesStillMatch(sources) || !state.settings.mediaDownload) return;\n'+
  '      items = await showDownloadMediaPicker(items.map((item,i)=>({...item,originalIndex:i+1})),article,id,author?.username,known);');
replace('picker','function showDownloadMediaPicker(items, article) {',
  'function showDownloadMediaPicker(items, article, id, author, known = new Set()) {');
after('count','      confirm.disabled = selected === 0;','      tools.update();');
after('cleanup','    const finish = (selection) => {\n      if (settled) return;', '      tools.close();');
after('enhance',"    grid.addEventListener('change', update);",
  '    const tools = enhanceMediaPicker({overlay,items,inputs,update,finish,id,author,known});');
after('confirm',"    confirm.addEventListener('click', () => {\n      const selected = items.filter((_item, index) => inputs[index].checked);",
  '      if (tools.active?.()) return;');
replace('tab',"overlay.querySelectorAll('input, button:not(:disabled)')",
  "overlay.querySelectorAll('input:not(:disabled), select:not(:disabled), button:not(:disabled)')");
const hash = body=>createHash('sha256').update(body).digest('hex');
function once(text,from,to,id) {
  const i=text.indexOf(from);
  if (i<0 || text.indexOf(from,i+1)>=0) throw Error('补丁定位失败或不唯一：'+id);
  return text.slice(0,i)+to+text.slice(i+from.length);
}
function source(name) {
  return fs.readFileSync(path.join(__dirname,'..','src','modules',name+'.js'),'utf8').replace(/\r\n?/g,'\n').trimEnd()+'\n';
}
function assemble(text) {
  if(text.includes('// XVault:begin ')) throw Error('重复应用模块');
  for(const {base,patched,id} of hooks) text=once(text,base,patched,id);
  for(const [name,anchor] of Object.entries(anchors)) {
    const body=source(name);
    const block='// XVault:begin '+name+' '+hash(body)+'\n'+body+'// XVault:end '+name+'\n';
    text=once(text,anchor,block+anchor,name);
  }
  return text;
}
function strip(text,allowRebuild=false) {
  for(const [name,anchor] of Object.entries(anchors)) {
    const prefix='// XVault:begin '+name+' ', suffix='// XVault:end '+name+'\n';
    const start=text.indexOf(prefix), nl=text.indexOf('\n',start), end=text.indexOf(suffix,nl);
    const body=text.slice(nl+1,end);
    if(start<0 || end<0 || !text.startsWith(anchor,end+suffix.length)
       || hash(body)!==text.slice(start+prefix.length,nl) || (!allowRebuild && body!==source(name))) {
      throw Error('模块缺失或内容不一致：'+name+'，请检查 src/modules 和生成文件。');
    }
    text=text.slice(0,start)+text.slice(end+suffix.length);
  }
  if(text.includes('// XVault:begin ')) throw Error('未知或重复模块');
  for(const {base,patched,id} of [...hooks].reverse()) text=once(text,patched,base,id);
  return text;
}
function verify(text) {
  if(assemble(strip(text))!==text) throw Error('模块重建不一致');
}
module.exports={assemble,strip,verify};
if(require.main===module) {
  const u=require('./update.cjs');
  const root=path.dirname(__dirname), script=path.join(root,u.JS), mirror=path.join(root,u.TXT);
  const original=u.read(script);
  if(process.argv[2]==='--build') {
    const result=assemble(strip(original,true));
    new Script(result);
    u.validate(result,true);
    const changes=[{file:script,old:fs.readFileSync(script),text:result}];
    if(fs.existsSync(mirror)) {
      if(u.read(mirror)!==original) throw Error('本地 TXT 不一致，未覆盖');
      changes.push({file:mirror,old:fs.readFileSync(mirror),text:result});
    }
    if(result!==original) u.commit(changes,root);
  }
  verify(u.read(script));
  console.log('Verified XVault modules: '+Object.keys(anchors).join(', '));
}
