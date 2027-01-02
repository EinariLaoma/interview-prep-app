// 仅搜索索引，禁止向结果站点发起网络请求。
export const destinations=['招聘系统','企业官网与国聘','商业平台']
export const domains=[
 ['zhiye.com','mokahr.com','jobs.feishu.cn','hotjob.cn'],
 ['iguopin.com','catl.com','svolt.cn','gotion.com.cn','evebattery.com','welion.tech','ganfengbattery.com','jsqingtao.com','h3c.com','hikvision.com','dji.com','aliyun.com','netease.com','huawei.com'],
 ['zhipin.com','liepin.com','zhaopin.com','51job.com']
]
export type Expression={query:string;group:number}
export function expressions(role:string,city:string,words:string[],company=''):Expression[]{
 const terms=[...new Set([role.trim(),...words].filter(Boolean))].slice(0,5)
 const phrase=terms.length>1?'('+terms.join(' OR ')+')':terms[0]
 const text=[company,city,phrase,'招聘'].filter(Boolean).join(' ')
 return [0,1,2].map(group=>({group,query:text}))
}
export function planSearch(item:Expression){
 const query=item.query.trim()
 if(!query||query.length>300||!domains[item.group]||/(?:https?:|@|1[3-9]\d{9}|(?:sk|tvly)-[\w-]{8,})/i.test(query))throw Error('检索式为空、过长或含敏感信息')
 return {query,include_domains:domains[item.group],search_depth:'basic',max_results:10,include_answer:false,include_raw_content:'text',include_usage:true,auto_parameters:false}
}
export function canonical(raw:string,group:number){
 try{
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port||!domains[group]?.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return
  for(const k of [...u.searchParams.keys()]){
   if(/token|key|secret|auth|password/i.test(k))return
   if(/^(utm_|spm$|from$|ref$)/i.test(k))u.searchParams.delete(k)
  }
  u.searchParams.sort()
  return u
 }catch{return}
}
export const provider={
 name:'Tavily Basic',url:'https://api.tavily.com/search',estimate:(n:number)=>n,
 async search(key:string,item:Expression,signal:AbortSignal){
  const response=await fetch(this.url,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(planSearch(item)),credentials:'omit',redirect:'error',cache:'no-store',signal})
  if(!response.ok)throw Error('HTTP '+response.status)
  const data=await response.json()
  if(!Array.isArray(data?.results))throw Error('响应格式异常')
  return {credits:Number.isFinite(data.usage?.credits)?Number(data.usage.credits):null,results:data.results.slice(0,10) as {title:string;content:string;raw_content?:string|null;url:string}[]}
 },
 // 企业调研用：不限站点，只发企业名、岗位名和固定的主题词。
 async look(key:string,query:string,signal:AbortSignal){
  const q=query.trim()
  if(!q||q.length>120||/(?:https?:|@|1[3-9]\d{9}|(?:sk|tvly)-[\w-]{8,})/i.test(q))throw Error('检索词为空、过长或含敏感信息')
  const response=await fetch(this.url,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({query:q,topic:'general',country:'china',search_depth:'basic',max_results:8,chunks_per_source:3,include_answer:false,include_raw_content:false}),credentials:'omit',redirect:'error',cache:'no-store',signal})
  if(!response.ok)throw Error('HTTP '+response.status)
  const data=await response.json()
  if(!Array.isArray(data?.results))throw Error('响应格式异常')
  return data.results.slice(0,8) as {title:string;content:string;url:string}[]
 }
}
export function scoreHit(title:string,abstract:string,words:string[],city:string){
 const norm=(x:string)=>x.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 const hay=norm(title+' '+abstract)
 const inTitle=words.some(w=>w&&norm(title).includes(norm(w)))
 const inText=inTitle||words.some(w=>w&&hay.includes(norm(w)))
 const place=!city||city.split(/[,，、\s/]+/).filter(Boolean).some(c=>hay.includes(norm(c.replace(/市$/,''))))
 return {inTitle,inText,place}
}
