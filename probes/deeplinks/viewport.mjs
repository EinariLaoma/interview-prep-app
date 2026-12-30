// Chrome 独立配置、离线渲染，完全禁止访问原站。设备模拟不等同于真机。
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=spawn(process.env.CHROME_BIN||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
 ['--headless=new','--no-first-run','--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-pipe','--user-data-dir='+resolve('tmp/phase0-tests')],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']})
let id=0,buffer='',sid
const pending=new Map()
const send=(method,params={},sessionId=sid)=>new Promise((ok,no)=>{
 pending.set(++id,{ok,no})
 browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
})
browser.stdio[4].setEncoding('utf8')
browser.stdio[4].on('data',s=>{
 const frames=(buffer+s).split('\0');buffer=frames.pop()
 for(const part of frames){
  const msg=JSON.parse(part),p=pending.get(msg.id)
  if(!p)continue
  pending.delete(msg.id)
  if(msg.error)p.no(new Error(msg.error.message));else p.ok(msg.result)
 }
})
const timeout=setTimeout(()=>{browser.kill();process.exit(2)},25000)
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 sid=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId
 await send('Network.enable')
 await send('Network.setBlockedURLs',{urls:['http://*','https://*']})
 await send('Page.navigate',{url:pathToFileURL(resolve('reports/phase-0/checklist.html')).href})
 await new Promise(r=>setTimeout(r,450))
 for(const [width,height] of [[440,956],[956,440],[390,844],[402,874],[430,932],[1440,900]]){
  const mobile=width<1000
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:mobile?3:1,mobile})
  for(const theme of ['dark','light']){
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme}]})
   const expression="(async()=>{const d=document.querySelector('#device');d.value='"+(mobile?'iPhone':'桌面')+"';d.onchange();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const sizes=[...document.querySelectorAll('button,input,select')].map(n=>n.getBoundingClientRect());return [innerWidth,innerHeight,document.documentElement.scrollWidth,document.querySelectorAll('article').length,Math.min(...sizes.map(s=>s.height)),Math.min(...sizes.map(s=>s.width)),document.documentElement.clientWidth, Math.max(...sizes.map(s=>s.right))]})()"
   const result=(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value
   console.log(theme,result)
   assert(result[0]===width&&result[2]<=result[6]&&result[7]<=result[6]&&result[3]===24&&result[4]>=44&&result[5]>=44)
  }
 }
}finally{
 clearTimeout(timeout)
 browser.stdio[3].write(JSON.stringify({id:++id,method:'Browser.close'})+'\0')
}
