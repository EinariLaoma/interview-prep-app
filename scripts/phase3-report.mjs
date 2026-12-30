import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pool} from '../shared/pool.ts'
import {presets,subset,rules} from '../shared/observation.ts'
import {compare,distribution,matching} from '../shared/analytics.ts'
import battery from '../data/battery.json' with {type:'json'}
const runs=[1,2].map(n=>JSON.parse(readFileSync('tmp/phase3-'+n+'.json')))
const out={rules,node:process.version,runs:runs.map(o=>{
 assert.equal(new Set(o.coverage.map(p=>p.id)).size,500)
 assert.equal(new Set(o.jobs.map(j=>j.id)).size,o.jobs.length)
 return {start:new Date(o.start),end:new Date(o.at),ms:o.at-o.start,requests:o.requests,received:o.jobs.length,complete:o.coverage.filter(p=>p.state==='完整').length,exceptions:o.coverage.filter(p=>p.state!=='完整').map(({id,state,count,total})=>({id,state,count,total}))}
}),groups:{}}
for(const g of [...presets,{...presets[2],industry:'',id:'battery',companyIds:[...battery.map(r=>r[3]).filter(Boolean),'solidpower','momentenergy']}]){
 const [a,b]=runs.map(o=>subset(o,g,pool))
 const first=compare(a),r=compare(b,a,first.tracks)
 const stats=t=>({stock:t.stock.length,listed:t.heat.length,employers:t.heat.filter(x=>x.n).length,skills:t.stock.filter(j=>j.tags.length).length})
 const links=[...r.stock,...r.gone]
 for(const j of links)assert.equal(new URL(j.url).pathname,'/'+j.companyId+'/jobs/'+j.id.split('/').at(-1))
 const summary={planned:a.coverage.length,first:stats(first),second:stats(r),partial:[a.jobs.length-first.stock.length,b.jobs.length-r.stock.length],common:r.common.size,added:r.added.length,gone:r.gone.length,signals:r.signals.length,disclosed:r.salary.n,matchedSkillTerms:matching(r.added,'','','').gaps.length,linksChecked:links.length}
 for(const k of ['industry','family','kind','education','experience'])assert.equal(distribution(r,k).reduce((n,d)=>n+d.jobs.length,0),r.stock.length)
 if(g.id!=='sample')summary.firms=[...new Set(b.jobs.map(j=>j.companyId))].map(id=>({id,hits:b.jobs.filter(j=>j.companyId===id).length,complete:r.common.has(id)}))
 out.groups[g.id]=summary
 console.log(g.id,JSON.stringify({...summary,firms:undefined}))
}
writeFileSync('reports/phase-3/live.json',JSON.stringify(out,null,2)+'\n')
