import {db} from './storage'
import {rules,type Fact,type Observation,type Group} from '../shared/observation'
import {compare,full,splitBy,type Tracks,type Result} from '../shared/analytics'
const tables=['snapshotHeaders','coverage','jobFacts','snapshotLinks','continuity','metrics']
type Head={at:number;refs:string[];summary:Result['summary']}
type Entry={series:string;at:number;prior?:number;tracks:Tracks;summary:Result['summary']}
export const seriesFor=(g:Group)=>JSON.stringify(['personal',rules,'pool500','manual',g.id,g.revision||0,g.industry,g.cities,g.roleKeywords,g.companyIds])
export async function record(series:string,o:Observation,signal:AbortSignal,started:number){
 if(!full(o).size)throw Error('本组没有完整列表，未推进基线')
 // 以企业为单位复用未变的岗位集合，时间、分组与个人数据不参与事实存储。
 const blocks=await Promise.all([...splitBy(o.jobs,j=>j.companyId).values()].map(async rows=>{
  rows.sort((x,y)=>x.id.localeCompare(y.id))
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))
  return {key:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''),rows}
 }))
 signal.throwIfAborted()
 const d=await db()
 try{
  const tx=d.transaction(tables,'readwrite')
  const abort=()=>{try{tx.abort()}catch{}}
  signal.addEventListener('abort',abort,{once:true})
  const store=(s:string)=>tx.objectStore(s)
  const read=async(at:number,refs:string[]):Promise<Observation>=>({
   at,coverage:await store('coverage').get([series,at]),jobs:(await Promise.all(refs.map(k=>store('jobFacts').get(k)))).flat()
  })
  try{
   signal.throwIfAborted()
   const heads:Head[]=await store('snapshotHeaders').get(series)??[]
   const prev=heads.at(-1)
   if(prev&&prev.at>=started)throw Error('已有更新或重叠观测，请重新打开看板')
   const last=prev?await read(prev.at,prev.refs):undefined
   const tracks:Tracks=await store('continuity').get(series)??{}
   const result=compare(o,last,tracks)
   const refs=blocks.map(b=>b.key),key=[series,o.at]
   heads.push({at:o.at,refs,summary:result.summary})
   const expired=heads.length>12?heads.shift():undefined
   const writes:Promise<unknown>[]=[
    store('snapshotHeaders').put(heads,series),store('coverage').add(o.coverage,key),
    store('snapshotLinks').add(refs,key),store('continuity').put(result.tracks,series),
    store('metrics').add({series,at:o.at,prior:prev?.at,tracks,summary:result.summary},key)
   ]
   for(const block of blocks)if(!prev?.refs.includes(block.key))writes.push(store('jobFacts').put(block.rows,block.key))
   if(expired){
    for(const name of ['snapshotLinks','coverage','metrics'])writes.push(store(name).delete([series,expired.at]))
    const live=new Set<string>((await store('snapshotLinks').getAll()).flat())
    for(const ref of expired.refs)if(!live.has(ref))writes.push(store('jobFacts').delete(ref))
   }
   await Promise.all([...writes,tx.done])
  }catch(e){abort();await tx.done.catch(()=>{});throw e}
  finally{signal.removeEventListener('abort',abort)}
 }finally{d.close()}
}
export async function historyFor(series:string,at?:number){
 const d=await db()
 try{
  const tx=d.transaction(tables,'readonly'),store=(s:string)=>tx.objectStore(s)
  const heads:Head[]=await store('snapshotHeaders').get(series)??[]
  if(!heads.length)return null
  const i=at?heads.findIndex(h=>h.at===at):heads.length-1
  if(i<0)throw Error('观测已过期')
  const entry:Entry=await store('metrics').get([series,heads[i].at])
  async function read(h:Head):Promise<Observation>{
   const [coverage,...rows]=await Promise.all([store('coverage').get([series,h.at]),...h.refs.map(k=>store('jobFacts').get(k))])
   if(!coverage||rows.some(x=>!x))throw Error('观测引用不完整')
   return {at:h.at,coverage,jobs:rows.flat() as Fact[]}
  }
  const [o,prev]=await Promise.all([read(heads[i]),i?read(heads[i-1]):undefined])
  const r=compare(o,prev,entry.tracks)
  return {o,prev,r,trend:heads.map(e=>e.summary)}
 }finally{d.close()}
}
export type HistoryView=NonNullable<Awaited<ReturnType<typeof historyFor>>>
export function exportObservation({o,prev,r}:HistoryView){
 const data={rules,trigger:'manual',at:o.at,previous:prev?.at,coverage:o.coverage,facts:o.jobs,summary:r.summary,priorCoverage:prev?.coverage,previousComparable:r.before,signals:r.signals,heat:r.heat}
 const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
 const a=document.createElement('a')
 a.href=url;a.download='observation-'+o.at+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),10000)
}
