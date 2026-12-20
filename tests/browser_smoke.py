"""Exercise retained data, custom coordinates, safe search and mobile map layout."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def main():
    screenshots=ROOT/'browser-checks';screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT/'dist',Path(temporary)/'example-tool')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temporary));threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'));page=browser.new_page(viewport={'width':1280,'height':1000});errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
                # CI never downloads third-party map tiles. Test data/markers remain real.
                page.route('https://tile.openstreetmap.org/**',lambda route:route.abort())
                page.route('**/assets/tool-metrics.js',lambda route:route.fulfill(body='',content_type='application/javascript'))
                if not (ROOT/'dist/data/langley.json').exists():
                    # Test first-run and failed-check handling without saving fixture data to the site.
                    captured='2026-12-16T12:00:00Z'
                    page.route('**/api-health.json',lambda route:route.fulfill(json=[{
                        'key':'OPENCHARGEMAP_API_KEY','status':'rejected','checkedAt':captured,'lastSuccessAt':captured}]))
                    page.route('**/data/langley.json',lambda route:route.fulfill(json={
                        'schema':'coolcode.chargegaps.langley.v1','checkedAt':captured,'radiusKm':12,
                        'centre':{'lat':49.1395,'lon':-122.6597},'sourceRecords':1,'recordCount':1,'excludedLicence':0,
                        'providers':{'1':{'title':'Test provider','license':'Test licence'}},
                        'records':[{'id':18643,'lat':49.1044,'lon':-122.6606,'title':'<img src=x>','provider':1}]}))
                page.goto(f'http://127.0.0.1:{server.server_port}/example-tool/')
                expect(page.locator('#save')).to_be_enabled(timeout=30000)
                expect(page.locator('#source-summary')).to_contain_text('locations')
                assert int(page.locator('#near-count').inner_text().replace(',',''))>0
                expect(page.locator('#map canvas')).to_be_visible()
                # The whole-capture locator works outside the current radius, independently of filters.
                page.locator('#locate').fill('Halifax')
                item=page.locator('#locations button').first
                expect(item).to_be_visible()
                selected_name=item.locator('strong').inner_text()
                page.locator('#locate').press('ArrowDown')
                expect(item).to_be_focused()
                item.press('Enter')
                expect(page.locator('#record-title')).to_have_text(selected_name)
                expect(page.locator('#nearest')).to_have_text('0.0 km')
                expect(page.locator('#locator-note')).to_contain_text('0 km')
                close=page.locator('#distance-options [data-km="5"]')
                count=close.locator('strong').inner_text()
                close.click()
                expect(close).to_have_attribute('aria-pressed','true')
                expect(page.locator('#radius')).to_have_value('5')
                expect(page.locator('#near-count')).to_have_text(count)
                listing=page.locator('#results .record-button').first
                listing.click()
                expect(page.locator('#station')).to_be_focused()
                page.locator('#return-list').click()
                expect(listing).to_be_focused()
                page.locator('#locate').fill('<img src=x>')
                expect(page.locator('#locations img')).to_have_count(0)
                page.locator('#locate').press('Escape')
                expect(page.locator('#locate')).to_have_value('')
                page.locator('#distance-options [data-km="25"]').click()
                page.locator('a[href="#langley"]').click()
                expect(page.locator('#langley-details')).to_be_visible(timeout=20000)
                expect(page.locator('#langley-country')).not_to_have_text('—')
                if not (ROOT/'dist/data/langley.json').exists():
                    expect(page.locator('#langley-warning')).to_contain_text('refused access')
                    expect(page.locator('#langley-results img')).to_have_count(0)
                    expect(page.locator('#langley-results a').first).to_have_text('<img src=x>')
                page.locator('#langley-point').select_option('2')
                page.locator('#langley-radius').select_option('5')
                expect(page.locator('#langley-centre')).to_contain_text('49.1750')
                expect(page.locator('#langley-status')).to_contain_text('OCM IDs in both circles')
                page.locator('#langley-match').select_option('both')
                assert all(v=='Both editions' for v in page.locator('#langley-results strong').all_text_contents())
                page.locator('#langley-match').select_option('')
                expect(page.locator('#langley-results a').first).to_be_visible()
                baseline=page.locator('#langley-status').inner_text()
                page.get_by_role('button',name='Halifax',exact=True).click()
                expect(page.locator('#lat')).to_have_value('44.6488')
                expect(page.locator('#status')).to_contain_text('44.6488')
                page.locator('#query').fill('<img src=x onerror=alert(1)>')
                expect(page.locator('#empty')).to_be_visible();assert page.locator('#results img').count()==0
                page.get_by_role('button',name='Reset filters',exact=True).click()
                page.locator('#lat').fill('48.4284');page.locator('#lon').fill('-123.3656')
                page.get_by_role('button',name='Find nearby locations',exact=True).click()
                expect(page.locator('#status')).to_contain_text('48.4284')
                assert int(page.locator('#near-count').inner_text().replace(',',''))>0
                with page.expect_download() as download:page.locator('#save').click()
                saved=Path(temporary)/'capture.json';download.value.save_as(saved)
                page.locator('#import').set_input_files(str(saved));expect(page.locator('#capture')).to_have_value('import-1')
                expect(page.locator('#change-summary')).to_contain_text('0 added')
                expect(page.locator('#langley-status')).to_have_text(baseline)
                if (ROOT/'dist/data/afdc.json').exists():
                    expect(page.locator('#afdc-date')).to_contain_text('Canadian records')
                    page.locator('#afdc-update').click()
                    expect(page.locator('#afdc-status')).to_contain_text('AFDC records within')
                    expect(page.locator('#afdc-export')).to_be_enabled()
                    assert page.locator('#afdc-results article').count()>0
                    with page.expect_download() as afdc_download:page.locator('#afdc-export').click()
                    exported=Path(temporary)/'afdc.csv';afdc_download.value.save_as(exported)
                    assert 'AFDC ID' in exported.read_text()
                page.screenshot(path=str(screenshots/'desktop.png'),full_page=True)
                page.set_viewport_size({'width':390,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),page.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
                page.screenshot(path=str(screenshots/'mobile.png'),full_page=True)
                assert not errors,errors;browser.close()
            print('Browser checks passed: real capture, Langley, custom place, search, import/export and mobile map.')
        finally:server.shutdown()
if __name__=='__main__':main()
