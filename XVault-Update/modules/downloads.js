// Download history records handoff to the browser, never a transfer attempt.
// Store compact per-asset identities, not signed media URLs or file contents.
const downloadLedgerKey = 'xvault_downloads_v1';
function downloadTypes() {
  return {image:uiText('图片'), video:uiText('视频'), gif:'GIF', collage:xv('拼图','拼圖','コラージュ','Collage'),
    screenshot:xv('截图','截圖','スクリーンショット','Screenshot'), legacy:xv('旧记录','舊記錄','旧記録','Legacy')};
}
function mediaIdentity(item) {
  const source = item.mediaType === 'image' ? photoKey(item.url) : videoAssetKey(item.url);
  const asset = source.replace(/^https?:\/\/[^/]+\//i,'').split(/[?#]/)[0].slice(-160);
  return [item.mediaType,asset,item.ext].join('/');
}
function saveMediaResult(job,result,blob) {
  saveBlob(blob,getDownloadItemFilename(job,result));
  (job.xvSaved ||= []).push(result.index);
}
function logDownloadJob(job) {
  if (!job.xvSaved?.length) return;
  if (job.status !== 'done') recordDownloadedPost(job.statusId);
  logDownloads(job.statusId,job.username,job.xvSaved.map(i=>{
    const item = job.items[i];
    return {key:mediaIdentity(item),type:item.mediaType,ext:item.ext,zip:!!job.xvPacked,
      index:item.originalIndex || i+1,bytes:job.itemProgress[i].loaded};
  }));
}
function logDownloads(statusId,username,records) {
  const id = String(statusId || '');
  if (!state.settings.trackDownloadedPosts || !/^\d{1,30}$/.test(id) || !records.length) return;
  const author = String(username || '').replace(/^@/,'').slice(0,30);
  const time = now();
  return queueDbWrite(()=>dbWrite(SETTINGS_STORE,store=>{
    const req = store.get(downloadLedgerKey);
    req.onsuccess = () => {
      const rows = req.result?.value || [];
      const entries = new Map(rows.map(row=>[row.id+':'+row.key,row]));
      for (const record of records) {
        const k = id+':'+record.key;
        const times = (entries.get(k)?.times || 0) + 1;
        entries.delete(k);
        entries.set(k,{...record,id,author,time,times});
      }
      store.put({key:downloadLedgerKey,value:[...entries.values()].slice(-MAX_DOWNLOADED_POST_IDS)});
    };
  }));
}
async function readDownloadLedger() {
  await state.dbWriteQueue;
  const rows = await dbGetSetting(downloadLedgerKey);
  return Array.isArray(rows) ? rows : [];
}
async function knownMedia(id) {
  if (!state.settings.trackDownloadedPosts) return new Set();
  const rows = await readDownloadLedger().catch(()=>[]);
  return new Set(rows.filter(row=>row.id===id).map(row=>row.key));
}
function installExportMenu() {
  const add = (action,title)=>{
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'BetterX-menu-item';
    el.dataset.action = action;
    el.textContent = title;
    state.menuEl.querySelector('[data-action="backup"]').before(el);
  };
  add('xv-markdown',xv('导出 Markdown','匯出 Markdown','Markdown 出力','Export Markdown'));
  add('xv-history',xv('下载历史','下載記錄','ダウンロード履歴','Download history'));
}
function openDownloadHistory() {
  const types = downloadTypes();
  const box = xvDialog(xv('下载历史','下載記錄','ダウンロード履歴','Download history'),`
    <div class="xv-pair"><input class="BetterX-input" id="xv-dl-query" placeholder="${xv('作者或帖子 ID','作者或貼文 ID','作者・投稿 ID','Author or post ID')}">
    <select class="BetterX-select" id="xv-dl-type"><option value="">${uiText('全部')}</option>
    ${Object.entries(types).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
    <small>${xv('按媒体记录已交给浏览器的下载，无法确认是否写入磁盘。','記錄送交瀏覽器的下載，無法確認是否寫入磁碟。','ブラウザーへ渡した記録です。保存の成否は確認できません。','Shows browser handoffs, not confirmed disk writes.')}</small>
    <strong id="xv-dl-summary" aria-live="polite">…</strong><div id="xv-dl-list"></div>
    <button class="BetterX-btn" id="xv-dl-more" hidden>${xv('加载更多','載入更多','もっと見る','More')}</button>`,
    uiText('关闭'),()=>{}, {secondaryText:xv('清空历史','清空記錄','履歴を消去','Clear history'),onSecondary:()=>{
      if (!uiConfirm(xv('清空全部下载明细和已下载标记？不会删除文件。','清空下載記錄和標記？','履歴とダウンロード済みマークを消去しますか？','Clear all history and downloaded flags? Files are kept.'))) return;
      queueDbWrite(()=>dbPutSetting(downloadLedgerKey,[]));
      setSettingsPartial({downloadedPostIds:[]});
      scheduleDownloadUiRefresh();
    }});
  const query = box.querySelector('#xv-dl-query'), type = box.querySelector('#xv-dl-type');
  const summary = box.querySelector('#xv-dl-summary'), list = box.querySelector('#xv-dl-list');
  const more = box.querySelector('#xv-dl-more');
  readDownloadLedger().then(rows=>{
    if (!box.isConnected) return;
    const known = new Set(rows.filter(r=>!['screenshot','collage'].includes(r.type)).map(r=>r.id));
    rows.reverse();
    for (const id of [...state.settings.downloadedPostIds].reverse()) {
      if (!known.has(id)) rows.push({id,type:'legacy',author:getPostById(id)?.username || ''});
    }
    let found = [], offset = 0;
    function append() {
      for (const row of found.slice(offset,offset+40)) {
        const link = document.createElement('a');
        link.href = 'https://x.com/i/web/status/' + encodeURIComponent(row.id);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'xv-dl-row';
        const title = document.createElement('span'), detail = document.createElement('small');
        title.textContent = [types[row.type],row.index && '#'+row.index,row.ext?.toUpperCase(),row.zip && 'ZIP',
          row.author && '@'+row.author.replace(/^@/,''),row.times>1 && '×'+row.times].filter(Boolean).join(' · ');
        detail.textContent = [row.id,row.time && formatTime(row.time),row.bytes && formatDownloadBytes(row.bytes)].filter(Boolean).join(' · ');
        link.append(title,detail);
        list.append(link);
      }
      offset+=40;
      more.hidden = offset>=found.length;
    }
    function filter() {
      const q = query.value.trim().replace(/^@/,'').toLowerCase();
      found=rows.filter(r=>(!type.value || r.type===type.value) && (!q || r.id.includes(q) || r.author.toLowerCase().includes(q)));
      summary.textContent = xv('记录','記錄','件数','Records') + ' · ' + found.length;
      offset=0;
      list.replaceChildren();
      append();
    }
    more.onclick = append;
    query.oninput = filter;
    type.onchange = filter;
    filter();
  }).catch(()=>{summary.textContent=xv('读取失败','讀取失敗','読込失敗','Could not load history');});
}
