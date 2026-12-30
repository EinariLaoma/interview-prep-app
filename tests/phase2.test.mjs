import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaults,parse,filterJobs,select,endpoint} from '../shared/search.ts'
import {canonical,planSearch,expressions} from '../shared/tavily.ts'
import {discover,lead,reconcile} from '../shared/discovery.ts'
import {companies} from '../shared/directory.ts'
import {calculate,compare,offerSchema} from '../shared/offer.ts'
import {blank,check,decode,combine,now,emptyBody} from '../src/storage.ts'
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const samples=read('reports/phase-2/controls.json')
const words=read('data/role_synonyms.yaml')
const batteries=read('data/battery.json')
test('国内唯一名录与锂电专题白名单',()=>{
 assert.equal(new Set(companies.map(c=>c.id)).size,companies.length)
 assert.equal(new Set(companies.map(c=>endpoint(c)[0])).size,companies.length)
 assert.equal(batteries.length,20)
 const picks=select(companies,{...defaults,industry:'新能源',scope:batteries.map(x=>x[3]).filter(Boolean)})
 assert.equal(picks.length,11)
 assert.equal(picks.filter(c=>c.ats==='beisen').length,11)
 assert.throws(()=>endpoint({...picks[0],official:'https://fake.invalid/'}))
})
test('历史真实原链控制样本与合成字段，城市与时间缺一不升级',()=>{
 let matches=0
 for(const x of samples)for(const ref of x.matches){
  const c=companies.find(c=>new URL(c.official).hostname===new URL(ref.url).hostname)
  const id=new URL(ref.url).searchParams.get('jobAdId')
  const job={JobAdId:1,JobAdName:'嵌入式',Id:id,ChangeDate:now(),LocNames:['深圳']}
  const record=parse(c,{Data:[job]}).jobs[0]
  const item=lead({title:'嵌入式',content:'深圳',url:ref.url},0,defaults,['嵌入式'],[c])
  assert.equal(reconcile([record],[item],{...defaults,city:'深圳'}).upgrades,1)
  for(const override of [{guid:''},{changed:''},{companyId:'unknown'},{city:''}]){
   assert.equal(reconcile([{...record,...override}],[item],{...defaults,city:'深圳'}).upgrades,0)
  }
  matches++
 }
 assert.equal(matches,3)
})
test('中文召回分区与同义词',()=>{
 const c=companies.find(c=>c.id==='svolt')
 const row=parse(c,{Data:[{JobAdId:4,JobAdName:'研发',Duty:'研发硫化物固态电解质'}]}).jobs
 const q={...defaults,role:'固态电池',city:'常州'}
 assert.equal(filterJobs(row,q,words).length,0)
 assert.equal(filterJobs(row,{...q,pendingCity:true},words).length,1)
 assert.equal(filterJobs([{...row[0],city:'深圳'}],{...q,pendingCity:true},words).length,0)
})
test('商业站只读、域名约束与查询隐私',()=>{
 assert(!canonical('https://liepin.com.evil.invalid',2))
 assert(!canonical('https://liepin.com/?token=a',2))
 const x=lead({title:'卷绕',url:'https://www.liepin.com/test',content:'常州'},2,defaults,['卷绕'],[])
 assert(x.commercial&&!x.verified)
 assert.throws(()=>planSearch({query:'139'+'0'.repeat(8),group:0}))
 assert.throws(()=>planSearch({query:'卷绕',group:9}))
})
test('首个 429 立即停止，已发计数且不回退服务',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:429}))
 const items=expressions('卷绕','常州',['卷绕','绕线'])
 assert(items.every(i=>i.query.includes(' OR ')))
 let log
 const invoke=x=>discover(x,crypto.randomUUID(),defaults,words,[],new AbortController().signal,s=>{log=s})
 await assert.rejects(invoke([...items,...items]))
 await invoke(items)
 assert.equal(log.sent,1)
 assert.equal(mock.mock.callCount(),1)
 assert.match(log.status,/429/)
})
test('同币种税前总包、通勤时薪、缺值与反向轴',()=>{
 const a=offerSchema.parse({id:'offer',jobId:'j',kind:'estimate',currency:'CNY',label:'方案',monthlySalaryMinor:1000000,guaranteedMonths:12,extraAnnualBonusMinor:0,annualSubsidyMinor:0,fundBaseMinor:1000000,employerFundRate:0.1,fundMonths:12,daysPerYear:250,workHoursPerDay:8,roundTripMinutes:60,notes:''})
 const b={...a,extraAnnualBonusMinor:undefined,workHoursPerDay:9,roundTripMinutes:40}
 assert.equal(calculate(a).total,13200000)
 assert.equal(calculate(a).hourly,5333)
 assert.equal(calculate(b).total,null)
 assert.deepEqual(compare([a,b])[0],[null,50,null,100,0])
 assert.throws(()=>compare([a,{...b,currency:'USD'}]))
})
test('一期备份向上迁移、投递冲突与修订关联',()=>{
 const d=blank(),w=d.personal
 for(const k of ['applications','offers','agenda','interviewNotes','synonyms'])delete w[k]
 const v=decode(JSON.stringify({schemaVersion:2,exportedAt:now(),data:d})),p=v.personal
 assert.deepEqual(p.applications,{})
 p.resumes.r={id:'r',label:'版本',headRevisionId:'v'}
 p.revisions.v={id:'v',createdAt:now(),body:emptyBody(),resumeId:'r'}
 const job=parse(companies[0],{Data:[{JobAdId:4,JobAdName:'测试'}]}).jobs[0]
 p.companies[job.companyId]={id:job.companyId,name:job.company,official:'',industry:'',notes:''}
 p.jobs[job.id]=job
 p.applications.a={id:'a',stage:'applied',jobId:job.id,submittedRevisionId:'v',submittedAt:now(),history:[{id:'h',to:'applied',at:now()}]}
 const incoming=structuredClone(v)
 incoming.personal.revisions.v.body.name='修订乙'
 const result=combine(v,incoming).personal
 assert.equal(Object.keys(result.applications).length,2)
 assert.equal(Object.keys(result.jobs).length,2)
 p.applications.b={...p.applications.a,id:'b'}
 assert.throws(()=>check(v))
})
