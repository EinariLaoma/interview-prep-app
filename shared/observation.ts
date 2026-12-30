import {clean,defaults,scan,type Company,type Posting,type Progress} from './search.ts'
export type Group={id:string;name:string;industry:string;companyIds:string[];cities:string[];roleKeywords:string[];revision?:string}
export const rules='manual-3.0'
export const day=86400000
export const words=(s:string)=>s.split(/[,，、\n]+/).map(x=>x.trim()).filter(Boolean)
export const dictionary=['锂离子','电芯','正极','负极','固态电解质','硫化物','氧化物','界面改性','浆料','涂布','辊压','分切','叠片','卷绕','注液','化成','分容','干法电极','电化学','储能','热管理','电池包','电解液','BMS','MES','PLC','SPC','DOE','FMEA','APQP','PPAP','IATF 16949','六西格玛','SEM','XRD','EIS','Python','SQL','Java','TypeScript','MATLAB','AutoCAD','SolidWorks','CATIA','Linux','React','Excel','electrochemistry','solid electrolyte','lithium','cell design','coating','calendering','winding','electrode','battery testing','sulfide']
const tests=dictionary.map(w=>[w,new RegExp(/[a-z]/i.test(w)?'\\b'+w+'\\b':w,'i')] as const)
export const skills=(s:string)=>tests.filter(([,r])=>r.test(s)).map(([word])=>word)
export function family(title:string){
 for(const [name,re] of [
  ['固态与材料',/固态|正极|负极|材料|电解|solid.state|materials?|electrolyte|cathode|anode/i],
  ['电芯与工艺',/电芯|工艺|电化学|涂布|卷绕|叠片|化成|cell\b|process|electrochem/i],
  ['制造与设备',/生产|制造|机械|自动化|设备|manufactur|technician|equipment/i],
  ['质量与测试',/品质|质量|检测|测试|quality|test/i],
  ['研发与工程',/工程师|开发|研发|engineer|scientist|research/i],
  ['营销与运营',/销售|运营|市场|sales|market|operation/i]
 ] as const)if(re.test(title))return name
 return '未分类'
}
export type Fact=Omit<Posting,'captured'|'description'> & {tags:string[];people:string;family:string;industry:string;kind:string}
export function fact(j:Posting,c:Company):Fact{
 const {captured,description,...base}=j
 const people=description.match(/(?:^|[\s。；])((?:本岗位招聘|岗位招聘人数|招聘人数)\s*[:：]?\s*\d{1,4}\s*人)(?=$|[\s。；，])/m)?.[1]||''
 return {...base,tags:skills(description),people,family:family(j.title),industry:c.industry,kind:c.kind}
}
export type Observation={at:number;coverage:Progress[];jobs:Fact[]}
export function subset(o:Observation,g:Group,pool:Company[]):Observation{
 const scope=new Set(pool.filter(c=>(!g.industry||c.industry===g.industry)&&(!g.companyIds.length||g.companyIds.includes(c.id))).map(c=>c.id))
 const terms=g.roleKeywords.map(clean).filter(Boolean),cities=g.cities.map(x=>clean(x.replace(/市$/,''))).filter(Boolean)
 const matches=(a:string[],s:string)=>!a.length||a.some(x=>clean(s).includes(x))
 return {at:o.at,coverage:o.coverage.filter(p=>scope.has(p.id)),jobs:o.jobs.filter(j=>scope.has(j.companyId)&&matches(cities,j.city)&&(matches(terms,j.title)||g.id==='solid'&&(j.tags.some(t=>/固态电解质|solid electrolyte/.test(t))||j.companyId==='solidpower'&&/cell manufacturing|electrolyte|materials engineer/i.test(j.title))))}
}
export const presets:Group[]=[
 {id:'lithium',name:'锂离子电池制造',roleKeywords:words('锂电,锂离子,电芯,正极,负极,极片,电解液,隔膜,浆料,涂布,辊压,叠片,卷绕,注液,化成,分容,电池,lithium,battery test,battery cell,battery build,battery module,battery abuse,battery operations,engineer battery,technician battery,cell manufacturing,cell design,cathode,anode')},
 {id:'solid',name:'固态电池',roleKeywords:words('固态电池,（固态）,全固态,半固态,固态电解质,固态锂,硫化物电解质,solid state battery,solid state cell,solid electrolyte,solid state electrolyte,ASSB'),companyIds:[]},
 {id:'energy',name:'新能源全行业',industry:'新能源'},
 {id:'sample',name:'全部公开样本'}
].map(x=>({industry:'',companyIds:[],cities:[],roleKeywords:[],...x}))
export async function observe(pool:Company[],signal:AbortSignal,load:(c:Company,s:AbortSignal)=>Promise<unknown>,progress:(done:number,p:Progress)=>void){
 const list=[...new Map(pool.map(c=>[c.id,c])).values()].slice(0,500)
 const map=new Map(list.map(c=>[c.id,c]))
 const o:Observation={at:0,coverage:[],jobs:[]}
 await scan(list,defaults,[],signal,load,(p,jobs)=>{
  o.coverage.push(p)
  for(const j of jobs)o.jobs.push(fact(j,map.get(p.id)!))
  progress(o.coverage.length,p)
 })
 signal.throwIfAborted()
 o.at=Date.now()
 return o
}
