import {useEffect,useState,useCallback} from 'react'
declare const __APP_VERSION__:string,__BUILD_ID__:string,__BUILD_TIME__:string
export const version=__APP_VERSION__,build=__BUILD_ID__,built=__BUILD_TIME__
const supported=import.meta.env.PROD&&'serviceWorker' in navigator
export function useUpdate(){
 const [remote,set]=useState<{version:string;buildId:string}|null>(null)
 const [status,show]=useState('等待检查'),[hide,dismiss]=useState(false)
 const check=useCallback(async(manual=false)=>{
  if(manual){show('检查中…');dismiss(false)}
  try{
   const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(6000)})
   const b=await r.json()
   if(!r.ok||!b.buildId||typeof b.version!=='string')throw Error()
   set(b.buildId!==build?b:null);show(b.buildId===build?'已是最新版本':'发现新构建')
  }catch{show('暂时无法检查，请联网后重试')}
 },[])
 useEffect(()=>{
  if(supported)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>show('离线服务注册失败'))
  void check()
  const t=setInterval(()=>{if(!document.hidden)void check()},1800000)
  const focus=()=>{if(!document.hidden)void check()}
  document.addEventListener('visibilitychange',focus)
  return ()=>{clearInterval(t);document.removeEventListener('visibilitychange',focus)}
 },[check])
 async function update(){
  if(document.querySelector('dialog[open],form:focus-within')){alert('请先完成当前编辑');return}
  try{
   const reg=supported?await navigator.serviceWorker.getRegistration('./'):undefined
   if(!reg){location.reload();return}
   await reg.update()
   const w=reg.waiting||reg.installing
   if(!w)throw Error()
   const timer=setTimeout(()=>show('更新未就绪，请稍后重试'),12000)
   navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);location.reload()},{once:true})
   const activate=()=>{if(w.state==='installed')w.postMessage('ACTIVATE')}
   w.addEventListener('statechange',activate);activate()
  }catch{show('更新尚未就绪，请稍后重试');dismiss(true)}
 }
 return {remote:hide?null:remote,later:()=>dismiss(true),status,check,update}
}
