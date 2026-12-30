import {preview} from 'vite'
import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('tmp',{recursive:true})
const server=await preview({configFile:false,build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4197,strictPort:true}})
let browser
try{
 const safari=process.argv.includes('--webkit')
 browser=safari?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 for(const [height,top] of [[956,62],[894,0],[894,62],[956,0]]){
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:440,height},screen:{width:440,height:956},deviceScaleFactor:3,serviceWorkers:'block'})
  await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  const cdp=safari?null:await p.context().newCDPSession(p)
  await cdp?.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom:34}})
  await p.goto('http://127.0.0.1:4197/#/jobs/monitor')
  await p.waitForSelector('h1')
  if(safari)await p.evaluate(t=>{
   document.documentElement.style.setProperty('--top',t+'px')
   document.documentElement.style.setProperty('--bottom','34px')
  },top)
  for(const state of ['main','document','dialog','scroll']){
   if(state==='document')await p.evaluate(()=>{document.querySelector('main').style.minHeight='200vh';window.scrollTo(0,240)})
   if(state==='dialog')await p.getByRole('button',{name:'管理'}).click()
   if(state==='scroll')await p.locator('dialog').evaluate(el=>el.scrollTop=200)
   const pos=await p.evaluate(()=>{
    const rect=q=>document.querySelector(q).getBoundingClientRect()
    return {first:rect("nav a:first-of-type").left,last:innerWidth-rect("nav a:last-of-type").right,content:rect("main>.segment").top,nav:rect('nav').bottom,label:rect('nav a span').bottom,heading:(document.querySelector('dialog')?rect('dialog h2'):rect('h1')).top,solid:getComputedStyle(document.elementFromPoint(220,4)).backgroundColor,fixed:getComputedStyle(document.querySelector('nav')).position,scroll:scrollY,hit:!!document.elementFromPoint(220,innerHeight-40).closest('nav a'),overflow:document.documentElement.scrollWidth-innerWidth}
   })
   console.log(height,top,state,JSON.stringify(pos))
   if(state==='main')await p.screenshot({path:'tmp/'+(safari?'webkit':'edge')+height+'-'+top+'.png',scale:'css'})
   assert(pos.nav===height&&pos.first>=12&&pos.last>=12&&height-pos.label>=30&&height-pos.label<=33&&pos.hit&&pos.fixed==='fixed'&&pos.solid!=='rgba(0, 0, 0, 0)'&&(state!=='document'||pos.scroll===240)&&pos.overflow===0&&pos.heading>=Math.max(top+28,height===956?90:28))
   if(state==='main'){
    const safeTop=height===956?62:top
    assert(Math.abs(pos.content-(safeTop+92))<1)
    assert(pos.heading>=safeTop+38&&pos.heading<=safeTop+44)
   }
  }
  await p.getByLabel('关闭',{exact:true}).click()
  for(const name of ['今日','简历','练习','我的','岗位']){
   await p.locator('nav a').filter({hasText:name}).click()
   await p.locator('nav a[aria-current]').filter({hasText:name}).waitFor()
   await p.waitForFunction(()=>scrollY===0)
   assert(await p.evaluate(()=>{
    const title=document.querySelector('main').firstElementChild
    return getComputedStyle(title).position==='fixed'&&title.getBoundingClientRect().top===0&&document.querySelector('nav').getBoundingClientRect().bottom===innerHeight
   }))
  }
  await p.close()
 }
}finally{await browser?.close();await server.close()}
