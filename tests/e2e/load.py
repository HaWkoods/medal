"""Same 100 tokens, camera, canvas and 10 s window for both render profiles."""
import os, subprocess, tempfile, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    app=subprocess.Popen(['node','apps/api/server.ts','--fixtures'],stdout=subprocess.PIPE,
        env={**os.environ,'MEDAL_DB':str(Path(tmp)/'test.sqlite'),'PORT':'4396'})
    try:
        assert b'4396' in app.stdout.readline()
        browser=p.chromium.launch(channel=os.getenv('MEDAL_CHROME'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1280,'height':800})
        page.goto('http://127.0.0.1:4396/lab/')
        expect(page.locator('#loading')).to_be_hidden(timeout=45000)
        for count,quality in [(100,'low'),(90,'low'),(144,'low'),(100,'fine')]:
            page.locator('#preset').select_option(str(count))
            expect(page.locator('#drop')).to_be_enabled(timeout=20000)
            page.locator('#quality').select_option(quality)
            page.locator('#bench').click()
            expect(page.locator('#save')).to_be_visible(timeout=45000)
            with page.expect_download() as download:
                page.locator('#save').click()
            data=json.loads(download.value.path().read_text())
            print('LOAD',json.dumps(data),flush=True)
            assert data['initial']==count and data['quality']==quality and data['seconds']>=10
        browser.close()
    finally:
        app.terminate()
        app.wait(timeout=5)
