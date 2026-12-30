import {invoke} from './worker/client.mjs'
import {inspect} from './ats/index.mjs'
import {readFileSync} from 'node:fs'
const targets=JSON.parse(readFileSync('probes/targets.public.json'))
const r=await invoke('ats')
let buf=Buffer.alloc(0),meta,parts=[],t0=performance.now()
const results=[]
for await(const bytes of r.body){
 buf=Buffer.concat([buf,bytes])
 while(buf.length>=4&&buf.length>=4+buf.readUInt32BE()){
  const n=buf.readUInt32BE(),b=buf.subarray(4,4+n);buf=buf.subarray(4+n)
  if(!meta){meta=JSON.parse(b.toString());meta.ttfb=Math.round(performance.now()-t0)}
  else if(n)parts.push(b)
  else{
   const t=targets[results.length]
   if(t.id!==meta.id)throw Error('清单不符')
   if(meta.at)meta.ms=Math.round(performance.now()-t0)
   if(meta.state==='待解析'){
    const body=Buffer.concat(parts)
    meta.bytes=body.length
    try{Object.assign(meta,inspect(t,body.toString()))}catch{meta.state='解析失败'}
   }
   results.push({...meta,ats:t.ats});parts=[];meta=null;t0=performance.now()
  }
 }
}
if(results.length!==13||meta||buf.length)throw Error('不完整，不输出')
console.log(JSON.stringify(results))
