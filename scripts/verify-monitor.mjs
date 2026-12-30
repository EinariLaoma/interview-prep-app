import {preview} from 'vite'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {cpSync,writeFileSync,mkdtempSync,mkdirSync,readFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {zipSync,strToU8} from 'fflate'
import {pool} from '../shared/pool.ts'
import {presets,subset,day} from '../shared/observation.ts'
mkdirSync('tmp',{recursive:true})
const out=mkdtempSync('tmp/check3-')
cpSync('dist',out,{recursive:true})
await build({stdin:{contents:"import * as api from './src/history.ts'; window.historyTest=api",resolveDir:process.cwd()},bundle:true,outfile:out+'/local-test.js'})
const base='/interview-prep-app/',url='http://127.0.0.1:4195'+base
const server=await preview({configFile:false,base,build:{outDir:out},preview:{host:'127.0.0.1',port:4195,strictPort:true}})
const result={at:new Date(),build:JSON.parse(readFileSync(out+'/version.json')),checks:[]}
function done(s){console.log(s);result.checks.push(s)}
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true})
 const ctx=await browser.newContext({deviceScaleFactor:3,isMobile:true,hasTouch:true,viewport:{width:440,height:956},locale:'zh-CN',serviceWorkers:'block'})
 const p=await ctx.newPage(),bad=[],external=[]
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>bad.push(e.message))
 p.on('dialog',d=>d.accept())
 p.on('request',r=>{if(r.url().startsWith('https:'))external.push(r.url())})
 const cdp=await ctx.newCDPSession(p)
 await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34}})
 const click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click()
 const wait=s=>p.getByText(s,{exact:false}).first().waitFor()
 const go=async path=>{await p.goto(url+'#/'+path);await p.reload();await p.locator('h1').first().waitFor()}
 const inject=()=>p.addScriptTag({url:url+'local-test.js'})
 const shot=name=>p.screenshot({path:'tmp/'+name+'.png',scale:'css'})
 await go('resumes');await click('新建简历')
 const load=async (ext,buffer,check)=>{
  await p.locator('input[type=file]').setInputFiles({name:'fixture.'+ext,mimeType:'application/octet-stream',buffer})
  await p.getByLabel('核对提取文字').waitFor()
  assert((await p.getByLabel('核对提取文字').inputValue()).includes(check))
  await click('填入草稿')
 }
 const pdf=await p.context().newPage()
 await pdf.setContent('<p>PLC Test Sample</p>')
 const sample=await pdf.pdf();await pdf.close()
 await load('pdf',sample,'PLC')
 const doc=zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>电芯设计</w:t></w:r></w:p></w:body></w:document>')})
 await load('docx',Buffer.from(doc),'电芯设计')
 await load('txt',Buffer.from('专业技能：PLC'),'PLC')
 await load('md',Buffer.from('# 姓名：样本甲\n## 专业技能\nPLC、涂布'),'样本甲')
 assert(!await p.evaluate(()=>JSON.stringify(localStorage).includes('样本甲')))
 await click('保存修订');await wait('样本甲')
 assert.equal(external.length,0)
 done('合成 PDF、DOCX、TXT、MD 离线本地解析与校对，确认前无本机写入或外发')
 await go('jobs/monitor')
 await click('管理');await p.getByLabel('组名',{exact:true}).fill('本机关注甲');await click('另存关注组')
 await wait('尚无观测')
 await ctx.route('https://**/*',async r=>{await new Promise(res=>setTimeout(res,500));await r.abort().catch(()=>{})})
 await click('手动监测');await click('开始扫描');await click(/停止 ·/);await wait('已停止')
 assert(external.length<=2&&!external.some(s=>decodeURIComponent(s).includes('本机关注甲')))
 await ctx.unroute('https://**/*')
 await go('jobs/monitor');await wait('尚无观测')
 assert(await p.getByLabel('切换关注组').locator('option').count()>5)
 await inject()
 const save=async(g,o)=>p.evaluate(async({g,o})=>{
  const a=window.historyTest
  await a.record(a.seriesFor(g),o,new AbortController().signal,o.at-1)
 },{g,o})
 done('关注组持久化、取消未建基线')
 if(existsSync('tmp/phase3-2.json')){
  for(const n of [1,2])await save(presets[0],subset(JSON.parse(readFileSync('tmp/phase3-'+n+'.json')),presets[0],pool))
  await p.reload();await wait('观测趋势');await shot('monitor-real')
  assert.equal(await p.locator('.readouts strong').first().innerText(),'14')
  await click(/覆盖与变化/);await click(/完整企业在招/);await p.locator('dialog .row').first().click()
  assert((await p.locator('dialog a').first().getAttribute('href')).startsWith('https://job-boards.greenhouse.io/'))
  await click('关闭');await click('清空本机分析与检索缓存');await wait('尚无观测')
  await inject()
  done('两次真实锂电观测在临时浏览器回放，IndexedDB 重开、在招下钻与原链归属')
 }
 const c=pool.find(x=>x.id==='solidpower'),baseTime=Date.now()-96*day
 const snap=n=>{
  const jobs=Array.from({length:n===95?11:n===94?5:6},(_,i)=>({id:'greenhouse/'+c.id+'/'+i,title:'电芯工艺 '+i,company:c.name,companyId:c.id,industry:'新能源',kind:'未核实',source:c.ats,verified:true,city:'常州',family:'工艺',education:'本科',experience:'',date:'',tags:['PLC','涂布','DOE'],people:n===95&&i===0?'招聘人数：5人':'',salary:n===95&&i===0?'120元/月':'100元/月',url:c.official+'/jobs/'+i}))
  return {at:baseTime+n*day,jobs,coverage:[{id:c.id,name:c.name,state:'完整',count:jobs.length,total:jobs.length}]}
 }
 for(let i=0;i<96;i++)await save(presets[0],snap(i))
 await assert.rejects(save(presets[0],snap(95)))
 const stats=await p.evaluate(async g=>{
  const a=window.historyTest,h=await a.historyFor(a.seriesFor(g))
  return {length:h.trend.length,signals:h.r.signals.map(x=>x.evidence),reserve:h.r.signals.some(x=>x.reserve)}
 },presets[0])
 assert.equal(stats.length,12);assert(stats.reserve)
 await p.reload();await wait('观测趋势')
 for(const panel of ['覆盖与变化','岗位分布','薪资分位','企业热度','岗位缺口','与我的匹配']){
  await click(new RegExp(panel));await p.locator('dialog').waitFor()
  if(panel==='岗位缺口'){
   await p.locator('dialog input[type=checkbox]').check()
   for(const label of ['长期在招','消失后重现','薪资上调','招聘人数','疑似常年储备岗','新增激增'])await wait(label)
   await shot('monitor-evidence')
  }
  if(panel==='与我的匹配')await wait('DOE')
  assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=innerWidth&&document.querySelector('nav').getBoundingClientRect().bottom===innerHeight))
  await p.locator('dialog .row').first().click()
  if(panel!=='岗位缺口')await p.locator('dialog .row').first().click()
  await wait('查看原站');if(panel==='与我的匹配')await wait('本机匹配修订')
  await click('关闭')
 }
 await click(/覆盖与变化/)
 await click(/完整企业在招/);await p.locator('dialog .row').first().click();await click('收藏岗位')
 await click('清空本机分析与检索缓存');await p.reload();await wait('尚无观测')
 await go('jobs/pipeline');await wait('电芯工艺')
 done('合成 96 期写入、重复拒绝、保留 12 期、五类信号与七项分析、清空恢复与独立收藏')
 assert.deepEqual(bad,[])
 writeFileSync('reports/phase-3/monitor-ui.json',JSON.stringify(result,null,2)+'\n')
}finally{await browser?.close();await server.close()}
