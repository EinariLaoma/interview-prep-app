// 仅使用临时浏览器和合成数据。构建 A 来自 dist，B 由 Vite 独立编译。
import {build,preview} from 'vite'
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,cpSync,mkdtempSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const base='/interview-prep-app/'
mkdirSync('tmp',{recursive:true})
const out=mkdtempSync('tmp/pages-')
cpSync('dist',out,{recursive:true})
const read=()=>JSON.parse(readFileSync(out+'/version.json'))
const original=read(),report={at:new Date(),original,layouts:[],checks:[]}
const server=await preview({configFile:false,base,build:{outDir:out},preview:{host:'127.0.0.1',port:4189,strictPort:true}})
const url='http://127.0.0.1:4189'+base
let browser
const done=s=>{report.checks.push(s);console.log(s)}
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true})
 report.browser=browser.version()
 const ctx=await browser.newContext({deviceScaleFactor:3,isMobile:true,hasTouch:true,viewport:{width:440,height:956},locale:'zh-CN'})
 const p=await ctx.newPage(),bad=[],external=[]
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>bad.push(e.message))
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url))bad.push(r.status()+' '+r.url())})
 p.on('request',r=>{if(r.url().startsWith('https:'))external.push(new URL(r.url()).hostname)})
 p.on('dialog',d=>d.accept())
 const cdp=await ctx.newCDPSession(p)
 const safe=async(top,bottom,left=0,right=0)=>{await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom,left,right}})}
 const shot=name=>p.screenshot({path:'tmp/'+name+'.png',scale:'css'})
 const click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click()
 const field=(name,value)=>p.getByLabel(name,{exact:true}).fill(value)
 const go=async path=>{await p.goto(url+'#/'+path);await p.reload();await p.locator('h1').first().waitFor()}
 await safe(62,34)
 await go('today')
 await p.evaluate(async()=>{await navigator.serviceWorker.ready})
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
 await p.waitForTimeout(450)
 await shot('home440')
 for(const f of ['manifest.json','version.json','icon-192.png','icon-512.png','apple-touch-icon.png','sw.js','morning.svg'])assert.equal((await ctx.request.get(url+f)).status(),200)
 done('子路径、静态资源、首次 SW 控制')
 for(const [width,height] of [[440,956],[956,440],[390,844],[402,874],[430,932],[360,800],[1440,960]]){
  const landscape=width===956,desk=width>=960
  await p.setViewportSize({width,height})
  await safe(desk||landscape?0:62,desk?0:landscape?21:34,landscape?62:0,landscape?62:0)
  for(const theme of ['light','dark']){
   await p.emulateMedia({colorScheme:theme,reducedMotion:'reduce'})
   await go('settings')
   await click('跟随系统')
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme)
   for(const path of ['today','jobs','jobs/monitor','jobs/pipeline','resumes','practice','settings']){
    await go(path)
    const state=await p.evaluate(()=>{
     const rect=document.querySelector('nav').getBoundingClientRect()
     const small=[...document.querySelectorAll('button,nav a')].filter(x=>x.offsetWidth&&(x.offsetWidth<44||x.offsetHeight<44)).length
     return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,nav:innerHeight-rect.bottom,small,tabs:document.querySelectorAll('nav a').length}
    })
    assert(state.width===width&&state.overflow<=0&&state.tabs===5&&!state.small&&state.nav===(desk?0:landscape?33:46),JSON.stringify({path,width,state}))
    if(path==='today')report.layouts.push({width,height,theme,...state})
    if((width===440||desk)&&['today','jobs'].includes(path))await shot(path+width+theme)
   }
  }
 }
 done('7 种视口 × 明暗跟随系统 × 7 个 Hash 页面，溢出、导航位置、按钮尺寸')
 await p.setViewportSize({width:440,height:956});await safe(62,34)
 await click('浅色')
 await go('resumes');await click('新建简历')
 await field('姓名','样例甲');await field('项目经历','合成体验'.repeat(150))
 await click('保存修订');await click('编辑简历');await field('求职意向','岗位甲');await click('保存修订')
 await go('jobs')
 await click(/企业名录/)
 await p.locator('dialog summary').first().click()
 await field('企业 JSON',JSON.stringify([{name:'本机企业'}]))
 await click('导入本机档案')
 await p.getByText(/已添加 1 家/).waitFor()
 await click('关闭')
 await click(/去招聘平台搜索/)
 assert.equal(await p.locator('dialog a').count(),24)
 await click(/模板 · 切换/)
 assert.equal(await p.locator('dialog a').count(),24)
 await click('关闭')
 assert.equal(external.length,0)
 await click('情报剪藏箱')
 await field('公司','合成企业');await field('岗位或素材标题','样例岗位');await field('剪藏正文','样例一\n---\n样例二')
 await click('保存剪藏')
 await go('jobs/pipeline');assert.equal(await p.locator('.listing').count(),2)
 await p.locator('.listing').first().click();await click('关闭')
 done('简历两次修订、长文本、双端各 24 入口无后台访问、两条剪藏收藏、详情')
 await go('settings');await click(/模型与代理/)
 const secret=crypto.randomUUID()
 await field('对话 Base URL','https://example.invalid/v1');await field('模型','test');await field('API Key',secret);await click('保存并确认地址')
 await click(/模型与代理/);await click('测试已保存的对话配置')
 await p.getByText('确认发送内容').waitFor();await click('关闭')
 assert.equal(external.length,0)
 const exportData=async()=>{
  const pending=p.waitForEvent('download')
  await click('导出备份')
  const raw=readFileSync(await (await pending).path(),'utf8')
  assert(!raw.includes(secret))
  return JSON.parse(raw)
 }
 const copy=await exportData()
 assert.equal(Object.keys(copy.data.personal.revisions).length,2)
 assert.equal(Object.keys(copy.data.personal.jobs).length,2)
 await click('清空本地数据')
 await p.locator('.hero').waitFor()
 assert(await p.evaluate(()=>!Object.keys(sessionStorage).length&&!Object.keys(localStorage).some(k=>k.includes('credential'))))
 await go('settings')
 await p.locator('input[type=file]').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))})
 await click('覆盖')
 await p.locator('dialog').waitFor({state:'hidden'})
 assert.deepEqual((await exportData()).data,copy.data)
 done('取消发送、凭据排除、导出、两次确认清空、覆盖恢复、逐字段比对')
 await go('jobs')
 // 使用路由拦截模拟慢响应，绝不发往外网。
 await ctx.route('https://**/*',async r=>{await new Promise(res=>setTimeout(res,600));await r.abort().catch(()=>{})})
 await click(/检索 \d+ 家企业/);await click('确认并开始')
 await p.waitForFunction(()=>document.querySelector('.searchbox').textContent.includes('停止检索'))
 await p.waitForTimeout(100);await click('停止检索')
 await p.getByText('已中止').waitFor()
 const count=external.length
 await p.waitForTimeout(1100)
 assert(count>0&&count<=2&&external.length===count)
 report.aborted=count
 done('受控慢响应，取消后未发新请求')
 await go('settings')
 await p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update()})
 await p.context().setOffline(true)
 await p.reload()
 await p.getByRole('heading',{name:'我的与设置'}).waitFor()
 await p.context().setOffline(false)
 done('清空后在线复开，再次离线启动')
 // 清空缓存后换新浏览器上下文，验证独立安装与离线启动。
 const second=await browser.newPage({viewport:{width:440,height:956}})
 second.setDefaultTimeout(12000)
 await second.addInitScript(()=>{
  const schedule=window.setInterval
  window.setInterval=(fn,ms,...args)=>{if(ms===1800000)window.runTimer=fn;return schedule(fn,ms,...args)}
 })
 await second.goto(url+'#/settings')
 await second.waitForFunction(()=>!!navigator.serviceWorker.controller)
 await second.context().setOffline(true);await second.reload();await second.getByRole('heading',{name:'我的与设置'}).waitFor()
 await second.context().setOffline(false)
 done('断网重载与恢复')
 const changeVersion=b=>writeFileSync(out+'/version.json',JSON.stringify(b))
 changeVersion({...original,buildId:'simulation'})
 const show=async()=>second.locator('.banner').waitFor()
 const button=name=>second.getByRole('button',{name}).click()
 await button('检查更新');await show()
 changeVersion(original);await button('检查更新');await second.locator('.banner').waitFor({state:'hidden'})
 changeVersion({...original,buildId:'simulation'})
 await second.evaluate(()=>window.runTimer());await show()
 await button('稍后');await second.reload();await show()
 done('手动、定时回调与启动版本检测')
 changeVersion(original);await button('检查更新');await second.locator('.banner').waitFor({state:'hidden'})
 await second.goto(url+'#/resumes')
 await button('新建简历')
 await second.getByLabel('姓名',{exact:true}).fill('更新保留样例')
 await build({build:{outDir:out,emptyOutDir:false},logLevel:'error'})
 report.second=read()
 assert.notEqual(original.buildId,report.second.buildId)
 await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await show()
 assert.equal(await second.getByLabel('姓名',{exact:true}).inputValue(),'更新保留样例')
 await button('保存修订')
 await Promise.all([second.waitForEvent('load'),button('现在更新')])
 await second.getByText('更新保留样例').waitFor()
 await second.goto(url+'#/settings')
 await second.getByText(new RegExp(report.second.buildId.slice(-8))).waitFor()
 await second.context().setOffline(true);await second.reload()
 await second.getByText(new RegExp(report.second.buildId.slice(-8))).waitFor()
 done('回前台事件、编辑未被刷新、保存后真实第二构建激活、离线复开')
 assert.deepEqual(bad,[])
 writeFileSync('reports/phase-1/browser.json',JSON.stringify(report,null,2)+'\n')
}finally{await browser?.close();await server.close()}
