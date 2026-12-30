import {useEffect,useRef,useState} from 'react'
import {Search,SlidersHorizontal,Plus,Link2,ArrowUpRight,Bookmark,BookOpen,ChevronLeft,Copy,Check,BriefcaseBusiness,Globe2,Square,Building2,ArrowRight} from 'lucide-react'
import {useApp,go,Field,Choice,Row,Blank,localDate,Sheet} from './ui'
import {readCache,writeCache,id,now,localCompanies,type Run} from './storage'
import {Monitor} from './Monitor'
import {pool} from '../shared/pool'
import {loadSource} from './network'
import {companies} from '../shared/directory'
import {BatteryCharging} from 'lucide-react'
import Pipeline from './Pipeline'
import {Battery,WordBank,WebPreview} from './Discover'
import {searchSecret} from './network'
import {discover,fresh,reconcile} from '../shared/discovery'
import type {Expression} from '../shared/tavily'
import industries from '../data/industries.json'
import synonyms from '../data/role_synonyms.yaml?raw'
import routes from '../data/deeplinks.yaml?raw'
import codes from '../data/city_codes.yaml?raw'
import {defaults,select,filterJobs,expand,scan,ranking,endpoint,type Query,type Posting,type Progress} from '../shared/search'

const builtIn:string[][]=JSON.parse(synonyms)
const links:{name:string;desktop:string;mobile:string}[]=JSON.parse(routes)
const cityCodes:Record<string,Record<string,string>>=JSON.parse(codes)
const failure=(s:string)=>!['完整','部分','线索'].includes(s)
const dimensions=['相关性','新鲜度','可信度','完整度']
function Directory({choose}:{choose:(id:string)=>void}){
 const {data,edit}=useApp()
 const [lookup,query]=useState(''),[text,write]=useState(''),[status,show]=useState('')
 const list=select(companies,{...defaults,company:lookup})
 const local=Object.values(data.personal.companies).filter(c=>c.name.toLowerCase().includes(lookup.toLowerCase()))
 function add(){
  try{
   const rows=localCompanies(text)
   let n=0
   if(edit(d=>{
    const all=d.personal.companies
    for(const row of rows){
     if(Object.values(all).some(c=>c.name===row.name))continue
     const key=id()
     all[key]={...row,id:key,notes:''};n++
    }
   },'')){write('');show('已添加 '+n+' 家，跳过同名 '+(rows.length-n)+' 家')}
  }catch{show('请检查 JSON、企业名称和 HTTPS 地址。每次最多 500 家。')}
 }
 return <><Field name="查找企业" value={lookup} on={query} placeholder="公司名称或标识"/>
 <p>公开名录按全球招聘入口收录，未核实企业性质。点击公司核对检索范围。</p>
 <details><summary>本机档案 · {local.length} 家及名录导入</summary>
 <p>粘贴 JSON 数组，仅保存在本机，不加入联网检索。</p>
 <Field name="企业 JSON" value={text} on={write} textarea placeholder={'[{"name":"示例公司","official":"https://example.invalid/"}]'}/>
 <button className="soft" onClick={add}>导入本机档案</button><small role="status">{status}</small>
 {local.map(c=><details key={c.id}><summary>{c.name}</summary><p>{c.notes||c.industry||'暂无笔记'}</p>{c.official&&<a href={c.official} target="_blank" rel="noreferrer">{c.official} ↗</a>}</details>)}
 </details>
 {list.slice(0,40).map(c=><Row key={c.id} title={c.name} sub={c.industry+' · '+c.ats} action={()=>choose(c.id)}/>)}
 <small>{list.length?'最多展示前 40 家，请输入名称筛选。':'没有匹配的公开企业'}</small></>
}
function Platforms({q}:{q:Query}){
 const [mobile,device]=useState(matchMedia('(max-width:959px)').matches),[status,set]=useState('')
 const words=[q.company,q.role,q.city].filter(Boolean).join(' ')||'招聘'
 return <><p>点按后才会前往外站。平台将收到检索词，若只到首页，可复制后手动搜索。</p>
 <div className="sample">{words}</div>
 <button className="text" onClick={()=>device(!mobile)}>使用{mobile?'手机':'桌面'}模板 · 切换</button>
 <small aria-live="polite">{status}</small>
 {links.map(l=>{
 let u=mobile?l.mobile:l.desktop
 const code=cityCodes[q.city.replace(/市$/,'')]?.[l.name]
 u=u.replace('{q}',encodeURIComponent(words))
 if(u.includes('{city}'))u=code?u.replace('{city}',code):u.replace('city={city}&','')
 return <div className="row" key={l.name}><a className="grow" href={u} target="_blank" rel="noopener noreferrer">{l.name} <ArrowUpRight size={15}/><small>{u.includes(encodeURIComponent(words))?'候选查询 · 以原站为准':'打开入口后粘贴'}</small></a>
 <button className="soft" onClick={async()=>{try{await navigator.clipboard.writeText(words);set('已复制到剪贴板')}catch{prompt('长按复制',words)}}}><Copy size={15}/>复制</button></div>})}</>
}
function Clips({close}:{close:()=>void}){
 const {data,edit}=useApp(),[name,N]=useState(''),[role,T]=useState(''),[url,U]=useState(''),[body,B]=useState(''),[saveJob,J]=useState(true),[error,E]=useState('')
 function submit(){
  if(!name.trim()||!body.trim()||!role.trim()){E('请填写公司、标题和正文');return}
  if(url&&!url.startsWith('https://'))return E('原站链接需使用 https://')
  if(edit(d=>{
   const w=d.personal
   const company=Object.values(w.companies).find(c=>c.name===name)?.id||id()
   w.companies[company]??={name,id:company,official:'',industry:'',notes:''}
   for(const raw of body.split(/\n---+\n/).map(s=>s.trim()).filter(Boolean)){
    const key=id()
    w.sources[key]={id:key,title:role,companyId:company,excerpt:raw,url,capturedAt:now()}
    if(saveJob)w.jobs[key]={id:key,company:name,companyId:company,title:role,city:'',url,source:'剪藏',verified:false,salary:'',education:'',experience:'',captured:now(),date:'',description:raw}
   }
  },'已保存剪藏'))close()
 }
 return <><p>粘贴公开岗位或面经。多条同公司素材可用单独一行 --- 分隔。原文只留本机。</p><div className="stack">
 <Field name="公司" value={name} on={N}/><Field name="岗位或素材标题" value={role} on={T}/>
 <Field name="来源链接（可选）" value={url} on={U}/><Field name="剪藏正文" value={body} on={B} textarea/>
 <label className="tick"><input type="checkbox" checked={saveJob} onChange={e=>J(e.target.checked)}/>同时加入岗位收藏</label>
 {error&&<small className="risk">{error}</small>}
 <button className="primary" onClick={submit}>保存剪藏</button></div>
 <h3>本机素材 · {Object.keys(data.personal.sources).length}</h3>
 {Object.values(data.personal.sources).reverse().map(r=><details key={r.id}><summary>{r.title} · {data.personal.companies[r.companyId]?.name}</summary><p className="pre">{r.excerpt}</p>{r.url&&<a href={r.url} target="_blank" rel="noreferrer">查看来源</a>}</details>)}</>
}
function Card({j,open}:{j:Posting;open:()=>void}){
 const old=j.date&&(Date.now()-Date.parse(j.date)>60*86400000)
 return <button className="card listing" onClick={open}>
 <header><span>{j.company}</span><span className={'badge '+(!j.verified?'warm':'')}>{j.verified?'已核验':'线索'}</span></header>
 <h3>{j.title}</h3><small>{j.city||'城市未披露'} · {j.salary||'薪资未披露'}</small>
 <small>{j.source} · {j.date?j.date.slice(0,10)+' 发布':j.changed?j.changed.slice(0,10)+' 更新':'发布日期未知'}{old||!j.date&&j.changed&&Date.now()-Date.parse(j.changed)>60*86400000?' · 可能已过期':''}</small>
 <small>{localDate(j.captured)} 观察{j.commercial?' · 商业站只读':''}</small>
 {j.source.startsWith('Tavily')&&<small>{j.reason}</small>}</button>
}
function Details({job,close,run}:{job:Posting;close:()=>void;run?:Query}){
 const groups=[...useApp().data.personal.synonyms,...builtIn]
 const score=run&&ranking(job,run,expand(run.role,groups))
 const {data,edit}=useApp(),saved=data.personal.jobs[job.id],co=pool.find(c=>c.id===job.companyId)
 const [note,set]=useState(data.personal.companies[job.companyId]?.notes||'')
 const toggle=()=>{
  if(edit(d=>{
   const p=d.personal
   if(saved){
    if([...Object.values(p.applications),...Object.values(p.offers)].some(a=>a.jobId===job.id))throw Error('已关联投递或 Offer，请保留岗位记录')
    delete p.jobs[job.id];return
   }
   p.companies[job.companyId]??={id:job.companyId,name:job.company,industry:co?.industry||'',official:co?.official||'',notes:''}
   p.jobs[job.id]=job
  },saved?'已取消收藏':'已加入岗位收藏'))close()
 }
 return <Sheet title={job.company} close={close}><h2>{job.title}</h2>
 <p>{[job.city,job.salary,job.education,job.experience].filter(Boolean).join(' · ')||'原站未提供完整条件'}</p>
 <div className="sample"><b>{job.verified?'原站列表已核验':'待核实线索'}</b>
 <small>来源 {job.source} · {job.date?job.date.slice(0,10)+' 发布':'发布日期未知'}</small>
 <small>记录于 {localDate(job.captured)}{job.verified?' · 投递前请复核':' · 无法证明仍在招'}</small></div>
 {score&&<details><summary>排序分 {score.value.toFixed(3)}</summary>{dimensions.map((label,i)=><small key={label}>{label} {score.factors[i]} · 权重 {run?.weights?.[i]??1}</small>)}</details>}
 {job.matchRevisionId&&<p>本机匹配修订 · {job.matchRevisionId.slice(0,5)}，收藏后可在投递时确认或改选。</p>}
 <p className="pre">{job.description||'当前列表不含详细职责，请前往企业原站了解。'}</p>
 {job.reason&&<p>{job.reason}</p>}{job.changed&&<small>原站更新于 {localDate(job.changed)} · 非发布日期</small>}
 <div className="actions">{!job.commercial&&<button className="soft" onClick={toggle}><Bookmark size={16}/>{saved?'取消收藏':'收藏岗位'}</button>}
 {job.url&&<a className="primary" target="_blank" rel="noopener noreferrer" href={job.url}>查看原站<ArrowUpRight size={17}/></a>}</div>
 {saved&&<><Field name="公司笔记 · 仅本机" value={note} on={set} textarea/><button className="primary" onClick={()=>{if(edit(d=>{d.personal.companies[job.companyId].notes=note}))close()}}>保存笔记</button></>}
 </Sheet>
}
const segments=[['jobs','实时检索'],['jobs/monitor','监测看板'],['jobs/pipeline','投递与 Offer']]
export default function Jobs(){
 const {data,edit,toast,path}=useApp(),w=data.personal
 const groups=[...w.synonyms,...builtIn]
 const [mode,modeSet]=useState(searchSecret()?'快速搜':'企业直招')
 const [web,feed]=useState<Posting[]>([]),[stats,report]=useState(fresh()),[planned,plan]=useState(0)
 const [q,set]=useState<Query>({...defaults,city:w.preferences.cities,role:w.preferences.roles,limit:w.searchSettings.limit})
 const [panel,pop]=useState(''),[active,view]=useState<Posting|null>(null)
 const [results,put]=useState<Posting[]>([]),[log,record]=useState<Progress[]>([]),[run,setRun]=useState<Query|null>(null)
 const [loading,busy]=useState(false),[cancelled,cancel]=useState(false),[limit,more]=useState(14)
 const [cache,remember]=useState<Run|null>(null),[showOld,old]=useState(false)
 const ctrl=useRef<AbortController|null>(null)
 useEffect(()=>{readCache().then(remember).catch(()=>toast('检索缓存不可用，仍可在线检索'));return ()=>ctrl.current?.abort()},[])
 const picked=select(companies,q),tab=path[1]==='monitor'?1:['pipeline','detail'].includes(path[1])?2:0
 const close=()=>{pop('');if(path[1]==='clips')go('jobs')}
 const stop=()=>{ctrl.current?.abort();busy(false);cancel(true);report(s=>({...s,status:s.status==='检索中'?'已取消，费用待核对':s.status}))}
 const start=async(items:Expression[]=[],deep=true)=>{
  const targets=deep?picked:[],query={...q,pendingCity:true}
  const key=items.length?searchSecret():''
  feed([]);report(fresh());plan(targets.length)
  ctrl.current?.abort()
  close();old(false);put([]);record([]);setRun(query);busy(true);cancel(false);more(14)
  const a=new AbortController();ctrl.current=a
  const hits:Posting[]=[],rows:Progress[]=[]
  try{
   await Promise.all([items.length?discover(items,key,query,groups,targets,a.signal,(info,leads)=>{
    if(ctrl.current===a&&!a.signal.aborted){report(info);feed(leads)}
   }):Promise.resolve(),scan(targets,query,groups,a.signal,(c,s)=>loadSource(c,s,data.settings.services),(p,list)=>{
    if(ctrl.current!==a||a.signal.aborted)return
    rows.push(p);hits.push(...list);record([...rows]);put([...hits])
   })])
   if(!a.signal.aborted&&rows.some(p=>!failure(p.state))){
    const c={at:Date.now(),hits:filterJobs(hits,query,groups).sort((a,b)=>Number(b.verified)-Number(a.verified)).slice(0,1000),count:rows.length,complete:rows.filter(r=>r.state==='完整').length,failed:rows.filter(r=>failure(r.state)).length}
    remember(c);await writeCache(c)
   }
  }catch{toast('缓存写入未完成，可继续查看本次结果')}finally{if(ctrl.current===a)busy(false)}
 }
 const filter=(k:keyof Query,v:string|boolean|number)=>set({...q,[k]:v})
 const combined=reconcile(results,web,run||defaults)
 const visible=showOld&&cache?cache.hits:run?[...filterJobs(combined.records,run,groups),...combined.pending]:[]
 const saved=Object.values(w.jobs).reverse()
 const current=saved.find(j=>encodeURIComponent(j.id)===path[2])
 const matched=log.filter(p=>!failure(p.state)).length
 const chosen=planned
 const unavailable=log.filter(p=>failure(p.state)).flatMap(p=>companies.find(c=>c.id===p.id)??[])
 const clip=path[1]==='clips'||panel==='clips'
 return <><header><h1>招兵买马</h1><button className="soft" onClick={()=>pop('clips')}><Plus size={16}/>情报剪藏箱</button></header>
 <div className="segment">{segments.map(([s,l],i)=><button key={s} className={i===tab?'on':''} onClick={()=>{if(i!==tab&&loading)stop();go(s)}}>{l}</button>)}</div>
 {tab===0&&<>
 <section className="card stack searchbox" aria-busy={loading} data-preserve={!!run||!!showOld||JSON.stringify(q)!==JSON.stringify({...defaults,city:w.preferences.cities,role:w.preferences.roles,limit:w.searchSettings.limit})}>
 <div className="segment searchMode">{['快速搜','深入搜','企业直招'].map(name=><button key={name} className={mode===name?'on':''} disabled={loading} onClick={()=>modeSet(name)}>{name}</button>)}</div>
 <label className="find"><Search size={20}/><input aria-label="岗位关键词" value={q.role} placeholder="岗位关键词，如 嵌入式" onChange={e=>filter('role',e.target.value)}/></label>
 <div className="two"><Field name="城市" placeholder="全国" value={q.city} on={v=>filter('city',v)}/><Choice name="行业" options={['',...industries]} value={q.industry} on={v=>filter('industry',v)}/></div>
 <div className="actions"><button className="soft" onClick={()=>pop('filters')}><SlidersHorizontal size={16}/>筛选</button>
 {loading?<button className="primary" onClick={stop}><Square size={15}/>停止检索</button>:<button disabled={!picked.length&&mode==='企业直招'} className="primary" onClick={()=>pop(mode==='企业直招'?'preview':'web')}>{mode==='企业直招'?'检索 '+picked.length+' 家企业':'核对检索式'}</button>}</div>
 <small>{q.scope?'锂电专题 · ':q.company?'企业 '+q.company+' · ':''}{mode==='企业直招'?'企业直招 · 本机筛选 · 不消耗搜索额度':mode==='快速搜'?'Tavily Basic · 只查公开索引与原站入口':'Tavily + '+picked.length+' 家直招 · 同批核对线索'}</small>
 {mode!=='企业直招'&&!searchSecret()&&<button className="text" onClick={()=>{modeSet('企业直招');pop('preview')}} disabled={!picked.length}>未配置密钥，改查 {picked.length} 家企业</button>}
 {q.scope&&<button className="text" onClick={()=>set({...q,scope:undefined})}>退出专题范围</button>}
 {!picked.length&&<button className="text" onClick={()=>set(defaults)}>没有匹配企业，清除条件</button>}</section>
 <button className="battery" onClick={()=>pop('battery')}><BatteryCharging size={30}/><span className="grow"><b>锂电与固态电池</b><small>20 家企业 · 电芯工艺、材料与设备</small></span><ArrowUpRight size={20}/></button>
 <section className="card slim"><Row icon={<Globe2/>} title="去招聘平台搜索" sub="24 个原站入口与检索词复制" action={()=>pop('links')}/>
 <Row icon={<BookOpen/>} title="岗位同义词" sub="维护自己的中文词组与英文缩写" action={()=>pop('words')}/>
 <Row icon={<Building2/>} title="企业名录" sub={companies.length+' 家公开来源 · 查找公司与原站'} action={()=>pop('directory')}/></section>
 {cache&&!loading&&<button className="text" onClick={()=>old(!showOld)}>{showOld?'返回当前检索':'查看上次缓存 · '+localDate(cache.at)}</button>}
 {run&&!showOld&&<section className="card"><header><h2>{cancelled?'已中止':loading?'检索中':'本次检索'}</h2><b>{chosen?log.length+' / '+chosen:'公开索引'}</b></header>
 {stats.sent>0&&<div className="sample"><b>Tavily · {stats.status}</b><small>已发 {stats.sent} 次 · 自报 {stats.credits} 点 {stats.unknown?' · 部分计费未知':''}</small>
 <small>{stats.received} 条返回 · 排除 {stats.ignored} · 重复 {stats.repeats+combined.duplicates} · 已升级 {combined.upgrades}</small></div>}
 {chosen>0&&<><progress max={chosen} value={log.length}/><small>{[run.role,run.city,run.industry].filter(Boolean).join(' · ')||'全部条件'} · 完整 {log.filter(p=>p.state==='完整').length} 家 · 部分或线索 {log.filter(p=>p.state==='部分'||p.state==='线索').length} 家 · 未覆盖 {chosen-matched} 家</small>
 <small>企业直招 {log.filter(p=>p.state!=='停路').length} 家已返回状态 · 原站跳转可用 · 口碑与 AI 未启用</small>
 <details><summary>查看来源与失败原因</summary>{log.map(p=><small key={p.id}>{p.name} · {p.state} · {p.count} 条 · {p.ms} ms</small>)}</details>
 {!loading&&unavailable.length>0&&<details open={matched===0}><summary>未覆盖 {unavailable.length} 家，可手动前往原站</summary>
 <small>浏览器可能限制跨域。点按企业名称后才会打开网站。</small>
 {unavailable.map(c=><a className="row" key={c.id} href={c.official} target="_blank" rel="noreferrer"><span className="grow">{c.name}<small>{new URL(c.official).hostname}</small></span><ArrowUpRight size={18}/></a>)}</details>}</>}</section>}
 {showOld&&cache&&<p>历史缓存 · {localDate(cache.at)}，不代表当前在招</p>}
 {(run||showOld)&&!visible.length&&!loading&&<Blank icon={<Search/>} title={matched===0&&!showOld?'暂无可用来源':'没有符合条件的岗位'} desc={matched===0&&!showOld?'查看来源状态，或前往招聘平台继续查找。':'部分公开列表缺少城市或薪资，可放宽条件后再查。'}><button className="soft" onClick={()=>{set({...defaults});old(false);setRun(null)}}>清除条件</button></Blank>}
 {['已核验','企业线索','地点待核实','搜索线索'].map(label=>{const list=visible.filter(j=>(j.verified?'已核验':j.source.startsWith('Tavily')?'搜索线索':!j.city?'地点待核实':'企业线索')===label)
 return list.length?<div key={label}><h2>{label} · {list.length}</h2>{list.slice(0,limit).map(j=><Card j={j} key={j.id} open={()=>view(j)}/>)}{list.length>limit&&<button className="soft" onClick={()=>more(limit+20)}>再看 20 条</button>}</div>:null})}
 </>}
 {tab===1&&<Monitor view={view} searching={loading}/>}
 {tab===2&&<Pipeline clip={()=>pop('clips')}/>}
 {panel==='words'&&<WordBank close={close}/>}
 {panel==='web'&&<WebPreview q={q} groups={groups} count={picked.length} deep={mode==='深入搜'} start={start} close={close}/>}
 {panel==='battery'&&<Battery close={close} choose={next=>{set(next);modeSet(searchSecret()?'深入搜':'企业直招');close();document.querySelector('main')?.scrollTo(0,0);window.scrollTo(0,0)}}/>}
 {(active||current)&&<Details job={(active||current)!} run={tab===0&&active&&!showOld&&run?run:undefined} close={()=>{view(null);if(current)go('jobs/pipeline')}}/>}
 {clip&&<Sheet title="情报剪藏箱" close={close}><Clips close={close}/></Sheet>}
 {panel==='links'&&<Sheet title="去原站继续找" close={close}><Platforms q={q}/></Sheet>}
 {panel==='directory'&&<Sheet title="企业名录" close={close}><Directory choose={company=>{set({...defaults,company});pop('preview')}}/></Sheet>}
 {panel==='filters'&&<Sheet title="更多条件" close={close}><div className="stack">
 <Field name="公司名或标识" value={q.company} on={v=>filter('company',v)}/>
 <div className="two"><Field name="最低月薪（元）" type="number" value={String(q.salary||'')} on={v=>filter('salary',Math.max(0,+v))}/><Field name="检索企业上限（1–200）" type="number" value={String(q.limit||'')} on={v=>filter('limit',Math.min(200,Math.floor(+v)))}/></div>
 <label className="tick"><input type="checkbox" checked={q.unknown} onChange={e=>filter('unknown',e.target.checked)}/>包含面议或未披露</label>
 <Choice name="学历" value={q.education} options={['','大专','本科','硕士','博士']} on={v=>filter('education',v)}/>
 <Field name="经验要求" value={q.experience} on={v=>filter('experience',v)} placeholder="如 3 年"/>
 <Choice name="企业性质" value={q.kind} options={['','国企','民营','外企','未核实']} on={v=>filter('kind',v)}/>
 <small>未核实的性质、学历和经验不会自动推断，指定后可能无结果。</small>
 <details><summary>调整排序权重</summary><div className="two">{dimensions.map((label,i)=><Choice key={label} name={label} value={String(q.weights?.[i]??1)} options={['0','0.5','1','1.5','2']} on={v=>{const weights=[...(q.weights||[1,1,1,1])];weights[i]=+v;set({...q,weights})}}/>)}</div></details>
 <div className="actions"><button className="soft" onClick={()=>set(defaults)}>重置</button><button className="primary" disabled={q.limit<1} onClick={()=>{edit(d=>{d.personal.searchSettings.limit=q.limit},'');close()}}>完成 · {picked.length} 家</button></div>
 </div></Sheet>}
 {panel==='preview'&&<Sheet title="确认公开检索" close={close}><div className="stack">
 <div className="sample"><b>{picked.length} 家 · {Math.ceil(picked.length/10)} 批 · 0 点 API 额度</b><p>{[q.city,q.industry,q.company].filter(Boolean).join(' · ')||'不限行业和城市'}</p><small>本机关键词　{expand(q.role,groups).join(' / ')||'不限'}</small></div>
 <p>每家仅请求一次公开列表，最多两批并行，可中途停止。暂无可靠耗时估计。查询会向来源暴露所选企业与网络地址，简历和筛选词留在本机。</p>
 <small>Greenhouse 直接访问。北森{data.settings.services.proxy?'经 '+data.settings.services.proxy+' 转发':'未配置 Worker，浏览器可能受跨域限制'}。</small>
 {!data.settings.services.proxy&&picked.length>0&&picked.every(c=>c.ats==='beisen')&&<div className="sample"><b>当前选择均为北森来源</b><p>若直连失败，请点按下方原站查看职位，或切换快速搜。</p>
 <details><summary>查看 {picked.length} 个官方入口</summary>{picked.map(c=><a key={c.id} className="text" target="_blank" href={c.official} rel="noreferrer">{c.name} · 打开官网</a>)}</details></div>}
 <details><summary>查看本次接收方</summary>{picked.map(c=><small key={c.id}>{c.name} · {new URL(endpoint(c)[0]).hostname}</small>)}</details>
 <button className="primary" onClick={()=>start()}>确认并开始</button>
 </div></Sheet>}</>
}
