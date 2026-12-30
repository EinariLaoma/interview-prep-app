// 独立公开样本。密钥仅读标准输入，不写入报告，检索词不使用本机业务数据。
import {writeFileSync} from 'node:fs'
import {provider,expressions,canonical,scoreHit} from '../shared/tavily.ts'
const groups=[
 ['常州',['卷绕','绕线','winding'],['c2e7d88e-45f7-43b1-a9a7-8147efc2533c']],
 ['深圳',['嵌入式','单片机','固件','embedded','firmware'],['0886d34f-34ef-45e6-ae8f-18f9924412ea','db712cc7-9b97-4b24-802c-4fc69055137a']],
 ['杭州',['产品经理','产品负责人','product manager'],['8f77e873-129b-46b2-ac54-646628c0e4f1','79670210-876e-4f9a-b8f0-7b8ad70fcf98']],
 ['', ['固态电池','固态电解质','全固态'],[]]
]
const result={at:new Date(),status:'pending',rows:[]}
async function run(){
 let key=''
 for await(const x of process.stdin)key+=x.toString()
 key=key.trim()
 if(!/^tvly-[\w-]{12,}$/.test(key))throw Error('invalid-key')
 const usage=async()=>{
  const r=await fetch('https://api.tavily.com/usage',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error('HTTP '+r.status)
  const {account:a,key:k}=await r.json()
  if(![a?.plan_limit,a?.plan_usage,k?.usage].every(Number.isFinite))throw Error('usage')
  return [Math.min(a.plan_limit-a.plan_usage,k.limit==null?Infinity:k.limit-k.usage),k.usage]
 }
 const [available,before]=await usage()
 if(!(available>=11))throw Error('insufficient')
 for(const [city,words,refs] of groups){
  const seen=new Set(),matched=new Set()
  for(const item of expressions(words[0],city,words).slice(0,city?3:2)){
   const row={...item,city,at:new Date(),known:refs.length,found:0,domain:0,duplicates:0,title:0,related:0,local:0,strict:0,hosts:[]}
   result.rows.push(row)
   const start=Date.now(),x=await provider.search(key,item,AbortSignal.timeout(18000))
   row.ms=Date.now()-start;row.credits=x.credits;row.count=x.results.length
   for(const hit of x.results){
    const u=canonical(hit.url,item.group)
    if(!u)continue
    row.domain++
    if(seen.has(u.href)){row.duplicates++;continue}
    seen.add(u.href)
    if(!row.hosts.includes(u.hostname))row.hosts.push(u.hostname)
    const id=u.searchParams.get('jobAdId')?.toLowerCase()
    if(refs.includes(id)&&!matched.has(id)){matched.add(id);row.found++}
    const m=scoreHit(hit.title||'',hit.content||'',words,city)
    if(m.inTitle)row.title++
    if(m.inText)row.related++
    if(m.inText&&m.place)row.local++
    if(m.inTitle&&m.place)row.strict++
   }
   if(x.credits!==1)throw Error('budget')
   await new Promise(resolve=>setTimeout(resolve,1400))
  }
 }
 result.usageDelta=(await usage())[1]-before
 result.status='ok'
}
try{await run()}catch(e){result.status=/^(HTTP \d+|usage|invalid-key|insufficient|budget)$/.test(e.message)?e.message:'network-or-format'}
writeFileSync('tmp/phase2-tavily.json',JSON.stringify(result,null,2)+'\n')
console.log(result.status)
if(result.status!=='ok')process.exitCode=1
