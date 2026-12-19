"""Compare two renderers on the same dense deck, then check original flat and two-tier presets."""
import os, subprocess, tempfile, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    app=subprocess.Popen(['node','apps/api/server.ts','--fixtures'],stdout=subprocess.PIPE,
        env={**os.environ,'MEDAL_DB':str(Path(tmp)/'test.sqlite'),'PORT':'4396'})
    try:
        assert b'4396' in app.stdout.readline()
        browser=p.chromium.launch(channel=os.getenv('MEDAL_CHROME'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        previous=Path('.previous/apps/lab/render.js')
        cases=[('current',144,'low'),('current',144,'fast'),('current',90,'low'),('current',100,'low'),('current',100,'fine')]
        if previous.exists():
            cases.insert(0,('previous',144,'low'))
        for renderer,count,quality in cases:
            page=browser.new_page(viewport={'width':1280,'height':800})
            if renderer=='previous':
                page.route('**/lab/render.js',lambda route:route.fulfill(path=previous,content_type='text/javascript'))
            page.goto('http://127.0.0.1:4396/lab/')
            expect(page.locator('#loading')).to_be_hidden(timeout=45000)
            page.locator('#preset').select_option(str(count))
            expect(page.locator('#drop')).to_be_enabled(timeout=20000)
            page.locator('#quality').select_option(quality)
            page.locator('#bench').click()
            expect(page.locator('#save')).to_be_visible(timeout=45000)
            with page.expect_download() as download:
                page.locator('#save').click()
            data=json.loads(download.value.path().read_text())
            data['renderer']=renderer
            page.close()
            print('LOAD',json.dumps(data),flush=True)
            assert data['initial']==count and data['quality']==quality and data['seconds']>=10
        browser.close()
    finally:
        app.terminate()
        app.wait(timeout=5)
