import {day,skills as skillWords,words,type Observation,type Fact} from './observation.ts'
import {clean} from './search.ts'
export type Track={first:number;last:number;since:number;absent?:number;prior?:number}
export type Tracks=Record<string,Track>
export const full=(o?:Observation)=>new Set(o?.coverage.filter(p=>p.state==='完整'&&p.total===p.count).map(p=>p.id))
const groupKey=(j:Fact)=>j.companyId+'/'+j.family
export function splitBy<T>(list:T[],key:(j:T)=>string){
 const groups=new Map<string,T[]>()
 for(const j of list){
  const k=key(j)
  if(!groups.has(k))groups.set(k,[])
  groups.get(k)!.push(j)
 }
 return groups
}
export function pay(s:string){
 const m=s.trim().replace(/[,，\s]/g,'').match(/^(CNY|RMB|¥|￥|USD|\$)?(\d+(?:\.\d+)?)([kK万]?)(?:[-~至–](\d+(?:\.\d+)?)([kK万]?))?(元|美元)?(?:\/|每)(月|年|小时|日|month|year|hour)$/i)
 if(!m||(!m[1]&&!m[6])||(m[1]&&m[6]&&(/USD|\$/i.test(m[1])!==(m[6]==='美元'))))return null
 const mult=(u:string)=>u==='万'?10000:u?1000:1
 const lo=Number(m[2])*mult(m[3]||m[5]),hi=m[4]?Number(m[4])*mult(m[5]||m[3]):lo
 if(!(lo>0&&hi>=lo&&Number.isFinite(hi)))return null
 return {lo,hi,key:(/USD|美元|\$/i.test(s)?'USD':'CNY')+'/'+m[7].toLowerCase()+(m[4]?' 区间':' 定值')}
}
function quartiles(a:number[]){
 if(a.length<5)return null
 a.sort((x,y)=>x-y)
 return [0.25,0.5,0.75].map(q=>{
  const i=(a.length-1)*q,l=Math.floor(i)
  return Math.round((a[l]+(a[Math.ceil(i)]-a[l])*(i-l))*100)/100
 })
}
export function salaries(list:Fact[]){
 const values=list.flatMap(job=>{const p=pay(job.salary);return p?[{job,...p}]:[]})
 const missing=list.filter(j=>!j.salary).length
 return {missing,invalid:list.length-values.length-missing,n:values.length,layers:[...splitBy(values,v=>v.key)].map(([key,rows])=>({key,n:rows.length,lo:quartiles(rows.map(r=>r.lo)),hi:quartiles(rows.map(r=>r.hi)),jobs:rows.map(r=>r.job)}))}
}
export function compare(o:Observation,prev?:Observation,old:Tracks={}){
 if(!o.at||prev&&prev.at>=o.at)throw Error('重复或过期观测')
 const a=full(prev),b=full(o),common=new Set([...b].filter(k=>a.has(k)))
 // 仅当已核验的独立渠道共享企业稳定键才合并，绝不凭相似标题合并。
 const listings=splitBy(o.jobs.filter(j=>b.has(j.companyId)&&j.verified),j=>j.id)
 const stock=[...listings.values()].map(rows=>rows[0])
 const inside=(j:Fact)=>j.verified&&common.has(j.companyId)
 const before=[...new Map(prev?.jobs.filter(inside).map(j=>[j.id,j])).values()],after=stock.filter(inside)
 const last=new Map(before.map(j=>[j.id,j])),current=new Map(after.map(j=>[j.id,j]))
 const added=after.filter(j=>!last.has(j.id)),gone=before.filter(j=>!current.has(j.id))
 const tracks:Tracks={},signals:{job:Fact;points:number;reserve:boolean;track:Track;evidence:string[]}[]=[]
 const interval=prev?o.at-prev.at:0,continuous=interval<=day*1.5
 const bases=splitBy(before,groupKey),news=splitBy(added,groupKey),now=splitBy(after,groupKey)
 const surges=new Map<string,string>()
 for(const [key,rows] of news){
  const n=bases.get(key)?.length??0,m=now.get(key)?.length??0,fresh=rows.filter(j=>!old[j.id]?.absent).length
  if(n>=5&&fresh>=5&&m>=1.5*n&&!gone.some(j=>groupKey(j)===key))
   surges.set(key,'新增激增 +25 · '+n+' → '+m+'，首次新增 '+fresh+'，净增 ≥50%')
 }
 if(continuous)for(const j of gone)tracks[j.id]={first:old[j.id]?.first??prev!.at,last:prev!.at,since:old[j.id]?.since??prev!.at,absent:o.at}
 for(const j of stock){
  const prior=last.get(j.id),t=continuous&&common.has(j.companyId)?old[j.id]:undefined
  const same=prior&&prior.city===j.city&&prior.title===j.title&&prior.salary===j.salary&&prior.people===j.people&&prior.tags.join()===j.tags.join()
  const track=tracks[j.id]={first:prior&&t?t.first:o.at,last:o.at,since:same&&t?t.since:o.at,...(!prior&&t?.absent?{prior:t.last,absent:t.absent}:{})}
  if(!common.has(j.companyId))continue
  let points=0
  const evidence:string[]=[]
  const span=(o.at-track.first)/day,reserve=o.at-track.since>90*day
  if(span>30){const score=span>60?20:10;points+=score;evidence.push('长期在招 +'+score+' · '+span.toFixed(1)+' 天，超过 '+(score===20?60:30)+' 天')}
  if(t?.absent&&!prior&&t.absent===prev?.at){points+=20;evidence.push('消失后重现 +20 · '+[t.last,t.absent,o.at].map(x=>new Date(x).toISOString()).join(' → '))}
  else {
   const channels=listings.get(j.id)!.filter(x=>x.companyId===j.companyId&&x.title===j.title&&x.city===j.city)
   if(new Set(channels.map(x=>x.source)).size>1&&new Set(channels.map(x=>x.url)).size>1){
    points+=5;evidence.push('多渠道出现 +5 · '+channels.map(x=>x.source+' '+x.url).join('、'))
   }
  }
  if(Number(j.people.match(/\d+/)?.[0])>=5){points+=15;evidence.push('招聘人数 ≥5 · +15 · '+j.people)}
  const p=prior&&pay(prior.salary),q=pay(j.salary)
  if(prior&&prior.title===j.title&&prior.family===j.family&&prior.city&&prior.city===j.city&&p&&q&&p.key===q.key&&q.lo>=p.lo&&q.hi>=p.hi&&(q.lo>p.lo||q.hi>p.hi)){
   points+=20;evidence.push('薪资上调 +20 · '+prior.salary+' → '+j.salary)
  }
  const surge=surges.get(groupKey(j))
  if(!prior&&!t?.absent&&surge){points+=25;evidence.push(surge)}
  if(points)signals.push({job:j,points:Math.min(100,points)*(reserve?.25:1),reserve,track,evidence})
 }
 const counts=(jobs:Fact[])=>new Map([...splitBy(jobs,j=>j.companyId)].map(([k,v])=>[k,v.length]))
 const ns=counts(stock),bs=counts(before),inc=counts(added)
 const heat=o.coverage.filter(p=>b.has(p.id)).map(p=>{
  const n=bs.get(p.id)||0,num=inc.get(p.id)||0
  return {id:p.id,name:p.name,n:ns.get(p.id)||0,base:common.has(p.id)?n:null,added:common.has(p.id)?num:null,rate:n?num/n:null}
 })
 const salary=salaries(stock)
 return {stock,common,before,after,added,gone,signals:signals.sort((a,b)=>b.points-a.points),heat,salary,tracks,interval,
  summary:{at:o.at,planned:o.coverage.length,complete:b.size,comparable:common.size,total:b.size?stock.length:null,added:common.size?added.length:null,gone:common.size?gone.length:null,medians:Object.fromEntries(salary.layers.filter(l=>l.key.endsWith('定值')&&l.lo).map(l=>[l.key,l.lo![1]])) as Record<string,number>}}
}
export type Result=ReturnType<typeof compare>
export const axes={industry:'行业',city:'城市',family:'岗位族',experience:'经验',education:'学历',kind:'企业性质'}
export function distribution(r:Result,key:keyof typeof axes){
 const values=(rows:Fact[])=>splitBy(rows.flatMap(j=>[...new Set((key==='city'?j.city.split(/[、;；]/):[j[key]]).map(x=>x.trim()||'未知'))].map(label=>({label,j}))),v=>v.label)
 const all=values(r.stock),before=values(r.before),after=values(r.after)
 return [...new Set([...all.keys(),...before.keys()])].map(name=>({name,jobs:(all.get(name)||[]).map(x=>x.j),previous:(before.get(name)||[]).map(x=>x.j),delta:r.common.size?(after.get(name)?.length||0)-(before.get(name)?.length||0):null})).sort((a,b)=>b.jobs.length-a.jobs.length)
}
export function matching(added:Fact[],skills:string,roles:string,cities:string){
 const known=new Set(skillWords(skills)),role=words(roles),city=words(cities)
 const hits=added.map(job=>{
  const missing=job.tags.filter(t=>!known.has(t))
  const evidence=known.size>0&&!!job.tags.length
  const sum=(evidence?60:0)+(role.length?25:0)+(city.length?15:0)
  const raw=(evidence?60*(1-missing.length/job.tags.length):0)+(role.some(w=>clean(job.title).includes(clean(w)))?25:0)+(city.some(w=>clean(job.city).includes(clean(w)))?15:0)
  return {job,missing,score:sum?Math.round(raw*100/sum):null,high:evidence&&raw*100/sum>=80}
 })
 const gaps=[...splitBy(hits.flatMap(h=>h.missing.map(tag=>({tag,job:h.job}))),x=>x.tag)].map(([tag,list])=>({tag,jobs:list.map(x=>x.job),companies:new Set(list.map(x=>x.job.companyId)).size})).sort((a,b)=>b.jobs.length-a.jobs.length)
 return {hits:hits.sort((a,b)=>Number(b.high)-Number(a.high)||(b.score??0)-(a.score??0)),gaps}
}
