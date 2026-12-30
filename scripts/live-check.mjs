import {readFileSync,writeFileSync} from 'node:fs'
import {defaults,select,scan,endpoint} from '../shared/search.ts'
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const groups=read('data/role_synonyms.yaml'),list=read('data/company_directory.json')
const results=[]
for(const [ind,city,role] of [[5,'常州','卷绕'],[1,'深圳','嵌入式'],[0,'杭州','产品经理']]){
 const q={...defaults,industry:read('data/industries.json')[ind],city,role}
 const start=Date.now(),picked=select(list,q),rows=[]
 const load=async(c,signal)=>{
  const [url,opts]=endpoint(c)
  const res=await fetch(url,{...opts,redirect:'error',signal,headers:{...opts.headers,Origin:'https://example.invalid'}})
  if(!res.ok)throw Error('HTTP '+res.status)
  const cors=res.headers.get('access-control-allow-origin')
  const data=await res.json()
  data._cors=cors==='*'
  return data
 }
 const cors={}
 await scan(picked,q,groups,new AbortController().signal,async(c,s)=>{const data=await load(c,s);cors[c.id]=data._cors;return data},(p,hits)=>rows.push({...p,hits:hits.length,allowOriginStar:cors[p.id]}))
 const item={industry:q.industry,city,role,at:new Date(start).toISOString(),elapsed:Date.now()-start,candidates:picked.length,rows}
 results.push(item)
 writeFileSync('reports/phase-1/live.json',JSON.stringify(results,null,2)+'\n')
 console.log(q.industry,item.elapsed,picked.length,rows.filter(r=>['完整','部分','线索'].includes(r.state)).length,rows.reduce((a,r)=>a+r.accepted,0))
 if(rows.some(r=>/^HTTP (403|429)/.test(r.state)))break
}
