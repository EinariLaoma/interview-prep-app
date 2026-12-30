export type Company={id:string;name:string;aliases:string[];kind:string;ats:string;industry:string;official:string;portalId?:string;verifiedAt?:string}
export type Query={industry:string;city:string;role:string;company:string;salary:number;unknown:boolean;education:string;experience:string;kind:string;limit:number;weights?:number[];pendingCity?:boolean;scope?:string[]}
export const defaults:Query={industry:'',city:'',role:'',company:'',salary:0,unknown:true,education:'',experience:'',kind:'',limit:200}
export type Posting={id:string;company:string;companyId:string;title:string;city:string;url:string;source:string;verified:boolean;date:string;salary:string;education:string;experience:string;captured:string;description:string;reason?:string;changed?:string;guid?:string;commercial?:boolean;matchRevisionId?:string}
export const clean=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'')
export function terms(s:string){
 const words=s.split(/[,，、\s/]+/).map(clean).filter(Boolean)
 const wide=new Set(words)
 for(const w of words)for(let i=0;i<w.length-1;i++)if(/^[一-龥]{2}$/.test(w.slice(i,i+2)))wide.add(w.slice(i,i+2))
 if(typeof Intl.Segmenter!=='undefined')for(const t of new Intl.Segmenter('zh-CN',{granularity:'word'}).segment(s))if(t.isWordLike)wide.add(clean(t.segment))
 return [...wide]
}
export function expand(s:string,groups:string[][]){
 const set=new Set(s.split(/[,，、\s/]+/).map(clean).filter(Boolean))
 for(const group of groups)if(group.some(w=>set.has(clean(w))))group.forEach(v=>set.add(clean(v)))
 return [...set]
}
const cities:Record<string,string>={深圳:'shenzhen',常州:'changzhou',杭州:'hangzhou',北京:'beijing',上海:'shanghai',广州:'guangzhou',南京:'nanjing',成都:'chengdu',西安:'xian',武汉:'wuhan',苏州:'suzhou',香港:'hongkong'}
export function select(list:Company[],q:Query){
 if(q.scope)list=list.filter(c=>q.scope!.includes(c.id))
 const exact=list.find(c=>c.id===q.company)
 if(exact)list=[exact]
 return list.filter(c=>(!q.company||[c.id,c.name,...c.aliases].some(v=>clean(v).includes(clean(q.company))))&&(!q.industry||c.industry===q.industry)&&(!q.kind||c.kind===q.kind)).slice(0,Math.min(200,Math.max(1,q.limit)))
}
export function salaryBand(s:string){
 const x=s.replace(/,/g,'').match(/(\d+(?:\.\d+)?)\s*[kK千]?\s*[-~至–]\s*(\d+(?:\.\d+)?)\s*([kK千万元]?)/)
 if(!x||/年|小时|日薪|美元|\$/.test(s))return null
 return +x[2]*(x[3]==='万'?10000:/[kK千]/.test(x[3])?1000:1)
}
export function ranking(j:Posting,q:Query,keywords:string[]){
 const days=(Date.now()-Date.parse(j.date))/86400000
 const title=clean(j.title)
 const factors=[!keywords.length||keywords.some(w=>title.includes(w))?1:.7,j.date?(days>60?.65:1):.5,j.verified?1:.55,.5+[j.city,salaryBand(j.salary),j.education,j.experience].filter(Boolean).length/8]
 return {factors,value:factors.reduce((v,f,i)=>v*Math.pow(f,q.weights?.[i]??1),1)}
}
export function filterJobs(list:Posting[],q:Query,groups:string[][]){
 const keywords=expand(q.role,groups), splits=terms(q.role).filter(w=>w.length>=2)
 const locations=q.city.split(/[,，、\s/]+/).map(x=>clean(x.replace(/市$/,''))).filter(Boolean)
 const scores=new Map<string,number>()
 const seen=new Set<string>()
 return list.filter(j=>{
  if(seen.has(j.id))return false
  seen.add(j.id)
  const txt=clean(j.title),place=clean(j.city),pay=salaryBand(j.salary)
  const inTitle=keywords.some(w=>txt.includes(w)),anyMatch=inTitle||keywords.some(w=>clean(j.description).includes(w))
  if(keywords.length&&!anyMatch&&!(splits.length&&splits.every(w=>txt.includes(w))))return false
  if(locations.length&&!locations.some(w=>place.includes(w)||(cities[w]&&place.includes(cities[w])))&&!(q.pendingCity&&!j.verified&&!place))return false
  if(q.salary>0&&(pay===null?!q.unknown:pay<q.salary))return false
  if(!q.unknown&&!pay)return false
  if(q.education&&!j.education.includes(q.education)||q.experience&&!j.experience.includes(q.experience))return false
  scores.set(j.id,ranking(j,q,keywords).value)
  return true
 }).sort((a,b)=>scores.get(b.id)!-scores.get(a.id)!||b.captured.localeCompare(a.captured)||a.id.localeCompare(b.id))
}
export function endpoint(c:Company,monitor=false):[string,RequestInit]{
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.id))throw Error('租户无效')
 if(c.ats==='beisen'&&c.portalId){
  const tenant=c.id==='gotioncn'?'gotion':c.id
  if(c.official!=='https://'+tenant+'.zhiye.com/')throw Error('站点归属不符')
  return [c.official+'api/Jobad/GetJobAdPageList',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({PortalId:c.portalId,PageIndex:0,PageSize:100})}]
 }
 if(c.ats==='greenhouse')return ['https://boards-api.greenhouse.io/v1/boards/'+c.id+'/jobs'+(monitor?'?content=true':''),{}]
 throw Error('来源未启用')
}
type Raw=Record<string,unknown>
const str=(x:unknown)=>typeof x==='string'?x.trim():''
export function parse(c:Company,json:unknown){
 const b=c.ats==='beisen',x=json as Raw,d=(x.Data??x.data??x) as Raw
 const rows=b?(Array.isArray(d)?d:d.List??d.list??d.JobAdList??d.JobAds??d.Items??d.Rows):x.jobs
 if(!Array.isArray(rows))throw Error('列表结构异常')
 const total=b?(d.Count??d.TotalCount??d.total??x.Count):(x.meta as Raw)?.total
 const result:Posting[]=[],ids=new Set<string>()
 for(const j of rows as Raw[]){
  const id=String((b?j.JobAdId:j.id)??''),title=str(b?j.JobAdName:j.title)
  if(!id||!title||ids.has(id))continue
  if(!b&&clean(str(j.company_name))!==clean(c.name))continue
  let url=c.official,verified=false
  if(!b){
   try{const u=new URL(str(j.absolute_url))
    if(u.origin!=='https://job-boards.greenhouse.io'||u.pathname!=='/'+c.id+'/jobs/'+id||u.username||u.password)continue
    url=u.origin+u.pathname; verified=true
   }catch{continue}
  }
  ids.add(id)
  const description=b?[str(j.Duty),str(j.Require)].join(' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').trim().slice(0,8000):str(j.content).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<[^>]*>/g,' ').replace(/&nbsp;|\s+/g,' ').slice(0,24000)
  const declared=description.match(/(?:工作地点|工作城市|工作地)[：:]\s*([\u4e00-\u9fff、·]{2,25})/)?.[1]
  const titlePlace=Object.keys(cities).find(k=>title.includes('（'+k+'）')||title.startsWith(k+'-')||title.includes('('+k+')'))
  const place=b?((Array.isArray(j.LocNames)?j.LocNames.map(str).filter(Boolean).join('、'):str(j.LocNames))||declared||titlePlace||''):str((j.location as Raw)?.name)
  const date=str(b?j.PostDate:j.first_published)
  const changed=str(j.ChangeDate)
  const guid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(str(j.Id))?str(j.Id).toLowerCase():''
  result.push({id:c.ats+'/'+c.id+'/'+id,company:c.name,companyId:c.id,title,city:place,url,source:c.ats,verified,date:Date.parse(date)>0?date:'',salary:str(j.Salary),education:str(j.Degree),experience:str(j.YearsOfWorking),captured:new Date().toISOString(),description,...(b?{changed:Date.parse(changed)>0?changed:'',guid,reason:place?'缺少独立岗位原链':'城市待核实，缺少独立岗位原链'}:{})})
 }
 if(!result.length&&total!==0)throw Error('没有通过身份核对的岗位')
 return {jobs:result,complete:!b&&rows.length===total&&result.length===total&&result.every(j=>j.verified),total:typeof total==='number'?total:null}
}
export type Progress={id:string;name:string;state:string;ms:number;count:number;total:number|null;accepted:number}
export async function scan(list:Company[],q:Query,groups:string[][],signal:AbortSignal,load:(c:Company,s:AbortSignal)=>Promise<unknown>,emit:(p:Progress,jobs:Posting[])=>void){
 const stopped=new Set<string>(),used=new Set<string>()
 let offset=0
 async function batch(){
  while(!signal.aborted&&offset<list.length){
   const part=list.slice(offset,offset+=10)
   for(const c of part){
    if(signal.aborted)return
    if(used.has(c.id))continue
    used.add(c.id)
    const start=performance.now()
    const info:Progress={id:c.id,name:c.name,state:'停路',ms:0,count:0,total:null,accepted:0}
    let matched:Posting[]=[]
    if(!stopped.has(c.ats)){
     const controller=new AbortController(),cancel=()=>controller.abort()
     const timer=setTimeout(cancel,8000)
     signal.addEventListener('abort',cancel,{once:true})
     try{
      const data=parse(c,await load(c,controller.signal))
      matched=filterJobs(data.jobs,q,groups)
      info.count=data.jobs.length;info.total=data.total;info.accepted=matched.filter(j=>j.verified).length
      info.state=data.complete?'完整':c.ats==='beisen'?'线索':'部分'
     }catch(e){
      const reason=(e as Error).message
      if(/^HTTP (403|429)/.test(reason))stopped.add(c.ats)
      info.state=controller.signal.aborted?'超时':e instanceof TypeError?'连接或跨域失败':reason
     }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
    }
    if(signal.aborted)return
    info.ms=Math.round(performance.now()-start)
    emit(info,matched)
    if(info.state!=='停路')await new Promise(r=>setTimeout(r,250))
   }
  }
 }
 await Promise.all([batch(),batch()])
}
