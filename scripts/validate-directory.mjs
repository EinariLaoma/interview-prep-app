// 离线按主业聚合。名录初验没有保存上游总数，不能将其推定为完整列表。
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const source=read('reports/phase-1/directory.json'),companies=read('data/company_directory.json')
const verified=companies.filter(c=>c.ats==='greenhouse')
const industry=read('data/industries.json')
const complete=new Set(read('reports/phase-1/live.json').flatMap(r=>r.rows.filter(x=>x.state==='完整'&&x.count===x.total).map(x=>x.id)))
for(const row of read('reports/phase-1/browser-live.json'))if(row.status===200&&row.source.some(s=>s.includes('· 完整 ·')))complete.add(row.id)
assert.equal(source.length,new Set(source.map(c=>c.id)).size)
assert(source.every(c=>industry.includes(c.industry)))
assert.equal(companies.length,source.filter(c=>!c.reason).length)
assert(verified.length>=200)
for(const i of industry){
 const n=source.filter(c=>c.industry===i).length
 const pool=companies.filter(c=>c.industry===i)
 const total=verified.filter(c=>c.industry===i).length
 const full=pool.filter(c=>complete.has(c.id)).length
 console.log('|'+[i,n,total,full,pool.length-full,n-pool.length,(total*100/verified.length).toFixed(1)+'%',full<5?'薄弱':'全球样本'].join('|')+'|')
}
console.log('|合计|'+[source.length,verified.length,complete.size,companies.length-complete.size,source.length-companies.length,'100%',''].join('|')+'|')
