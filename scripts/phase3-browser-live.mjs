import {preview} from 'vite'
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {pool} from '../shared/pool.ts'
import {endpoint} from '../shared/search.ts'
if(process.env.PHASE3_LIVE!=='yes')throw Error('需要显式启用实测')
const server=await preview({configFile:false,build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4196,strictPort:true}})
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true})
 const ctx=await browser.newContext({deviceScaleFactor:3,isMobile:true,hasTouch:true,viewport:{width:440,height:956},locale:'zh-CN'})
 const p=await ctx.newPage(),calls=new Set(),rejected=[],approved=new Map(pool.map(c=>[endpoint(c,true)[0],c.id]))
 p.on('pageerror',e=>console.error(e.message))
 await p.route('https://**/*',async route=>{
  const u=route.request().url(),id=approved.get(u)
  if(!id||calls.has(id)){rejected.push(id||'unknown');return route.abort()}
  calls.add(id);await route.continue()
 })
 await p.goto('http://127.0.0.1:4196/#/jobs/monitor')
 await p.getByText('手动监测',{exact:true}).click()
 const start=new Date()
 await p.getByText('开始扫描',{exact:true}).click()
 await p.locator('.monitor [role=status]').waitFor({timeout:900000})
 const message=await p.locator('.monitor [role=status]').innerText()
 const coverage=await p.evaluate(async()=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('career_atelier_v1_research');r.onsuccess=()=>resolve(r.result)})
  const list=await new Promise(resolve=>{const r=db.transaction('coverage').objectStore('coverage').getAll();r.onsuccess=()=>resolve(r.result)})
  db.close();return list[0]||[]
 })
 const states={}
 for(const row of coverage)states[row.state]=(states[row.state]||0)+1
 const result={build:JSON.parse(readFileSync('dist/version.json')),browser:browser.version(),start,end:new Date(),sent:calls.size,rejected:rejected.length,states,message,readouts:await p.locator('.readouts strong').allInnerTexts()}
 console.log(result)
 assert.equal(rejected.length,0)
 writeFileSync('reports/phase-3/browser-live.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser?.close();await server.close()}
