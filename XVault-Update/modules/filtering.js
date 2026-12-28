// Only undo local content filtering. Never modify ads or server responses.
const revealedPostIds = new Set(), filterNotices = new WeakMap();
let pauseEnds = 0, filterResumeTimer = 0;
function filterIsPaused() { return pauseEnds > now(); }
function refreshFilterButton() {
  const button = state.panelEl?.querySelector('[data-action="xv-filter"]');
  if (button) button.textContent = filterIsPaused() ? xv('已暂停','已暫停','一時停止中','Paused')
    : xv('内容过滤','內容過濾','フィルター','Filters');
}
function removeFilterNotice(article) {
  filterNotices.get(article)?.remove();
  filterNotices.delete(article);
}
function syncFilterNotice(article, id, handle, decision) {
  const old = filterNotices.get(article);
  if (!decision.hidden || !id || !article.isConnected || !state.settings.filterNotices) {
    if (old) removeFilterNotice(article);
    return;
  }
  const reason = decision.reasons.join(' · ');
  const key = JSON.stringify([id,handle,reason]);
  if (old?.dataset.key === key && old.nextElementSibling === article) return;
  removeFilterNotice(article);
  const el = document.createElement('div');
  el.className = 'xv-notice';
  el.dataset.key = key;
  const label = document.createElement('span');
  label.textContent = 'XVault · ' + (handle ? '@'+handle+' · ' : '') + reason;
  label.title = label.textContent;
  el.append(label);
  const add = (title, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = title;
    b.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      if (extractStatusIdFromUrl(getStatusLink(article)) !== id || !article.isConnected) return;
      action();
    };
    el.append(b);
  };
  add(xv('查看一次','查看一次','一度表示','Show once'), () => {
    revealedPostIds.add(id);
    if (revealedPostIds.size > 500) revealedPostIds.delete(revealedPostIds.values().next().value);
    captureArticle(article, getCurrentSourceInfo());
    updateAdultSpamCount();
  });
  if (/^[a-z0-9_]{1,15}$/.test(handle)) add(xv('信任作者','信任作者','信頼する','Trust author'), () => {
    const list = state.settings.adultSpamWhitelist || [];
    if (list.length >= 100) return showToast(xv('白名单已满','白名單已滿','上限です','Allowlist full'));
    setSettingsPartial({adultSpamWhitelist:uniqueStrings([...list,handle])});
    state.queuePageArticles?.();
    showToast('@' + handle + ' · ' + xv('已加入白名单','已加入白名單','許可済み','Added to allowlist'));
  });
  filterNotices.set(article,el);
  article.before(el);
}
function setFilterPause(paused) {
  clearTimeout(filterResumeTimer);
  pauseEnds = paused ? now() + 600000 : 0;
  if (paused) filterResumeTimer = setTimeout(()=>setFilterPause(false),600000);
  applyAdultSpamFiltering();
  if (paused) state.queuePageArticles?.();
  refreshFilterButton();
}
function openFilterControls() {
  const paused = filterIsPaused();
  const box = xvDialog(xv('内容过滤','內容過濾','フィルター','Content filters'), `
    <label class="xv-check"><input id="xv-notices" type="checkbox" ${state.settings.filterNotices?'checked':''}>
      ${xv('在被过滤处显示原因和操作','顯示原因和操作','理由と操作を表示','Show reasons and controls in the feed')}</label>
    <small>${xv('仅对本地内容净化生效。查看一次仅限此标签页，信任作者会加入白名单。','僅限本地內容淨化。信任作者會加入白名單。','このタブで一時的に再表示。信頼すると許可リストに追加。','Local content filters only. Show once lasts for this tab. Trust adds the author to the allowlist.')}</small>`,
    paused ? xv('恢复过滤','恢復過濾','再開','Resume filters') : xv('暂停 10 分钟','暫停 10 分鐘','10分停止','Pause for 10 min'),
    () => setFilterPause(!paused), {
      secondaryText:uiText('关闭'),
      tertiaryText:revealedPostIds.size ? xv('重置临时查看','重設暫時查看','一時表示を解除','Reset exceptions') : '',
      onTertiary:()=>{revealedPostIds.clear();applyAdultSpamFiltering();}
    });
  box.querySelector('#xv-notices').onchange = e=>setSettingsPartial({filterNotices:e.target.checked});
  box.parentNode.querySelector('[data-dialog-choice="primary"]').disabled = !adultSpamFilteringEnabled() && !paused;
}
