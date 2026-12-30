import {invoke} from './worker/client.mjs'
import {checkComments} from './zhihu-comments.mjs'
const r=await invoke('zhihu')
const x=await r.json().catch(()=>null)
const items=x?.Data?.Items
if(!Array.isArray(items))throw Error('未取得可解析的授权结果')
const counts=Object.fromEntries(['Title','Url','ContentText','CreateTime','VoteUpCount'].map(k=>[k,items.filter(x=>x[k]!=null).length]))
console.log({数量:items.length,有效字段:counts,...checkComments(items)})
