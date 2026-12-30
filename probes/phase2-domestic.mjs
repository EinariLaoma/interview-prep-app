// 两步准入：先读取官方招聘门户的公开标题，再独立探测白名单列表，拒绝自动跳转。
import {readFileSync,writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {fields,plan} from './ats/beisen.mjs'
const sources=['sunwoda 欣旺达','gotion 国轩','farasisenergy 孚能','greenway-battery 博力威','kaijin2 凯金','highstar 海四达','lopal 龙蟠','xingheng 星恒','leadchina 先导','transsion 传音','ldrobot 乐动','iflytek 讯飞','medcaptain 迈瑞|迈科田','leapmotor1 零跑','ptm-biolab 景杰']
const check=process.argv.includes('--lists')
const decode=s=>s?.replace(/&#x([a-f0-9]+);/ig,(_,h)=>String.fromCodePoint(parseInt(h,16)))
const targets=check?JSON.parse(readFileSync('tmp/candidates2.json')).filter(t=>t.portalId&&(t.owner||t.slug==='gotion'&&decode(t.title).includes('国轩高科')||t.slug==='iflytek'&&decode(t.title).includes('科大讯飞'))):sources.map(s=>{const [slug,name]=s.split(' ');return {slug,name,proof:'https://'+slug+'.zhiye.com/'}})
const output=[]
for(const c of targets){
 const [url,opts]=check?plan(c):[c.proof,{}]
 const row={slug:c.slug,at:new Date()}
 try{
  const r=await fetch(url,{...opts,redirect:'manual',signal:AbortSignal.timeout(9000)})
  row.status=r.status
  if(r.ok&&!check){
   const html=await r.text()
   row.title=decode(html.match(/<title>([^<]*)<\/title>/i)?.[1])?.trim().slice(0,65)
   row.portalId=html.match(/"PortalId"\s*:\s*"([a-f0-9-]{36})"/i)?.[1]
   row.owner=!!row.title&&new RegExp(c.name,'i').test(row.title)
   row.proof=c.proof
  }
  if(r.ok&&check){
   const [jobs,total]=fields(await r.json())
   row.n=jobs.length;row.total=total
   row.ids=jobs.filter(j=>j.JobAdId&&j.JobAdName).length
   row.cities=jobs.filter(j=>j.LocNames?.length).length
   row.descriptions=jobs.filter(j=>j.Duty?.length).length
   row.change=jobs.filter(j=>Date.parse(j.ChangeDate)>0).length
   row.titled=jobs.filter(j=>/电芯|电池|卷绕|固态|嵌入式|产品经理|固件/.test(j.JobAdName)).length
   if(output.length===0&&jobs[0])console.log('类型',typeof jobs[0].Id,typeof jobs[0].JobAdId,typeof jobs[0].LocNames)
  }
 }catch{row.error='连接或解析失败'}
 output.push(row)
 console.log(row.slug,row.status,check?[row.n,row.cities,row.descriptions,row.change,row.titled]:[row.title,row.owner,!!row.portalId])
 writeFileSync(check?'tmp/lists2.json':'tmp/candidates2.json',JSON.stringify(output,null,2)+'\n')
 if([403,429].includes(row.status))break
 await wait(500)
}
