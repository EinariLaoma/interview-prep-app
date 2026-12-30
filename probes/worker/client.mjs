export async function invoke(route){
 const {WORKER_URL,PROBE_TOKEN,ALLOWED_ORIGIN,PHASE0_RUN}=process.env
 if(!WORKER_URL||!PROBE_TOKEN||!ALLOWED_ORIGIN||PHASE0_RUN!==route)throw Error('未配置或未授权本轮测试')
 const u=new URL(WORKER_URL)
 if(u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.origin!==WORKER_URL)throw Error('仅允许已配置的临时 Worker')
 const r=await fetch(u.origin+'/'+route,{method:'POST',headers:{Origin:ALLOWED_ORIGIN,Authorization:'Bearer '+PROBE_TOKEN},redirect:'manual',signal:AbortSignal.timeout(90000)})
 if(!r.ok)throw Error('测试端点 HTTP '+r.status)
 return r
}
