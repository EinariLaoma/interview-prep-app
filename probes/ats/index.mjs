import * as beisen from './beisen.mjs'
import * as greenhouse from './greenhouse.mjs'
import * as lever from './lever.mjs'
import * as moka from './moka.mjs'
import * as dayi from './dayi.mjs'
export const registry={beisen,greenhouse,lever,moka,dayi}
export function request(t,pageIndex){
 const spec=registry[t.ats].plan(t,pageIndex)
 if(!spec)return null
 const [url,opts]=spec
 const host={beisen:t.id+'.zhiye.com',greenhouse:'boards-api.greenhouse.io',lever:'api.lever.co'}[t.ats]
 if(new URL(url).origin!=='https://'+host||!/^[a-z]+$/.test(t.id))throw Error('目标不在名单')
 return [url,{...opts,redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(8000)}]
}
export function inspect(t,raw){
 const x=JSON.parse(raw)
 const [rows,total,get]=registry[t.ats].fields(x)
 if(!Array.isArray(rows))return {state:'结构不符'}
 const ids=new Set(),urls=new Set()
 let titled=0
 for(const row of rows){
  const [id,name,href]=get(row)
  if(id)ids.add(id)
  if(typeof name==='string'&&name.trim())titled++
  if(typeof href==='string'&&href){
    try{const u=new URL(href,t.proof)
      if(u.origin===new URL(t.proof).origin&&u.pathname.includes('/'+id))urls.add(id)
      else if(t.ats==='beisen'&&u.origin===new URL(t.proof).origin&&u.searchParams.get('jobAdId')===id)urls.add(id)
    }catch{}
  }
 }
 const n=rows.length, declared=Number.isInteger(total)&&total>=0?total:null
 const usable=n?ids.size===n&&titled===n&&urls.size===n:declared===0
 return {state:!usable?'字段不足':n===declared?'完整':'部分',n,declared,ids:ids.size,titled,links:urls.size,fields:Object.keys(rows[0]||{}).filter(k=>/^[a-zA-Z_]{1,45}$/.test(k)).slice(0,55)}
}
