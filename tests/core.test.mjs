import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {blank,check,decode,combine,now,P,readData,save,emptyBody} from '../src/storage.ts'
import {sanitize} from '../src/privacy.ts'
import {getSecret,prepareTest,putSecret,safeBase} from '../src/network.ts'
import {localCompanies} from '../src/storage.ts'
import {defaults,select,filterJobs,endpoint,parse,scan,clean} from '../shared/search.ts'
import worker from '../worker/index.ts'
const read=name=>JSON.parse(readFileSync(name,'utf8'))
const list=read('data/company_directory.json')
const standard=list.filter(c=>c.ats==='greenhouse'),co=standard[0]
const posting={company_name:co.name,id:13,title:'固件工程师',absolute_url:co.official+'/jobs/13',location:{name:'Shenzhen'},Salary:'12-18K'}
const raw={jobs:[posting],meta:{total:1}}
test('名录去重、归属、端点与真实核验记录一致',()=>{
 const evidence=read('reports/phase-1/directory.json')
 assert.equal(new Set(list.map(c=>c.id)).size,list.length)
 assert.equal(new Set(standard.map(c=>clean(c.name))).size,standard.length)
 assert(standard.length>=200)
 for(const c of standard){
  const e=evidence.find(v=>v.id===c.id)
  assert(e.status===200&&e.matched>0&&e.matched===e.received&&!e.reason)
  assert.equal(new URL(endpoint(c)[0]).hostname,'boards-api.greenhouse.io')
 }
 assert.equal(select(list,defaults).length,200)
 assert.throws(()=>endpoint({...co,id:'invalid/board'}))
 assert.equal(JSON.parse(endpoint(list.find(c=>c.ats==='beisen'))[1].body).PageIndex,0)
})
test('拒绝跨企业链接、跳转与错误归属，区分部分、零岗与失败',()=>{
 for(const change of [{absolute_url:'https://example.invalid/jobs/13'},{company_name:'无关'}])assert.throws(()=>parse(co,{jobs:[{...posting,...change}]}))
 assert.equal(parse(co,{jobs:[],meta:{total:0}}).complete,true)
 assert.equal(parse(co,{jobs:[posting]}).complete,false)
 assert.throws(()=>parse(co,{}))
 const hit=parse(co,raw).jobs[0]
 const query={...defaults,role:'嵌入式',city:'深圳',salary:15000}
 const gs=read('data/role_synonyms.yaml')
 assert.equal(filterJobs([hit,hit],query,gs).length,1)
 assert.equal(filterJobs([hit],{...query,city:'常州'},gs).length,0)
 assert.equal(filterJobs([hit],{...query,salary:20000},gs).length,0)
 assert.equal(filterJobs([{...hit,salary:''}],{...query,unknown:false},gs).length,0)
})
test('同一路由 403 / 429 停路、无重试',async()=>{
 for(const status of [403,429]){
  const seen=[],log=[]
  await scan(standard.slice(0,3),defaults,[],new AbortController().signal,async c=>{seen.push(c);throw Error('HTTP '+status)},p=>log.push(p.state))
  assert.equal(seen.length,1)
  assert.deepEqual(log,['HTTP '+status,'停路','停路'])
 }
})
test('在途取消与丢弃迟到结果',async()=>{
 const ctrl=new AbortController()
 let calls=0,aborted=0
 const pending=scan(standard.slice(0,22),defaults,[],ctrl.signal,async(c,s)=>{
  calls++
  await new Promise(resolve=>s.addEventListener('abort',()=>{aborted++;resolve()}))
  return raw
 },()=>assert.fail('取消后不应显示回包'))
 ctrl.abort()
 await pending
 assert.equal(calls,2);assert.equal(aborted,2)
})
test('三种脱敏、别名还原、冲突与凭据拦截',()=>{
 const body={...emptyBody(),name:'样例甲',company:'示范工坊',school:'示范大学'}
 const input=[body.name,body.name,body.company,body.school,'139'+'0'.repeat(8),'sample'+'@example.invalid','微信号 test123','住址 示例路三号'].join('，')
 for(const mode of ['alias','placeholder','remove']){
  const out=sanitize(input,{mode,terms:[]},[body])
  assert.equal(out.count,8)
  for(const word of input.split('，'))assert(!out.text.includes(word))
  if(mode==='alias')assert.equal(out.restore(out.text),input)
 }
 assert.throws(()=>sanitize(body.name,{mode:'alias',terms:[{kind:'姓名',real:body.name,alias:body.name}]}))
 assert.throws(()=>sanitize('tvly-'+'0'.repeat(16),blank().settings.privacy))
})
test('备份格式、版本、引用、迁移和同 ID 冲突',()=>{
 const d=blank(),w=d.personal
 w.resumes.r={id:'r',label:'主简历',headRevisionId:'v'}
 w.revisions.v={id:'v',resumeId:'r',body:emptyBody(),createdAt:now()}
 w.preferences.activeResumeId='r'
 const pack=data=>JSON.stringify({exportedAt:now(),schemaVersion:2,data})
 assert.deepEqual(decode(pack(d)),d)
 assert.throws(()=>decode('bad'))
 assert.throws(()=>decode(pack({...d,apiKey:'denied'})))
 assert.throws(()=>check({...d,personal:{...w,revisions:{}}}))
 const b=structuredClone(d);b.personal.revisions.v.body.role='新岗位'
 const merged=combine(d,b).personal
 assert.equal(Object.keys(merged.resumes).length,2)
 assert.equal(merged.revisions.v.body.role,'')
 assert.equal(Object.keys(combine(d,d).personal.revisions).length,1)
 const old={settings:{},personal:{preferences:{goal:{roles:['岗位'],cities:['城市'],phase:'准备中'}},jobs:{a:{id:'a',facts:{company:'本地',role:'岗位'}}}}}
 const data=decode(JSON.stringify({schemaVersion:1,data:old,exportedAt:now()}))
 assert.equal(data.personal.preferences.cities,'城市')
 assert.equal(data.personal.jobs.a.verified,false)
})
test('配额中断保留旧根与原始记录',()=>{
 const m=new Map();let writes=0
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(++writes===2)throw Error('quota');m.set(k,v)},removeItem:k=>m.delete(k)}})
 const d=readData()
 assert.throws(()=>save(d))
 assert.equal(m.size,0)
 save(d);const root=m.get(P+'root')
 d.personal.preferences.roles='岗位';d.settings.appearance.theme='dark'
 writes=0
 assert.throws(()=>save(d))
 assert.equal(m.get(P+'root'),root)
 assert.equal(readData().personal.preferences.roles,'')
})
test('本机名录仅接收合法资料，不能注入外发请求',()=>{
 const parse=x=>localCompanies(JSON.stringify([x]))
 assert.equal(parse({name:'合成企业'}).length,1)
 assert.throws(()=>parse({name:'企业',official:'javascript:alert(1)'}))
 assert.throws(()=>parse({name:'企业',portalId:'unknown'}))
})
test('服务地址绑定、代理与对话隔离、确认一次、修改预览失效',async t=>{
 const map=new Map()
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}})
 const d=blank(),s=d.settings.services
 s.model='demo';s.baseUrl=s.proxy='https://example.invalid/v1'
 const secret=crypto.randomUUID()
 putSecret(s,secret)
 assert.equal(getSecret(s,true),'')
 assert.equal(getSecret({...s,baseUrl:'https://other.invalid'}),'')
 assert.throws(()=>safeBase('http://example.invalid'))
 assert.throws(()=>safeBase('https://example.invalid/?key=bad'))
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:'OK'}}]}))
 const preview=prepareTest(d)
 assert(!preview.body.includes(secret))
 assert.equal(mock.mock.callCount(),0)
 await preview.send()
 await assert.rejects(preview.send())
 const stale=prepareTest(d);s.model='changed'
 await assert.rejects(stale.send())
 assert.equal(mock.mock.callCount(),1)
})
test('Worker 在本机校验来源、租户、口令、方法、限流、禁跳转与正文透传',async t=>{
 const route='/jobs/'+list.find(c=>c.ats==='beisen').id
 const env={ORIGIN:'https://example.invalid',TOKEN:crypto.randomUUID(),RATE:{limit:async()=>({success:true})}}
 const send=(path=route,method='POST',origin=env.ORIGIN,auth=env.TOKEN,body)=>worker.fetch(new Request('https://worker.invalid'+path,{method,headers:{Origin:origin,Authorization:'Bearer '+auth},body}),env)
 assert.equal((await send(route,'OPTIONS')).status,204)
 assert.equal((await send(route,'POST','https://other.invalid')).status,403)
 assert.equal((await send('/jobs/unknown')).status,404)
 assert.equal((await send(route+'?url=deny')).status,403)
 assert.equal((await send(route,'GET')).status,400)
 assert.equal((await send(route,'POST',env.ORIGIN,'')).status,401)
 assert.equal((await send(route,'POST',env.ORIGIN,env.TOKEN,'no')).status,400)
 const mock=t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert(url.endsWith('.zhiye.com/api/Jobad/GetJobAdPageList'))
  assert.equal(opts.redirect,'manual')
  assert(!JSON.stringify(opts).includes(env.TOKEN))
  return Response.json({sample:true})
 })
 assert.deepEqual(await (await send()).json(),{sample:true})
 env.RATE.limit=async()=>({success:false})
 assert.equal((await send()).status,429)
 assert.equal(mock.mock.callCount(),1)
})
