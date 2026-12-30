import {useState} from 'react'
import {ArrowDownToLine,ChartSpline} from 'lucide-react'
import {axes,distribution,matching,salaries} from '../shared/analytics'
import {day,rules,type Fact} from '../shared/observation'
import {pool} from '../shared/pool'
import {exportObservation,type HistoryView} from './history'
import {Choice,Field,Row,Sheet,useApp,localDate} from './ui'

const rate=(v:number|null)=>v===null?'—':+(100*v).toFixed(1)+'%'
const signed=(v:number|null)=>v===null?'—':(v>0?'+':'')+v
const date=(at:number)=>new Date(at).toLocaleString('zh-CN')
function Trend({history,pick}:{history:HistoryView;pick:(at:number)=>void}){
 const {trend,o,r}=history
 const [metric,set]=useState('在招')
 const keys=[...new Set(trend.flatMap(t=>Object.keys(t.medians)))]
 const values=trend.map(t=>metric==='在招'?t.total:metric==='新增'?t.added:t.medians[metric]??null)
 const max=Math.max(1,...values.map(n=>n??0))
 const points=values.map((n,i)=>n===null?null:{x:trend.length===1?150:10+i*280/(trend.length-1),y:95-84*n/max})
 return <section className="card stack"><header><h2><ChartSpline/>观测趋势</h2><small>{trend.length} / 12 次</small></header>
 <div className="chips">{['在招','新增',...keys].map(k=><button className={metric===k?'primary':'soft'} key={k} onClick={()=>set(k)}>{k}{keys.includes(k)?' P50':''}</button>)}</div>
 <svg viewBox="0 0 300 106" role="img" aria-label={metric+'走势，数值见下方观测记录'} style={{width:'100%',color:'var(--accent)'}}>
 {[11,53,95].map(y=><path key={y} d={'M 0 '+y+' H300'} stroke="var(--hair)" strokeDasharray="4 3"/>)}
 {points.map((p,i)=>{const a=points[i-1];return p&&<g key={i}>
 {a&&trend[i].at-trend[i-1].at<=1.5*day&&<line x1={a.x} y1={a.y} x2={p.x} y2={p.y} stroke="currentColor" strokeWidth={2.5}/>}
 {(i===0||i===points.length-1)&&<text x={p.x} y={p.y<26?p.y+20:p.y-10} fontSize="12" textAnchor={i===0?'start':'end'} fill="currentColor">{values[i]}</text>}
 <circle cx={p.x} cy={p.y} r={trend[i].at===o.at?5:3} fill="currentColor"/></g>})}</svg>
 <small>{r.common.size?'与上次相隔 '+Math.ceil(r.interval/60000)+' 分钟，可比范围净变化 '+signed(r.added.length-r.gone.length)+' 岗。':'暂无可比基线。'}超过 36 小时断线，仅比端点。{!keys.length&&'暂无足量定薪中位数。'}{!history.prev&&trend.length===12&&'最早一期的上期明细已淘汰，仅保留当期存量与趋势摘要。'}</small>
 <label>选择观测 · {metric}<select value={o.at} onChange={e=>pick(Number(e.target.value))}>{trend.map((t,i)=><option key={t.at} value={t.at}>{localDate(t.at)} · {values[i]??'—'} · 覆盖 {t.complete}/{t.planned} · 可比 {t.comparable}</option>).reverse()}</select></label>
 </section>
}
const names=['覆盖与变化','岗位分布','薪资分位','企业热度','岗位缺口','与我的匹配']
type Props={history:HistoryView;detail:(j:Fact,at:number,revision?:string)=>void;pick:(at:number)=>void}
export function Insights({history,detail:visit,pick}:Props){
 const {o,prev,r}=history,{stock,common,added,gone,heat,signals,salary}=r
 const [panel,set]=useState(-1),[list,show]=useState<{title:string;rows:Fact[];at:number}|null>(null)
 const [axis,A]=useState<keyof typeof axes>('industry'),[sort,S]=useState<'n'|'added'|'rate'>('n')
 const [limit,more]=useState(30),[query,Q]=useState(''),[reserve,R]=useState(false)
 const w=useApp().data.personal,p=w.preferences,main=w.resumes[p.activeResumeId],versions=Object.values(w.revisions).filter(v=>v.resumeId===main?.id).reverse()
 const [revision,V]=useState(main?.headRevisionId||''),body=w.revisions[revision]?.body
 const match=matching(added,body?.skills||'',p.roles||body?.role||'',p.cities||body?.city||'')
 const partial=o.coverage.filter(c=>['部分','线索'].includes(c.state)),skips=o.coverage.filter(c=>c.state==='停路').length
 const complete=new Set(heat.map(h=>h.id)),leads=o.jobs.filter(j=>!complete.has(j.companyId))
 const subs=[o.coverage.length+' 家 · '+leads.length+' 条不完整列表线索','行业、城市、岗位族等 6 个维度',salary.n+' / '+stock.length+' 岗可解析','按在招、新增或新增率排名',signals.length+' 岗触发信号',added.length+' 个可比新增 · '+match.gaps.length+' 个未覆盖词']
 function open(n:number){set(n);Q('');more(30);show(null)}
 function detail(job:Fact,at:number){open(-1);visit(job,at,panel===5?revision:undefined)}
 function rows(title:string,jobs:Fact[],at=o.at){
  return <Row title={title} sub={jobs.length+' 岗'} action={()=>{more(30);Q('');show({title,rows:jobs,at})}}/>
 }
 const filter=(s:string)=>s.toLowerCase().includes(query.trim().toLowerCase())
 const search=<Field name="查找" value={query} on={v=>{Q(v);more(30)}} placeholder="企业、城市或岗位族"/>
 const next=(n:number)=>n>limit&&<button className="text" onClick={()=>more(limit+30)}>再看 30 条 · 共 {n} 条</button>
 const old=new Map(prev?.coverage.map(c=>[c.id,c]))
 const coverage=o.coverage.filter(c=>filter(c.name+c.state)).sort((a,b)=>Number(common.has(a.id))-Number(common.has(b.id)))
 const hits=list?.rows.filter(j=>filter(j.company+j.title+j.family+j.city))??[]
 const ranks=heat.filter(h=>filter(h.name)).sort((a,b)=>(b[sort]??-1)-(a[sort]??-1))
 const evidence=signals.filter(s=>(reserve||!s.reserve)&&filter(s.job.company+s.job.family+s.job.city+s.job.title))
 const dims=panel===1?distribution(r,axis):[]
 return <>
 <Trend history={history} pick={pick}/>
 <section className="card">{names.map((name,i)=><Row key={name} title={name} sub={subs[i]} action={()=>open(i)}/>)}</section>
 <button className="text" onClick={()=>{if(confirm('导出所选观测和上期可比事实？样本可能暴露你的关注方向。'))exportObservation(history)}}><ArrowDownToLine size={17}/>导出快照分析数据</button>
 {panel>=0&&<Sheet key={list?.title||panel} title={list?.title||names[panel]} close={()=>list?open(panel):open(-1)}>
 <div className="stack"><small>{date(list?.at||o.at)} · {rules} · 仅代表名录样本</small>
 {list?<><button className="text" onClick={()=>open(panel)}>返回{names[panel]}</button>{search}
 {hits.slice(0,limit).map(j=><Row key={j.id} title={j.title} sub={[j.company,j.city,j.salary,j.verified?'原链核验':'待核实'].filter(Boolean).join(' · ')} action={()=>detail(j,list.at)}/>)}
 {!hits.length&&<p>没有符合条件的岗位。</p>}{next(hits.length)}</>:<>
 {panel===0&&<>
 <p>组内计划 {o.coverage.length} · 请求 {o.coverage.length-skips} · 完整 {heat.length} · 部分 {partial.length} · 失败 {o.coverage.length-skips-heat.length-partial.length} · 未请求 {skips}</p>
 <div>{rows('完整企业在招',stock)}{rows('部分列表与待核实线索',leads)}{common.size>0&&<>{rows('可比新增',added)}{rows('本次不再列出',gone,prev?.at)}</>}</div>
 <small>消失仅指本次未列出。未覆盖或不可比 {o.coverage.length-common.size} 家，恢复时只计存量。下列数量是企业原始列表核对数 / 来源总量。</small>{search}
 <div>{coverage.slice(0,limit).map(c=>{
  const before=old.get(c.id)
  return <Row key={c.id} title={c.name} sub={(before?.state??'无基线')+' → '+c.state+' · '+c.count+'/'+(c.total??'未知')+(common.has(c.id)?' · 可比':before&&c.state==='完整'?' · 恢复':' · 不可比')} action={()=>show({title:c.name,rows:o.jobs.filter(j=>j.companyId===c.id),at:o.at})}/>
 })}{next(coverage.length)}</div>
 </>}
 {panel===1&&<><Choice name="统计维度" options={Object.values(axes)} value={axes[axis]} on={v=>{A((Object.keys(axes) as (keyof typeof axes)[]).find(k=>axes[k]===v)!);more(30)}}/>
 <small>完整 {heat.length} 家 · 多城市可重复计数。变化仅比较交集，小样本不可外推全国。</small>
 <div>{dims.slice(0,limit).map(d=><Row key={d.name} title={d.name} sub={d.jobs.length+' 岗 · 交集变化 '+signed(d.delta)} action={()=>show({title:d.name,rows:d.jobs.length?d.jobs:d.previous,at:d.jobs.length?o.at:prev!.at})}/>)}{next(dims.length)}</div></>}
 {panel===2&&<><p>披露 {stock.length?rate((stock.length-salary.missing)/stock.length):'—'} · 有效 {salary.n} · 未披露 {salary.missing} · 币种、周期或格式不明 {salary.invalid}</p>
 <small>P25 / P50 / P75，每层至少 5 岗。区间分开计算两端。变化仅比较两期均足量的交集。</small>
 {salary.layers.map(l=><div className="sample" key={l.key}>{rows(l.key,l.jobs)}
 {(['lo','hi'] as const).slice(0,l.key.endsWith('定值')?1:2).map(k=>{
 const a=salaries(r.before).layers.find(x=>x.key===l.key)?.[k],b=salaries(r.after).layers.find(x=>x.key===l.key)?.[k]
 return <small key={k}>{l.key.endsWith('定值')?'定值':k==='lo'?'下限':'上限'} {l[k]?.join(' / ')||'样本不足'} · 交集变化 {a&&b?b.map((v,i)=>signed(+(v-a[i]).toFixed(2))).join(' / '):'—'}</small>})}</div>)}</>}
 {panel===3&&<><div className="chips">{(['n','added','rate'] as const).map((k,i)=><button className={sort===k?'primary':'soft'} onClick={()=>S(k)} key={k}>{['在招','新增','新增率'][i]}</button>)}</div>{search}
 <div>{ranks.slice(0,limit).map(h=><Row key={h.id} title={h.name+' · '+h.n+' 岗'} sub={pool.find(c=>c.id===h.id)?.ats+' · 完整核验 · 新增 '+(h.added??'—')+' · '+(h.base===0?'无可用基数':rate(h.rate))} action={()=>show({title:h.name,rows:stock.filter(j=>j.companyId===h.id),at:o.at})}/>)}{next(ranks.length)}</div></>}
 {panel===4&&<><b>基于公开招聘频次的统计推断，非企业官方结论</b><small>首次日期仅代表本机连续观测起点。疑似常年储备岗按 25% 计分。</small>{search}
 <label className="tick"><input type="checkbox" checked={reserve} onChange={e=>R(e.target.checked)}/>显示超过 90 天未变的储备岗</label>
 {evidence.slice(0,limit).map(({job:j,points,track:t,evidence:e,reserve})=><section className="sample" key={j.id}>
 <b>{j.company} · {points} 分 {reserve?'疑似常年储备岗':''}</b>
 <small>{j.family} · {j.city||'城市未知'} · {j.source}</small>
 <p>{e.join('。')}</p><small>首次 {date(t.first)} · 末次 {date(t.last)} · 观察 {((t.last-t.first)/day).toFixed(1)} 天</small>
 <small>{date(prev!.at)} 完整 → 本次完整</small>
 <Row title={j.title} sub="查看原链与收藏" action={()=>detail(j,o.at)}/></section>)}
 {!evidence.length&&<p>暂无满足证据要求的信号。</p>}{next(evidence.length)}</>}
 {panel===5&&<>
 {main?<label>主简历修订<select value={revision} onChange={e=>V(e.target.value)}>{versions.map(v=><option key={v.id} value={v.id}>{main.label} · {date(Date.parse(v.createdAt))}</option>)}</select></label>:<p>尚无主简历，可先在简历页录入技能。</p>}
 <small>仅本机比较可比新增。点开岗位并收藏可带入所选修订。技能 60%、岗位 25%、城市 15%，可用项归一。须有技能依据且达到 80% 才算高匹配。每份岗位描述内同一技能只计一次。</small>
 <b>技能缺口 · 按岗位频次</b><div>{match.gaps.map(g=><Row key={g.tag} title={g.tag} sub={g.companies+' 家 · '+g.jobs.length+' 岗'} action={()=>show({title:g.tag,rows:g.jobs,at:o.at})}/>)}</div>
 <b>新增匹配 · {match.hits.filter(h=>h.high).length} 个高匹配</b>
 <div>{match.hits.slice(0,limit).map(h=><Row key={h.job.id} title={h.job.title} sub={h.job.company+' · '+(h.high?'高匹配 ':'')+(h.score??'—')+' · '+(!body?.skills||!h.job.tags.length?'技能依据不足':h.missing.join('、')||'技能已覆盖')} action={()=>detail(h.job,o.at)}/>)}{next(match.hits.length)}</div></>}
 {panel===5&&!added.length&&<small>没有可比新增，暂不推断技能差距。</small>}
 {panel>0&&!stock.length&&<small>当前无完整企业的在招样本。</small>}
 </>}</div></Sheet>}
 </>
}
