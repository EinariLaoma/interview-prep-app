import {readFileSync} from 'node:fs'
const matrix=JSON.parse(readFileSync('reports/phase-0/matrix.json'))
const rows=JSON.parse(readFileSync(process.argv[2]||'reports/phase-0/matrix.json'))
if(rows.length!==48||rows.some((r,i)=>r.url!==matrix[i].url||r.device!==matrix[i].device||r.name!==matrix[i].name))throw Error('请使用同版本点按清单')
for(const device of ['桌面','iPhone']){
 const observed=rows.filter(r=>r.device===device&&r.result&&r.at&&r.env&&r.opened)
 console.log(device,'已记录',observed.length,'候选直达命中',observed.filter(r=>r.result==='结果页且保留词条').length)
}
