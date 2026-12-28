// Decode sequentially and close full-size bitmaps before requesting the next image.
async function collageSource(item, signal, budget) {
  const url = safeHttpsUrl(item.url,['pbs.twimg.com']);
  if (!url || item.mediaType !== 'image') throw Error('Invalid photo');
  const blob = await fetchBlobWithRetry(url,{signal});
  signal.throwIfAborted();
  if (!blob.size || blob.size > 24*1024*1024) throw Error('Photo size limit');
  const type = screenshotImageType(new Uint8Array(await blob.slice(0,32).arrayBuffer()),blob.type);
  if (!['image/jpeg','image/png','image/webp','image/avif'].includes(type)) throw Error('Unexpected photo format');
  const source = await createImageBitmap(blob);
  try {
    signal.throwIfAborted();
    const {width:w,height:h} = source;
    const scale = Math.min(1,3072/Math.max(w,h),Math.sqrt(budget/(w*h)));
    const tile = document.createElement('canvas');
    tile.width=Math.max(1,Math.round(w*scale));
    tile.height=Math.max(1,Math.round(h*scale));
    tile.getContext('2d').drawImage(source,0,0,tile.width,tile.height);
    return tile;
  } finally { source.close(); }
}
function composePhotos(photos,layout,gap,pixels) {
  const grid = layout==='grid', vertical = layout==='vertical';
  const cols = Math.ceil(Math.sqrt(photos.length));
  const maxW = Math.max(...photos.map(p=>p.width)), maxH = Math.max(...photos.map(p=>p.height));
  const cell = Math.max(maxW,maxH);
  let width=0, height=0;
  const boxes = photos.map((photo,i)=>{
    const ratio = grid ? cell/Math.max(photo.width,photo.height) : vertical ? maxW/photo.width : maxH/photo.height;
    const w = photo.width*ratio, h = photo.height*ratio;
    const x = grid ? (i%cols)*(cell+gap)+(cell-w)/2 : vertical ? 0 : width;
    const y = grid ? Math.floor(i/cols)*(cell+gap)+(cell-h)/2 : vertical ? height : 0;
    if (vertical) height+=h+gap;
    else width+=w+gap;
    return {photo,x,y,w,h};
  });
  if (grid) {
    width=cols*(cell+gap)-gap;
    height=Math.ceil(photos.length/cols)*(cell+gap)-gap;
  } else if (vertical) { width=maxW; height-=gap; }
  else { height=maxH; width-=gap; }
  const scale = Math.min(1,8192/Math.max(width,height),Math.sqrt(pixels/(width*height)));
  const out = document.createElement('canvas');
  out.width=Math.max(1,Math.floor(width*scale));
  out.height=Math.max(1,Math.floor(height*scale));
  const ctx=out.getContext('2d',{alpha:false});
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,out.width,out.height);
  ctx.imageSmoothingQuality='high';
  for(const {photo,x,y,w,h} of boxes) {
    const left=Math.round(x*scale), top=Math.round(y*scale);
    ctx.drawImage(photo,left,top,Math.round((x+w)*scale)-left,Math.round((y+h)*scale)-top);
  }
  return out;
}
function enhanceMediaPicker({overlay,items,inputs,update,finish,id,author,known}) {
  const grid=overlay.querySelector('.BetterX-media-picker-grid');
  const onlyNew=document.createElement('button');
  onlyNew.className='BetterX-btn';
  onlyNew.type='button';
  onlyNew.dataset.xvNew='';
  onlyNew.textContent=xv('仅选未下载','只選未下載','未取得のみ','Unsaved only');
  const downloaded=items.map(item=>known.has(mediaIdentity(item)));
  if(downloaded.some(Boolean)) {
    overlay.querySelector('[data-media-toggle]').before(onlyNew);
    onlyNew.onclick=()=>{inputs.forEach((input,i)=>{input.checked=!downloaded[i];});update();};
    inputs.forEach((input,i)=>{
      if(!downloaded[i]) return;
      const caption=input.parentElement.querySelector('.BetterX-media-picker-caption');
      caption.textContent+=' ✓';
      caption.title=xv('已下载','已下載','取得済み','Downloaded');
    });
  }
  if(items.filter(item=>item.mediaType==='image').length<2) return {update(){},close(){}};
  const options=document.createElement('div');
  options.className='xv-stitch';
  options.innerHTML=`<select class="BetterX-select" aria-label="Layout" id="xv-layout">
    <option value="vertical">${xv('纵向','縱向','縦','Vertical')}</option>
    <option value="horizontal">${xv('横向','橫向','横','Horizontal')}</option>
    <option value="grid">${xv('网格','網格','グリッド','Grid')}</option></select>
    <select class="BetterX-select" aria-label="Format" id="xv-format"><option>PNG</option><option>JPEG</option></select>
    <label><input type="checkbox" id="xv-gap">${xv('留白','留白','余白','Gap')}</label>
    <button type="button" class="BetterX-btn" id="xv-preview"></button>`;
  const preview=document.createElement('div'), info=document.createElement('small');
  preview.className='xv-photo-preview';
  info.setAttribute('role','status');
  grid.after(options,preview,info);
  const btn=options.querySelector('button'), layout=options.querySelector('#xv-layout');
  const format=options.querySelector('#xv-format'), gap=options.querySelector('#xv-gap');
  const confirm=overlay.querySelector('[data-media-confirm]');
  const selected=()=>items.filter((item,i)=>inputs[i].checked && item.mediaType==='image');
  const toolbar=overlay.querySelector('.BetterX-media-picker-toolbar');
  let output=null, controller=null;
  const cleanup=()=>{
    controller?.abort();
    controller=null;
    if(output) output.width=output.height=0;
    output=null;
    preview.replaceChildren();
  };
  const sync=()=>{
    const count=selected().length;
    btn.disabled=count<2 || count>9;
    btn.textContent=xv('拼图预览','拼圖預覽','プレビュー','Preview')+' ('+count+')';
    info.textContent=btn.disabled ? xv('请选择 2–9 张图片','請選 2–9 張圖片','画像を2–9枚選択','Select 2–9 photos') : '';
  };
  const reset=()=>{
    cleanup();
    toolbar.style.display=grid.style.display='';
    for (const el of [layout,gap,format]) el.disabled=false;
    confirm.textContent='';
    confirm.onclick=null;
    update();
    btn.focus();
  };
  btn.onclick=async()=>{
    if(controller) { reset(); return; }
    const photos=selected();
    if(photos.length<2 || photos.length>9) return;
    controller=new AbortController();
    const {signal}=controller;
    const tiles=[];
    const pixels=isMobileBadgeViewport()?6000000:12000000;
    try {
      toolbar.style.display=grid.style.display='none';
      for(const el of [layout,gap,format]) el.disabled=true;
      btn.textContent=xv('返回选择','返回選擇','戻る','Back');
      confirm.disabled=true;
      confirm.textContent=xv('保存拼图','儲存拼圖','保存','Save collage');
      for (const item of photos) {
        info.textContent=(tiles.length+1)+' / '+photos.length+' …';
        tiles.push(await collageSource(item,signal,pixels/photos.length));
        signal.throwIfAborted();
      }
      output=composePhotos(tiles,layout.value,gap.checked?12:0,pixels);
      preview.append(output);
      info.textContent=output.width+' × '+output.height+' px · '+format.value;
      confirm.disabled=false;
      confirm.onclick=()=>{
        confirm.disabled=true;
        const ext=format.value==='PNG'?'png':'jpg';
        output.toBlob(blob=>{
          if(signal.aborted) return;
          if(!blob) {reset();info.textContent=xv('编码失败','編碼失敗','変換失敗','Encoding failed');return;}
          saveBlob(blob,'XVault-'+id+'-'+layout.value+'.'+ext);
          logDownloads(id,author,[{type:'collage',key:['collage',layout.value,gap.checked,ext,photos.map(mediaIdentity).join(',')].join('/'),ext,bytes:blob.size}]);
          finish(null);
        },ext==='png'?'image/png':'image/jpeg',0.94);
      };
    } catch (error) {
      if(signal.aborted) return;
      reset();
      info.textContent=xv('拼图失败，请检查图片或减少数量后重试。','拼圖失敗，請減少圖片重試。','画像を減らして再試行してください。','Check photos or try fewer images.');
    } finally { for (const tile of tiles) tile.width=tile.height=0; }
  };
  return {update:sync, close:cleanup, active:()=>!!controller};
}
function installMediaStyles() {
  addStyle(`
    .xv-dl-row {display:grid;gap:3px;text-decoration:none;padding:9px 4px;color:var(--xv-text);border-bottom:1px solid var(--xv-border);overflow-wrap:anywhere}
    .xv-dl-row:hover {background:var(--xv-chip-bg)}
    #BetterX-media-picker .BetterX-media-picker {box-sizing:border-box}
    #BetterX-media-picker .BetterX-media-picker-toolbar {flex-wrap:wrap;gap:6px}
    .xv-stitch {display:flex;align-items:center;flex-wrap:wrap;gap:7px;padding:10px 0}
    .xv-stitch label {display:flex;gap:3px;align-items:center}
    .xv-stitch .BetterX-select {width:auto;min-width:0;padding:5px}
    .xv-stitch button {margin-left:auto}
    .xv-photo-preview {min-height:0;display:grid;place-items:center}
    .xv-photo-preview canvas {max-width:100%;max-height:36dvh;object-fit:contain}
    .xv-photo-preview+small {color:var(--xv-muted);margin-top:4px}
    #BetterX-menu {max-height:65dvh;overflow:auto}
  `);
}
