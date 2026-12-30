import fs from 'node:fs'
import refs from '../probes/phase2-controls.json' with {type:'json'}
import {fields,plan} from '../probes/ats/beisen.mjs'
import list from '../data/company_directory.json' with {type:'json'}
const sample=JSON.parse(fs.readFileSync('tmp/candidates2.json'))
const result=[]
for(const slug of ['sunwoda','gotion','leadchina','svolt','sigmastar','novastar','calbjs','h3c']){
 const c=sample.find(r=>r.slug===slug)??list.find(r=>r.id===slug)
 const [url,opts]=plan({...c,proof:c.proof||c.official})
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(10000),redirect:'error'})
 if(!r.ok)break
 const [items]=fields(await r.json())
 const matches=items.flatMap(j=>refs.filter(url=>url.startsWith('https://'+slug+'.')&&url.endsWith(j.Id)).map(url=>({url,kind:j.Kind})))
 const row={slug,at:new Date(),n:items.length,uuid:items.filter(j=>/^[\da-f-]{36}$/i.test(j.Id)).length,kinds:[...new Set(items.map(j=>j.Kind))],matches,locations:items.filter(j=>/工作地点|工作城市|工作地[：:]|base地/i.test(j.Duty)).length}
 console.log(slug,row.uuid,row.kinds,row.locations,matches.map(m=>[m.kind,m.url.split('/')[3]]),Object.keys(items[0]).filter(k=>k==='Id').map(k=>String(items[0][k]).length))
 result.push(row)
 await new Promise(r=>setTimeout(r,500))
}
fs.writeFileSync('reports/phase-2/controls.json',JSON.stringify(result,null,2)+'\n')
