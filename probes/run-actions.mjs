import {readFileSync} from 'node:fs'
import {request,inspect} from './ats/index.mjs'
import {reference} from './beisen-reference.mjs'
const list=JSON.parse(readFileSync(new URL('targets.public.json',import.meta.url)))
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/phase0/probes'||process.env.GITHUB_RUN_ATTEMPT!=='1')throw Error('仅限已授权的首次 Actions')
const pageZero=process.argv[2]==='--beisen-zero'
const stopped=new Set()
for(const t of list.filter(t=>!pageZero||t.ats==='beisen')){
 const out={id:t.id,ats:t.ats,at:new Date().toISOString(),state:'未准入'}
 const spec=request(t,pageZero?0:1)
 if(stopped.has(t.ats))out.state='停路'
 else if(spec){
  const start=performance.now()
  try{
   const res=await fetch(...spec)
   out.http=res.status
   out.ttfb=Math.round(performance.now()-start)
   if([403,429].includes(res.status))stopped.add(t.ats)
   if(!res.ok){out.state='HTTP';await res.body?.cancel()}
   else if(!res.headers.get('content-type')?.includes('json')){out.state='非JSON';await res.body?.cancel()}
   else{
    const chunks=[];out.bytes=0
    for await(const buf of res.body){
     out.bytes+=buf.length
     if(out.bytes>8388608)throw Error('过大')
     chunks.push(buf)
    }
    const raw=Buffer.concat(chunks).toString();Object.assign(out,inspect(t,raw));if(pageZero)Object.assign(out,reference(JSON.parse(raw)))
   }
  }catch(e){out.state=e.name==='TimeoutError'?'超时':e.message==='过大'?'过大':e.name==='SyntaxError'?'解析失败':'连接或结构异常'}
  out.ms=Math.round(performance.now()-start)
 }
 console.log('ATS_RESULT '+JSON.stringify(out))
}
