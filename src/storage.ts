import {z} from 'zod'
import {openDB} from 'idb'
import {offerSchema} from '../shared/offer.ts'
import type {Posting} from '../shared/search'
export const P='career_atelier_v1_',DB=P+'research'
export const id=()=>crypto.randomUUID()
export const now=()=>new Date().toISOString()
const key=z.string().min(1).max(256).refine(k=>!['__proto__','prototype','constructor'].includes(k))
const txt=z.string().max(60000)
const link=z.string().refine(s=>{
 if(!s)return true
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&![...u.searchParams.keys()].some(k=>/key|token|secret|auth|password/i.test(k))}catch{return false}
},'请使用不含登录凭据的 HTTPS 链接')
const listing=z.object({id:key,company:txt,companyId:key,title:txt,city:txt,url:link,source:txt,verified:z.boolean(),date:txt,salary:txt,education:txt,experience:txt,captured:txt,description:txt,reason:txt.optional(),guid:txt.optional(),changed:txt.optional(),commercial:z.boolean().optional(),matchRevisionId:key.optional()})
export const stages={watching:'关注中',applied:'已投递',written:'笔试',first:'一面',second:'二面',final:'终面',offer:'Offer',archived:'已归档'}
const stage=z.enum(['watching','applied','written','first','second','final','offer','archived'])
const instant=z.string().datetime()
const change=z.object({id:key,from:stage.optional(),to:stage,at:instant,memo:txt.optional()})
const application=z.object({id:key,jobId:key,stage,history:z.array(change).min(1),submittedAt:instant.optional(),submittedRevisionId:key.optional(),nextAction:txt.optional()})
const agenda=z.object({id:key,jobId:key,applicationId:key,title:txt,startAt:instant,timezone:txt,status:z.enum(['open','done','cancelled']),kind:z.enum(['interview','test','follow-up','other']),location:txt})
const note=z.object({id:key,applicationId:key,revisionId:key.optional(),stage,happenedAt:instant,questions:z.array(txt),notes:txt})
const identity=z.object({real:txt,alias:txt,kind:txt})
const profile=z.object({name:txt,phone:txt,email:txt,city:txt,role:txt,school:txt,company:txt,education:txt,work:txt,projects:txt,skills:txt,awards:txt})
const rev=z.object({id:key,resumeId:key,body:profile,createdAt:txt})
const settings=z.object({
 appearance:z.object({theme:z.enum(['light','dark','system']),fontScale:z.number().int().min(85).max(135).default(100)}).default({theme:'light'}),
 privacy:z.object({mode:z.enum(['alias','placeholder','remove']),terms:z.array(identity),previewBeforeSend:z.literal(true).catch(true)}).default({mode:'alias',terms:[],previewBeforeSend:true}),
 services:z.object({baseUrl:link,model:z.string().regex(/^[a-z\d_.:/-]{0,128}$/i),proxy:link,scope:z.enum(['session','device']),proxyScope:z.enum(['session','device']).default('session')}).default({baseUrl:'',model:'',proxy:'',scope:'session'})
})
const workspace=z.object({
 synonyms:z.array(z.array(z.string().min(1).max(50)).min(2).max(12)).max(60).default([]),
 applications:z.record(key,application).default({}),
 agenda:z.record(key,agenda).default({}),
 interviewNotes:z.record(key,note).default({}),
 offers:z.record(key,offerSchema).default({}),
 preferences:z.object({roles:txt,cities:txt,phase:txt,activeResumeId:txt}).default({roles:'',cities:'',phase:'准备中',activeResumeId:''}),
 jobs:z.record(key,listing).default({}),
 sources:z.record(key,z.object({id:key,title:txt,companyId:key,excerpt:txt,url:link,capturedAt:txt})).default({}),
 companies:z.record(key,z.object({id:key,name:txt,official:link,industry:txt,notes:txt})).default({}),
 companyAliases:z.record(key,z.object({id:key,companyId:key,alias:txt})).default({}),
 resumes:z.record(key,z.object({id:key,label:txt,headRevisionId:key})).default({}),
 revisions:z.record(key,rev).default({}),
 watchGroups:z.record(key,z.object({id:key,name:txt,revision:key.optional(),industry:txt,cities:z.array(txt),roleKeywords:z.array(txt),companyIds:z.array(txt)})).default({}),
 searchSettings:z.object({limit:z.number().int().min(1).max(200),period:z.enum(['off','daily','weekly'])}).default({limit:200,period:'off'})
})
const schema=z.object({settings:settings.default({}),personal:workspace,demo:workspace.optional()})
export type Data=z.infer<typeof schema>
export type Person=Data['personal']
export type Body=z.infer<typeof profile>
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
  for(const module of [w.jobs,w.sources,w.companies,w.companyAliases,w.resumes,w.revisions,w.watchGroups,w.applications,w.agenda,w.interviewNotes,w.offers]){
   for(const [k,row] of Object.entries(module))if(k!==row.id)throw Error('记录编号不符')
  }
  const active=new Set<string>()
  for(const j of Object.values(w.jobs))if(j.matchRevisionId&&!Object.hasOwn(w.revisions,j.matchRevisionId))throw Error('匹配修订不存在')
  for(const a of Object.values(w.applications)){
   if(!Object.hasOwn(w.jobs,a.jobId)||a.history.at(-1)?.to!==a.stage||a.history.some((h,i)=>h.from!==a.history[i-1]?.to))throw Error('投递历史或岗位不匹配')
   if(a.stage!=='archived'&&active.has(a.jobId))throw Error('该岗位已有活跃投递')
   if(a.stage!=='archived')active.add(a.jobId)
   if((a.history.some(h=>!['watching','archived'].includes(h.to))||a.submittedAt||a.submittedRevisionId)&&(!a.submittedAt||!a.submittedRevisionId||!Object.hasOwn(w.revisions,a.submittedRevisionId)))throw Error('请绑定投递时使用的简历修订')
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
export function combine(current:Data,incoming:Data){
 const d=structuredClone(current)
 for(const zone of ['personal','demo'] as const){
  const b=incoming[zone];if(!b)continue
  const a=d[zone]??=workspace.parse({})
  for(const words of b.synonyms)if(!a.synonyms.some(x=>x.join('|')===words.join('|')))a.synonyms.push(words)
  const map=new Map<string,string>()
  const groups=['companies','resumes','revisions','sources','companyAliases','jobs','watchGroups','applications','agenda','interviewNotes','offers'] as const
  for(const group of groups)
   for(const [k,v] of Object.entries(b[group]))if(a[group][k]&&JSON.stringify(a[group][k])!==JSON.stringify(v))map.set(k,id())
  for(const r of Object.values(b.revisions))if(map.has(r.id)&&a.resumes[r.resumeId]&&!map.has(r.resumeId))map.set(r.resumeId,id())
  for(const r of Object.values(b.revisions))if(map.has(r.resumeId)&&!map.has(r.id))map.set(r.id,id())
  // 引用冲突逐层向下传播。两条活跃投递相遇时保留两份独立的岗位快照。
  for(const j of Object.values(b.jobs))if(map.has(j.companyId)&&a.jobs[j.id])map.set(j.id,id())
  for(const x of Object.values(b.applications)){
   if(x.stage!=='archived'&&Object.values(a.applications).some(y=>y.jobId===x.jobId&&y.stage!=='archived'&&(x.id!==y.id||map.has(x.id)||map.has(x.submittedRevisionId||''))))map.set(x.jobId,id())
  }
  for(const x of Object.values(b.applications))if(a.applications[x.id]&&(map.has(x.jobId)||map.has(x.submittedRevisionId||'')))map.set(x.id,id())
  for(const group of groups){
   const dest:Record<string,unknown>=a[group]
   for(const [k,row] of Object.entries(b[group])){
    const v:Record<string,any>=structuredClone(row)
    for(const f of ['id','resumeId','companyId','headRevisionId','jobId','applicationId','revisionId','matchRevisionId','submittedRevisionId'])if(map.has(v[f]))v[f]=map.get(v[f])
    if(v.companyIds)v.companyIds=v.companyIds.map((k:string)=>map.get(k)??k)
    if(dest[k]&&JSON.stringify(v)!==JSON.stringify(dest[k])&&k===v.id)v.id=id()
    dest[v.id]=v
   }
  }
  if(!a.preferences.activeResumeId)a.preferences.activeResumeId=map.get(b.preferences.activeResumeId)??b.preferences.activeResumeId
 }
 for(const t of incoming.settings.privacy.terms)if(!d.settings.privacy.terms.some(x=>x.real===t.real))d.settings.privacy.terms.push(t)
 return check(d)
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
export const stores=['searchRuns','searchHits','snapshotHeaders','coverage','jobFacts','snapshotLinks','continuity','metrics','staging']
export async function db(){
 const d=await openDB(DB,1,{upgrade(x){for(const k of stores)x.createObjectStore(k)}})
 d.onversionchange=()=>d.close()
 return d
}
export type Run={at:number;hits:Posting[];count:number;complete:number;failed:number}
export async function writeCache(run:Run){
 const d=await db()
 try{const tx=d.transaction(['searchRuns','searchHits'],'readwrite')
 const {hits,...meta}=run
 await Promise.all([tx.objectStore('searchRuns').put(meta,'last'),tx.objectStore('searchHits').put(hits.slice(0,1000),'last'),tx.done])
 }finally{d.close()}
}
export async function readCache():Promise<Run|null>{
 const d=await db()
 try{const tx=d.transaction(['searchRuns','searchHits'],'readonly')
 const [m,h]=await Promise.all([tx.objectStore('searchRuns').get('last'),tx.objectStore('searchHits').get('last')])
 if(m&&Date.now()-m.at<86400000)return {...m,hits:z.array(listing).parse(h)}
 return null}finally{d.close()}
}
export function clearAnalysis(){
 return new Promise<void>((resolve,reject)=>{
 const r=indexedDB.deleteDatabase(DB)
 r.onsuccess=()=>resolve();r.onerror=()=>reject(Error('缓存清理失败'));r.onblocked=()=>reject(Error('请关闭其他窗口后重试'))
 })
}
export function clearKeys(){
 for(const storage of [localStorage,sessionStorage])for(const k of Object.keys(storage))if(k.startsWith(P+'credential_'))storage.removeItem(k)
}
export async function reset(){
 if(typeof indexedDB!=='undefined')await clearAnalysis()
 for(const storage of [localStorage,sessionStorage])for(const k of Object.keys(storage))if(k.startsWith(P))storage.removeItem(k)
 if('caches' in window)for(const k of await caches.keys())if(k.startsWith(P+'shell_'))await caches.delete(k)
 revision=0
}
