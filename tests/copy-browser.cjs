const { chromium, launchOptions }=require('./browser-config.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch(launchOptions);
 try{
  const base=process.env.SITE_URL||'http://127.0.0.1:18765';
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,permissions:['clipboard-read','clipboard-write']});
  const reader=await context.newPage();await reader.goto(base+'/');
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // A genuine insecure origin: Clipboard API is unavailable, so use the actual
  // synchronous browser copy command, then read the clipboard from localhost.
  await page.route('http://copy.test/**',async route=>{
   const url=new URL(route.request().url());const response=await route.fetch({url:base+url.pathname+url.search});await route.fulfill({response});
  });
  await page.goto('http://copy.test/');
  assert.equal(await page.evaluate(()=>isSecureContext),false);
  for(const selector of ['.hero-ip','.navbar .server-ip']){
   await reader.bringToFront();await reader.evaluate(()=>navigator.clipboard.writeText('before-copy'));
   await page.bringToFront();await page.locator(selector).tap();
   await page.locator(selector+'[data-copied="true"]').waitFor({state:'visible'});
   await reader.bringToFront();assert.equal(await reader.evaluate(()=>navigator.clipboard.readText()),'ru.mcfeather.com');
  }
  // A denied modern API falls back too; no false success when both are denied.
  await page.goto(base+'/');
  await page.evaluate(()=>{navigator.clipboard.writeText=()=>Promise.reject(new DOMException('denied','NotAllowedError'));});
  await page.locator('.hero-ip').tap();
  await page.locator('.hero-ip[data-copied="true"]').waitFor({state:'visible'});
  assert.equal(await page.locator('.ip-status').textContent(),'IP скопирован!');
  await reader.bringToFront();assert.equal(await reader.evaluate(()=>navigator.clipboard.readText()),'ru.mcfeather.com');
  await page.bringToFront();await page.evaluate(()=>{document.execCommand=()=>false;});
  const prompt = page.waitForEvent('dialog').then(async dialog=>{
    assert.equal(dialog.type(),'prompt');
    assert.equal(dialog.defaultValue(),'ru.mcfeather.com');
    await dialog.dismiss();
  });
  await page.locator('.navbar .server-ip').tap(); await prompt;
  assert.equal(await page.locator('.ip-status').textContent(),'Не удалось скопировать IP автоматически.');
  assert.deepEqual(errors,[]);await page.unrouteAll({behavior:'wait'});await context.close();
  console.log('PASS: mobile taps copy real clipboard on HTTP, both visible address buttons, denied modern API fallback, manual copy prompt');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
