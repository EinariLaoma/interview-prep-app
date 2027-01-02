import {z} from 'zod'
import {offerSchema} from '../shared/offer.ts'
export const P='career_atelier_v1_'
export const id=()=>crypto.randomUUID()
export const now=()=>new Date().toISOString()
const key=z.string().min(1).max(256).refine(k=>!['__proto__','prototype','constructor'].includes(k))
const txt=z.string().max(60000)
const link=z.string().refine(s=>{
 if(!s)return true
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&![...u.searchParams.keys()].some(k=>/key|token|secret|auth|password/i.test(k))}catch{return false}
},'请使用不含登录凭据的 HTTPS 链接')
function instantText(){return z.string().datetime()}
const listing=z.object({id:key,company:txt,companyId:key,title:txt,city:txt,url:link,source:txt,verified:z.boolean(),date:txt,salary:txt,education:txt,experience:txt,captured:txt,description:txt,reason:txt.optional(),guid:txt.optional(),changed:txt.optional(),commercial:z.boolean().optional(),matchRevisionId:key.optional(),kind:txt.optional(),tags:z.array(z.string().max(60)).max(40).optional()})
export type Posting=z.infer<typeof listing>
const practice=z.object({id:key,jobId:key.optional(),title:txt,createdAt:instantText(),items:z.array(z.object({q:txt,tip:txt,topic:txt,answer:txt,feedback:txt})).max(40)})
export type Practice=z.infer<typeof practice>
// 企业调研：每条结论都带来源编号，编号从 1 开始，对应 sources 的顺序。
const point=z.object({t:txt,s:z.array(z.number().int().min(1).max(60)).max(12)})
const research=z.object({id:key,company:txt,role:txt,at:z.string().datetime(),sum:txt,pay:z.array(point).max(12),life:z.array(point).max(12),good:z.array(point).max(12),bad:z.array(point).max(12),interview:z.array(point).max(12),risk:z.array(point).max(12),sources:z.array(z.object({title:txt,url:link,host:txt,text:txt,topic:txt})).max(60)})
export type Research=z.infer<typeof research>
const draft=z.object({id:key,resume:z.object({at:instantText(),text:txt}).optional(),hello:z.object({at:instantText(),text:txt}).optional()})
export const goodLink=(s:string)=>!!s&&link.safeParse(s).success
export const stages={watching:'关注中',applied:'已投递',written:'笔试',first:'一面',second:'二面',final:'终面',offer:'Offer',archived:'已归档'}
const stage=z.enum(['watching','applied','written','first','second','final','offer','archived'])
const instant=z.string().datetime()
const change=z.object({id:key,from:stage.optional(),to:stage,at:instant,memo:txt.optional()})
const application=z.object({id:key,jobId:key,stage,history:z.array(change).min(1),submittedAt:instant.optional(),submittedRevisionId:key.optional(),nextAction:txt.optional(),nudged:instant.optional()})
const agenda=z.object({id:key,jobId:key,applicationId:key,title:txt,startAt:instant,timezone:txt,status:z.enum(['open','done','cancelled']),kind:z.enum(['interview','test','follow-up','other']),location:txt})
const note=z.object({id:key,applicationId:key,revisionId:key.optional(),stage,happenedAt:instant,questions:z.array(txt),notes:txt})
// action：换成 alias / 换成 XXX / 删掉 / 确认不是隐私。旧版没有填替代内容的词，会重新要求填写。
const identity=z.object({real:txt,alias:txt,kind:txt,action:z.enum(['replace','mask','drop','keep']).default('replace')})
// more 是籍贯、出生年月、政治面貌这类，默认不写进导出的简历，也永远不给 AI
const profile=z.object({name:txt,phone:txt,email:txt,city:txt,role:txt,school:txt,company:txt,education:txt,work:txt,projects:txt,skills:txt,awards:txt,summary:txt.default(''),more:txt.default('')})
const rev=z.object({id:key,resumeId:key,body:profile,createdAt:txt})
const settings=z.object({
 appearance:z.object({theme:z.enum(['light','dark','system']),fontScale:z.number().int().min(85).max(135).default(100)}).default({theme:'system'}),
 // mode 和 previewBeforeSend 已经不再起作用：替换一律由使用者逐条决定，发送前一律先看全文。保留字段只为兼容旧备份。
 privacy:z.object({mode:z.literal('alias').catch('alias'),terms:z.array(identity),previewBeforeSend:z.literal(true).catch(true)}).default({mode:'alias',terms:[],previewBeforeSend:true}),
 services:z.object({baseUrl:link,model:z.string().regex(/^[a-z\d_.:/-]{0,128}$/i),proxy:link,scope:z.enum(['session','device']),proxyScope:z.enum(['session','device']).default('session')}).default({baseUrl:'',model:'',proxy:'',scope:'device'})
})
const workspace=z.object({
 synonyms:z.array(z.array(z.string().min(1).max(50)).min(2).max(12)).max(60).default([]),
 applications:z.record(key,application).default({}),
 agenda:z.record(key,agenda).default({}),
 interviewNotes:z.record(key,note).default({}),
 offers:z.record(key,offerSchema).default({}),
 // 现在这份工作的收入，只用来和 Offer 比
 present:offerSchema.optional(),
 preferences:z.object({roles:txt,cities:txt,phase:txt,activeResumeId:txt,kind:txt.default(''),degree:txt.default(''),industries:z.array(z.string().max(60)).max(30).default([]),avoid:z.array(z.string().max(20)).max(10).default([]),years:z.number().min(-1).max(60).default(-1),pay:z.number().min(0).max(10_000_000).default(0)}).default({roles:'',cities:'',phase:'准备中',activeResumeId:''}),
 practice:z.record(key,practice).default({}),
 research:z.record(key,research).default({}),
 follows:z.array(key).max(500).default([]),
 // 不想再看到的岗位和企业、看过的岗位、订阅的搜索、按岗位保存的 AI 结果、签约核对进度
 skips:z.array(key).max(5000).default([]),
 skipCompanies:z.array(z.object({id:key,name:txt})).max(500).default([]),
 viewed:z.array(key).max(2000).default([]),
 alerts:z.array(z.object({id:key,name:txt,f:z.object({text:txt,cities:z.array(txt),families:z.array(txt),industries:z.array(txt),kind:txt,degree:z.number(),company:txt,fit:z.boolean().optional()})})).max(30).default([]),
 drafts:z.record(key,draft).default({}),
 checks:z.array(z.string().max(320)).max(2000).default([]),
 jobs:z.record(key,listing).default({}),
 sources:z.record(key,z.object({id:key,title:txt,companyId:key,excerpt:txt,url:link,capturedAt:txt})).default({}),
 companies:z.record(key,z.object({id:key,name:txt,official:link,industry:txt,notes:txt})).default({}),
 companyAliases:z.record(key,z.object({id:key,companyId:key,alias:txt})).default({}),
 resumes:z.record(key,z.object({id:key,label:txt,headRevisionId:key,look:z.object({t:z.string().max(20),color:z.string().max(9),size:z.number().int().min(-1).max(1),more:z.boolean()}).optional()})).default({}),
 revisions:z.record(key,rev).default({}),
 watchGroups:z.record(key,z.object({id:key,name:txt,revision:key.optional(),industry:txt,cities:z.array(txt),roleKeywords:z.array(txt),companyIds:z.array(txt)})).default({}),
 searchSettings:z.object({limit:z.number().int().min(1).max(200),period:z.enum(['off','daily','weekly'])}).default({limit:200,period:'off'})
})
const schema=z.object({settings:settings.default({}),personal:workspace,demo:workspace.optional()})
export type Data=z.infer<typeof schema>
export type Person=Data['personal']
export type Body=z.output<typeof profile>
export type Policy=Data['settings']['privacy']
export function localCompanies(text:string){
 if(text.length>500000)throw Error('名录过大')
 const schema=z.object({name:z.string().trim().min(1).max(128),official:link.default(''),industry:z.string().max(64).default('')}).strict()
 return z.array(schema).min(1).max(500).parse(JSON.parse(text))
}
export const emptyBody=():Body=>Object.fromEntries(Object.keys(profile.shape).map(k=>[k,''])) as Body
export const blank=():Data=>schema.parse({personal:{}})
export function check(d:unknown):Data{
 const data=schema.parse(d)
 for(const w of [data.personal,data.demo])if(w){
  for(const module of [w.jobs,w.sources,w.companies,w.companyAliases,w.resumes,w.revisions,w.watchGroups,w.applications,w.agenda,w.interviewNotes,w.offers,w.practice,w.research,w.drafts]){
   for(const [k,row] of Object.entries(module))if(k!==row.id)throw Error('记录编号不符')
  }
  const active=new Set<string>()
  for(const j of Object.values(w.jobs))if(j.matchRevisionId&&!Object.hasOwn(w.revisions,j.matchRevisionId))throw Error('匹配修订不存在')
  for(const a of Object.values(w.applications)){
   if(!Object.hasOwn(w.jobs,a.jobId)||a.history.at(-1)?.to!==a.stage||a.history.some((h,i)=>h.from!==a.history[i-1]?.to))throw Error('投递历史或岗位不匹配')
   if(a.stage!=='archived'&&active.has(a.jobId))throw Error('该岗位已有活跃投递')
   if(a.stage!=='archived')active.add(a.jobId)
   if((a.history.some(h=>!['watching','archived'].includes(h.to))||a.submittedAt||a.submittedRevisionId)&&(!a.submittedAt||a.submittedRevisionId&&!Object.hasOwn(w.revisions,a.submittedRevisionId)))throw Error('投递时间或简历修订无效')
  }
  for(const x of [...Object.values(w.agenda),...Object.values(w.offers)])if(!Object.hasOwn(w.jobs,x.jobId)||x.applicationId&&w.applications[x.applicationId]?.jobId!==x.jobId)throw Error('岗位与投递不匹配')
  for(const n of Object.values(w.interviewNotes))if(!Object.hasOwn(w.applications,n.applicationId)||n.revisionId&&w.applications[n.applicationId]?.submittedRevisionId!==n.revisionId)throw Error('面试笔记关联无效')
  for(const r of Object.values(w.resumes))if(w.revisions[r.headRevisionId]?.resumeId!==r.id)throw Error('简历修订不存在')
  for(const r of Object.values(w.revisions))if(!Object.hasOwn(w.resumes,r.resumeId))throw Error('孤立简历修订')
  if(w.preferences.activeResumeId&&!Object.hasOwn(w.resumes,w.preferences.activeResumeId))throw Error('主简历缺失')
  for(const j of [...Object.values(w.jobs),...Object.values(w.sources),...Object.values(w.companyAliases)])if(!Object.hasOwn(w.companies,j.companyId))throw Error('企业关联缺失')
 }
 return data
}
export function decode(s:string){
 if(s.length>10_000_000)throw Error('备份过大')
 const b=JSON.parse(s,(k,v)=>{
  if(/^(?:__proto__|constructor|prototype|accessToken|token|apiKey|authorization|password|secret|credentials?)$/i.test(k))throw Error('备份含禁止字段')
  return v
 })
 if(![1,2,3].includes(b?.schemaVersion)||!b.data?.personal||!b.data?.settings||!Number.isFinite(Date.parse(b.exportedAt)))throw Error('备份格式或版本不符')
 for(const w of [b.data.personal,b.data.demo])if(w){
  for(const [k,v] of Object.entries(w))if(!Object.hasOwn(workspace.shape,k)&&v&&Object.keys(v).length)throw Error('备份含当前阶段尚不支持的记录，已保留原数据')
  if(b.schemaVersion===1){
   const prefs=w.preferences
   if(prefs?.goal)w.preferences={roles:prefs.goal.roles.join('、'),cities:prefs.goal.cities.join('、'),phase:prefs.goal.phase,activeResumeId:prefs.activeResumeId||''}
   w.companies??={}
   for(const j of Object.values(w.jobs||{}) as Record<string,any>[]){
    const f=j.facts??j
    j.companyId||=id()
    w.companies[j.companyId]??={id:j.companyId,name:f.company,industry:'',official:'',notes:''}
    w.jobs[j.id]={id:j.id,companyId:j.companyId,company:f.company,title:f.role||j.title,city:f.cities?.join('、')||j.city||'',url:j.url||'',source:'旧版',date:'',salary:f.salary?.original||j.salary||'',education:f.education||'',experience:f.experience||'',description:f.description||'',verified:false,captured:j.updatedAt||now()}
   }
  }
 }
 return check(b.data)
}
// 只换过模板颜色的简历还是同一份，合并时不因此多出一份
const sig=(v:unknown)=>JSON.stringify(v,(k,x)=>k==='look'?undefined:x)
export function combine(current:Data,incoming:Data){
 const d=structuredClone(current)
 for(const zone of ['personal','demo'] as const){
  const b=incoming[zone];if(!b)continue
  const a=d[zone]??=workspace.parse({})
  for(const words of b.synonyms)if(!a.synonyms.some(x=>x.join('|')===words.join('|')))a.synonyms.push(words)
  const map=new Map<string,string>()
  const groups=['companies','resumes','revisions','sources','companyAliases','jobs','watchGroups','applications','agenda','interviewNotes','offers','practice'] as const
  for(const group of groups)
   // 同一编号的企业和岗位就是同一个，不因为收藏时间不同就留两份；本机的优先，本机空着的用备份补上
   for(const [k,v] of Object.entries(b[group]))if(group!=='jobs'&&group!=='companies'&&a[group][k]&&sig(a[group][k])!==sig(v))map.set(k,id())
  for(const r of Object.values(b.revisions))if(map.has(r.id)&&a.resumes[r.resumeId]&&!map.has(r.resumeId))map.set(r.resumeId,id())
  for(const r of Object.values(b.revisions))if(map.has(r.resumeId)&&!map.has(r.id))map.set(r.id,id())
  // 引用冲突逐层向下传播。两条活跃投递相遇时保留两份独立的岗位快照。
  for(const x of Object.values(b.applications)){
   if(x.stage!=='archived'&&Object.values(a.applications).some(y=>y.jobId===x.jobId&&y.stage!=='archived'&&(x.id!==y.id||map.has(x.id)||map.has(x.submittedRevisionId||''))))map.set(x.jobId,id())
  }
  for(const x of Object.values(b.applications))if(a.applications[x.id]&&(map.has(x.jobId)||map.has(x.submittedRevisionId||'')))map.set(x.id,id())
  for(const group of groups){
   const dest:Record<string,unknown>=a[group]
   for(const [k,row] of Object.entries(b[group])){
    const v:Record<string,any>=structuredClone(row)
    for(const f of ['id','resumeId','companyId','headRevisionId','jobId','applicationId','revisionId','matchRevisionId','submittedRevisionId'])if(map.has(v[f]))v[f]=map.get(v[f])
    if((group==='jobs'||group==='companies')&&dest[k]&&v.id===k){const mine=dest[k] as Record<string,unknown>;for(const [f,x] of Object.entries(v))if((mine[f]===undefined||mine[f]===''||f==='kind'&&mine[f]==='其他')&&x!==''&&f!=='matchRevisionId')mine[f]=x;continue}
    if(v.companyIds)v.companyIds=v.companyIds.map((k:string)=>map.get(k)??k)
    if(dest[k]&&k===v.id){if(sig(v)===sig(dest[k]))continue;v.id=id()}
    dest[v.id]=v
   }
  }
  for(const [k,v] of Object.entries(b.research))if(!a.research[k]||a.research[k].at<v.at)a.research[k]=v
  // AI 草稿按种类逐项合并，同一种两边都有时留较新的
  for(const [k,v] of Object.entries(b.drafts)){
   const at=map.get(k)??k,mine=a.drafts[at]??={id:at}
   for(const f of ['resume','hello'] as const)if(v[f]&&(!mine[f]||mine[f]!.at<v[f]!.at))mine[f]=v[f]
  }
  a.present??=b.present
  for(const k of ['skips','viewed','checks'] as const)a[k]=[...new Set([...a[k],...b[k]])].slice(-2000)
  for(const c of b.skipCompanies)if(!a.skipCompanies.some(x=>x.id===c.id))a.skipCompanies.push(c)
  for(const x of b.alerts)if(a.alerts.length<30&&!a.alerts.some(y=>y.id===x.id||JSON.stringify(y.f)===JSON.stringify(x.f)))a.alerts.push(x)
  a.follows=[...new Set([...a.follows,...b.follows])]
  if(!a.preferences.activeResumeId)a.preferences.activeResumeId=map.get(b.preferences.activeResumeId)??b.preferences.activeResumeId
 }
 for(const t of incoming.settings.privacy.terms)if(!d.settings.privacy.terms.some(x=>x.real===t.real))d.settings.privacy.terms.push(t)
 return check(d)
}
/** 删掉一份简历和它的全部历史版本。投递记录保留，只是不再写明投的是哪一版。返回受影响的投递数。 */
export function removeResume(w:Person,k:string){
 const gone=new Set(Object.values(w.revisions).filter(r=>r.resumeId===k).map(r=>r.id)),hit=Object.values(w.applications).filter(a=>a.submittedRevisionId&&gone.has(a.submittedRevisionId))
 for(const a of hit)delete a.submittedRevisionId
 for(const n of Object.values(w.interviewNotes))if(n.revisionId&&gone.has(n.revisionId))delete n.revisionId
 for(const j of Object.values(w.jobs))if(j.matchRevisionId&&gone.has(j.matchRevisionId))delete j.matchRevisionId
 for(const r of gone)delete w.revisions[r]
 delete w.resumes[k]
 if(w.preferences.activeResumeId===k)w.preferences.activeResumeId=Object.keys(w.resumes)[0]??''
 return hit.length
}
type Root={schemaVersion:number;revision:number;refs:Record<string,string>}
let revision=0
export function readData(){
 const root=JSON.parse(localStorage.getItem(P+'root')||'null') as Root|null
 if(!root){revision=0;return blank()}
 if(![1,2,3].includes(root.schemaVersion))throw Error('未知数据版本')
 const d:Record<string,Record<string,unknown>>={}
 for(const [k,g] of Object.entries(root.refs)){
  const [zone,field]=k.split('_')
  if(!['settings','personal','demo'].includes(zone)||!field||!key.safeParse(field).success)throw Error('索引损坏')
  const slice=JSON.parse(localStorage.getItem(P+k+'_'+g)??'null')
  if(!slice||slice.generation!==g)throw Error('数据缺失，暂停写入')
  ;(d[zone]??={})[field]=slice.data
 }
 const result=root.schemaVersion===1?decode(JSON.stringify({data:d,schemaVersion:1,exportedAt:now()})):check(d)
 revision=root.revision
 if(root.schemaVersion===1)save(result)
 return result
}
/** 别的窗口存过东西，本窗口还没读到。 */
export function behind(){try{return (JSON.parse(localStorage.getItem(P+'root')||'{"revision":0}') as Root).revision!==revision}catch{return false}}
/** 资料读不出来时，把原始记录原样倒出来，密钥除外。 */
export function rawDump(){
 const out:Record<string,string>={}
 for(const k of Object.keys(localStorage))if(k.startsWith(P)&&!k.startsWith(P+'credential_'))out[k]=localStorage.getItem(k)!
 return JSON.stringify({app:'职途',note:'原始记录，供修复用',exportedAt:now(),records:out})
}
/** 资料损坏后用备份重建。旧的碎片原样留着，只把旧索引挪到一边。 */
export function rebuild(d:Data){
 const data=check(d),old=localStorage.getItem(P+'root')
 if(old)localStorage.setItem(P+'broken',old)
 localStorage.removeItem(P+'root');revision=0
 try{save(data)}catch(e){if(old)localStorage.setItem(P+'root',old);throw e}
}
export function save(input:Data){
 const data=check(input),prev=localStorage.getItem(P+'root')
 const root:Root=JSON.parse(prev||'{"refs":{},"revision":0}')
 if(revision!==root.revision)throw Error('其他窗口有新记录，请刷新后再编辑')
 const refs:Record<string,string>={},staged:string[]=[]
 try{
  for(const [zone,w] of Object.entries(data))if(w)for(const [m,value] of Object.entries(w)){
   const key=zone+'_'+m,old=root.refs[key]
   if(old&&root.schemaVersion>=2&&JSON.stringify(JSON.parse(localStorage.getItem(P+key+'_'+old)||'null')?.data)===JSON.stringify(value)){refs[key]=old;continue}
   const g=id(),name=P+key+'_'+g
   const raw=JSON.stringify({schemaVersion:3,generation:g,writtenAt:now(),data:value})
   localStorage.setItem(name,raw);staged.push(name)
   if(localStorage.getItem(name)!==raw)throw Error('写入校验失败')
   refs[key]=g
  }
  if(localStorage.getItem(P+'root')!==prev)throw Error('其他页面有新记录')
  localStorage.setItem(P+'root',JSON.stringify({schemaVersion:3,revision:revision+1,refs}))
  revision++
 }catch(e){staged.forEach(k=>localStorage.removeItem(k));throw e}
 for(const [k,g] of Object.entries(root.refs))if(refs[k]!==g)localStorage.removeItem(P+k+'_'+g)
}
export function clearKeys(){
 for(const storage of [localStorage,sessionStorage])for(const k of Object.keys(storage))if(k.startsWith(P+'credential_'))storage.removeItem(k)
}
export async function reset(){
 for(const storage of [localStorage,sessionStorage])for(const k of Object.keys(storage))if(k.startsWith(P))storage.removeItem(k)
 if(typeof caches!=='undefined')for(const k of await caches.keys())if(k.startsWith(P))await caches.delete(k)
 revision=0
}
// 请求浏览器不要在空间紧张时清理本站数据。安装到主屏幕后通常会直接同意。
export const keepStorage=()=>navigator.storage?.persist?.().catch(()=>false)
