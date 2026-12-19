"""Smoke test the actual WebGL/WASM app in isolation from the main ledger."""
import os, re, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def export_replay(page,frames):
    # Render every recorded pose, independent of host rendering speed.
    from base64 import b64decode
    dest=Path('screenshots/replay')
    dest.mkdir(exist_ok=True,parents=True)
    page.evaluate("""async()=>{
      const {display}=await import('/lab/render.js')
      const canvas=document.createElement('canvas')
      canvas.style.width='872px'
      canvas.style.height='612px'
      document.body.appendChild(canvas)
      const view=display(canvas)
      view.quality(true)
      if(canvas.width<738||canvas.height<518)throw Error('Unexpected viewport')
      window.pose=(f,angle)=>{
        const poses=new Float32Array(Uint8Array.from(atob(f.poses),c=>c.charCodeAt(0)).buffer)
        view.resetView()
        if(angle){view.orbit(85,-60);view.zoom(1.28)}
        view.update({...f,poses},0)
        view.render(0)
        return canvas.toDataURL('image/jpeg',0.94).split(',')[1]
      }
    }""")
    for i,f in enumerate(frames):
        for angle in [0,1]:
            jpg=page.evaluate('([f,a])=>window.pose(f,a)',[f,angle])
            (dest/f'view{angle}-{i:03}.jpg').write_bytes(b64decode(jpg))

def run(browser):
    page=browser.new_page(viewport={'width':1440,'height':940}, locale='ja-JP')
    page.set_default_timeout(30000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:print('WEB',m.text[:300]) if m.type in ['warning','error'] else None)
    commands=[]
    page.on('request',lambda r:commands.append(r.url) if '/api/command' in r.url else None)
    page.goto('http://127.0.0.1:4397/')
    expect(page.locator('.balance')).to_contain_text('1,000')
    page.locator('.lab-entry').click()
    def click(key):
        page.locator('#'+key).click()
    def picture(name):
        if os.getenv('MEDAL_SCREENSHOTS'):
            page.screenshot(path='screenshots/lab-'+name+'.png',full_page=True,timeout=30000)
    expect(page.locator('#loading')).to_be_hidden(timeout=30000)
    click('pause')
    picture('main')
    click('lip')
    expect(page.locator('#lip')).to_have_attribute('aria-pressed','true')
    picture('edge')
    click('center')
    expect(page.locator('#lip')).to_have_attribute('aria-pressed','false')
    click('inspect')
    picture('coin')
    click('board')
    click('pause')
    page.locator('#quality').select_option('low')
    click('sound')
    expect(page.locator('#sound')).to_have_attribute('aria-pressed','true')
    click('right')
    click('drop')
    expect(page.locator('#inserted')).to_have_text('1',timeout=12000)
    click('wheel')
    click('drop')
    pocket=page.locator('#pocket')
    # Click timing varies with the browser. The real rotor has two valid terminal states.
    expect(pocket).to_have_text(re.compile(r'^(入賞\s+(?:[1-9]|1[0-2])\s*番|時間切れ)$'),timeout=16000)
    expect(page.locator('#drop')).to_have_text('もう一度')
    outcome=pocket.inner_text()
    print('WHEEL UI',outcome)
    expect(page.locator('#fallen')).to_have_text('0' if outcome=='時間切れ' else '1')
    # Separately require a winning launch in browser WASM at a reproducible phase.
    winner=page.evaluate("""async()=>{
      const {default:R}=await import('/lab/rapier.mjs')
      const {makeWheel}=await import('/lab/wheel.js')
      const {STEP}=await import('/lab/physics.js')
      await R.init()
      const wheel=makeWheel(R,STEP,0)
      try{
        if(!wheel.drop(0))throw Error('Central launch failed')
        for(let i=0;i<8/STEP;i++){
          wheel.step()
          const f=wheel.snapshot()
          if(f.pocket||f.timeout)return f.pocket
        }
      }finally{wheel.dispose()}
    }""")
    print('WHEEL phase 0',winner)
    assert winner==11
    picture('wheel')
    click('drop')
    expect(page.locator('#pocket')).to_have_text('投下待ち')
    click('board')
    expect(page.locator('#inserted')).to_have_text('1')
    click('sound')
    expect(page.locator('#sound')).to_have_attribute('aria-pressed','false')
    page.locator('#preset').select_option('1')
    expect(page.locator('#count')).to_have_text('1',timeout=12000)
    page.locator('#quality').select_option('low')
    click('bench')
    expect(page.locator('#save')).to_be_visible(timeout=35000)
    with page.expect_download() as download:
        click('save')
    import json
    result=json.loads(download.value.path().read_text())
    print('REPORT',result)
    assert result['initial']==1 and result['seconds']>=10 and result['physicsStepMs']['samples']>0
    page.set_viewport_size({'width':390,'height':840})
    picture('mobile')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.locator('header a').click()
    expect(page.locator('.balance')).to_contain_text('1,000')
    assert not commands,commands
    assert not errors,errors
    print('PASS: lab, medal, worker, pause, insertion, measurement, download, isolated guest')
    page.add_init_script("""{
      window.draws=0
      const gl=WebGL2RenderingContext.prototype
      const draw=gl.drawElementsInstanced
      gl.drawElementsInstanced=function(...args){window.draws++;return draw.apply(this,args)}
    }""")
    page.set_viewport_size({'width':1440,'height':940})
    page.locator('.luna-entry').click()
    expect(page.locator('#drop')).to_be_enabled(timeout=30000)
    expect(page.locator('#count')).to_have_text('90')
    expect(page.locator('#balance')).to_have_text('1,000')
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    with page.expect_response('**/api/luna/play') as play:
        click('drop')
    assert play.value.ok,play.value.text()[:200]
    turn=play.value.json()
    print('LUNA',turn['receipt'])
    expect(page.locator('#drop')).to_be_enabled(timeout=20000)
    expect(page.locator('#transferred')).to_have_text(str(turn['receipt']['transfer']))
    expect(page.locator('#balance')).to_have_text(str(turn['state']['balance']))
    picture('luna')
    page.wait_for_function('window.draws>0')
    idle=page.evaluate("""async()=>{
      const n=window.draws
      await new Promise(r=>setTimeout(r,700))
      return window.draws-n
    }""")
    print('LUNA idle draws',idle)
    assert idle==0
    if os.getenv('MEDAL_REPLAY')=='1':
        export_replay(page,turn['frames'])
    page.reload()
    expect(page.locator('#count')).to_have_text(str(turn['state']['frame']['count']),timeout=20000)
    click('right')
    click('drop')
    click('pause')
    expect(page.locator('#pause')).to_have_text('再開')
    click('skip')
    expect(page.locator('#drop')).to_be_enabled()
    page.set_viewport_size({'width':390,'height':840})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.locator('header a').click()
    page.goto('http://127.0.0.1:4397/#history')
    page.locator('select').select_option('luna')
    expect(page.locator('.rows li')).to_have_count(2)
    assert not errors,errors
    print('PASS: double deck, wallet, reload, pause, skip and play history')
    page.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        app=subprocess.Popen(['node','apps/api/server.ts','--fixtures'],stdout=subprocess.PIPE,
            env={**os.environ,'MEDAL_DB':str(Path(tmp)/'test.sqlite'),'PORT':'4397'})
        try:
            assert b'4397' in app.stdout.readline()
            browser=p.chromium.launch(channel=os.getenv('MEDAL_CHROME'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            run(browser)
            browser.close()
        finally:
            app.terminate()
            app.wait(timeout=5)
