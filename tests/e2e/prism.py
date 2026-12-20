"""Browser coverage of the color wheel, wallet integration and lost receipts."""
import os
import statistics
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def check_ball_light(page):
    # Sample only the central 90% of the projected radius. A different floor
    # colour or a spinning band must not be sufficient to pass this test.
    probes=page.evaluate("""async()=>{
      const {readyBall}=await import('/prism/wheel.js')
      const {webglWheel}=await import('/prism/renderer.js')
      const {canvasWheel}=await import('/prism/fallback.js')
      const {RADIUS}=await import('/prism/physics.js')
      function compare(webgl){
        const el=document.createElement('canvas')
        el.style.cssText='position:fixed;left:-1000px;width:560px;height:440px'
        el.dataset.view='follow'
        document.body.appendChild(el)
        const draw=(webgl?webglWheel:canvasWheel)(el)
        const ctx=el.getContext(webgl?'webgl2':'2d')
        function sample(angle){
          const b=readyBall(angle)
          draw(0,b,null)
          const w=el.width,h=el.height
          const s=webgl?2*Math.min(w/1.005,h/.732):Math.min(w/949,h/728)*1000
          const k=1-(.795601*b.y+.606*b.z)/1.6,plane=1-.795601*b.y/1.6
          const x=w/2+s*(webgl?b.x/k-b.x/plane:b.x)
          const y=h/2+s*(webgl?(-.606*b.y+.795601*b.z)/k+.606*b.y/plane:
            .70*b.y-.019-.714*RADIUS*Math.hypot(1,.19))
          const r=s*RADIUS/(webgl?k:1)
          const a=Math.floor(x-r),d=Math.floor(y-r),n=Math.ceil(2*r)+1
          const data=webgl?new Uint8Array(n*n*4):ctx.getImageData(a,d,n,n).data
          if(webgl)ctx.readPixels(a,d,n,n,ctx.RGBA,ctx.UNSIGNED_BYTE,data)
          let total=0,wx=0
          for(let j=0;j<n;j++)for(let i=0;i<n;i++){
            const u=(a+i+.5-x)/r,v=(d+j+.5-y)/r
            if(u*u+v*v>.81)continue
            const k=4*(j*n+i)
            const weight=Math.max(0,Math.min(data[k],data[k+1],data[k+2])-115)
            total+=weight
            wx+=u*weight
          }
          if(!total)throw Error('missing specular highlight')
          return wx/total
        }
        const probe=[sample(Math.PI),sample(0),sample(Math.PI)]
        el.remove()
        return probe
      }
      return [compare(true),compare(false)]
    }""")
    for renderer, (left,right,repeat) in zip(('WebGL 2','Canvas'),probes):
        print('PRISM highlight x / radius',renderer,left,right,repeat,flush=True)
        assert left-right>.08 and abs(left-repeat)<.005, renderer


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
    check_ball_light(page)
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
