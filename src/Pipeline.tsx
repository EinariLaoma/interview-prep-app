import {useState} from 'react'
import {CalendarDays,Bookmark,Plus,ChartNoAxesCombined} from 'lucide-react'
import {go,Sheet,Row,Field,Choice,localDate,useApp,Blank} from './ui'
import {stages,id,now,type Person} from './storage'
import {axisNames,calculate,compare,offerSchema,type Offer} from '../shared/offer'
type Stage=keyof typeof stages
const order=Object.keys(stages) as Stage[]
function Track({jobId,close}:{jobId:string;close:()=>void}){
 const {data,edit}=useApp(),w=data.personal,j=w.jobs[jobId]
 const all=Object.values(w.applications).filter(a=>a.jobId===jobId).reverse()
 const active=all.find(a=>a.stage!=='archived')
 const [stage,set]=useState<Stage>(active?.stage||'watching')
 const [revision,pick]=useState(active?.submittedRevisionId||j.matchRevisionId||'')
 const [memo,write]=useState(''),[next,plan]=useState(active?.nextAction||'')
 const [title,task]=useState(''),[when,date]=useState(''),[location,place]=useState('')
 const [questions,ask]=useState(''),[notes,note]=useState('')
 const needs=!['watching','archived'].includes(stage)
 function save(){
  if(needs&&!revision)return
  if(edit(d=>{
   const k=active?.id||id(),time=now()
   const row=d.personal.applications[k]={
    id:k,jobId,stage,history:[...active?.history||[],{id:id(),from:active?.stage,to:stage,at:time,memo}],
    nextAction:next,submittedRevisionId:active?.submittedRevisionId||(needs?revision:undefined),submittedAt:active?.submittedAt||(needs?time:undefined)}
   if(stage!=='archived'&&title.trim()&&when){
    const key=id()
    d.personal.agenda[key]={id:key,jobId,applicationId:k,title,startAt:new Date(when).toISOString(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,status:'open',kind:stage==='written'?'test':['first','second','final'].includes(stage)?'interview':'follow-up',location}
   }
   if(notes.trim()||questions.trim()){
    const key=id()
    d.personal.interviewNotes[key]={id:key,applicationId:k,revisionId:row.submittedRevisionId,stage,happenedAt:time,questions:questions.split('\n').filter(Boolean),notes}
   }
   if(stage==='archived')for(const item of Object.values(d.personal.agenda))if(item.applicationId===k&&item.status==='open')item.status='cancelled'
  },'已保存进度'))close()
 }
 const v=w.revisions[revision]
 return <Sheet title="投递进度" close={close}><div className="stack">
 <div className="sample"><b>{j.title}</b><small>{j.company} · {all.length} 次记录</small></div>
 <Choice name="当前进度" value={stages[stage]} on={s=>set(order.find(k=>stages[k]===s)!)} options={order.map(k=>stages[k])}/>
 {!active?.submittedRevisionId&&needs&&<label>投递使用的简历修订<select value={revision} onChange={e=>pick(e.target.value)}>
 <option value="">请选择具体版本</option>
 {Object.values(w.revisions).reverse().map(r=><option key={r.id} value={r.id}>{w.resumes[r.resumeId].label} · {localDate(r.createdAt)} · {r.id.slice(0,5)}</option>)}</select></label>}
 {needs&&!Object.keys(w.revisions).length&&<button className="soft" onClick={()=>go('resumes')}>先建立简历</button>}
 {v&&<details><summary>{active?.submittedAt?'已锁定投递版':'核对版本'} · {localDate(v.createdAt)} · {v.id.slice(0,5)}</summary><p className="pre">{Object.values(v.body).filter(Boolean).join('\n')}</p></details>}
 <Field name="阶段备注" value={memo} on={write}/><Field name="下一步" value={next} on={plan}/>
 {stage!=='archived'&&<details><summary>新增日程</summary><div className="stack">
 <Field name="日程名称" value={title} on={task}/><Field name="当地时间" type="datetime-local" value={when} on={date}/><Field name="地点或会议说明" value={location} on={place}/>
 <small>仅应用内提醒，不会发送系统通知。</small></div></details>}
 <details><summary>面试笔记</summary><Field name="面试问题（每行一题）" value={questions} on={ask} textarea/><Field name="回顾与跟进" value={notes} on={note} textarea/></details>
 <button className="primary" disabled={needs&&!revision||stage!=='archived'&&!!title.trim()!==!!when} onClick={save}>{stage==='archived'?'归档并取消待办':'保存进度'}</button>
 {all.map((a,i)=><details key={a.id}><summary>第 {all.length-i} 次 · {stages[a.stage]} · 历史记录</summary>
 {a.submittedRevisionId&&<details><summary>查看投递版 · {a.submittedRevisionId.slice(0,5)}</summary><p className="pre">{Object.values(w.revisions[a.submittedRevisionId].body).filter(Boolean).join('\n')}</p></details>}
 {a.history.map(h=><p key={h.id}>{localDate(h.at)} · {stages[h.to]} {h.memo}</p>)}
 {Object.values(w.interviewNotes).filter(n=>n.applicationId===a.id).map(n=><p className="pre" key={n.id}>{stages[n.stage]} · {localDate(n.happenedAt)}<br/>{[...n.questions,n.notes].join('\n')}</p>)}</details>)}
 </div></Sheet>
}
export function Upcoming(){
 const {data,edit}=useApp(),w=data.personal
 const agenda=Object.values(w.agenda).filter(a=>a.status==='open').sort((a,b)=>a.startAt.localeCompare(b.startAt))
 return agenda.length?<section className="card slim"><h2><CalendarDays/>待办日程</h2>{agenda.map(a=><div className="row" key={a.id}><div className="grow"><b>{a.title}</b><small className={Date.parse(a.startAt)<Date.now()?'risk':''}>{Date.parse(a.startAt)<Date.now()?'已逾期 · ':''}{localDate(a.startAt)} · {w.jobs[a.jobId].company} {a.location}</small></div><button className="soft" onClick={()=>edit(d=>{d.personal.agenda[a.id].status='done'})}>完成</button></div>)}</section>:null
}
const fields=[
 ['monthlySalaryMinor','税前月薪',100],['guaranteedMonths','保证发放月数',1],['extraAnnualBonusMinor','额外年终奖',100],['annualSubsidyMinor','年度现金补贴',100],
 ['fundBaseMinor','月缴存基数',100],['employerFundRate','单位比例（%）',0.01],['fundMonths','年缴存月数',1],['daysPerYear','年工作天数',1],['workHoursPerDay','日实际工时',1],['roundTripMinutes','往返通勤分钟',1]
] as const
function EditOffer({row,close}:{row:Offer;close:()=>void}){
 const {edit}=useApp()
 const [v,set]=useState<Offer>(row),[error,show]=useState('')
 function save(){
  const result=offerSchema.safeParse(v)
  if(!result.success||[v.daysPerYear,v.workHoursPerDay,v.guaranteedMonths].includes(0))return show('请填写名称并检查范围。比例为 0–100，工时、保证月数和工作天数须为正数。')
  if(edit(d=>{d.personal.offers[row.id]=result.data},'已保存 Offer'))close()
 }
 return <Sheet title="Offer 参数" close={close}><div className="stack">
 <Field name="方案名称" value={v.label} on={label=>set({...v,label})}/>
 <div className="two"><Choice name="币种" options={['CNY','USD','HKD','EUR']} value={v.currency} on={currency=>set({...v,currency:currency as Offer['currency']})}/>
 <Choice name="状态" options={['预估','已确认']} value={v.kind==='estimate'?'预估':'已确认'} on={s=>set({...v,kind:s==='预估'?'estimate':'confirmed'})}/></div>
 <small>按税前金额填写。未知留空，确定没有填 0。保证月数已含的奖金请勿重复计算。</small>
 <div className="two">{fields.map(([k,label,scale])=><Field key={k} name={label} type="number" value={v[k]==null?'':String(+(v[k]!/scale).toFixed(4))} on={s=>set({...v,[k]:s===''?undefined:scale===100?Math.round(+s*100):+s*scale})}/>)}</div>
 <Field type="date" name="截止日期" value={v.expiresOn||''} on={s=>set({...v,expiresOn:s||undefined})}/>
 <Field name="补充说明" value={v.notes} on={notes=>set({...v,notes})} textarea/>
 {error&&<small className="risk">{error}</small>}
 <button className="primary" onClick={save}>保存 Offer</button>
 </div></Sheet>
}
const colors=['#41887e','#ce8138','#8077c0','#cf6675','#3479b3']
function Radar({rows}:{rows:Offer[]}){
 const values=compare(rows)
 function xy(i:number,n:number){const angle=i*Math.PI*2/5;return [160+Math.sin(angle)*n,140-Math.cos(angle)*n]}
 return <section className="card"><h2>同币种相对表现</h2><svg viewBox="0 0 320 264" width="100%" style={{maxWidth:430,margin:'auto'}} role="img" aria-label="五轴相对表现，下方列出每项原值">
 {[25,50,75,100].map(r=><polygon key={r} stroke="var(--hair)" fill="none" points={axisNames.map((_,i)=>xy(i,r).join(',')).join(' ')}/>)}
 {['现金年包','公积金','时薪','短工时','短通勤'].map((name,i)=>{const [x,y]=xy(i,127);return <text key={name} x={x} y={y+5} textAnchor="middle" fill="currentColor" fontSize="13">{name}</text>})}
 {values.map((v,i)=><g key={i} fill={colors[i]} stroke={colors[i]}>{v.every(x=>x!=null)&&<polygon points={v.map((n,k)=>xy(k,n!).join(',')).join(' ')} fillOpacity=".12"/>}
 {v.map((n,k)=>{const [x,y]=xy(k,n??0);return n!=null&&<circle key={k} cx={x} cy={y} r="3"/>})}</g>)}</svg>
 {rows.map((o,i)=><small key={o.id}><span style={{color:colors[i]}}>● </span>{o.label} · {values[i].map(n=>n??'—').join(' / ')}</small>)}
 <small>从顶端顺时针，组内 0–100。相等计 50，少于两个有效值留空。工时及通勤越短越好。</small></section>
}
export default function Pipeline({clip}:{clip:()=>void}){
 const {data,edit}=useApp(),w=data.personal
 const [job,track]=useState(''),[offer,open]=useState<Offer|null>(null),[picked,pick]=useState<string[]>([])
 const saved=Object.values(w.jobs).reverse(),offers=Object.values(w.offers).reverse()
 const selected=offers.filter(o=>picked.includes(o.id))
 return <><Upcoming/><h2>收藏与投递 · {saved.length}</h2>
 {!saved.length&&<Blank icon={<Bookmark/>} title="还没有收藏" desc="从检索结果添加，或把岗位描述粘贴到剪藏箱。"><button className="soft" onClick={clip}>添加剪藏</button></Blank>}
 {saved.map(j=>{
 const a=Object.values(w.applications).find(a=>a.jobId===j.id&&a.stage!=='archived')
 const past=Object.values(w.applications).some(a=>a.jobId===j.id)
 return <section className="card" key={j.id}><header><small>{j.company}</small><span className="badge">{a?stages[a.stage]:past?'已归档':'已收藏'}</span></header>
 <button className="listing row" onClick={()=>go('jobs/detail/'+encodeURIComponent(j.id))}><span className="grow"><b>{j.title}</b><small>{a?.nextAction||j.city||'城市待核实'} · {j.verified?'已核验':'线索'}</small></span></button>
 <div className="actions"><button className="soft" onClick={()=>track(j.id)}>投递进度</button><button className="primary" onClick={()=>open({id:id(),jobId:j.id,applicationId:a?.id,label:j.company+' · '+j.title,currency:'CNY',kind:'estimate',notes:''})}><Plus size={16}/>Offer</button></div></section>})}
 {!!offers.length&&<><h2><ChartNoAxesCombined/>Offer 对比</h2><small>勾选同币种方案，最多 5 份。未披露项不计为零。</small></>}
 {selected.length>1&&<Radar rows={selected}/>}
 {offers.map(o=>{
 const calc=calculate(o),money=(n:number|null)=>n===null?'未披露':(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2})+' '+o.currency
 const on=picked.includes(o.id)
 return <section className="card" key={o.id}><label className="tick"><input type="checkbox" checked={on} disabled={!on&&(picked.length>=5||!!selected.length&&selected[0].currency!==o.currency)} onChange={()=>pick(on?picked.filter(k=>k!==o.id):[...picked,o.id])}/><b>{o.label}</b></label>
 <small>{o.kind==='confirmed'?'已确认':'预估'} · 年化总包 {o.expiresOn&&' · 截止 '+o.expiresOn}</small><h2>{money(calc.total)}</h2>
 {calc.axes.map((n,i)=><header key={i}><small>{axisNames[i]}</small><b>{i<3?money(n):n==null?'未披露':n+(i===3?' 小时':' 分钟')}</b></header>)}
 <details><summary>计算方法与缺失项</summary><p>现金年包 = 月薪 × 保证月数 + 额外年终奖 + 年补贴。总包另加单位公积金（基数 × 比例 × 月数）。时薪按现金除以全年工作和通勤小时数。</p><small>待补充　{fields.filter(([k])=>o[k]==null).map(f=>f[1]).join('、')||'无'}</small></details>
 <header><button className="text" onClick={()=>open(o)}>编辑参数</button><button className="text risk" onClick={()=>{if(confirm('确认删除这份 Offer？')&&edit(d=>{delete d.personal.offers[o.id]}))pick(picked.filter(k=>k!==o.id))}}>删除</button></header></section>})}
 {job&&<Track jobId={job} close={()=>track('')}/>}
 {offer&&<EditOffer row={offer} close={()=>open(null)}/>}</>
}
