"""Offline XVault regression checks. Run with Python + Playwright Chromium."""
from pathlib import Path
import tempfile
import os
import json
import struct
import zipfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
source = (root/'XVault.user.js').read_text('utf-8-sig')
source = source.replace('waitForPageReady();\n})();','''window.bx={state,refreshUI,togglePanel,setSettingsPartial,filterPosts,rebuildPostIndex,
    dbGetAllPosts,openDb,POSTS_STORE,markPostsRead,readingTracks,vaultWindow,perfStats,getPostById,scanArticles,isSessionApiUrl,
    buildPostExportBlob,sanitizeImportedPost,mergeImportedPost,readMarks,readingKey,restoreReadingMark,filterIsPaused,
    restoring:()=>!!markRestoreTimer,XV_BUILD,showDownloadMediaPicker,handleDownloadClick,startDownloadJob,
    logDownloads,readDownloadLedger};
    waitForPageReady();\n})();''')
def run(browser):
    context=browser.new_context(locale='zh-CN',service_workers='block',viewport={'width':1280,'height':910})
    page=context.new_page()
    errors=[]
    page.on('pageerror', lambda e: (errors.append(str(e)),print('ERROR',e.stack[:450],flush=True)))
    page.route('**/*',lambda r:r.fulfill(status=200,content_type='text/html',body='<html lang="zh-CN"><body><main data-testid="primaryColumn"><section id="feed"></section></main></body></html>') if r.request.url=='https://x.com/home' else r.abort())
    page.set_default_timeout(4500)
    ev, wait, until = page.evaluate, page.wait_for_timeout, page.wait_for_function
    def load():
        page.goto('https://x.com/home')
        ev("""() => {
          window.GM_getValue=(key,fallback)=>JSON.parse(localStorage.getItem(key))??fallback;
          window.GM_setValue=(key,value)=>localStorage.setItem(key,JSON.stringify(value)); window.GM_registerMenuCommand=()=>{};
          window.add=(id,h=100)=>{
            const a=document.createElement('article');
            a.style.height=h+'px';a.dataset.testid='tweet';a.id='a'+id;
            a.innerHTML='<div data-testid="User-Name"><a href="/abc"><span>Test Author</span></a><a href="/abc/status/'+id+'"><time>12m</time></a></div><div data-testid="tweetText">Post '+id+' hello</div><div role="group"><button data-testid="like">1</button></div>';
            feed.appendChild(a);
          };
        }""")
        page.add_script_tag(content=source)
        until('window.bx && bx.state.observer && bx.state.settingsLoaded')
        ev('window.s=bx.state;window.get=bx.getPostById')
    def snap(name):
        if not os.environ.get('XVAULT_SCREENSHOTS'):
            return
        page.locator('#BetterX-panel').screenshot(path=str(Path(tempfile.gettempdir())/('bx-'+name+'.png')))
    load()
    assert ev("bx.isSessionApiUrl('https://x.com/i/api/test') && !bx.isSessionApiUrl('https://example.com/i/api/test') && !bx.isSessionApiUrl('http://x.com/i/api/test')")
    wait(750)
    ev("""() => {
      s.settings.maxPosts=5000; const now=Date.now();
      s.posts=Array.from({length:5000},(_,i)=>({id:String(100000+i),displayName:['大海边的猫','X News','星空摄影 · Forest','Renee','Arctic','远山'][i%6],
        username:'@test',url:'https://x.com/test/status/'+(100000+i),text:(i%11===0?'special ':'')+['今天走过了北边的老城区，路边的咖啡馆又开门了。','A new perspective on how to build better interfaces.','从山顶看日出，云海翻涌，远方的山脉若隐若现。'][i%3]+i,
        pinned:i===3,favorite:i===6,hasImage:i%3===2,clicked:i%4===0,qualifiedAt:i%4===1?now:0,
        sourceLabel:'Home',lastCapturedAt:now-i*1200000,firstCapturedAt:now-i*1200000}));
      bx.rebuildPostIndex();
      bx.togglePanel(true);
    }""")
    wait(250)
    assert ev("s.panelEl.querySelector('.BetterX-title-main').textContent.trim()==='XVault'")
    print('panel',ev('[s.panelEl.id,s.panelOpen,s.listEl.clientHeight,s.settings.vaultView,s.listEl.children.length,s.listEl.scrollHeight,bx.vaultWindow.offsets.at(-1)]'),flush=True)
    assert ev("!s.vaultToolbarEl.open && document.querySelectorAll('.BetterX-compact-row').length>0 && s.listEl.children.length<40")
    assert ev("Math.abs(s.listEl.scrollHeight-bx.vaultWindow.offsets.at(-1))<3")
    snap('compact')
    page.locator('.BetterX-day').first.click()
    assert ev("!s.listEl.querySelector('[data-id=\"100003\"]')")
    page.locator('.BetterX-day').first.click()
    page.locator('.BetterX-compact-row').first.click()
    wait(200)
    snap('card')
    page.locator('[data-action="edit-note"]').first.click()
    page.locator('.BetterX-note-input').fill("测试草稿")
    ev("window.editor = s.listEl.querySelector('.BetterX-note-input'); bx.refreshUI({keepScroll:true})")
    assert ev("editor === s.listEl.querySelector('.BetterX-note-input')")
    ev("s.listEl.scrollTop=s.listEl.scrollHeight")
    until("s.listEl.querySelector('[data-id=\"104999\"]')")
    assert ev('s.listEl.children.length<40')
    assert ev("s.listEl.querySelector('.BetterX-note-input').value==='测试草稿'")
    ev('s.listEl.scrollTop=0')
    wait(150)
    page.locator('[data-action="cancel-note"]').first.click()
    page.locator('#BetterX-vault-toolbar summary').first.click()
    wait(100)
    snap('toolbar')
    ev("s.listEl.scrollTop=24500")
    wait(150)
    anchor=ev("Array.from(s.listEl.children).find(el=>el.matches('.BetterX-item') && el.getBoundingClientRect().bottom>s.listEl.getBoundingClientRect().top).dataset.id")
    page.select_option('#BetterX-list-mode','full')
    wait(250)
    assert ev("id=>Array.from(s.listEl.children).some(el=>el.dataset.id===id && el.getBoundingClientRect().bottom>s.listEl.getBoundingClientRect().top && el.getBoundingClientRect().top<s.listEl.getBoundingClientRect().bottom)",anchor)
    assert ev("s.settings.vaultView==='full' && !s.listEl.querySelector('.BetterX-compact-row')")
    ev('s.listEl.scrollTop=s.listEl.scrollHeight')
    wait(350)
    print('full',ev('[s.listEl.children.length,s.listEl.scrollHeight,s.listEl.lastElementChild.dataset.id]'))
    page.select_option('#BetterX-list-mode','compact')
    ev("s.searchQuery='special';bx.refreshUI()")
    until("s.lastFilteredCount===455")
    print('worker',ev("bx.perfStats"),flush=True)
    assert ev('bx.perfStats.worker')
    ev("s.searchQuery='from:test has:image -is:opened special';bx.refreshUI()")
    until("s.lastFilteredCount===bx.filterPosts(s.posts).length && s.lastFilteredCount>100 && s.lastFilteredCount<130")
    assert ev('bx.perfStats.worker')
    ev("s.searchQuery='noneXYZ'; bx.refreshUI(); s.searchQuery='special'; bx.refreshUI();")
    wait(200)
    assert ev("s.lastFilteredCount===455")
    ev("bx.togglePanel(false); window.Worker=class {constructor(){throw Error('disabled')}};s.searchQuery='special';bx.togglePanel(true)")
    assert ev("s.lastFilteredCount===455 && !bx.perfStats.worker")
    ev("bx.togglePanel(false);s.searchQuery='';s.posts=[];bx.rebuildPostIndex();add(1)")
    until("get('1')")
    assert not ev("get('1').qualifiedAt")
    until("get('1').qualifiedAt")
    ev("add(2)")
    until("get('2')")
    ev("bx.markPostsRead(['2']);a2.querySelector('[data-testid=tweetText]').click()")
    assert ev("get('2').manualRead && !get('2').clicked")
    ev("feed.replaceChildren();bx.setSettingsPartial({recordMode:'viewed'});add(3)")
    wait(350)
    ev('a3.remove();add(4)')
    until("get('4')?.qualifiedAt")
    assert not ev("get('3')")
    ev("add(5);Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
    wait(1000)
    assert not ev("get('5')")
    ev("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    until("get('5')?.qualifiedAt")
    ev("feed.replaceChildren();bx.setSettingsPartial({recordMode:'opened'});add(6)")
    wait(1000)
    assert not ev("get('6')")
    ev("a6.querySelector('[data-testid=tweetText]').click();history.pushState({},'','/abc/status/6')")
    until("get('6')?.clicked")
    ev("feed.replaceChildren();history.pushState({},'','/home');bx.setSettingsPartial({recordMode:'all'});add(7)")
    until("get('7')")
    wait(360)
    ev("a7.remove();add(8)")
    until("get('8')")
    wait(320)
    ev("window.dispatchEvent(new Event('scroll'));a8.remove()")
    wait(650)
    assert ev("get('7').flashLost && !get('8').flashLost && !get('6').flashLost")
    assert ev("bx.perfStats.scans===1")
    print('history passed',ev("bx.perfStats"))
    # Reuse a single element for a new ID, as X does when recycling rows.
    ev("add(9);")
    until("get('9')")
    wait(340)
    ev("a9.querySelector('time').parentNode.href='/abc/status/10'")
    until("get('10')?.qualifiedAt")
    assert ev("!get('9').qualifiedAt && !get('9').flashLost")
    ev("a9.remove(); add(11,2200)")
    until("get('11')?.qualifiedAt")
    ev("a11.remove();add(12)")
    until("get('12')")
    wait(300)
    ev("a12.remove();history.pushState({},'','/abc/status/99');add(99)")
    wait(800)
    assert ev("!get('12').flashLost && !get('99')")
    ev("bx.setSettingsPartial({skipSources:[],recordMode:'opened',vaultView:'full'})")
    until("get('99')?.clicked")
    ev("add(98)")
    wait(450)
    assert not ev("get('98')")
    ev("""async () => {
      const db=await bx.openDb();
      const tx=db.transaction(bx.POSTS_STORE,'readwrite');
      for(let i=100;i<755;i++)tx.objectStore(bx.POSTS_STORE).put({id:String(i),text:'记录'+i,lastCapturedAt:Date.now()});
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail});
    }""")
    wait(900)
    load()
    print('reload',ev('[s.posts.length,s.settings.recordMode,s.settings.vaultView,bx.perfStats.dbBatches]'))
    assert ev("s.posts.length>=655 && s.settings.recordMode==='opened' && s.settings.vaultView==='full' && bx.perfStats.dbBatches>=4")
    assert ev("get('1').qualifiedAt && get('2').manualRead && !get('2').clicked && get('6').clicked && get('7').flashLost")
    assert ev("bx.perfStats.scans===1")
    # Search, tag editing, JSON round-trip and scoped batch changes.
    def tool(name):
        ev("""name=>{bx.togglePanel(true);s.vaultToolbarEl.open=true;
          s.panelEl.querySelector('[data-action="xv-'+name+'"]').click()}""",name)
    def choice(which='primary'):
        page.locator('#BetterX-choice-dialog [data-dialog-choice='+which+']').click()
    def dialog_snap(name):
        if os.environ.get('XVAULT_SCREENSHOTS'):
            page.locator('.BetterX-dialog').screenshot(path=str(Path(tempfile.gettempdir())/('bx-'+name+'.png')))
    tool('search')
    page.fill('#xv-query','"Post 1 hello" -has:image')
    page.fill('#xv-from','@abc')
    page.fill('#xv-since','2000-01-01')
    page.fill('#xv-until','2100-01-01')
    dialog_snap('search')
    choice()
    until("s.lastFilteredCount===1")
    page.locator('[data-action=xv-tag][data-id="1"]').click()
    page.fill('#xv-labels','Travel Ideas, 旅行, 旅行')
    page.locator('[data-color]').nth(2).click()
    dialog_snap('tags')
    choice()
    until("get('1').favorite && get('1').favoriteTags?.length===2")
    assert ev("get('1').favoriteTags[0].color==='#9b55bf'")
    assert ev("""async()=>{const p=get('1'), raw=JSON.parse(await bx.buildPostExportBlob([p],{}).text()).posts[0];
      const item=bx.sanitizeImportedPost(raw);
      return item.favoriteTags.length===2 && bx.mergeImportedPost({...p,favoriteTags:[]},item).favoriteTags[1].name==='旅行'
        && bx.sanitizeImportedPost({...raw,favoriteTags:undefined}).favoriteTags.length===0}""")
    tool('batch')
    page.fill('#xv-labels','计划')
    choice()
    until("get('1').favoriteTags.length===3")
    tool('batch')
    page.select_option('#xv-tag-op','remove')
    page.fill('#xv-labels','旅行')
    choice()
    until("get('1').favoriteTags.length===2")
    tool('search')
    page.fill('#xv-query','is:favorite')
    page.select_option('#xv-tag-filter','tag:Travel Ideas')
    choice()
    until("s.lastFilteredCount===1 && !!document.querySelector('.xv-tag')")
    # Exercise every option, including non-default versions. Intercept the
    # install navigation in this isolated page without launching Tampermonkey.
    build=ev("bx.XV_BUILD")
    versions=json.loads(source.split("const XV_PRIOR_VERSIONS = ",1)[1].split(";",1)[0])
    assert 1<=len(versions)<=5
    base='https://raw.githubusercontent.com/yudong820/XVault/'
    ev("""()=>{
      window.savedOpen=window.open;
      window.installRequests=[];
      window.open=(url,target,flags)=>window.installRequests.push([url,target,flags]);
    }""")
    def rollback_menu():
        page.locator('[data-action=menu-toggle]').click()
        page.locator('[data-action=xv-rollback]').click()
        assert page.locator('#xv-release option').all_text_contents()==versions
        assert page.input_value('#xv-release')==versions[0]
    rollback_menu()
    dialog_snap('rollback')
    choice('secondary')
    assert ev("window.installRequests.length")==0
    for version in versions:
        rollback_menu()
        page.select_option('#xv-release',version)
        choice()
        url=base+'rollback/v'+build+'/v'+version+'.user.js'
        assert ev("window.installRequests.splice(0)")==[[url,'_blank','noopener,noreferrer']]
    rollback_menu()
    choice('tertiary')
    assert ev("window.installRequests.splice(0)")==[[base+'stable/XVault.user.js','_blank','noopener,noreferrer']]
    ev("()=>{window.open=window.savedOpen;delete window.savedOpen;delete window.installRequests}")
    print('rollback menu: cancel, latest stable and all targets passed',versions,flush=True)
    print('tags, search, backup, rollback passed',flush=True)
    ev("bx.togglePanel(false);bx.setSettingsPartial({recordMode:'all'});for(let i=1000;i<1030;i++)add(i);scrollTo(0,460)")
    until("bx.readMarks().entries.some(m=>!m.manual && m.key===bx.readingKey())")
    tool('position')
    choice()
    mark=ev("bx.readMarks().entries.find(m=>m.manual)")
    assert mark and mark['neighbors']
    ev("document.cookie='twid=u%3D1234; path=/'")
    assert ev("bx.readingKey()")!=mark['key']
    ev("document.cookie='twid=; max-age=0; path=/'")
    load()
    assert ev("get('1').favoriteTags.map(t=>t.name)") == ['Travel Ideas','计划']
    ev("for(let i=1000;i<1030;i++)add(i);scrollTo(0,0)")
    tool('position')
    page.locator('.xv-resume').filter(has_text='回到标记').click()
    wait(250)
    assert abs(ev("id=>document.getElementById('a'+id).getBoundingClientRect().top",mark['id'])-mark['top'])<3
    ev("id=>document.getElementById('a'+id).remove()",mark['id'])
    ev("m=>bx.restoreReadingMark(m)",mark)
    page.mouse.wheel(0,100)
    wait(450)
    assert not ev("bx.restoring()")
    ev("m=>bx.restoreReadingMark(m)",mark)
    until("document.getElementById('BetterX-choice-dialog')")
    choice()
    assert abs(ev("id=>document.getElementById('a'+id).getBoundingClientRect().top",mark['neighbors'][0])-80)<3
    print('reading markers, reload, cancellation and nearby fallback passed',flush=True)
    ev("feed.replaceChildren();scrollTo(0,0);bx.setSettingsPartial({adultSpamKeywords:['hello'],adultSpamCustomRulesEnabled:true});add(55555)")
    until("document.querySelector('.xv-notice') && a55555.classList.contains('BetterX-adult-spam-hidden')")
    assert 'hello' in page.locator('.xv-notice').first.inner_text()
    page.locator('.xv-notice button').first.click()
    until("!document.querySelector('.xv-notice') && a55555.getClientRects().length")
    ev("a55555.remove();add(55555);add(55556)")
    until("document.querySelector('.xv-notice')")
    assert ev("!!a55555.getClientRects().length && !a55556.getClientRects().length")
    tool('filter')
    choice()
    until("bx.filterIsPaused() && !document.querySelector('.xv-notice')")
    tool('filter')
    choice()
    until("!bx.filterIsPaused() && document.querySelector('.xv-notice')")
    ev("bx.togglePanel(false)")
    page.locator('.xv-notice button').last.click()
    until("s.settings.adultSpamWhitelist.includes('abc') && !document.querySelector('.xv-notice')")
    print('temporary reveal, pause, resume, trust passed',flush=True)
    # Generate local image fixtures. Nothing from X, personal browser profiles or the network.
    ev("async()=>await s.dbWriteQueue")
    load()
    ev("""async()=>{
      bx.setSettingsPartial({adultSpamKeywords:[],recordMode:'all',mediaDownload:true,trackDownloadedPosts:true});
      const pixel=async(color,w,h)=>{
        const c=document.createElement('canvas'); c.width=w; c.height=h;
        const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,w,h);
        return (await new Promise(ok=>c.toBlob(ok))).arrayBuffer();
      };
      const red=await pixel('#ff0000',80,40), blue=await pixel('#0000ff',40,80);
      window.GM_xmlhttpRequest=req=>{
        const timer=setTimeout(()=>req.onload({status:req.url.includes('bad')?404:200,
          response:req.url.includes('red')?red:blue,responseHeaders:'content-type: image/png'}),10);
        return {abort(){clearTimeout(timer);req.onabort()}};
      };
      window.files=['red','blue','bad'].map(n=>({url:'https://pbs.twimg.com/media/'+n+'.png?name=orig',mediaType:'image',ext:'png'}));
      s.settings.downloadZip=true;
      add(66666,340);
      for (const f of files.slice(0,2)) {const img=new Image();img.src=f.url;img.width=40;img.height=40;a66666.append(img);}
      window.pick=()=>{bx.handleDownloadClick(a66666,{username:'abc'},'66666',{selectMedia:true})};
    }""")
    until("get('66666')")
    ev("pick()")
    page.locator('#xv-preview').click()
    def size():
        until("document.querySelector('.xv-photo-preview canvas')")
        return ev("()=>{const c=document.querySelector('.xv-photo-preview canvas');return [c.width,c.height]}")
    assert size()==[80,200]
    assert ev("""()=>{const g=document.querySelector('.xv-photo-preview canvas').getContext('2d');
      return g.getImageData(5,5,1,1).data[0]===255 && g.getImageData(5,150,1,1).data[2]===255}""")
    dialog_snap('vertical')
    page.locator('#xv-preview').click()
    page.select_option('#xv-layout','horizontal')
    page.locator('#xv-gap').check()
    page.locator('#xv-preview').click()
    assert size()==[212,80]
    page.locator('#xv-preview').click()
    page.select_option('#xv-layout','grid')
    page.locator('#xv-preview').click()
    assert size()==[172,80]
    with page.expect_download() as saved:
        page.locator('[data-media-confirm]').click()
    assert saved.value.suggested_filename.endswith('grid.png')
    data=saved.value.path().read_bytes()
    assert data.startswith(b'\x89PNG') and struct.unpack('>II',data[16:24])==(172,80)
    assert not ev("s.settings.downloadedPostIds.includes('66666')")
    ev("pick()")
    page.select_option('#xv-format','JPEG')
    page.locator('#xv-preview').click()
    assert size()==[80,200]
    with page.expect_download() as jpg:
        page.locator('[data-media-confirm]').click()
    assert jpg.value.path().read_bytes().startswith(b'\xff\xd8')
    ev("void bx.showDownloadMediaPicker(files,a66666,'66666','abc')")
    page.locator('#xv-preview').click()
    until("document.querySelector('.xv-photo-preview+small').textContent.includes('失败')")
    page.keyboard.press('Escape')
    assert not ev("document.querySelector('#BetterX-media-picker')")
    print('collage layouts, browser PNG/JPEG saves and failed media passed',flush=True)
    with page.expect_download() as individual:
        ev("void bx.startDownloadJob([files[0],files[2]],{username:'abc'},'66666')")
    assert individual.value.path().read_bytes().startswith(b'\x89PNG')
    until("s.settings.downloadedPostIds.includes('66666')")
    until("async()=>(await bx.readDownloadLedger()).length===3")
    ev("pick()")
    page.locator('[data-xv-new]').click()
    assert ev("Array.from(document.querySelectorAll('.BetterX-media-picker-item input'),x=>x.checked)")==[False,True]
    assert page.locator('#xv-preview').is_disabled()
    dialog_snap('picker')
    page.locator('[data-media-cancel]').click()
    with page.expect_download() as packed:
        ev("""void bx.startDownloadJob([files[0],{mediaType:'video',ext:'mp4',url:'https://video.twimg.com/ext_tw_video/777/sample.mp4'},
           {mediaType:'gif',ext:'mp4',url:'https://video.twimg.com/tweet_video/a.mp4'}],{username:'abc'},'66666')""")
    with zipfile.ZipFile(packed.value.path()) as z:
        assert len(z.namelist())==3 and z.testzip() is None
    until("async()=>(await bx.readDownloadLedger()).length===5")
    assert ev("""async()=>{const rows=await bx.readDownloadLedger();
      return rows.filter(r=>r.zip).length===3 && rows.find(r=>r.type==='image').times===2 &&
        !JSON.stringify(rows).includes('bad') && !JSON.stringify(rows).includes('https:')}""")
    ev("s.settings.trackDownloadedPosts=false;bx.logDownloads('9','abc',[{type:'screenshot',key:'screenshot'}])")
    assert ev("async()=>(await bx.readDownloadLedger()).length===5")
    load()
    ev("bx.togglePanel(true);s.settings.downloadedPostIds.push('123000')")
    def menu(name):
        page.locator('[data-action=menu-toggle]').click()
        page.locator('[data-action=xv-'+name+']').click()
    menu('history')
    until("document.querySelectorAll('.xv-dl-row').length===6")
    dialog_snap('history')
    page.select_option('#xv-dl-type','legacy')
    assert page.locator('.xv-dl-row').count()==1
    page.select_option('#xv-dl-type','collage')
    assert page.locator('.xv-dl-row').count()==2
    page.fill('#xv-dl-query','unknown')
    assert page.locator('.xv-dl-row').count()==0
    choice()
    print('file history, partial failures, ZIP, deduplication, legacy IDs and reload passed',flush=True)
    ev("""s.posts=[{id:'909',username:'@sample',displayName:'Test * A',text:'alpha <b> [x](javascript:bad)',favorite:true,
      favoriteTags:[{name:'Paris',color:'#1975c6'}],note:'do not share',mediaThumbs:['https://pbs.twimg.com/media/abc.png','https://example.org/tracker'],
      lastCapturedAt:Date.now()},{id:'908',text:'alpha 2'},{id:'907',text:'hidden'}];bx.rebuildPostIndex();
      s.searchQuery='alpha';bx.refreshUI()""")
    menu('markdown')
    dialog_snap('markdown')
    with page.expect_download() as md:
        choice()
    content=md.value.path().read_text('utf8')
    assert md.value.suggested_filename.endswith('-2.md') and '#Paris' in content and 'alpha 2' in content
    assert 'hidden' not in content and 'do not share' not in content and 'https://pbs.twimg' not in content
    assert '&lt;b&gt;' in content and '[x](javascript:' not in content and 'https://x.com/i/web/status/909' in content
    menu('markdown')
    for key in ['fav','note','media']:
        page.locator('#xv-md-'+key).check()
    with page.expect_download() as md:
        choice()
    content=md.value.path().read_text('utf8')
    assert 'alpha 2' not in content and 'do not share' in content and 'pbs.twimg.com' in content and 'example.org' not in content
    print('Markdown filtering, escaping, options and real file download passed',flush=True)
    ev("bx.togglePanel(true)")
    page.locator('[data-action="set-panel-view"][data-view="settings"]').click()
    assert ev("!!document.querySelector('#BetterX-perf-data')?.textContent")
    page.set_viewport_size({'width':390,'height':800})
    # On a narrow viewport the English header must fit without overlapping other controls.
    load_en = 'document.documentElement.lang="en"'
    page.goto('https://x.com/home')
    ev(load_en)
    page.add_script_tag(content=source)
    until('window.bx && bx.state.observer')
    ev("bx.togglePanel(true)")
    page.locator('#BetterX-vault-toolbar summary').first.click()
    wait(150)
    assert ev("document.querySelector('#BetterX-list-mode option').textContent==='Compact'")
    assert ev("Array.from(document.querySelectorAll('.BetterX-header-actions button')).every(b=>b.getBoundingClientRect().right<=innerWidth)")
    snap('en-toolbar')
    page.locator('[data-action=xv-search]').click()
    dialog_snap('mobile-search')
    assert ev("document.querySelector('.BetterX-dialog').getBoundingClientRect().right<=innerWidth")
    choice('secondary')
    assert not errors, errors
    context.close()
    print('passed',flush=True)

with sync_playwright() as pw:
    chrome=next((Path.home()/'.cache/puppeteer/chrome-headless-shell').rglob('chrome-headless-shell.exe'),None)
    browser=pw.chromium.launch(headless=True,executable_path=str(chrome) if chrome else None)
    try: run(browser)
    finally: browser.close()
