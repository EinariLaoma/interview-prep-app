// 复用相同的一份公开响应运行两套算法。旧版只从指定提交取代码。全程只写统计。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {defaults,parse,scan,select,endpoint,filterJobs} from '../shared/search.ts'
import base from '../data/company_directory.json' with {type:'json'}
import extra from '../data/domestic.json' with {type:'json'}
import battery from '../data/battery.json' with {type:'json'}
if(process.env.PHASE2_SCAN!=='paired')throw Error('仅限显式授权的真实扫描')
const old=path=>execFileSync('git',['show','9ca8a0793d25e03293e01350a4d068d8e9def0ea:'+path]).toString()
mkdirSync('tmp',{recursive:true})
writeFileSync('tmp/old-search.ts',old('shared/search.ts'))
const v1=await import('../tmp/old-search.ts')
const oldWords=JSON.parse(old('data/role_synonyms.yaml')),groups=JSON.parse(readFileSync('data/role_synonyms.yaml','utf8'))
const out=[],themes=['电芯工艺','固态电池','锂电池','卷绕','涂布','叠片','化成分容','正极材料','负极材料']
const tracked=battery.map(b=>b[3]).filter(Boolean)
for(const [industry,city,role] of [['新能源','常州','卷绕'],['电子信息','深圳','嵌入式'],['互联网与软件','杭州','产品经理'],['扩展','','']]){
 const q={...defaults,industry,city,role},add=!city
 const list=add?extra:select(base,q),rows=[],at=Date.now()
 const facts=new Map()
 await scan(list,{...q,pendingCity:true},groups,new AbortController().signal,async(c,signal)=>{
  const [url,opts]=endpoint(c)
  const r=await fetch(url,{...opts,signal,redirect:'error',headers:{...opts.headers,Origin:'https://example.invalid'}})
  if(!r.ok)throw Error('HTTP '+r.status)
  const data=await r.json()
  const a=add?[]:v1.filterJobs(v1.parse(c,data).jobs,q,oldWords)
  const b=parse(c,data).jobs
  const strict=filterJobs(b,q,groups)
  const marked=tracked.includes(c.id)?Object.fromEntries(themes.map(t=>[t,filterJobs(b,{...defaults,role:t},groups).length])):undefined
  const profession=c.industry==='新能源'?'卷绕':c.industry==='电子信息'?'嵌入式':c.industry==='互联网与软件'?'产品经理':''
  facts.set(c.id,{v1:a.length,v1verified:a.filter(x=>x.verified).length,strict:strict.length,strictVerified:strict.filter(x=>x.verified).length,marked,related:profession?filterJobs(b,{...defaults,role:profession},groups).length:0})
  return data
 },(p,h)=>rows.push({...p,...facts.get(p.id),pending:h.filter(x=>!x.city&&!x.verified).length}))
 const report={industry,city,role,at:new Date(at),elapsed:Date.now()-at,candidates:list.length,rows}
 out.push(report)
 console.log(industry,report.elapsed,rows.length,rows.filter(r=>!facts.has(r.id)).length,rows.reduce((n,r)=>n+r.pending,0))
 writeFileSync('reports/phase-2/paired.json',JSON.stringify(out,null,2)+'\n')
 if(rows.some(p=>/^HTTP (403|429)/.test(p.state)))break
}
