// 独立、显式开启的浏览器直连补测。只访问两个指定公开 Greenhouse 企业列表。
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
if(process.env.PUBLIC_ATS_CHECK!=='two-boards')throw Error('请先核对两个公开目标')
const base='/interview-prep-app/'
const server=await preview({configFile:false,base,preview:{host:'127.0.0.1',port:4190,strictPort:true}})
const origin='http://127.0.0.1:4190',rows=[]
let browser
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 const page=await browser.newPage({viewport:{width:440,height:956},deviceScaleFactor:3,isMobile:true,hasTouch:true})
 page.setDefaultTimeout(12000)
 for(const id of ['10alabs','10beauty']){
  const cancel=id==='10beauty',row={id,cancel,at:new Date(),requests:0}
  const target='https://boards-api.greenhouse.io/v1/boards/'+id+'/jobs'
  await page.route('https://**/*',r=>{
   if(r.request().url()!==target||row.requests++)return r.abort()
   return r.continue()
  })
  const status=r=>{if(r.url()===target)row.status=r.status()}
  page.on('response',status)
  await page.goto(origin+base+'#/jobs')
  const click=name=>page.getByRole('button',{name}).first().click()
  await click('企业名录');await page.getByLabel('查找企业').fill(id)
  await page.locator('dialog .row').first().click()
  await page.getByText(/1 家 · 1 批/).waitFor()
  const start=Date.now(),sent=page.waitForRequest(target)
  await click('确认并开始');await sent
  if(cancel)await click('停止检索')
  await page.getByText(cancel?'已中止':'本次检索',{exact:true}).waitFor()
  await page.waitForTimeout(cancel?1000:450)
  row.elapsedWithWait=Date.now()-start
  row.displayed=await page.locator('.listing').count()
  row.progress=await page.locator('progress').getAttribute('value')
  row.source=await page.locator('main details small').allTextContents()
  assert.equal(row.requests,1)
  if(!cancel&&row.displayed){
   await page.locator('.listing').first().click()
   await click('收藏岗位')
   await page.goto(origin+base+'#/jobs/pipeline')
   await page.locator('.listing').first().waitFor()
   row.saved=true
  }
  rows.push(row);console.log(row)
  await page.unroute('https://**/*');page.off('response',status)
  if([403,429].includes(row.status))break
 }
 writeFileSync('reports/phase-1/browser-live.json',JSON.stringify(rows,null,2)+'\n')
}finally{await browser?.close();await server.close()}
