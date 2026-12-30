import {writeFileSync,mkdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {samples} from './beisen-reference.mjs'
import {plan} from './search/tavily.mjs'
// 只通过匿名管道接收本次密钥，禁止重定向和输出响应正文。
const out={at:new Date().toISOString(),provider:'Tavily',depth:'basic',rows:[]}
// 独立的历史公开职位小样本。只检验原链能否被召回，不据此判定当前在招。
const sz=['0886d34f-34ef-45e6-ae8f-18f9924412ea','db712cc7-9b97-4b24-802c-4fc69055137a']
const refs=[['c2e7d88e-45f7-43b1-a9a7-8147efc2533c'],sz,['8f77e873-129b-46b2-ac54-646628c0e4f1','79670210-876e-4f9a-b8f0-7b8ad70fcf98'],sz,sz]
async function main(){
 let key=''
 for await(const chunk of process.stdin)key+=chunk.toString()
 key=key.trim()
 if(!/^tvly-[\w-]{12,}$/.test(key))throw Error('invalid-key')
 async function send(url,opts){
  if(!['https://api.tavily.com/usage','https://api.tavily.com/search'].includes(url))throw Error('destination')
  const r=await fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error('HTTP-'+r.status)
  return r.json()
 }
 async function usage(){
  const x=await send('https://api.tavily.com/usage',{headers:{Authorization:'Bearer '+key}})
  const a=x?.account,k=x?.key
  if(![a?.plan_limit,a?.plan_usage,k?.usage].every(Number.isFinite))throw Error('unknown-usage')
  return {used:k.usage,available:Math.min(a.plan_limit-a.plan_usage,k.limit==null?Infinity:k.limit-k.usage)}
 }
 out.before=await usage()
 if(!(out.before.available>=5))throw Error('insufficient')
 for(const [i,[q,city,re]] of samples.entries()){
  if(i)await wait(1500)
  const start=performance.now()
  const x=await send(...plan(q,key))
  if(!Array.isArray(x?.results))throw Error('format')
  const row={id:i+1,ms:Math.round(performance.now()-start),credits:Number.isFinite(x.usage?.credits)?x.usage.credits:null,count:x.results.length,domain:0,unique:0,title:0,city:0}
  const urls=new Set(),found=new Set()
  for(const hit of x.results){
   let u
   try{u=new URL(hit.url)}catch{continue}
   if(!['zhiye.com',...(i===4?['mokahr.com']:[])].some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))continue
   row.domain++;u.hash=''
   const id=u.searchParams.get('jobAdId')?.toLowerCase()
   if(refs[i].includes(id))found.add(id)
   for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k)
   u.searchParams.sort()
   if(urls.has(u.href))continue
   urls.add(u.href);row.unique++
   if(re.test(hit.title)){
    row.title++
    if([hit.title,hit.content].some(s=>typeof s==='string'&&s.includes(city)))row.city++
   }
  }
  out.rows.push({...row,known:refs[i].length,found:found.size})
  if(row.credits>1)throw Error('budget')
 }
 out.after=await usage()
 out.status='ok'
}
try{await main()}catch(e){out.status=/^(invalid-key|destination|HTTP-\d{3}|format|unknown-usage|insufficient|budget)$/.test(e.message)?e.message:'network-or-format'}
mkdirSync('tmp',{recursive:true})
writeFileSync('tmp/tavily-local.json',JSON.stringify(out,null,2))
console.log(out.status)
if(out.status!=='ok')process.exitCode=1
