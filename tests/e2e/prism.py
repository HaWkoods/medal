"""Browser coverage of the color wheel, wallet integration and lost receipts."""
import os
import statistics
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def check(browser, url):
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, locale='ja-JP')
    page = ctx.new_page()
    errors, commands = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: commands.append(r.post_data_json) if r.url.endswith('/api/command') else None)
    page.set_default_timeout(10000)
    def shot(name):
        if os.getenv('MEDAL_SCREENSHOTS'):
            page.screenshot(path='screenshots/prism-'+name+'.png', full_page=True)
    def visible(text):
        expect(page.locator('#note')).to_contain_text(text)
    page.goto(url)
    page.locator('.prism-entry').click()
    expect(page.locator('#balance')).to_have_text('1,000')
    expect(page.locator('#board .tile')).to_have_count(16)
    for w,h in [(1440,900),(768,1024),(360,800),(844,390),(1280,720)]:
        page.set_viewport_size({'width': w, 'height': h})
        page.wait_for_timeout(160)
        shot(str(w))
        info=page.evaluate("""()=>{
          const over = Array.from(document.querySelectorAll('body *')).filter(e=>e.getBoundingClientRect().right>innerWidth+1)
          return [document.documentElement.scrollWidth,document.documentElement.scrollHeight,
          over.map(e=>e.id||e.tagName),document.getElementById('board').clientHeight]}""")
        print('PRISM viewport',w,info,flush=True)
        assert info[0] <= w and info[3]>90, info
        # In portrait all five choices must stay above the BET / start deck.
        assert page.evaluate("""()=>{
          const bounds=sel=>document.querySelector(sel).getBoundingClientRect()
          const last=bounds('#pick button:last-child')
          const play=bounds('#start')
          const deck=bounds('.controls')
          return last.bottom<=deck.top && play.top>=deck.top && play.right<=deck.right &&
            play.left>=bounds('#practice').right && bounds('#bets button:last-child').right<=deck.right
        }"""), (w,h)
    page.click('#expand')
    expect(page.locator('#wheel')).to_have_attribute('data-renderer','webgl2')
    page.click('#speed')
    page.click('#start')
    expect(page.locator('#read')).to_contain_text('抽選中')
    page.click('#pause')
    expect(page.locator('#pause')).to_have_text('再開')
    page.evaluate("""()=>{
        const bar=document.getElementById('seek')
        bar.value=Number(bar.max)-.177
        bar.dispatchEvent(new Event('input'))
    }""")
    page.click('#follow')
    expect(page.locator('#wheel')).to_have_attribute('data-view','follow')
    page.wait_for_timeout(400)
    shot('machine-rim')
    page.click('#follow')
    page.click('#pause')
    expect(page.locator('#read')).to_contain_text('入賞')
    outcome=page.locator('#read').inner_text()
    page.click('#speed')
    page.click('#repeat')
    page.click('#pause')
    shot('machine')
    page.locator('#seek').press('End')
    expect(page.locator('#read')).to_have_text(outcome)
    assert not commands
    page.set_viewport_size({'width':360,'height':800})
    shot('machine-portrait')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size({'width':1280,'height':720})
    page.click('.back')
    expect(page.locator('#balance')).to_have_text('1,000')
    page.click('#help')
    expect(page.locator('dialog')).to_be_visible()
    page.keyboard.press('Escape')
    page.click('#audio')
    expect(page.locator('#audio')).to_have_attribute('aria-pressed','true')
    page.click('#audio')
    page.locator('#pick button').nth(2).click()
    page.locator('#bets button').nth(1).click()
    page.click('#practice')
    page.click('#speed')
    page.click('#speed')
    page.click('#skip')
    visible('練習')
    assert commands == []
    expect(page.locator('#balance')).to_have_text('1,000')
    with page.expect_response('**/api/command') as first:
        page.locator('#start').press('Enter')
    receipt=first.value.json()['receipt']
    assert commands[0]['stake']==20 and commands[0]['pick']==2
    page.reload()
    expect(page.locator('#during')).to_be_visible()
    expect(page.locator('#start')).to_be_disabled()
    page.click('#speed')
    page.wait_for_timeout(1100)
    print('PRISM detail at start',page.locator('#wheel').get_attribute('data-detail'),flush=True)
    interval=page.evaluate("""()=>new Promise(resolve=>{
        const times=[]
        function tick(t){
          times.push(t)
          if(times.length>=65 || times.at(-1)-times[0]>=2500)resolve(times.slice(1).map((t,i)=>t-times[i]))
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
    })""")
    print('PRISM replay, frame interval (ms), median',statistics.median(interval),'max',max(interval),'N',len(interval),flush=True)
    print('PRISM detail after replay sample',page.locator('#wheel').get_attribute('data-detail'),flush=True)
    shot('live')
    page.click('#skip')
    visible('差引')
    expect(page.locator('#summary')).to_be_visible()
    expect(page.locator('#payout')).to_have_text(f"{receipt['prism']['prize']:,}")
    shot('result')
    assert len(commands)==1 and not errors, errors
    expect(page.locator('#win')).to_have_text(f"{receipt['prism']['prize']:,}")
    expect(page.locator('#balance')).to_have_text(f"{receipt['balance']:,}")
    assert 4<=page.locator('#history i').count()<=40
    # Lose the HTTP response after commit. Recovery must never send another command.
    lost=[]
    def drop(route):
        lost.append(route.fetch().json()['receipt'])
        route.abort()
    page.route('**/api/command',drop,times=1)
    page.click('#start')
    expect(page.locator('#start')).to_contain_text('再接続')
    page.emulate_media(reduced_motion='reduce')
    page.click('#start')
    visible('差引')
    expect(page.locator('#balance')).to_have_text(f"{lost[0]['balance']:,}")
    assert len(commands)==2
    page.click('.back')
    page.locator('nav a[href="#history"]').click()
    page.locator('select').select_option('prism')
    expect(page.locator('.rows li')).to_have_count(2)
    assert not errors, errors
    ctx.close()
    print('PASS: PRISM TIDE replay, practice, wallet, screen sizes, skip and lost response')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        app=subprocess.Popen(['node','apps/api/server.ts','--fixtures'],stdout=subprocess.PIPE,
            env={**os.environ,'MEDAL_DB':str(Path(tmp)/'test.sqlite'),'PORT':'4394'})
        try:
            assert b'4394' in app.stdout.readline()
            browser=p.chromium.launch(channel=os.getenv('MEDAL_CHROME'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            check(browser,'http://127.0.0.1:4394/')
            browser.close()
        finally:
            app.terminate()
            app.wait(timeout=5)
