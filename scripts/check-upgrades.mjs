// 单独的已知原链对照。仅访问名录内企业列表，不请求线索本身。
import {companies} from '../shared/directory.ts'
import {endpoint,defaults,parse} from '../shared/search.ts'
import {lead,reconcile} from '../shared/discovery.ts'
import refs from '../probes/phase2-controls.json' with {type:'json'}
import {writeFileSync} from 'node:fs'
if(process.env.PHASE2_SCAN!=='controls')throw Error('需要显式选择对照测试')
const out=[]
for(const c of companies.filter(c=>c.ats==='beisen')){
 const links=refs.filter(u=>u.startsWith(c.official))
 if(!links.length)continue
 const t=Date.now(),row={id:c.id,at:new Date(t),anchors:links.length}
 try{
  const [url,opt]=endpoint(c)
  const r=await fetch(url,{...opt,redirect:'error',signal:AbortSignal.timeout(9000)})
  row.status=r.status
  if(r.ok){
   const jobs=parse(c,await r.json()).jobs
   const leads=links.map(url=>lead({title:c.name,content:'',url},0,defaults,[],[c])).filter(Boolean)
   const result=reconcile(jobs,leads,defaults)
   row.received=jobs.length
   row.upgraded=result.upgrades;row.pending=result.pending.length
   row.evidence=result.records.filter(j=>j.verified).map(j=>({url:j.url,changed:j.changed,hasCity:!!j.city,hasTitle:!!j.title}))
  }
 }catch{row.error='连接或解析失败'}
 row.ms=Date.now()-t;out.push(row)
 console.log(c.id,row.status,row.anchors,row.upgraded)
 writeFileSync('reports/phase-2/upgrades.json',JSON.stringify(out,null,2)+'\n')
 if([403,429].includes(row.status))break
 await new Promise(resolve=>setTimeout(resolve,650))
}
