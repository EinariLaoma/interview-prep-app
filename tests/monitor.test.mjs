import test from 'node:test'
import assert from 'node:assert/strict'
import {pool} from '../shared/pool.ts'
import {day,observe,subset,presets,fact,skills} from '../shared/observation.ts'
import {compare,distribution,matching,pay,salaries} from '../shared/analytics.ts'
import {parse} from '../shared/search.ts'
const job=(id,companyId='a',salary='100元/月')=>({id,title:'电芯工程师',family:'工艺',companyId,verified:true,people:'',salary,city:'苏州',tags:['PLC','涂布'],url:'https://example.invalid/'+id})
const snap=(t,jobs,states={a:'完整'})=>({at:t*day,jobs,coverage:Object.entries(states).map(([id,state])=>({id,state,count:jobs.filter(j=>j.companyId===id).length,total:jobs.filter(j=>j.companyId===id).length}))})
const many=(n,c)=>Array.from({length:n},(_,i)=>job(c+i,c))
test('固定名录与调度容量独立检查 · 501 截断、双批并行、去重、停止',async()=>{
 assert.equal(new Set(pool.map(x=>x.id)).size,500)
 const real=global.setTimeout
 let max=0,n=0
 const sent=new Set()
 try{
  global.setTimeout=(fn,ms,...args)=>real(fn,ms===250?0:ms,...args)
  await observe([...pool,pool[0],{...pool[1],id:'overflow'}],new AbortController().signal,async c=>{
   sent.add(c.id);max=Math.max(max,++n)
   await new Promise(r=>real(r,1));n--
   return c.ats==='beisen'?{List:[],Count:0}:{jobs:[],meta:{total:0}}
  },()=>{})
  assert.equal(sent.size,500);assert(!sent.has('overflow'));assert.equal(max,2)
  const ctrl=new AbortController()
  let issued=0,aborted=0
  await assert.rejects(observe(pool,ctrl.signal,async(c,s)=>new Promise((_,reject)=>{
   s.addEventListener('abort',()=>{aborted++;reject(Error())})
   if(++issued===2)ctrl.abort()
  }),()=>{}),{name:'AbortError'})
  assert.equal(issued,2);assert.equal(aborted,2)
  const firms=pool.filter(c=>c.ats==='greenhouse')
  const stopped=await observe(firms,new AbortController().signal,async()=>{throw Error('HTTP 429')},()=>{})
  assert.equal(stopped.coverage.filter(c=>c.state==='停路').length,firms.length-2)
 }finally{global.setTimeout=real}
})
test('交集验算、分页、未知总量、零岗、重复、断流恢复',()=>{
 const prev=snap(1,[job('A'),job('B'),...many(20,'b')],{a:'完整',b:'完整',c:'超时'})
 const now=snap(2,[job('B'),job('C'),...many(15,'c')],{a:'完整',b:'HTTP 429',c:'完整'})
 const r=compare(now,prev)
 assert.equal(r.common.size,1);assert.equal(r.added[0].id,'C');assert.equal(r.gone[0].id,'A')
 assert.equal(r.stock.length,17);assert.equal(r.added.length,1);assert.equal(r.gone.length,1)
 assert.throws(()=>compare(now,now));assert.throws(()=>compare(prev,now))
 const c=pool.find(c=>c.ats==='greenhouse')
 const j={company_name:c.name,title:'电芯',id:1,absolute_url:c.official+'/jobs/1'}
 for(const total of [2,null])assert(!parse(c,{jobs:[j],meta:{total}}).complete)
 assert(parse(c,{jobs:[],meta:{total:0}}).complete)
 assert(!parse(c,{jobs:[j,j],meta:{total:2}}).complete)
 assert.equal(compare(snap(2,[job('A')]),snap(1,[])).heat[0].rate,null)
 assert.equal(distribution(r,'city')[0].delta,0)
})
test('有无有、未知中断、超过 90 天、实质变更与证据链',()=>{
 let prev,tracks={},last
 for(let t=1;t<=93;t++){
  const o=snap(t,[job('A')]);last=compare(o,prev,tracks)
  tracks=last.tracks;prev=o
  if(t===31)assert.equal(last.signals.length,0)
  if(t===32)assert.equal(last.signals[0].points,10)
  if(t===62)assert.equal(last.signals[0].points,20)
  if(t===91)assert(!last.signals[0].reserve)
 }
 assert.equal(last.signals[0].points,5);assert.equal(tracks.A.first,day)
 const rise=compare(snap(94,[{...job('A','a','120元/月'),people:'招聘人数：5人'}]),prev,tracks)
 assert.equal(rise.signals[0].points,55);assert(!rise.signals[0].reserve)
 const blank=snap(94,[]),missing=compare(blank,prev,tracks)
 assert.equal(compare(snap(95,[job('A')]),blank,missing.tracks).signals[0].points,20)
 assert.equal(compare(snap(96,[job('A')]),blank,missing.tracks).signals.length,0)
 assert.equal(compare(snap(95,[job('A')]),snap(94,[],{a:'超时'}),missing.tracks).signals.length,0)
})
test('激增、明确人数、薪资分层、技能去重和高匹配门槛',()=>{
 const j={...job('dup'),source:'one'},copies=snap(2,[j,{...j,source:'two',url:j.url+'/second'}])
 const repeated=compare(copies,snap(1,[]))
 assert.equal(repeated.added.length,1);assert.equal(repeated.signals[0].points,5)
 assert.equal(matching([{...j,tags:['Java']}],'JavaScript','电芯','常州').hits[0].high,false)
 const a=some=>snap(1,many(some,'a'))
 const r=compare(snap(2,many(10,'a')),a(5))
 assert.equal(r.signals.length,5);assert(r.signals.every(x=>x.points===25&&x.job.url))
 assert.equal(compare(snap(2,many(10,'a')),a(4)).signals.length,0)
 assert.equal(fact({...job('A'),description:'团队招聘人数：5人'},{}).people,'')
 assert.deepEqual(skills('PLC plc 涂布'),['涂布','PLC'])
 assert.equal(matching(r.added,'PLC、涂布','','').hits[0].high,true)
 assert.equal(matching(r.added,'','电芯','苏州').hits[0].high,false)
 assert.equal(matching(r.added,'PLC','','').gaps[0].jobs.length,5)
 assert.equal(pay('10-15K'),null)
 assert.equal(pay('20-15K元/月'),null)
 const layer=salaries([1,2,3,4,5].map(x=>job(String(x),'a',x+'-10K元/月'))).layers[0]
 assert.equal(layer.lo[1],3000);assert.equal(layer.hi[1],10000)
 assert.equal(salaries(many(4,'a')).layers[0].lo,null)
 assert.equal(subset(snap(1,[{...job('A'),title:'研发（固态）'}]),presets[1],[{id:'a'}]).jobs.length,1)
})
