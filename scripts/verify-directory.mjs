import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
import {index} from './industry-map.mjs'
const candidates=read('tmp/ghseed.json').filter(t=>index.has(t.slug)&&t.status==='ok'&&t.name&&/^[a-z0-9]+$/.test(t.slug)&&!/(test|internship|talentcommunity|merge|invitationonly)/i.test(t.slug))
const results=[],seen=new Set()
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9一-龥]/g,'')
for(const {slug:id,name} of candidates){
 const start=performance.now(),url='https://boards-api.greenhouse.io/v1/boards/'+id+'/jobs'
 const row={id,observedAt:new Date().toISOString()}
 try{
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(8000)})
  row.status=r.status
  if(!r.ok)throw Error('HTTP '+r.status)
  const data=await r.json()
  const jobs=data.jobs
  if(!jobs?.length)throw Error('无职位')
  const valid=jobs.filter(j=>j.id&&j.title&&j.company_name&&norm(j.company_name)===norm(name)&&new URL(j.absolute_url).origin==='https://job-boards.greenhouse.io'&&new URL(j.absolute_url).pathname==='/'+id+'/jobs/'+j.id)
  row.returned=jobs.length;row.valid=valid.length
  if(!valid.length)throw Error('名称或原站链接不匹配')
  if(seen.has(norm(name)))throw Error('重名')
  seen.add(norm(name))
  row.entry={id,name,ats:'greenhouse',industry:index.get(id),aliases:[],kind:'未核实',official:'https://job-boards.greenhouse.io/'+id}
 }catch(e){row.error=e.name==='TimeoutError'?'超时':row.status===200?e.message.slice(0,28):'连接或状态异常'}
 row.ms=Math.round(performance.now()-start)
 results.push(row)
 fs.writeFileSync('tmp/verified-gh.json',JSON.stringify(results))
 if(results.length%25===0)console.log(results.length,'/',candidates.length,'有效',seen.size)
 if([403,429].includes(row.status))break
 await wait(450)
}
console.log('完成',results.length,'有效',seen.size)
