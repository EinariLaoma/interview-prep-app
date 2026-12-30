import {readFileSync} from 'node:fs'
const targets=JSON.parse(readFileSync('probes/targets.public.json'))
for(const name of ['actions','worker']){
 let rows
 try{rows=JSON.parse(readFileSync('reports/phase-0/'+name+'.json'))}catch(e){if(e.code==='ENOENT'){console.log(name,'未实测');continue}throw e}
 if(rows.length!==13||targets.some(t=>rows.filter(r=>r.id===t.id&&r.ats===t.ats).length!==1))throw Error('样本不匹配')
 const times=rows.map(r=>r.ms).filter(Number.isFinite).sort((a,b)=>a-b)
 const quant=p=>times[Math.ceil(times.length*p)-1]??null
 console.log(name,{计划:rows.length,请求:times.length,可用:rows.filter(r=>['完整','部分'].includes(r.state)).length,完整:rows.filter(r=>r.state==='完整').length,受限:rows.filter(r=>[403,429].includes(r.http)).length,P50:quant(.5),P95:quant(.95),最大:quant(1)})
}
