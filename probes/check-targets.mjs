import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {request} from './ats/index.mjs'
const src=readFileSync(new URL('targets.public.json',import.meta.url),'utf8').replaceAll('\r','')
const hash=createHash('sha256').update(src).digest('hex')
if(hash!=='4988812baba2e1d388f3ae9ca3a19a68d5957e254699441f0609579606cfebd1')throw Error('样本变化，请重新审核')
const list=JSON.parse(src)
if(list.length!==13||new Set(list.map(t=>t.id)).size!==13)throw Error('样本异常')
console.log('样本',list.length,'准入',list.filter(t=>request(t)).length,hash)
