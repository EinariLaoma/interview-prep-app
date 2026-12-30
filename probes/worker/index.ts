import targets from '../targets.public.json'
import {request} from '../ats/index.mjs'
// 仅短时测试，不接收任意 URL、请求体或 Cookie。上游 JSON 逐条透传给受控客户端。
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname
  if(req.method!=='POST'||!['/ats','/zhihu'].includes(path)||!env.PROBE_TOKEN||
   req.headers.get('Origin')!==env.ALLOWED_ORIGIN||req.headers.get('Authorization')!=='Bearer '+env.PROBE_TOKEN||
   !(Number(env.EXPIRES_AT)>Date.now()))return new Response(null,{status:403})
  const k=path+':'+req.headers.get('CF-Connecting-IP')
  if(!(await env.LIMIT.limit({key:k})).success)return new Response(null,{status:429})
  const headers={'Cache-Control':'no-store','Content-Type':'application/octet-stream'}
  if(path==='/zhihu'){
   if(!env.ZHIHU_SECRET||env.FREE_QUERY!=='1')return new Response(null,{status:403})
   const u=new URL('https://developer.zhihu.com/api/v1/content/zhihu_search')
   u.searchParams.set('Query','宇树科技 面试');u.searchParams.set('Count','3')
   const r=await fetch(u,{headers:{Authorization:'Bearer '+env.ZHIHU_SECRET,'X-Request-Timestamp':String(Math.floor(Date.now()/1000)),'Content-Type':'application/json'},redirect:'manual',signal:AbortSignal.timeout(8000)})
   return new Response(r.ok?r.body:null,{headers,status:r.status})
  }
  const enc=new TextEncoder()
  const stopped=new Set()
  // 4 字节大端帧长度，零长度帧结束本企业。串行保证同一来源可以立即停路。
  const stream=new ReadableStream({
   async start(c){
    const frame=b=>{const h=new Uint8Array(4);new DataView(h.buffer).setUint32(0,b.length);c.enqueue(h);if(b.length)c.enqueue(b)}
    for(const t of targets){
     if(req.signal.aborted)break
     const spec=request(t)
     if(!spec||stopped.has(t.ats)){
      frame(enc.encode(JSON.stringify({id:t.id,state:spec?'停路':'未准入'})));frame([]);continue
     }
     let sent=false
     const at=new Date().toISOString()
     try{
      const r=await fetch(...spec)
      if([403,429].includes(r.status))stopped.add(t.ats)
      const ok=r.ok&&r.headers.get('content-type')?.includes('json')
      frame(enc.encode(JSON.stringify({id:t.id,at,http:r.status,state:ok?'待解析':'HTTP或类型异常'})));sent=true
      if(ok){let size=0;for await(const b of r.body){size+=b.length;if(size>8388608)throw Error('超限');if(b.length)frame(b)}}
      else await r.body?.cancel()
     }catch{if(sent)throw Error('流未完整返回')
      frame(enc.encode(JSON.stringify({id:t.id,at,state:'连接失败或超时'})))}
     frame([])
    }
    c.close()
   }
  })
  return new Response(stream,{headers})
 }
}
