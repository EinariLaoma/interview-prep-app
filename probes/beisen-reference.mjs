import {fields} from './ats/beisen.mjs'
import {createHash} from 'node:crypto'
// 事先冻结匹配口径。只输出行业查询命中的公开职位编号摘要，不记录标题、地址或描述。
export const samples=[
 ['site:zhiye.com 卷绕 常州','常州',/卷绕/],
 ['site:zhiye.com 嵌入式 深圳','深圳',/嵌入式/],
 ['site:zhiye.com 产品经理 杭州','杭州',/产品经理/],
 ['site:zhiye.com (嵌入式 OR 单片机 OR 固件) 深圳','深圳',/嵌入式|单片机|固件/],
 ['(site:zhiye.com OR site:mokahr.com) 嵌入式 深圳','深圳',/嵌入式/]
]
export const digest=id=>createHash('sha256').update(String(id).trim().toLowerCase()).digest('hex')
export function reference(x){
 const [rows,,get]=fields(x)
 if(!Array.isArray(rows))return {pageIndex:0}
 const places=j=>JSON.stringify(j.LocNames??'')
 const sets=samples.map(([,city,re])=>[...new Set(rows.filter(j=>j.JobAdId&&re.test(get(j)[1])&&places(j).includes(city)).map(j=>digest(j.JobAdId)))])
 return {pageIndex:0,withLocation:rows.filter(j=>j.LocNames?.length).length,withPrimaryId:rows.filter(j=>j.JobAdId).length,sets}
}
