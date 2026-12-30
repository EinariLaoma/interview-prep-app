import {endpoint,type Company} from '../shared/search.ts'
import {sanitize} from './privacy.ts'
import {P,type Data} from './storage.ts'
type Services=Data['settings']['services']
const searchKey=P+'credential_search_https://api.tavily.com/search'
export const searchSecret=()=>sessionStorage.getItem(searchKey)||localStorage.getItem(searchKey)||''
export function setSearchSecret(key:string,remember=false){
 if(key&&!/^tvly-[\w-]{12,}$/.test(key))throw Error('密钥格式异常')
 for(const target of [sessionStorage,localStorage])target.removeItem(searchKey)
 if(key)(remember?localStorage:sessionStorage).setItem(searchKey,key)
}
export function clearModelKeys(){
 for(const target of [sessionStorage,localStorage])for(const k of Object.keys(target))if(k.startsWith(P+'credential_')&&k!==searchKey)target.removeItem(k)
}
export function safeBase(base:string){
 const url=new URL(base)
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('请使用不含参数的 HTTPS 服务地址')
 return url.href.replace(/\/+$/,'')
}
function keyName(s:Services,proxy:boolean){return P+'credential_'+(proxy?'proxy':'chat')+'_'+safeBase(proxy?s.proxy:s.baseUrl)}
export function getSecret(s:Services,proxy=false){
 if(!(proxy?s.proxy:s.baseUrl))return ''
 return ((proxy?s.proxyScope:s.scope)==='session'?sessionStorage:localStorage).getItem(keyName(s,proxy))||''
}
export function putSecret(s:Services,value:string,proxy=false){
 if(value)((proxy?s.proxyScope:s.scope)==='session'?sessionStorage:localStorage).setItem(keyName(s,proxy),value)
}
export async function loadSource(c:Company,signal:AbortSignal,settings:Services,monitor=false){
 const [url,opts]=endpoint(c,monitor)
 const proxy=c.ats==='beisen'&&settings.proxy
 let response:Response
 if(proxy){
  if(localStorage.getItem(P+'pendingProxy')===proxy)throw Error('请先核对导入的代理地址')
  const auth=getSecret(settings,true)
  response=await fetch(safeBase(proxy)+'/jobs/'+c.id,{method:'POST',signal,headers:auth?{Authorization:'Bearer '+auth}:{},credentials:'omit',cache:'no-store',redirect:'error'})
 }else{
  response=await fetch(url,{...opts,signal,credentials:'omit',cache:'no-store',redirect:'error'})
 }
 if(!response.ok)throw Error('HTTP '+response.status)
 if(!response.headers.get('content-type')?.includes('json'))throw Error('返回格式异常')
 return response.json().catch(()=>{throw Error('解析失败')})
}
// 业务只能获得已脱敏预览。许可绑定准备时的正文和接收方，确认后只能调用一次。
export function prepareTest(data:Data){
 const s=data.settings.services
 const secret=getSecret(s)
 if(!/^[a-z\d_.:/-]{1,128}$/i.test(s.model)||!secret)throw Error('请先保存有效的模型标识与密钥')
 const destination=safeBase(s.baseUrl)+'/chat/completions'
 const profiles=Object.values(data.personal.revisions).map(r=>r.body)
 const payload=sanitize('请只回答 OK。',data.settings.privacy,profiles)
 const body=JSON.stringify({model:s.model,messages:[{role:'user',content:payload.text}],max_tokens:6})
 if(sanitize(body,data.settings.privacy,profiles).count||body.includes(secret))throw Error('请检查疑似敏感字段')
 const policy=JSON.stringify(data.settings)
 let sent=false
 return {destination,body,count:payload.count,send:async()=>{
  if(sent||policy!==JSON.stringify(data.settings)||secret!==getSecret(s))throw Error('许可已失效')
  sent=true
  const r=await fetch(destination,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(15000),credentials:'omit',redirect:'error',cache:'no-store'})
  if(!r.ok)throw Error('HTTP '+r.status)
  if(typeof (await r.json())?.choices?.[0]?.message?.content!=='string')throw Error('响应格式不兼容')
 }}
}
