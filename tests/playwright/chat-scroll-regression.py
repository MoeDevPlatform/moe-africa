import asyncio,json,os
from urllib.parse import urlparse
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path('/tmp/browser/chat-scroll');OUT.mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':int(os.environ.get('CHAT_TEST_WIDTH','1428')),'height':int(os.environ.get('CHAT_TEST_HEIGHT','755'))})
  state={'extra':False,'polls':0}
  profile={'id':9001,'name':'Isolated Artisan','email':'artisan@example.test','role':'artisan','artisanProfile':{'id':9,'businessName':'Isolated Studio','status':'approved'}}
  conversation={'id':41,'customerId':2,'providerId':9,'customerName':'Isolated Customer','providerName':'Isolated Studio','lastMessage':'Latest message','lastMessageTime':'2026-11-30T05:00:00Z','unreadCount':0}
  messages=[{'id':i+1,'conversationId':41,'senderId':2 if i%2==0 else 3,'senderType':'customer' if i%2==0 else 'provider','senderRole':'customer' if i%2==0 else 'admin','content':f'Isolated message {i+1}: '+('A detailed inquiry about the order. '*4),'sentAt':f'2026-11-30T05:{i:02d}:00Z'} for i in range(40)]
  async def handler(route):
   req=route.request;url=urlparse(req.url)
   if url.netloc=='localhost:8080': return await route.continue_()
   async def respond(body):await route.fulfill(status=200,content_type='application/json',body=json.dumps(body))
   if url.path.endswith('/auth/login'):return await respond({'token':'isolated-scroll-access','refreshToken':'isolated-scroll-refresh','user':profile})
   if url.path.endswith('/auth/profile'):return await respond(profile)
   if url.path.endswith('/artisans/me'):return await respond(profile['artisanProfile'])
   if url.path.endswith('/conversations'):
    return await respond({'data':[conversation] if 'as=provider' in url.query else [],'pagination':{'totalPages':1}})
   if url.path.endswith('/conversations/41/messages'):
    state['polls']+=1
    data=messages+([{'id':41,'conversationId':41,'senderId':3,'senderType':'provider','senderRole':'admin','content':'A new isolated incoming message '*int(state['extra']),'sentAt':'2026-11-30T05:41:00Z'}] if state['extra'] else [])
    return await respond({'data':data})
   return await respond({'data':[],'count':0,'total':0})
  await page.route('**/*',handler)
  await page.goto('http://localhost:8080/auth',wait_until='domcontentloaded')
  await page.locator('#signin-email').fill('artisan@example.test');await page.locator('#signin-password').fill('IsolatedPassword123!')
  await page.get_by_role('button',name='Sign In',exact=True).click();await page.wait_for_url('**/marketplace',wait_until='domcontentloaded')
  await page.get_by_test_id('floating-messages-btn').click()
  await page.get_by_test_id('messages-panel-conversation').click()
  await page.get_by_test_id('messages-panel-expand').click()
  scroller=page.locator('[data-testid="messages-thread"] > div.overflow-y-auto')
  await expect(page.get_by_text('Isolated message 40:',exact=False)).to_be_visible()
  await page.wait_for_timeout(300)
  initial=await scroller.evaluate('(el)=>({top:el.scrollTop,max:el.scrollHeight-el.clientHeight})')
  await scroller.hover();await page.mouse.wheel(0,-500);await page.wait_for_timeout(300)
  after=await scroller.evaluate('(el)=>({top:el.scrollTop,max:el.scrollHeight-el.clientHeight})')
  await page.screenshot(path=str(OUT/'scroll_up.png'))
  print('Initial:',initial,'After upward wheel:',after)
  if initial['top']-after['top']<100:
   raise AssertionError('Upward wheel snaps back to bottom')
  before=after['top'];state['extra']=True
  await page.wait_for_timeout(5500)
  after_poll=await scroller.evaluate('(el)=>el.scrollTop')
  assert abs(after_poll-before)<3,(before,after_poll)
  print('PASS: upward wheel stays in history; incoming poll does not steal scroll position')
  await page.get_by_test_id('messages-panel-minimize').click();await page.wait_for_timeout(300)
  compact=await scroller.evaluate('(el)=>el.scrollTop')
  assert abs(compact-before)<3,(before,compact)
  await page.get_by_test_id('messages-panel-expand').click();await page.wait_for_timeout(300)
  restored=await scroller.evaluate('(el)=>el.scrollTop')
  assert abs(restored-before)<3,(before,restored)
  print('PASS: minimize/expand preserves the history offset')
  await scroller.evaluate('(el)=>{el.scrollTop=0}');await page.wait_for_timeout(100)
  await page.get_by_test_id('messages-panel-minimize').click();await page.wait_for_timeout(200)
  assert await scroller.evaluate('(el)=>el.scrollTop')==0
  print('PASS: offset zero is preserved instead of treated as bottom')
  await page.screenshot(path=str(OUT/'history_preserved.png'))
  await scroller.evaluate('(el)=>{el.scrollTop=el.scrollHeight}');await page.wait_for_timeout(200)
  state['extra']=10
  await page.wait_for_timeout(5500)
  bottom=await scroller.evaluate('(el)=>el.scrollHeight-el.clientHeight-el.scrollTop')
  assert bottom<3,bottom
  print('PASS: updates still follow the bottom when the reader is at the end')
  await browser.close()
asyncio.run(main())
