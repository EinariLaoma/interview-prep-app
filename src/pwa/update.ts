import {useEffect,useState,useCallback,useRef} from 'react'
declare const __APP_VERSION__:string,__BUILD_ID__:string,__BUILD_TIME__:string
export const version=__APP_VERSION__,build=__BUILD_ID__,built=__BUILD_TIME__
const supported=import.meta.env.PROD&&'serviceWorker' in navigator
export function useUpdate(){
 const applying=useRef(false)
 const [remote,set]=useState<{version:string;buildId:string}|null>(null)
 const [status,show]=useState('等待检查'),[hide,dismiss]=useState(false)
 const check=useCallback(async(manual=false)=>{
  if(manual){show('检查中…');dismiss(false)}
  try{
   const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(6000)})
   const b=await r.json()
   if(!r.ok||typeof b.buildId!=='string'||!b.buildId||typeof b.version!=='string')throw Error()
   set(b.buildId!==build?b:null);show(b.buildId===build?'已是最新版本':'发现新构建')
  }catch{show('暂时无法检查，请联网后重试')}
 },[])
 useEffect(()=>{
  if(supported)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>show('离线服务注册失败'))
  void check()
  const t=setInterval(()=>{if(!document.hidden)void check()},60000)
  const focus=()=>{if(!document.hidden)void check()}
  document.addEventListener('visibilitychange',focus)
  window.addEventListener('pageshow',focus)
  return ()=>{clearInterval(t);document.removeEventListener('visibilitychange',focus);window.removeEventListener('pageshow',focus)}
 },[check])
 const blocked=()=>document.hidden||!!document.querySelector('dialog[open],input:focus,textarea:focus,select:focus,[aria-busy=true]')
 // 空闲自动切换。编辑、检索和待查阅结果保留到用户确认或离开页面。
 useEffect(()=>{
  if(!remote||hide||!supported)return
  const attempt=()=>{
   if(!blocked()&&!document.querySelector('[data-preserve="true"]')&&navigator.onLine)void update(true)
  }
  const t=setInterval(attempt,3000)
  return ()=>clearInterval(t)
 },[remote?.buildId,hide])
 async function update(auto=false){
  if(applying.current||!remote)return
  if(blocked()){if(!auto)alert('请先完成当前编辑或检索');return}
  applying.current=true
  try{
   const reg=supported?await navigator.serviceWorker.getRegistration('./'):undefined
   if(!reg){if(!auto)location.reload();applying.current=false;return}
   await reg.update()
   const w=reg.waiting||reg.installing
   if(w&&w.state!=='installed')await new Promise<void>((resolve,reject)=>{
    const t=setTimeout(reject,15000)
    w.addEventListener('statechange',()=>{
     if(w.state==='installed'||w.state==='activated'){clearTimeout(t);resolve()}
     if(w.state==='redundant'){clearTimeout(t);reject()}
    })
   })
   if(blocked()||auto&&document.querySelector('[data-preserve="true"]'))return
   if(reg.waiting)await new Promise<void>((resolve,reject)=>{
    const t=setTimeout(reject,12000)
    navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(t);resolve()},{once:true})
    reg.waiting?.postMessage('ACTIVATE')
   })
   // 同一构建只允许一次自动刷新，避免分批上线时版本文件先于资源到达。
   const key='career_atelier_v1_autoReload'
   if(blocked()||auto&&(document.querySelector('[data-preserve="true"]')||sessionStorage.getItem(key)===remote.buildId))return
   if(!w&&auto&&(!reg.active||!/^\d+-[a-f0-9]+$/.test(remote.buildId)))return
   if(auto)sessionStorage.setItem(key,remote.buildId)
   location.reload()
  }catch{show('更新尚未就绪，请稍后重试')}
  finally{applying.current=false}
 }
 return {remote:hide?null:remote,later:()=>dismiss(true),status,check,update:()=>update(false)}
}
