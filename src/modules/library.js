const tagPalette = ['#1975c6','#008677','#9b55bf','#ba4a60','#ae6514','#607488'];
function normalizeFavoriteTags(tags) {
  const seen = new Set(), result = [];
  if (!Array.isArray(tags)) return result;
  for (const t of tags.slice(0,100)) {
    const name = (typeof t?.name === 'string' ? t.name : '').replace(/["\r\n,，]/g,' ').trim().slice(0,32).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    result.push({name, color:tagPalette.includes(t.color) ? t.color : tagPalette[0]});
    if (result.length >= 24) break;
  }
  return result;
}
function tagChip(tag) {
  const name = escapeHtml(tag.name);
  return `<span class="xv-tag" style="--label:${tagPalette.includes(tag.color) ? tag.color : tagPalette[0]}" title="${name}">${name}</span>`;
}
function favoriteCatalog() {
  const map = new Map();
  for (const p of state.posts) if (p.favorite) for (const t of p.favoriteTags || []) {
    const key = t.name.toLowerCase();
    if (!map.has(key)) map.set(key, {...t, count:0});
    map.get(key).count++;
  }
  return [...map.values()].sort((a,b) => b.count - a.count || a.name.localeCompare(b.name));
}
function tagOptions() {
  return favoriteCatalog().map(t => `<option value="tag:${escapeHtml(t.name)}">${escapeHtml(t.name)} · ${t.count}</option>`).join('');
}
function runVaultQuery(q) {
  if (q.trim().length > 500) return showToast(xv('查询请限制在 500 字以内','查詢上限 500 字','500文字まで','Limit the query to 500 characters'));
  state.searchEl.value = state.searchQuery = q.trim();
  state.vaultToolbarEl.open = true;
  setSettingsPartial({quickFilterOpen:true});
}
function openVaultQuery() {
  const box = xvDialog(xv('组合搜索','組合搜尋','詳細検索','Advanced search'), `
    <label>${xv('关键词或查询语句','關鍵詞或查詢','キーワード・検索式','Keywords or query')}
      <input id="xv-query" class="BetterX-input" maxlength="500" placeholder='from:alice has:video -is:opened'></label>
    <div class="xv-pair"><label>${xv('作者账号','作者帳號','アカウント','Author')}
      <input id="xv-from" class="BetterX-input" placeholder="@alice" maxlength="16"></label>
      <label>${xv('包含内容','包含內容','種類','Contains')}<select id="xv-has" class="BetterX-select">
      <option value="">${uiText('全部')}</option><option value="image">${uiText('图片')}</option>
      <option value="video">${uiText('视频')}</option><option value="note">${uiText('备注')}</option></select></label></div>
    <div class="xv-pair"><label>${xv('抓取日期起','擷取日期起','取得開始日','Captured since')}<input id="xv-since" class="BetterX-input" type="date"></label>
      <label>${xv('截止日期（不含）','截止日期（不含）','終了日（含まず）','Before (exclusive)')}<input id="xv-until" class="BetterX-input" type="date"></label></div>
    <label>${xv('收藏标签','收藏標籤','タグ','Favorite tag')}<select class="BetterX-select" id="xv-tag-filter">
      <option value="">${uiText('全部')}</option><option value=":">${xv('待整理','待整理','未分類','Untagged')}</option>${tagOptions()}</select></label>
    <small>${xv('各条件同时满足，并叠加快速筛选。双引号匹配短语，减号排除。','條件同時生效，雙引號搜尋片語，減號排除。','条件は AND。引用符でフレーズ、マイナスで除外。','All terms and quick filters apply. Quote phrases, use - to exclude.')}<br>is:favorite · is:unread · -has:image · tag:"Travel"</small>`,
    xv('搜索','搜尋','検索','Search'), b => {
      const field = key => b.querySelector('#xv-' + key).value.trim();
      const parts = [field('query')];
      for (const k of ['from','since','until','has']) if (field(k)) parts.push(k + ':' + field(k));
      const tag = field('tag-filter');
      if (tag) parts.push(tag === ':' ? 'is:untagged' : 'tag:"' + tag.slice(4) + '"');
      runVaultQuery(parts.join(' '));
    }, {tertiaryText:xv('清空搜索','清空搜尋','検索を消去','Clear search'), onTertiary:()=>runVaultQuery('')});
  box.querySelector('#xv-query').value = state.searchQuery || '';
  const submit = box.parentNode.querySelector('[data-dialog-choice="primary"]');
  box.oninput = () => {
    const from = box.querySelector('#xv-from').value.trim(), start = box.querySelector('#xv-since').value;
    const end = box.querySelector('#xv-until').value;
    submit.disabled = !!((from && !/^@?[\w]{1,15}$/.test(from)) || (end && start && end <= start));
  };
  box.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit.click(); } };
}
// Read each post again inside one transaction so batch labeling does not overwrite newer notes.
async function writeFavoriteTags(ids, transform, batch) {
  const saved = [];
  let full = 0;
  const failures = state.dbWriteFailureVersion;
  await queueDbWrite(async () => {
    await dbWrite(POSTS_STORE, store => {
      for (const id of ids) {
        const req = store.get(id);
        req.onsuccess = () => {
          const post = req.result;
          if (!post || (batch && !post.favorite)) return;
          const wanted = transform(normalizeFavoriteTags(post.favoriteTags));
          if (new Set(wanted.map(t=>t.name.toLowerCase())).size > 24) { full++; return; }
          const favoriteTags = normalizeFavoriteTags(wanted);
          const item = {...post, favorite:true, favoriteTags};
          store.put(item);
          saved.push(item);
        };
      }
    });
    for (const item of saved) {
      const i = getPostIndexById(item.id);
      if (i >= 0) state.posts[i] = {...state.posts[i],favorite:true,favoriteTags:item.favoriteTags};
    }
    publishCrossTabChange('posts-reload');
    refreshUI({keepScroll:true});
  });
  const ok = failures === state.dbWriteFailureVersion && saved.length;
  if (full) return showToast(xv('已跳过超出 24 个标签的收藏','已略過超出上限的收藏','上限超過でスキップ','Skipped over tag limit') + ' · ' + full);
  showToast(ok ? xv('已更新收藏','已更新收藏','更新済み','Updated favorites') + ' · ' + saved.length
    : xv('未保存，请刷新重试','未儲存，請重新整理','保存できませんでした','Could not save. Please refresh.'));
}
function editFavoriteTags(id) {
  const batch = !id, post = id && getPostById(id);
  const ids = batch ? filterPosts(state.posts).filter(p => p.favorite).map(p=>p.id) : [id];
  const catalog = favoriteCatalog();
  const box = xvDialog(batch ? xv('批量整理收藏','批次整理收藏','一括編集','Organize favorites') : xv('收藏标签','收藏標籤','タグ','Favorite tags'), `
    <small>${batch ? xv('仅处理当前筛选中的收藏','僅套用至篩選中的收藏','絞り込んだお気に入り','Matching favorites only') + ' · ' + ids.length
      : xv('保存会同时收藏此帖。移除全部标签可留空。','儲存時加入收藏，可留空。','保存するとお気に入りに追加されます。','Saving also favorites this post. Leave blank for no tags.')}</small>
    ${batch ? `<select id="xv-tag-op" class="BetterX-select">
      <option value="add">${xv('添加或更新颜色','新增或更新顏色','追加・色変更','Add or recolor')}</option>
      <option value="remove">${xv('移除指定标签','移除指定標籤','タグを削除','Remove selected tags')}</option></select>` : ''}
    <label>${xv('标签名（逗号分隔，最多 24 个，每个 32 字）','標籤名，以逗號分隔','カンマ区切り','Comma-separated tags')}
      <input class="BetterX-input" id="xv-labels" maxlength="820" placeholder="Travel, Design"></label>
    <div class="xv-colors">${tagPalette.map((c,i)=>`<button type="button" aria-label="${i+1}" aria-pressed="${!i}" style="background:${c}" data-color="${c}"></button>`).join('')}</div>
    <div class="xv-catalog"></div>`, uiText('保存'), b => {
      const picked = readNames();
      const removing = batch && b.querySelector('#xv-tag-op').value === 'remove';
      const keys = new Set(picked.map(t=>t.name.toLowerCase()));
      writeFavoriteTags(ids, old => {
        if (!batch) return picked;
        if (removing) return old.filter(t=>!keys.has(t.name.toLowerCase()));
        const updated = old.map(t=>color && keys.has(t.name.toLowerCase()) ? {...t,color} : t);
        return [...updated,...picked];
      }, batch);
    }, batch ? {tertiaryText:xv('待整理','待整理','未分類','Untagged'),onTertiary:()=>runVaultQuery('is:untagged')} : {});
  const input = box.querySelector('#xv-labels');
  const current = post?.favoriteTags || [];
  input.value = current.map(t=>t.name).join(', ');
  let color = null;
  if (current.length) box.querySelectorAll('[data-color]').forEach(button=>{
    button.setAttribute('aria-pressed',String(current.every(t=>t.color===button.dataset.color)));
  });
  const colors = new Map([...catalog,...current].map(t=>[t.name.toLowerCase(),t.color]));
  const readNames = () => normalizeFavoriteTags(input.value.split(/[,，]/).map(name=>({
    name, color:color || colors.get(name.trim().toLowerCase())
  })));
  const submit = box.parentNode.querySelector('[data-dialog-choice="primary"]');
  input.oninput = () => {
    const names = input.value.split(/[,，]/).map(n=>n.trim()).filter(Boolean);
    submit.disabled = !ids.length || (batch && !readNames().length) || names.length > 24 || names.some(n=>n.length>32 || n.includes('"'));
  };
  input.oninput();
  box.querySelectorAll('[data-color]').forEach(button => button.onclick = () => {
    color = button.dataset.color;
    box.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  });
  const list = box.querySelector('.xv-catalog');
  for (const tag of catalog) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = tagChip(tag);
    button.onclick = () => {
      const tags = readNames(), has = tags.some(t=>t.name.toLowerCase()===tag.name.toLowerCase());
      input.value = (has ? tags.filter(t=>t.name.toLowerCase()!==tag.name.toLowerCase()) : [...tags,tag]).map(t=>t.name).join(', ');
      input.oninput();
    };
    list.append(button);
  }
}
