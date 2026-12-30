import {writeFileSync,mkdirSync} from 'node:fs'
import {pool} from '../shared/pool.ts'
import {observe} from '../shared/observation.ts'
import {endpoint} from '../shared/search.ts'
if(process.env.PHASE3_LIVE!=='yes'||new Set(pool.map(c=>c.id)).size!==500||pool.length!==500)throw Error('仅限显式测试固定 500 家')
mkdirSync('tmp',{recursive:true})
for(const pass of [1,2]){
 const start=Date.now(),requests=new Set(),stop=new AbortController()
 const cancel=()=>stop.abort()
 process.once('SIGINT',cancel)
 const o=await observe(pool,stop.signal,async(c,signal)=>{
  if(requests.has(c.id))throw Error('重复请求')
  requests.add(c.id)
  const [url,opts]=endpoint(c,true)
  const response=await fetch(url,{...opts,signal,redirect:'error',cache:'no-store'})
  if(!response.ok)throw Error('HTTP '+response.status)
  if(!response.headers.get('content-type')?.includes('json'))throw Error('返回格式异常')
  return response.json()
 },n=>{if(n%100===0)console.log(pass,n)})
 process.off('SIGINT',cancel)
 writeFileSync('tmp/phase3-'+pass+'.json',JSON.stringify({...o,start,requests:requests.size}))
 console.log(pass,requests.size,o.jobs.length,o.coverage.filter(c=>c.state==='完整').length)
 if(o.coverage.some(c=>/^HTTP (403|429)/.test(c.state)))break
}
