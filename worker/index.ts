import companies from '../data/company_directory.json' with {type:'json'}
import {endpoint} from '../shared/search.ts'
type Env={ORIGIN:string;TOKEN?:string;RATE:{limit:(opt:{key:string})=>Promise<{success:boolean}>}}
// 仅转发已审核的北森列表。请求方不能设置外部 URL、参数或正文。
export default {async fetch(req:Request,env:Env){
 const url=new URL(req.url),m=/^\/jobs\/([a-z0-9]+)$/.exec(url.pathname)
 if(!env.ORIGIN||req.headers.get('Origin')!==env.ORIGIN||!m||url.search)return new Response(null,{status:403})
 const c=companies.find(c=>c.ats==='beisen'&&c.id===m[1])
 if(!c)return new Response(null,{status:404})
 const headers={'Access-Control-Allow-Origin':env.ORIGIN,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin','Content-Type':'application/json'}
 const fail=(status:number)=>new Response(null,{status,headers})
 if(req.method==='OPTIONS')return fail(204)
 if(req.method!=='POST'||req.body||Number(req.headers.get('content-length'))>0)return fail(400)
 if(env.TOKEN&&req.headers.get('Authorization')!=='Bearer '+env.TOKEN)return fail(401)
 if(!(await env.RATE.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)return fail(429)
 const [target,options]=endpoint(c)
 try{
 const r=await fetch(target,{...options,redirect:'manual',signal:AbortSignal.timeout(7500)})
 if(!r.ok)return fail(r.status>=400?r.status:502)
 if(!r.body||!r.headers.get('content-type')?.includes('json'))return fail(502)
 let size=0
 const stream=r.body.pipeThrough(new TransformStream({transform(chunk,ctl){size+=chunk.length;if(size>8388608)ctl.error();else ctl.enqueue(chunk)}}))
 return new Response(stream,{headers})
 }catch{return fail(502)}
}}
