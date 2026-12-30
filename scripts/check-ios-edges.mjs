import {preview} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('tmp',{recursive:true})
const server=await preview({configFile:false,build:{outDir:'dist'},preview:{host:'127.0.0.1',port:4197,strictPort:true}})
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 for(const [height,top] of [[956,62],[894,0],[894,62],[956,0]]){
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:440,height},screen:{width:440,height:956},deviceScaleFactor:3,serviceWorkers:'block'})
  await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  const cdp=await p.context().newCDPSession(p)
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom:34}})
  await p.goto('http://127.0.0.1:4197/#/jobs/monitor')
  await p.waitForSelector('h1')
  for(const state of ['main','dialog','scroll']){
   if(state==='dialog')await p.getByRole('button',{name:'管理'}).click()
   if(state==='scroll')await p.locator('dialog').evaluate(el=>el.scrollTop=200)
   const pos=await p.evaluate(()=>{
    const rect=q=>document.querySelector(q).getBoundingClientRect()
    return {nav:rect('nav').bottom,label:rect('nav a span').bottom,heading:(document.querySelector('dialog')?rect('dialog h2'):rect('h1')).top,solid:document.elementFromPoint(220,4).className,hit:!!document.elementFromPoint(220,innerHeight-40).closest('nav a'),overflow:document.documentElement.scrollWidth-innerWidth}
   })
   console.log(height,top,state,JSON.stringify(pos))
   if(state==='main')await p.screenshot({path:'tmp/edge'+height+'-'+top+'.png',scale:'css'})
   assert(pos.nav===height&&pos.label>=height-36&&pos.hit&&pos.solid==='statusFill'&&pos.overflow===0&&pos.heading>=Math.max(top+44,height===956?106:44))
  }
  await p.close()
 }
}finally{await browser?.close();await server.close()}
