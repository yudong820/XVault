// Remember a few IDs and offsets, never post bodies. Restores only start on request.
const readingStore = 'xvault_reading_marks_v1';
let readingSaveTimer = 0, markRestoreTimer = 0, markDeadline = 0;
const readingDefaults = {entries:[], enabled:true};
function readMarks() {
  try {
    const value = typeof GM_getValue === 'function' ? GM_getValue(readingStore, null)
      : JSON.parse(localStorage.getItem(readingStore));
    if (Array.isArray(value?.entries)) return value;
  } catch {}
  return {...readingDefaults, entries:[]};
}
function writeMarks(data) {
  try {
    if (typeof GM_setValue === 'function') GM_setValue(readingStore, data);
    else localStorage.setItem(readingStore, JSON.stringify(data));
    return true;
  } catch { return false; }
}
function readingKey() {
  const {type} = getCurrentSourceInfo();
  if (['compose','thread','page','notifications'].includes(type) || state.settings.skipSources.includes(type)) return '';
  const tab = ['search','profile'].includes(type) ? getActiveTabText() : '';
  const params = new URLSearchParams(location.search);
  return JSON.stringify([getCurrentViewerId() || 'guest', type, location.pathname, tab,
    type === 'search' ? [params.get('q'),params.get('f')] : null]);
}
function markRows() {
  const root = getLayoutElements().primary || document.querySelector('main');
  if (!root) return [];
  return [...root.querySelectorAll('article')].filter(a => !a.closest(EMBEDDED_POST_FRAME + ', [role="dialog"], #layers, #BetterX-root')
    && !a.parentElement?.closest('article'))
    .map(a => ({el:a, id:extractStatusIdFromUrl(getStatusLink(a)), rect:a.getBoundingClientRect()}))
    .filter(r=>r.id && r.rect.height > 0 && r.rect.width > 0);
}
function saveReadingMark(manual = false) {
  clearTimeout(readingSaveTimer);
  readingSaveTimer = 0;
  const data = readMarks();
  if (!manual && (!data.enabled || markRestoreTimer || window.scrollY < 40)) return false;
  const key = readingKey();
  if (!key) return false;
  const rows = markRows(), i = rows.findIndex(r=>r.rect.bottom > 72 && r.rect.top < innerHeight);
  if (i < 0) return false;
  const anchor = rows[i];
  const mark = {key, manual, id:anchor.id, top:Math.round(anchor.rect.top), time:now(),
    neighbors:[i+1,i-1,i+2,i-2].map(n=>rows[n]?.id).filter(Boolean)};
  data.entries = [mark, ...data.entries.filter(m=>m.key !== key || m.manual !== manual)].slice(0,100);
  return writeMarks(data);
}
function cancelMarkRestore() {
  clearTimeout(markRestoreTimer);
  markRestoreTimer = 0;
}
function restoreReadingMark(mark) {
  if (!mark || mark.key !== readingKey()) return;
  togglePanel(false);
  cancelMarkRestore();
  clearTimeout(readingSaveTimer);
  readingSaveTimer = 0;
  markDeadline = now() + 2200;
  const locate = () => {
    markRestoreTimer = 0;
    if (readingKey() !== mark.key || document.hidden) return;
    const rows = markRows(), exact = rows.find(r=>r.id===mark.id);
    if (exact) {
      const offset = Math.min(innerHeight - 60, Math.max(80 - exact.rect.height, mark.top));
      window.scrollBy({top:exact.rect.top-offset, behavior:'instant'});
      exact.el.animate?.([{outline:'2px solid #1d9bf0'},{outline:'2px solid transparent'}],{duration:1300});
      showToast(xv('已回到阅读位置','已回到閱讀位置','位置を復元しました','Reading position restored'));
      return;
    }
    if (now() < markDeadline) {
      markRestoreTimer = setTimeout(locate, 300);
      return;
    }
    const beside = mark.neighbors?.map(id=>rows.find(r=>r.id===id)).find(Boolean);
    const open = () => {
      if (/^\d{1,30}$/.test(mark.id)) window.open('https://x.com/i/web/status/' + mark.id, '_blank','noopener,noreferrer');
    };
    showBetterXDialog({
      title:xv('原帖尚未加载','原貼文尚未載入','未読み込み','Post not loaded'),
      bodyHtml:xv('时间线内容可能已变化，未自动跳转。','時間線可能已變更。','タイムラインが変わった可能性があります。','The timeline may have changed.'),
      primaryText:beside ? xv('定位相邻帖','定位相鄰貼文','近くへ','Go to nearby post') : uiText('打开'),
      onPrimary:beside ? () => restoreReadingMark({...mark,id:beside.id,top:80,neighbors:[]}) : open,
      ...(beside ? {tertiaryText:uiText('打开'),onTertiary:open} : {})
    });
  };
  locate();
}
function openReadingMark() {
  const key = readingKey(), data = readMarks(), marks = data.entries.filter(m=>m.key===key);
  const title = xv('阅读位置','閱讀位置','読書位置','Reading position');
  const box = xvDialog(title, `<label class="xv-check"><input type="checkbox" id="xv-auto-mark" ${data.enabled?'checked':''}>
    ${xv('停止滚动后自动记忆','停止捲動後自動記憶','自動で記録','Save automatically after scrolling')}</label>
    <div id="xv-marks"></div>
    <small>${key ? xv('按账号和时间线保存，记录点可在刷新后使用。','依帳號和時間線儲存。','アカウントとタイムラインごとに保存。','Saved separately for each account and timeline.')
      : xv('请在允许记录的时间线上使用。','請在允許記錄的時間線使用。','タイムラインを開いてください。','Open a timeline that allows recording.')}</small>`,
    xv('标记当前位置','標記目前位置','現在位置を保存','Mark current position'), () => showToast(saveReadingMark(true)
      ? xv('已标记','已標記','保存しました','Saved') : xv('没有可标记的帖子','沒有可標記的貼文','投稿がありません','No post to mark')),
    {secondaryText:uiText('关闭'),tertiaryText:marks.length ? xv('清除位置','清除位置','消去','Clear marks') : '',
      onTertiary:()=>{const latest=readMarks();writeMarks({...latest,entries:latest.entries.filter(m=>m.key!==key)});}});
  box.querySelector('#xv-auto-mark').onchange = e => writeMarks({...readMarks(),enabled:e.target.checked});
  box.parentNode.querySelector('[data-dialog-choice="primary"]').disabled = !key;
  for (const mark of marks) {
    const button = document.createElement('button');
    button.className = 'BetterX-btn xv-resume';
    button.textContent = (mark.manual ? xv('回到标记','回到標記','マークへ','Return to mark')
      : xv('上次阅读','上次閱讀','前回の位置','Resume reading')) + ' · ' + formatTime(mark.time);
    button.onclick = () => { closeBetterXDialog(); restoreReadingMark(mark); };
    box.querySelector('#xv-marks').append(button);
  }
}
function installReadingMarks() {
  window.addEventListener('scroll', () => {
    clearTimeout(readingSaveTimer);
    if (document.hidden || markRestoreTimer) { readingSaveTimer = 0; return; }
    readingSaveTimer = setTimeout(() => saveReadingMark(), 500);
  }, {passive:true});
  const flush = () => { if (readingSaveTimer) saveReadingMark(); };
  window.addEventListener('pagehide', () => { flush(); cancelMarkRestore(); });
  document.addEventListener('visibilitychange', () => {if (document.hidden) flush();});
}
