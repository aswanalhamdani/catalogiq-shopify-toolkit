"""Browser smoke tests on the local static app; no live merchant traffic."""
import json, pathlib, tempfile, os
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[1]
PREVIEW=ROOT/'preview'
PREVIEW.mkdir(exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),headless=True,args=['--no-sandbox'])
 errors=[]; external=[]
 page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1,accept_downloads=True)
 page.on('pageerror',lambda err:errors.append(str(err)))
 page.on('request',lambda req:external.append(req.url) if req.url.startswith(('http://','https://')) else None)
 page.set_default_timeout(10000)
 page.goto((ROOT/'index.html').as_uri())
 page.wait_for_selector('#gateTitle')
 assert page.locator('#gateTitle').inner_text()=='Hold for review'
 assert page.locator('#metrics .metric strong').all_inner_texts()==['16','13','13','4']
 assert page.locator('#navCount').inner_text()=='16'
 assert page.locator('#priorityRows tr').count()==5
 assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 page.screenshot(path=str(PREVIEW/'desktop.png'),full_page=True)
 page.locator('button[data-view=exceptions]').click()
 page.locator('#search').fill('duplicate sku')
 # Search accepts actual code ("duplicate_sku"), message or SKU. Use SKU search.
 page.locator('#search').fill('PI-1201')
 assert page.locator('#exceptionRows tr').count()==2
 page.locator('#exceptionRows .detail-btn').first.click()
 assert page.locator('#detailDialog').is_visible()
 assert 'SKU' in page.locator('#detailAction').inner_text()
 page.keyboard.press('Escape')
 assert not page.locator('#detailDialog').is_visible()
 page.locator('#clearFilters').click()
 page.locator('#domain').select_option('Inventory')
 assert 'of 16 exceptions' in page.locator('#resultCount').inner_text()
 with page.expect_download() as dl:page.locator('#exportCSV').click()
 csv_text=pathlib.Path(dl.value.path()).read_text()
 assert 'INVENTORY_DRIFT' in csv_text and 'DUPLICATE_SKU' in csv_text
 page.locator('button[data-view=proposals]').click()
 assert page.locator('#proposalRows tr').count()==4
 assert page.locator('#proposalRows .delta').all_inner_texts()==['+4','-2','+3','-1']
 page.screenshot(path=str(PREVIEW/'inventory.png'),full_page=True)
 with page.expect_download() as dl:page.locator('#exportFromProposals').click()
 data=json.loads(pathlib.Path(dl.value.path()).read_text())
 assert len(data['proposals'])==4 and all(x['reviewRequired'] for x in data['proposals'])
 assert data['gate']=='hold'
 page.locator('#startCustom').click()
 assert page.locator('#modeBadge').inner_text().strip()=='Local import'
 assert page.locator('.source-status.loaded').count()==0
 assert page.locator('#runAudit').is_disabled()
 page.locator('#source-catalog').set_input_files(str(ROOT/'fixtures/shopify-catalog.jsonl'))
 expect(page.locator('#runAudit')).to_be_enabled()
 with tempfile.TemporaryDirectory() as td:
  bad=pathlib.Path(td)/'bad.csv';bad.write_text('bad,header\na,b\n')
  page.locator('#source-shop').set_input_files(str(bad))
  page.wait_for_selector('.source-status.error')
  assert page.locator('#runAudit').is_disabled()
  assert 'Missing required' in page.locator('.source-error').inner_text()
  page.locator('#source-shop').set_input_files(str(ROOT/'fixtures/shopify-inventory.csv'))
  expect(page.locator(".source-status.loaded")).to_have_count(2)
  page.locator('#source-erp').set_input_files(str(ROOT/'fixtures/erp-inventory.csv'))
  expect(page.locator(".source-status.loaded")).to_have_count(3)
  page.locator('#source-fitment').set_input_files(str(ROOT/'fixtures/fitment.csv'))
  expect(page.locator(".source-status.loaded")).to_have_count(4)
  page.locator('#runAudit').click()
  assert page.locator('#gateTitle').inner_text()=='Hold for review'
  assert page.locator('#metrics .metric strong').all_inner_texts()==['16','13','13','4']
 page.locator('#loadDemo').click()
 assert page.locator('#modeBadge').inner_text().strip()=='Synthetic demo'
 mobile=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 mobile.on('pageerror',lambda err:errors.append(str(err)))
 mobile.on('request',lambda req:external.append(req.url) if req.url.startswith(('http://','https://')) else None)
 mobile.set_default_timeout(10000)
 mobile.goto((ROOT/'index.html').as_uri())
 mobile.wait_for_selector('#gateTitle')
 assert mobile.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 mobile.screenshot(path=str(PREVIEW/'mobile.png'),full_page=True)
 mobile.locator('button[data-view=exceptions]').click()
 assert mobile.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 mobile.locator('#exceptionRows .detail-btn').first.click()
 assert mobile.locator('#detailDialog').is_visible()
 mobile.locator('#closeDetail').click()
 mobile.locator('button[data-view=sources]').click()
 assert mobile.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 mobile.set_viewport_size({'width':320,'height':720})
 assert mobile.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 mobile.locator('button[data-view=overview]').click()
 assert mobile.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
 assert not errors,errors
 assert not external,external
 print('PASS: desktop dashboard, filter and detail, complete CSV export, 4 exact inventory deltas, JSON review export, isolation of custom mode, invalid file rejection and recovery, 4 local file imports, demo reset, mobile layout, keyboard dismissal, and no external requests/page errors.')
 browser.close()
