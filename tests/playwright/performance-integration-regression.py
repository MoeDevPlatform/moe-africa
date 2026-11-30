import asyncio,json
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright,expect
OUT=Path('/tmp/browser/performance');OUT.mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  state={'failSave':False,'slow':False,'errorReport':False,'detailCalls':[],'patches':[],'metrics':{'views':True,'uniqueViews':True,'orders':True,'completedOrders':True,'cancelledOrders':True,'conversionRate':True,'lastOrderAt':True,'averageRating':True,'reviewCount':True,'revenue':False,'disputes':False,'availability':True,'nextReviewAt':True,'unknownMetric':True}}
  profile={'id':9001,'name':'Isolated Admin','email':'admin@example.test','role':'admin'}
  products=[{'id':101,'name':'Isolated Ankara Dress','artisanName':'Isolated Studio','category':'Clothing','views':20},{'id':102,'name':'Isolated Leather Shoes','artisanName':'Isolated Workshop','category':'Footwear','views':30}]
  async def handler(route):
   req=route.request;url=urlparse(req.url)
   if url.netloc=='localhost:8080':return await route.continue_()
   async def respond(body,status=200):await route.fulfill(status=status,content_type='application/json',body=json.dumps(body))
   if url.path.endswith('/auth/login'):return await respond({'token':'isolated-performance-access','refreshToken':'isolated-performance-refresh','user':profile})
   if url.path.endswith('/auth/profile'):return await respond(profile)
   if url.path.endswith('/admin/settings/artisan-metrics'):
    if req.method=='PATCH':
     state['patches'].append(req.post_data_json)
     await asyncio.sleep(0.5)
     if state['failSave']:return await respond({'message':'Isolated save rejected'},503)
     state['metrics'].update(req.post_data_json)
    return await respond({'metrics':state['metrics'],'catalogue':{key:'Server description for '+key for key in state['metrics']}})
   if url.path.endswith('/admin/performance/products'):
    return await respond({'data':products,'summary':{'productCount':2},'pagination':{'page':1,'pageSize':20,'totalPages':1,'totalItems':2}})
   if '/admin/performance/products/' in url.path:
    i=int(url.path.split('/')[-1]);state['detailCalls'].append(i)
    if state['slow']:await asyncio.sleep(1)
    if state['errorReport']:return await respond({'message':'Isolated detail unavailable'},503)
    row=next(row for row in products if row['id']==i)
    metrics={'views':51 if i==101 else None,'uniqueViews':35 if i==101 else None,'orders':3 if i==101 else 0,'completedOrders':2 if i==101 else 0,'cancelledOrders':1 if i==101 else 0,'disputes':0,'averageRating':4.5 if i==101 else None,'reviewCount':2 if i==101 else 0,'conversionRate':0.04 if i==101 else None,'lastOrderAt':'2026-11-20' if i==101 else None,'availability':'available','nextReviewAt':'2026-12-20'}
    return await respond({'metrics':{**row,'providerId':9,'stockCount':2,'status':'approved','createdAt':'2026-10-20','updatedAt':'2026-11-20','imageUrl':'/placeholder.svg',**metrics,'revenueByCurrency':{'NGN':10000,'USD':50} if i==101 else {},'reviewSchedule':{'status':'scheduled','lastReviewedAt':'2026-11-20','nextReviewAt':'2026-12-20'}},'trend':[]})
   return await respond({'data':[],'count':0,'total':0,'enabled':False})
  await page.route('**/*',handler)
  await page.goto('http://localhost:8080/auth',wait_until='domcontentloaded')
  await page.locator('#signin-email').fill('admin@example.test');await page.locator('#signin-password').fill('IsolatedPassword123!')
  await page.get_by_role('button',name='Sign In',exact=True).click();await page.wait_for_url('**/marketplace',wait_until='domcontentloaded')
  await page.goto('http://localhost:8080/admin/products/performance',wait_until='domcontentloaded')
  await expect(page.get_by_role('heading',name='Product Performance',exact=True)).to_be_visible()
  state['slow']=True
  await page.get_by_role('button',name='Isolated Ankara Dress',exact=True).click()
  await expect(page.get_by_role('status',name='Loading product report')).to_be_visible()
  await expect(page.get_by_test_id('product-performance-report')).to_be_visible()
  report=page.get_by_test_id('product-performance-report')
  await expect(report.get_by_text('51',exact=True)).to_be_visible()
  await expect(report.get_by_text('NGN',exact=True)).to_be_visible();await expect(report.get_by_text('USD',exact=True)).to_be_visible()
  await page.screenshot(path=str(OUT/'1_product_report.png'))
  print('PASS: page opens, correct ID endpoint requested, detail/loading and currency report rendered (isolated response)')
  await page.get_by_role('button',name='Close',exact=True).click()
  await page.get_by_role('button',name='Isolated Leather Shoes',exact=True).click()
  await expect(page.get_by_role('status',name='Loading product report')).to_be_visible()
  await expect(page.get_by_test_id('product-performance-report')).to_have_count(0)
  await expect(report).to_be_visible()
  await expect(report.get_by_role('heading',name='Isolated Leather Shoes')).to_be_visible()
  await expect(report.get_by_text('No revenue data recorded.')).to_be_visible()
  assert state['detailCalls']==[101,102],state['detailCalls']
  print('PASS: second product isolated from first, missing metrics and revenue empty state shown without list fallback')
  await page.get_by_role('button',name='Close',exact=True).click()
  await page.reload();state['errorReport']=True
  await page.get_by_role('button',name='Isolated Ankara Dress',exact=True).click()
  await expect(page.get_by_role('alert')).to_contain_text("Couldn't load this report.")
  state['errorReport']=False
  await page.get_by_role('button',name='Retry report').click()
  await expect(report).to_be_visible()
  print('PASS: failed detail has retry; retry loads report')
  await page.get_by_role('button',name='Close',exact=True).click()
  await page.goto('http://localhost:8080/admin/settings',wait_until='domcontentloaded')
  await expect(page.get_by_role('switch',name='Show Unique views to artisans')).to_be_checked()
  await expect(page.get_by_role('switch',name='Show Revenue to artisans')).not_to_be_checked()
  await expect(page.get_by_role('switch',name='Show Disputes to artisans')).not_to_be_checked()
  assert await page.get_by_role('switch').count()==13
  await page.get_by_role('switch',name='Show Product views to artisans').click()
  await page.get_by_role('button',name='Save visibility').click()
  await expect(page.get_by_role('button',name='Saving…')).to_be_disabled()
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).to_be_disabled()
  await expect(page.get_by_text('Artisan metric visibility saved',exact=True)).to_be_visible()
  assert state['patches']==[{'views':False}],state['patches']
  await page.reload()
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).not_to_be_checked()
  print('PASS: server catalogue loads, unknown key hidden, saving state shown, PATCH sends delta, persisted stub state survives refresh')
  await page.evaluate('localStorage.clear()')
  await page.goto('http://localhost:8080/auth',wait_until='domcontentloaded')
  await page.locator('#signin-email').fill('admin@example.test');await page.locator('#signin-password').fill('IsolatedPassword123!')
  await page.get_by_role('button',name='Sign In',exact=True).click();await page.wait_for_url('**/marketplace',wait_until='domcontentloaded')
  await page.goto('http://localhost:8080/admin/settings',wait_until='domcontentloaded')
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).not_to_be_checked()
  print('PASS: new isolated login reads saved setting from API')
  state['failSave']=True
  await page.get_by_role('switch',name='Show Product views to artisans').click()
  await page.get_by_role('button',name='Save visibility').click()
  await expect(page.get_by_text('Isolated save rejected',exact=True)).to_be_visible()
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).not_to_be_checked()
  await expect(page.get_by_role('button',name='Save visibility')).to_be_disabled()
  security=page.locator('div').filter(has=page.get_by_role('heading',name='Security status',exact=True)).filter(has=page.get_by_text('Failed-login lockout',exact=True)).last
  assert await security.get_by_role('switch').count()==0
  await expect(page.get_by_text('Not verified',exact=True)).to_be_visible()
  await expect(page.get_by_text('Unavailable',exact=True)).to_be_visible()
  print('PASS: failed save rolls back saved values; no fake security toggles; lockout unverified and 2FA unavailable')
  await page.screenshot(path=str(OUT/'2_settings.png'))
  await page.set_viewport_size({'width':390,'height':844})
  await page.wait_for_timeout(400)
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).to_be_visible()
  await page.get_by_role('switch',name='Show Product views to artisans').click()
  await expect(page.get_by_role('switch',name='Show Product views to artisans')).to_be_checked()
  await page.screenshot(path=str(OUT/'3_settings_mobile.png'))
  assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Settings overflow'
  await page.goto('http://localhost:8080/admin/products/performance',wait_until='domcontentloaded')
  await page.get_by_role('button',name='Isolated Ankara Dress',exact=True).click()
  await expect(report).to_be_visible()
  assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Detail overflow'
  await page.screenshot(path=str(OUT/'4_report_mobile.png'))
  print('PASS: settings and detail usable at mobile width; no horizontal page overflow')
  await browser.close()
asyncio.run(main())
