import {useEffect,useRef,useState} from 'react'
import {Activity,ArrowUpRight,Settings2,Square} from 'lucide-react'
import {pool} from '../shared/pool'
import {observe,presets,subset,words,type Group,type Fact,type Observation} from '../shared/observation'
import {full} from '../shared/analytics'
import {type Posting} from '../shared/search'
import battery from '../data/battery.json'
import {Sheet,Choice,Field,Row,useApp,localDate} from './ui'
import {loadSource} from './network'
import {historyFor,record,seriesFor,type HistoryView} from './history'
import {id,clearAnalysis} from './storage'
import {Insights} from './Insights'
import './monitor.css'

const defaults=[...presets.slice(0,2),{...presets[2],id:'battery',industry:'',name:'电池企业全岗',companyIds:[...battery.map(row=>row[3]).filter(Boolean),'solidpower','momentenergy']},...presets.slice(2)]
const industries=['',...new Set(pool.map(c=>c.industry))]
const scope=(g:Group)=>pool.filter(c=>(!g.industry||c.industry===g.industry)&&(!g.companyIds.length||g.companyIds.includes(c.id)))
function Editor({g,select,close}:{g:Group;select:(s:string)=>void;close:()=>void}){
 const {data,edit,toast}=useApp(),custom=data.personal.watchGroups[g.id]
 const [draft,set]=useState(g),[name,N]=useState(custom?g.name:g.name+' · 自定义'),[query,Q]=useState('')
 const [titles,T]=useState(g.roleKeywords.join('、')),[cities,C]=useState(g.cities.join('、'))
 const selected=draft.companyIds
 function commit(copy:boolean){
  if(!name.trim()||!scope(draft).length)return toast('请填写组名并核对行业和企业范围')
  const key=copy?id():draft.id
  if(edit(d=>{d.personal.watchGroups[key]={...draft,id:key,name:name.trim(),roleKeywords:words(titles),cities:words(cities),revision:id()}},'关注组已保存，下次扫描建立新基线')){
   select(key);close()
  }
 }
 return <Sheet title="管理关注组" close={close}><div className="stack">
 <Field name="组名" value={name} on={N}/>
 <Field name="岗位标题包含任一词 · 顿号分隔" value={titles} on={T} textarea/>
 <Field name="城市 · 空白不限，多个用顿号分隔" value={cities} on={C}/>
 <Choice name="行业" value={draft.industry} options={industries} on={industry=>set({...draft,industry})}/>
 <Field name="查找企业 · 不勾选时包含全行业" value={query} on={Q}/>
 <small>已选 {selected.length} 家 · 交集 {scope(draft).length} 家。修改条件会另建基线。</small>
 <div className="firmList">{pool.filter(c=>[c.name,c.id,...c.aliases].join(' ').toLowerCase().includes(query.trim().toLowerCase())).map(c=><label className="tick" key={c.id}><input type="checkbox" checked={selected.includes(c.id)} onChange={e=>set({...draft,companyIds:e.target.checked?[...selected,c.id]:selected.filter(k=>k!==c.id)})}/>{c.name}</label>)}</div>
 <button className="text" onClick={()=>set({...draft,companyIds:[]})}>取消企业限定</button>
 <div className="actions">{custom&&<button className="soft" onClick={()=>commit(false)}>更新条件</button>}<button className="primary" onClick={()=>commit(true)}>另存关注组</button></div>
 {custom&&<button className="text risk" onClick={()=>{if(confirm('移除此组？旧历史可通过清空分析一起删除。')&&edit(d=>{delete d.personal.watchGroups[g.id]})){select(defaults[0].id);close()}}}>移除关注组</button>}
 </div></Sheet>
}

export function Monitor({view,searching}:{view:(p:Posting)=>void;searching:boolean}){
 const {data,toast}=useApp()
 const groups=[...defaults,...Object.values(data.personal.watchGroups)]
 const [key,select]=useState(defaults[0].id),g=groups.find(x=>x.id===key)??defaults[0],series=seriesFor(g)
 const [panel,open]=useState(''),[history,show]=useState<HistoryView|null>(null),[temporary,temp]=useState<Observation|null>(null)
 const [status,message]=useState(''),[count,set]=useState(-1),[ready,loaded]=useState(false)
 const active=useRef<AbortController|null>(null),seq=useRef(0)
 const busy=count>=0,planned=scope(g).length
 async function refresh(at?:number){
  const token=++seq.current
  loaded(false)
  try{const h=await historyFor(series,at);if(token===seq.current)show(h)}
  catch{if(token===seq.current)message('本机历史读取失败，请检查浏览器存储权限。')}
  finally{if(token===seq.current)loaded(true)}
 }
 useEffect(()=>{
  show(null);temp(null);message('');void refresh()
  return ()=>{seq.current++;active.current?.abort();active.current=null}
 },[series])
 const close=()=>open('')
 async function start(){
  if(active.current||searching)return
  const controller=new AbortController(),started=Date.now()
  active.current=controller;close();set(0);message('');temp(null)
  try{
   const raw=await observe(pool,controller.signal,(c,s)=>loadSource(c,s,data.settings.services,true),n=>set(n))
   const o=subset(raw,g,pool)
   const label='实际请求 '+raw.coverage.filter(p=>p.state!=='停路').length+' / '+pool.length+' 家。'
   if(!full(o).size){temp(o);message(label+'本组无完整企业，保留原基线。');return}
   try{await record(series,o,controller.signal,started)}
   catch(e){if((e as Error).name==='QuotaExceededError')temp(o);throw e}
   await refresh()
   message(label+'本组已保存。')
  }catch(e){
   if(active.current===controller)message(controller.signal.aborted?'已停止，未提交半份快照。':(e as Error).name==='QuotaExceededError'?'本机存储不足，请导出并清理缓存。':'未更新历史。'+(e as Error).message)
  }finally{if(active.current===controller){active.current=null;set(-1)}}
 }
 const o=history?.o,m=history?.r.summary
 const detail=(job:Fact,at:number,revision?:string)=>{close();view({...job,matchRevisionId:revision||undefined,captured:new Date(at).toISOString(),description:job.tags.length?'本机提取的技能词 · '+job.tags.join('、'):''})}
 return <div className="stack monitor" data-preserve={busy||!!temporary} aria-busy={busy}>
 <section className="card stack">
 <div className="groupLine"><select aria-label="切换关注组" value={g.id} disabled={busy} onChange={e=>select(e.target.value)}>{groups.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
 <button className="soft" disabled={busy} onClick={()=>open('edit')}><Settings2 size={17}/>管理</button></div>
 <div><small>{o?new Date(o.at).toLocaleString('zh-CN')+' · 手动观测':ready?'尚无观测 · 首次扫描建立基线':'读取本机历史…'}</small>
 <header><h2><Activity size={19}/>完整覆盖 {m?m.complete+' / '+m.planned:'— / '+planned} 家</h2><span className="badge">{m?.planned?Math.round(m.complete/m.planned*100)+'%':'待观测'}</span></header>
 {o&&Date.now()-o.at>36*86400000&&<small>观测已超过 36 小时，请刷新后核对。</small>}
 <small>可比 {m?.comparable??'—'} 家 · {g.industry||'跨行业'} · {g.cities.join('、')||'不限城市'}{g.roleKeywords.length?g.id==='solid'?' · 标题、技能与相关工艺':' · 按标题筛选':''}</small></div>
 <div className="readouts">{['在招','新增','消失'].map((x,i)=><div key={x}><small>{x}</small><strong>{[m?.total,m?.added,m?.gone][i]??'—'}</strong></div>)}</div>
 {busy?<><progress value={count} max={pool.length}/><button className="soft risk" onClick={()=>active.current?.abort()}><Square size={16}/>停止 · {count} / {pool.length}</button></>:<button className="primary" disabled={!ready||searching} onClick={()=>open('start')}>{searching?'请先结束实时检索':'手动监测'}<ArrowUpRight size={18}/></button>}
 {status&&<small role="status">{status}</small>}
 {temporary&&<Row title="查看本次覆盖与线索" sub="仅本次可用，以下仍为已保存历史" action={()=>open('temp')}/>}
 </section>
 {!busy&&(history?<Insights key={series+history.o.at} history={history} detail={detail} pick={at=>{temp(null);message('');void refresh(at)}}/>:<section className="card">
 <h2>从电池制造开始</h2><p>“固态电池”覆盖标题、固态电解质技能词及 Solid Power 的电芯、材料与电解质相关岗位。想看企业里的工艺、设备或质量岗，可选“电池企业全岗”。</p>
 <small>两次完整观测后比较变化。国内列表可能受跨域或分页限制，未核实的结果单列。</small>
 </section>)}
 {!busy&&<section className="card"><Row title="电池企业与招聘入口" sub="电芯、材料、设备与固态电池" action={()=>open('battery')}/></section>}
 {!busy&&<button className="text" onClick={async()=>{if(confirm('清除所有关注组的观测、连续性摘要和实时检索缓存？不会删除简历、关注条件或收藏。'))try{await clearAnalysis();temp(null);message('分析已清空');await refresh()}catch(e){toast((e as Error).message)}}}>清空本机分析与检索缓存</button>}
 {panel==='start'&&<Sheet title="确认手动监测" close={close}><div className="stack">
 <h2>固定公开池 · {pool.length} 家</h2><p>每家最多 1 次列表请求，10 家一批，两批并行。不调用付费搜索。企业站点或已配置的代理可看到请求与网络地址。</p>
 <small>仅本机筛选“{g.name}” · {planned} 家。仅保存本组，标题词与简历不会发出。{g.roleKeywords.join('、')}{g.id==='solid'&&'，另含固态电解质技能和 Solid Power 的电芯制造、电解质、材料工程岗。'}</small>
 <p>可能消耗较多流量，建议使用 Wi-Fi 并保持前台。离开看板将停止扫描。部分来源可能跨域失败。</p>
 <button className="primary" onClick={start}>开始扫描</button></div></Sheet>}
 {panel==='edit'&&<Editor g={g} select={select} close={close}/>}
 {panel==='battery'&&<Sheet title="电池招聘入口" close={close}>{battery.map(([n,t,u])=><a className="row" href={u} key={n} target="_blank" rel="noreferrer">{n} · {t} ↗</a>)}</Sheet>}
 {panel==='temp'&&temporary&&<Sheet title="未保存的观测" close={close}>{temporary.coverage.map(c=><small key={c.id}>{c.name} · {c.state}</small>)}{temporary.jobs.map(j=><Row key={j.id} title={j.title} sub={j.company} action={()=>detail(j,temporary.at)}/>)}</Sheet>}
 </div>
}
