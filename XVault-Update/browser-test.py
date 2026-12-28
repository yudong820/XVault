"""Offline XVault regression checks. Run with Python + Playwright Chromium."""
from pathlib import Path
import tempfile
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
source = (root/'XVault.user.js').read_text('utf-8-sig')
source = source.replace('waitForPageReady();\n})();','''window.bx={state,refreshUI,togglePanel,setSettingsPartial,filterPosts,rebuildPostIndex,
    dbGetAllPosts,openDb,POSTS_STORE,markPostsRead,readingTracks,vaultWindow,perfStats,getPostById,scanArticles,isSessionApiUrl};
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
          window.GM_getValue=(key,fallback)=>fallback; window.GM_setValue=()=>{}; window.GM_registerMenuCommand=()=>{};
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
    assert not errors, errors
    context.close()
    print('passed',flush=True)

with sync_playwright() as pw:
    chrome=next((Path.home()/'.cache/puppeteer/chrome-headless-shell').rglob('chrome-headless-shell.exe'),None)
    browser=pw.chromium.launch(headless=True,executable_path=str(chrome) if chrome else None)
    try: run(browser)
    finally: browser.close()
