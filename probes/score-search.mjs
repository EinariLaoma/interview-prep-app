import * as tavily from './search/tavily.mjs'
import * as exa from './search/exa.mjs'
import * as brave from './search/brave.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const p={tavily,exa,brave}[process.env.PHASE0_PROVIDER]
if(!p||!process.env[p.key]||process.env.CONFIRMED_FREE_QUERIES!=='5')throw Error('未配置服务、密钥或未确认免费余额，未发起检索')
import {samples} from './beisen-reference.mjs'
const queries=samples.map(s=>s[0])
for(const [i,q] of queries.entries()){
 if(i)await wait(1200)
 const [url,opts]=p.plan(q,process.env[p.key]),start=performance.now()
 const r=await fetch(url,{...opts,redirect:'manual',signal:AbortSignal.timeout(12000)})
 if(!r.ok){console.log({序号:i+1,http:r.status});break}
 const x=await r.json().catch(()=>null)
 const rows=x&&p.items(x)
 if(!Array.isArray(rows)){console.log('结构不符');break}
 const urls=new Set()
 let related=0,hits=0,cityMatches=0
 for(const row of rows){
  let u
  try{u=new URL(row.url)}catch{continue}
  if(!['zhiye.com',...(i===4?['mokahr.com']:[])].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))continue
  hits++;u.hash=''
  for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k)
  if(urls.has(u.href))continue
  urls.add(u.href)
  if(samples[i][2].test(row.title)){
   related++
   if([row.title,row.content,row.description].some(s=>typeof s==='string'&&s.includes(samples[i][1])))cityMatches++
  }
 }
 console.log({序号:i+1,返回:rows.length,域名命中:hits,唯一链接:urls.size,标题词命中:related,标题与城市线索:cityMatches,毫秒:Math.round(performance.now()-start),用量:x.usage?.credits??null})
}
