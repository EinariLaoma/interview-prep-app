// 官网入口、租户身份及公开结构核验。单一租户每个阶段至多一个请求。
import {readFileSync,writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {plan,fields} from '../probes/ats/beisen.mjs'
const names=['unitree 宇树 2','ubtrobot 优必选 2','sinotrans 中国外运 13','btrchina 贝特瑞 5','calbjs 中创新航 5','svolt 蜂巢能源 5','sunwodacampus 欣旺达 5','hopewind 禾望 5','sigmastar 星宸 7','envicool 英维克 6','mediatek 联发 7','chipsea 芯海 7','yeestor 得一微 7','novastar 诺瓦星云 1','boe 京东方 1','h3c 新华三 1','cudataintelligence 联通数据 0','wondersharecampus 万兴 0','babycare Babycare 12','telink 泰凌 7','medcaptain 迈瑞 10','leapmotor 零跑 4','sany 三一 6','chery 奇瑞 4','dreame 追觅 2','haitian 海天 6','jereh 杰瑞 6']
const sectors=JSON.parse(readFileSync('data/industries.json'))
const portals=process.argv.includes('--lists')
const input=portals?JSON.parse(readFileSync('tmp/cn-portal.json')).filter(x=>x.portalId&&x.ok):names.map(s=>{const [id,name,i]=s.split(' ');return {id,name,industry:sectors[+i],ats:'beisen',kind:'未核实',aliases:[],official:'https://'+id+'.zhiye.com/'}})
const rows=[]
for(const t of input){
 const [url,opts]=portals?plan({...t,proof:t.official}):[t.official,{}]
 const row={...t,ok:false,observedAt:new Date().toISOString()}
 delete row.status
 try{
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(8000),redirect:'manual'})
 row.status=r.status
 if(!r.ok)throw Error('HTTP')
 if(!portals){
 const html=await r.text()
 const title=html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim()||''
 row.portalId=html.match(/"PortalId"\s*:\s*"([a-f0-9-]{36})"/i)?.[1]
 row.ok=!!row.portalId&&title.toLowerCase().includes(t.name.toLowerCase())
 console.log(t.id,row.ok,title.slice(0,30))
 }else{
 const [jobs,total,get]=fields(await r.json())
 row.n=jobs.length;row.total=total
 row.ok=!!jobs.length&&jobs.every(j=>j.JobAdId&&get(j)[1])
 const first=jobs[0]
 if(first) console.log(t.id,row.n,JSON.stringify({loc:first.LocNames,kind:first.Kind,salary:first.Salary,degree:first.Degree,exp:first.YearsOfWorking,date:first.PostDate}).slice(0,270))
 }
 }catch{row.ok=false}
 rows.push(row)
 writeFileSync(portals?'tmp/cn-lists.json':'tmp/cn-portal.json',JSON.stringify(rows))
 if([403,429].includes(row.status))break
 await wait(550)
}
