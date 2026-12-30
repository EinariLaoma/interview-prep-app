import {useState} from 'react'
import {BatteryCharging,ArrowUpRight} from 'lucide-react'
import battery from '../data/battery.json'
import {destinations,domains,expressions,planSearch,type Expression} from '../shared/tavily'
import {type Query,defaults} from '../shared/search'
import {Sheet,Field,Choice,useApp,go} from './ui'
import {searchSecret} from './network'
const topics=['电芯工艺','卷绕','涂布','叠片','化成分容','固态电池','固态电解质','正极材料','负极材料','电池管理系统','电池包']
export function Battery({choose,close}:{choose:(q:Query)=>void;close:()=>void}){
 const [role,pick]=useState('电芯工艺'),[city,place]=useState('')
 const ids=battery.map(b=>b[3]).filter(Boolean)
 return <Sheet title="锂电与固态电池" close={close}><div className="stack">
 <div className="battery"><BatteryCharging/><h2>从制造工序找岗位</h2><small>锂离子电池 · 全固态与半固态 · 材料与设备</small></div>
 <div className="chips">{topics.map(s=><button className={role===s?'primary':'soft'} key={s} onClick={()=>pick(s)}>{s}</button>)}</div>
 <Field name="目标城市" value={city} on={place} placeholder="先不限城市，查看全国岗位"/>
 <button className="primary" onClick={()=>choose({...defaults,role,city,industry:'新能源',scope:ids})}>带入检索 · {ids.length} 家直招</button>
 <small>主题只限定直招范围。搜索 API 按公开检索式找线索。以下入口手动打开，官网未必有在招列表。</small>
 {['电芯制造','固态电池','材料与设备'].map(s=><div key={s}><h2>{s}</h2>{battery.filter(b=>b[1]===s).map(([name,,href,id])=><div className="row" key={name}>
 <a href={href} className="grow" target="_blank" rel="noreferrer">{name} <ArrowUpRight size={15}/><small>{new URL(href).hostname}</small></a>
 {id?<button className="soft" onClick={()=>choose({...defaults,role,city,company:id})}>只查这家</button>:<small>原站入口</small>}</div>)}</div>)}
 </div></Sheet>
}
export function WordBank({close}:{close:()=>void}){
 const {data,edit}=useApp(),[value,set]=useState('')
 const words=[...new Set(value.split(/[，,、\n]+/).map(x=>x.trim()).filter(Boolean))]
 return <Sheet title="岗位同义词" close={close}><div className="stack">
 <Field name="同一职业族，用逗号分隔" value={value} on={set} placeholder="例如 电芯工艺，制程开发，工艺开发" textarea/>
 <small>自动扩展本地匹配词。联网检索最多预填 5 个词，发送前可逐条修改。</small>
 <button className="primary" disabled={words.length<2||words.length>12} onClick={()=>{if(edit(d=>{d.personal.synonyms.unshift(words)},''))set('')}}>添加词组</button>
 {data.personal.synonyms.map((g,i)=><header key={i}><span>{g.join(' / ')}</span><button className="text risk" onClick={()=>edit(d=>{d.personal.synonyms.splice(i,1)},'')}>移除</button></header>)}
 </div></Sheet>
}
export function WebPreview({q,groups,close,start,count,deep}:{q:Query;groups:string[][];close:()=>void;start:(items:Expression[],deep:boolean)=>void;count:number;deep:boolean}){
 const role=q.role.trim()
 const terms=groups.filter(g=>g.some(w=>w.toLowerCase()===role.toLowerCase())).flat()
 const [items,set]=useState(()=>expressions(role,q.city,terms,q.company))
 const [budget,cap]=useState('3'),[error,show]=useState('')
 const ready=!!searchSecret()
 const change=(i:number,x:Expression)=>set(items.map((t,k)=>i===k?x:t))
 function submit(){
  try{
   if(!ready||items.length>+budget||!items.length)throw Error('请检查密钥与预算')
   items.forEach(planSearch)
   if(new Set(items.map(t=>t.group+' '+t.query.trim())).size!==items.length)throw Error('请合并重复查询')
   start(items,deep)
  }catch(e){show((e as Error).message)}
 }
 return <Sheet title={deep?'深入搜 · 搜索与企业核验':'快速搜 · 公开线索'} close={close}><div className="stack">
 <div className="sample"><b>{items.length} 次 Basic · 预计 {items.length} 点</b><small>直连 api.tavily.com · 每次前 10 条 · 失败计入上限</small>
 <small>{deep?'另查 '+count+' 家企业，每家一次，北森可能需代理。':'仅查索引，不自动请求企业。'}暂无可靠耗时估计。</small></div>
 <small>下列检索式和站点范围将发送给 Tavily。请勿填写个人资料。搜索结果仅供参考，行业、薪资等筛选只用于企业列表。</small>
 <Choice name="本轮调用上限" value={budget} options={['3','4','5']} on={cap}/>
 {items.map((item,i)=><div className="queryBox" key={i}>
 <header><b>检索式 {i+1}</b><button className="text" onClick={()=>set(items.filter((_,k)=>k!==i))}>移除</button></header>
 <Choice name="站点组" value={destinations[item.group]} options={destinations} on={g=>change(i,{...item,group:destinations.indexOf(g)})}/>
 <Field name="检索词" value={item.query} on={query=>change(i,{...item,query})}/>
 <details><summary>查看限定域名</summary><small>{domains[item.group].join(' · ')}</small></details></div>)}
 {items.length<+budget&&<button className="soft" onClick={()=>set([...items,{query:'',group:0}])}>添加检索式</button>}
 {error&&<small className="risk">{error}</small>}
 {ready?<button className="primary" disabled={!items.length||items.length>+budget} onClick={submit}>确认发送 · {items.length} 次</button>:<button className="primary" onClick={()=>go('settings')}>前往我的 · 配置搜索密钥</button>}
 </div></Sheet>
}
