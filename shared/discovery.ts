import {canonical,provider,scoreHit,planSearch,type Expression} from './tavily.ts'
import {expand,type Company,type Posting,type Query} from './search.ts'

export type ChannelStats={sent:number;credits:number;unknown:number;received:number;repeats:number;ignored:number;status:string}
export const fresh=():ChannelStats=>({sent:0,credits:0,unknown:0,received:0,repeats:0,ignored:0,status:'未启用'})
export function lead(hit:{title:string;content:string;url:string},group:number,q:Query,words:string[],approved:Company[]):Posting|null{
 const link=canonical(hit.url,group)
 if(!link||typeof hit.title!=='string'||!hit.title.trim())return null
 const description=typeof hit.content==='string'?hit.content.slice(0,600):''
 const m=scoreHit(hit.title,description,words,q.city)
 if(words.length&&!m.inText)return null
 const owner=approved.find(c=>new URL(c.official).origin===link.origin&&c.ats==='beisen')
 const commercial=group===2
 // 商业站只有索引摘要。来源字段只代表检索服务，不能由同名企业推断归属。
 const reason=commercial?'商业平台只读，未请求原站':owner?'租户匹配，等待核对原链、编号和时间':'未核验企业与岗位归属'
 return {id:'lead/'+crypto.randomUUID(),company:owner?.name||link.hostname,companyId:owner?.id||'web-'+link.hostname,title:hit.title.slice(0,200),url:link.href,commercial,description,source:'Tavily · '+link.hostname,city:'',verified:false,captured:new Date().toISOString(),date:'',salary:'',education:'',experience:'',reason:reason+(q.city?(m.place?' · 摘要提及意向城市，地点待核实':' · 未匹配城市'):'')+(!m.inTitle?' · 仅摘要相关':'')}
}
export async function discover(items:Expression[],key:string,q:Query,groups:string[][],approved:Company[],signal:AbortSignal,emit:(stats:ChannelStats,items:Posting[])=>void){
 if(items.length>5||!items.length||!key)throw Error('请确认预算与密钥')
 items.forEach(planSearch)
 const rows:Posting[]=[],seen=new Set<string>(),stats=fresh(),words=expand(q.role,groups)
 for(const item of items){
  if(signal.aborted)return
  stats.sent++;stats.status='检索中';emit({...stats},[...rows])
  const a=new AbortController(),cancel=()=>a.abort(),timer=setTimeout(cancel,18000)
  signal.addEventListener('abort',cancel,{once:true})
  let answered=false
  try{
   const x=await provider.search(key,item,a.signal)
   if(signal.aborted)return
   answered=true
   stats.received+=x.results.length
   if(x.credits===null)stats.unknown++
   else stats.credits+=x.credits
   for(const hit of x.results){
    const row=lead(hit,item.group,q,words,approved)
    if(!row){stats.ignored++;continue}
    if(seen.has(row.url)){stats.repeats++;continue}
    seen.add(row.url);rows.push(row)
   }
   if(x.credits!==1){stats.status='计费异常或未知，已停止';break}
   stats.status='完成'
  }catch(e){
   if(!answered)stats.unknown++
   const m=(e as Error).message
   stats.status=/^HTTP \d+$/.test(m)?m+' · 已停止':a.signal.aborted?'超时，已停止':'连接、跨域或格式错误，已停止'
   break
  }finally{
   clearTimeout(timer);signal.removeEventListener('abort',cancel)
   if(!signal.aborted)emit({...stats},[...rows])
  }
  if(stats.sent<items.length)await new Promise(resolve=>setTimeout(resolve,800))
 }
}
// 只从本次已授权的企业列表核对，绝不请求搜索结果 URL。
export function reconcile(official:Posting[],leads:Posting[],q:Query){
 const records=[...official],pending:Posting[]=[]
 let upgrades=0,duplicates=0
 for(const item of leads){
  if(item.commercial){pending.push(item);continue}
  const u=new URL(item.url),guid=u.searchParams.get('jobAdId')?.toLowerCase()
  const match=records.findIndex(j=>j.verified&&j.url===item.url||!!guid&&j.guid===guid&&j.companyId===item.companyId&&new URL(j.url).origin===u.origin&&/^\/(campus|social)\/detail\/?$/.test(u.pathname))
  if(match<0){pending.push(item);continue}
  const j=records[match]
  if(j.verified){duplicates++;continue}
  const time=Date.parse(j.date||j.changed||'')
  if(!Number.isFinite(time)||time>Date.now()+86400000||q.city&&!j.city){
   pending.push({...item,reason:'原链编号匹配，但缺少官方地点或有效时间证据'});continue
  }
  records[match]={...j,verified:true,url:item.url,reason:'官方租户、岗位原链编号与列表时间已核对'}
  upgrades++
 }
 return {records,pending,upgrades,duplicates}
}
