// Export the same ordered snapshot as the panel, including virtualized rows.
function markdownText(value) {
  return String(value || '').replace(/\r\n?/g,'\n').replace(/\p{Cc}/gu,c=>c==='\n' || c==='\t'?c:'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/[\\`*_{}[\]()#!|~]/g,'\\$&')
    .replace(/^([ \t]*)([-+])/gm,'$1\\$2').replace(/^([ \t]*\d+)\./gm,'$1\\.');
}
function markdownEntry(post,options) {
  const author = [post.displayName,post.username].filter(Boolean).join(' · ').replace(/\s+/g,' ');
  const title = markdownText(author) || 'X';
  const entry = ['## '+title,'','[X ↗](https://x.com/i/web/status/'+encodeURIComponent(post.id)+') · '+formatTime(post.lastCapturedAt)];
  const tags = [];
  if (post.pinned) tags.push(uiText('置顶'));
  if (post.favorite) tags.push(uiText('已收藏'));
  if (post.favorite && options.tags) for (const t of post.favoriteTags || []) tags.push('#'+markdownText(t.name));
  if (tags.length) entry.push('',tags.join(' · '));
  if (post.text) entry.push('',markdownText(post.text).split('\n').map(s=>'> '+s).join('  \n'));
  if (options.note && post.note) entry.push('','**'+uiText('备注')+'**','',markdownText(post.note).split('\n').map(s=>'> '+s).join('  \n'));
  if (options.media) {
    const links=[];
    for (const raw of post.mediaThumbs || []) {
      const url = safeHttpsUrl(raw,['pbs.twimg.com']);
      if (!url || new URL(url).username || new URL(url).password) continue;
      links.push('['+xv('预览','預覽','プレビュー','Preview')+' '+(links.length+1)+'](<'+url+'>)');
    }
    if (links.length) entry.push('',links.join(' · '));
  }
  return entry.join('\n')+'\n\n';
}
let markdownBusy = false;
async function saveMarkdown(posts,options) {
  if (!posts.length || markdownBusy) return;
  markdownBusy = true;
  try {
    const date = new Date().toISOString().slice(0,10);
    const parts=['# XVault · '+date+' · '+posts.length+'\n\n'];
    for(let i=0;i<posts.length;i+=100) {
      parts.push(new Blob(posts.slice(i,i+100).map(p=>markdownEntry(p,options))));
      if(i+100<posts.length) await new Promise(resolve=>setTimeout(resolve,0));
    }
    saveBlob(new Blob(parts,{type:'text/markdown;charset=utf-8'}),'XVault-'+date+'-'+posts.length+'.md');
  } catch { showToast(xv('导出失败，请缩小筛选范围','匯出失敗','出力失敗','Export failed. Narrow the selection.')); }
  finally { markdownBusy=false; }
}
function openMarkdown() {
  if(markdownBusy) return showToast(xv('正在导出','正在匯出','出力中','Exporting'));
  const posts=filterPosts(state.posts);
  if(!posts.length) return showToast(uiText('当前筛选结果为空，没有可导出的内容。'));
  const box=xvDialog(xv('导出 Markdown','匯出 Markdown','Markdown 出力','Export Markdown'),`
    <strong>${xv('当前筛选','目前篩選','絞り込み結果','Current results')} · ${posts.length}</strong>
    <label class="xv-check"><input id="xv-md-fav" type="checkbox">${xv('只导出其中的收藏','只匯出收藏','お気に入りのみ','Favorites only')}</label>
    <label class="xv-check"><input id="xv-md-tags" type="checkbox" checked>${xv('收藏标签','收藏標籤','タグ','Favorite tags')}</label>
    <label class="xv-check"><input id="xv-md-note" type="checkbox">${uiText('备注')}</label>
    <label class="xv-check"><input id="xv-md-media" type="checkbox">${xv('媒体预览链接','媒體預覽連結','メディアリンク','Media preview links')}</label>
    <small>${xv('按列表顺序导出作者、原帖链接、抓取时间和正文。完整备份请使用 JSON。','依清單順序匯出，備份請使用 JSON。','表示順で出力します。バックアップには JSON を使用してください。','Includes author, link, capture time and text in list order. Use JSON for backups.')}</small>`,
    uiText('保存'),b=>saveMarkdown(selected(),{tags:b.querySelector('#xv-md-tags').checked,
      note:b.querySelector('#xv-md-note').checked,media:b.querySelector('#xv-md-media').checked}));
  const favorite=box.querySelector('#xv-md-fav');
  const selected=()=>favorite.checked ? posts.filter(p=>p.favorite) : posts;
  const submit=box.parentElement.querySelector('[data-dialog-choice="primary"]');
  favorite.onchange=()=>{
    const n=selected().length;
    submit.disabled=!n;
    submit.textContent=uiText('保存')+' .md ('+n+')';
  };
  favorite.onchange();
}
