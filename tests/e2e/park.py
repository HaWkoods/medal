"""Run from the repository root with Python Playwright and Chromium installed."""
from pathlib import Path
import os
import subprocess
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

def check(browser, url):
    errors = []
    context = browser.new_context(viewport={'width':1440, 'height':1000}, locale='ja-JP')
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(7000)
    def click(key):
        page.locator(f'[data-do="{key}"]').click()
    def see(text):
        expect(page.locator('main')).to_contain_text(text)
    def shot(name):
        if os.getenv('MEDAL_SCREENSHOTS'):
            page.screenshot(path='screenshots/'+name+'.png', full_page=True, timeout=20000)
    page.goto(url)
    see('1,000')
    for width,height in [(1440,1000),(768,1024),(360,800),(844,390)]:
        page.set_viewport_size({'width':width,'height':height})
        shot('home-'+str(width))
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.evaluate(
            "Array.from(document.querySelectorAll('body *')).filter(el=>el.getBoundingClientRect().right>innerWidth).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right])"
        )
    page.set_viewport_size({'width':1280,'height':900})
    click('fav-rocket')
    click('favorites')
    expect(page.locator('.tile')).to_have_count(1)
    click('all')
    page.locator('.tile .primary').first.click()
    click('practice')
    click('practice-end')
    see('練習結果')
    click('exit')
    click('start')
    see('990')
    page.reload()
    see('準備完了')
    page.locator('.back').click()
    page.locator('.resume').click()
    see('発射する')
    shot('game')
    other=context.new_page()
    other.goto(url+'#bank')
    expect(other.locator('.balance')).to_contain_text('990')
    # The server commits the payout, but its response never reaches the tab.
    def lose_response(route):
        assert route.fetch().ok
        route.abort()
    page.route('**/api/command', lose_response, times=1)
    click('finish')
    see('処理結果は未確認です')
    expect(other.locator('.balance')).to_contain_text('990')
    page.reload()
    see('1,015')
    see('差引 +15')
    page.locator('.back').click()
    page.locator('.tile .primary').last.click()
    see('1,015')
    click('start')
    see('995')
    expect(other.locator('.balance')).to_contain_text('995')
    click('finish')
    see('差引 -10')
    expect(other.locator('.balance')).to_contain_text('1,005')
    other.close()
    page.bring_to_front()
    page.locator('nav a[href="#history"]').click()
    see('116.7%')
    page.locator('select').select_option('reef')
    see('50.0%')
    click('clear')
    shot('history')
    page.locator('nav a[href="#bank"]').click()
    expect(page.locator('.rows li')).to_have_count(5)
    shot('bank')
    click('settings')
    page.keyboard.press('Escape')
    expect(page.locator('dialog')).not_to_be_visible()
    page.set_viewport_size({'width':360,'height':800})
    page.locator('nav a[href="#home"]').click()
    page.locator('.tile .primary').first.click()
    click('start')
    see('995')
    page.reload()
    click('finish')
    see('1,020')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    context.close()
    print('PASS: shared guest, reload, reconnect, two tabs, history, practice and mobile widths')

if __name__ == '__main__':
    with TemporaryDirectory() as tmp, sync_playwright() as p:
        app=subprocess.Popen(['node','apps/api/server.ts','--fixtures'], stdout=subprocess.PIPE,
            env={**os.environ,'MEDAL_DB':str(Path(tmp)/'test.sqlite'),'PORT':'4398'})
        try:
            assert b'4398' in app.stdout.readline()
            browser=p.chromium.launch(channel=os.getenv('MEDAL_CHROME'))
            check(browser,'http://127.0.0.1:4398/')
            browser.close()
        finally:
            app.terminate()
            app.wait(timeout=5)
