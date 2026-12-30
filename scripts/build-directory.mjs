import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {index} from './industry-map.mjs'
const read=p=>JSON.parse(readFileSync(p))
const gh=read('tmp/verified-gh.json'),cn=read('tmp/cn-lists.json')
const companies=[...cn.filter(r=>r.ok).map(({ok,n,total,status,observedAt,...r})=>({...r,verifiedAt:observedAt})),...gh.filter(r=>r.entry).map(r=>({...r.entry,verifiedAt:r.observedAt}))]
if(companies.length!==new Set(companies.map(c=>c.id)).size)throw Error('ID 冲突')
mkdirSync('reports/phase-1',{recursive:true})
writeFileSync('data/company_directory.json',JSON.stringify(companies,null,2)+'\n')
const rejected=read('tmp/cn-portal.json').filter(r=>!r.ok).map(r=>({...r,error:'站点标题或 PortalId 未同时通过'}))
writeFileSync('reports/phase-1/directory.json',JSON.stringify([...cn,...gh,...rejected].map(r=>({id:r.id,industry:r.industry??index.get(r.id),status:r.status,observedAt:r.observedAt,matched:r.valid??r.n,received:r.returned??r.n,ms:r.ms,reason:r.error})),null,2)+'\n')
console.log(gh.length,companies.length,companies.filter(c=>c.ats==='greenhouse').length)
