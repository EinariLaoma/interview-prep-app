import {useState,useEffect,useRef,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {House,BriefcaseBusiness,FileText,Mic,UserRound,ShieldCheck,ChevronRight,Bookmark,CalendarDays,PenLine,Plus,ArrowUpRight,LockKeyhole,Check,Clock3,LibraryBig,Target} from 'lucide-react'
import {AppContext,useApp,go,Sheet,Row,Field,Choice,localDate,Blank} from './ui'
import {blank,readData,save,P,id,now,emptyBody,type Data,type Body} from './storage'
import {useUpdate} from './pwa/update'
import Jobs from './Jobs'
import {Upcoming} from './Pipeline'
import Settings from './Settings'
import './design.css'
import {ResumeImport} from './ResumeImport'

const tabs=[
 ['today','今日','今日看板',House],['jobs','岗位','招兵买马',BriefcaseBusiness],
 ['resumes','简历','个人简历',FileText],['practice','练习','面试练习',Mic],['settings','我的','我的与设置',UserRound]
] as const
function Ring({n}:{n:number}){
 return <svg viewBox="0 0 72 72" width="74" className="ring"><circle r="30" cx="36" cy="36" stroke="var(--soft)" strokeWidth="5" fill="none"/><circle cx="36" cy="36" r="30" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" strokeDasharray={n*1.885+' 190'} transform="rotate(-90 36 36)"/><text fill="currentColor" x="36" y="42" textAnchor="middle" fontSize="17" fontWeight="600">{n}%</text></svg>
}
function Today(){
 const {data,edit}=useApp(),p=data.personal,pref=p.preferences
 const [goal,setGoal]=useState(false),[g,set]=useState(pref)
 const r=p.resumes[pref.activeResumeId],v=r&&p.revisions[r.headRevisionId]
 const hour=new Date().getHours()
 const jobs=Object.values(p.jobs).reverse(),clips=Object.values(p.sources).reverse()
 const progress=v?Math.round([v.body.name,v.body.role,v.body.education,v.body.work,v.body.projects,v.body.skills,v.body.awards].filter(s=>s.trim()).length/7*100):0
 const date=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
 const exported=localStorage.getItem(P+'lastExport'),days=exported?Math.floor((Date.now()-Number(exported))/86400000):null
 return <>
 <div className="hero"><div className="sun"/><div className="hills"/><div className="heroText">
 <span className="date">{date}</span><h1>{hour<6?'夜深了':hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好'}</h1>
 <button className="editGoal" onClick={()=>setGoal(true)}>{pref.roles||pref.cities?[pref.roles,pref.cities,pref.phase].filter(Boolean).join('  ·  '):'编辑求职目标'}<PenLine size={14}/></button>
 </div></div>
 <div className="dash">
 <div className="todayAgenda"><Upcoming/></div>
 <section className="card first">
 <header><h2><CalendarDays/>今日安排</h2><span className="badge warm">{pref.roles?'进行中':'从这里开始'}</span></header>
 <h3>{!pref.roles?'想找一份怎样的工作？':!r?'写下第一段经历':!jobs.length?'看看今天的直招机会':'回顾你收藏的岗位'}</h3>
 <p>{!pref.roles?'选好岗位和城市，下一次检索就从这里出发。':!r?'建立一份本机简历，慢慢补全你的故事。':'原站信息随时变化，投递前记得核对。'}</p>
 <button className="primary" onClick={()=>!pref.roles?setGoal(true):go(!r?'resumes':jobs.length?'jobs/pipeline':'jobs')}>{!pref.roles?'设置求职目标':!r?'建立简历':jobs.length?'查看收藏':'检索岗位'}<ArrowUpRight size={17}/></button>
 </section>
 <section className="card saved"><header><h2><Bookmark/>关注的岗位</h2><button className="text" onClick={()=>go('jobs/pipeline')}>{jobs.length} 个<ChevronRight size={16}/></button></header>
 {jobs.slice(0,3).map(j=><Row key={j.id} title={j.title} sub={j.company+' · '+(j.city||'城市未披露')} action={()=>go('jobs/detail/'+encodeURIComponent(j.id))}/> )}
 {!jobs.length&&<Row title="从企业官网找岗位" sub="查看公开直招与平台入口" action={()=>go('jobs')} icon={<span className="tile"><BriefcaseBusiness/></span>}/>}
 <Row title="情报剪藏箱" sub={clips.length?'已保存 '+clips.length+' 条素材':'保存岗位描述或面经'} action={()=>go('jobs/clips')} icon={<span className="tile apricot"><LibraryBig/></span>}/>
 </section>
 <button className="card stat" onClick={()=>go('resumes')}><h2><FileText/>简历进度</h2><Ring n={progress}/><small>{v?localDate(v.createdAt)+' 更新':'还没有主简历'}</small></button>
 <button className="card stat" onClick={()=>go('settings')}><h2><ShieldCheck/>本地备份</h2><strong>{days===null?'未导出':days===0?'今天':days+' 天前'}</strong><small>{days===null||days>7?'建议导出一份备份':'已发起导出，请核对文件'}</small></button></div>
 {goal&&<Sheet title="我的求职目标" close={()=>setGoal(false)}><div className="stack">
 <Field name="目标岗位" value={g.roles} on={roles=>set({...g,roles})} placeholder="例如 嵌入式工程师"/>
 <Field name="意向城市" value={g.cities} on={cities=>set({...g,cities})} placeholder="例如 深圳"/>
 <Choice name="当前阶段" value={g.phase} on={phase=>set({...g,phase})} options={['准备中','找机会','投递中','面试中','选择 Offer','暂停']}/>
 <button className="primary" onClick={()=>{if(edit(d=>{d.personal.preferences={...g,activeResumeId:pref.activeResumeId}}))setGoal(false)}}>保存到本机</button></div></Sheet>}
 </>
}
const labels:Record<keyof Body,string>={name:'姓名',phone:'电话',email:'邮箱',city:'城市',role:'求职意向',school:'毕业院校',education:'教育背景',company:'曾就职公司',work:'工作经历',projects:'项目经历',skills:'专业技能',awards:'证书与成果'}
function Resumes(){
 const {data,edit,toast}=useApp(),w=data.personal
 const active=w.preferences.activeResumeId
 const [draft,set]=useState<{key:string;label:string;body:Body}|null>(null)
 const [history,hist]=useState('')
 function open(key='',rev=''){
  const r=w.resumes[key],v=w.revisions[rev||r?.headRevisionId]
  set({key,label:r?.label||(!active?'主简历':'新简历'),body:v?.body||emptyBody()})
 }
 function submit(){
  if(!draft)return
  if(!draft.label.trim()||!Object.values(draft.body).some(s=>s.trim()))return toast('请填写简历名称和至少一项资料')
  const k=draft.key||id(),v=id()
  if(edit(d=>{
   const p=d.personal
   p.revisions[v]={id:v,resumeId:k,createdAt:now(),body:draft.body}
   p.resumes[k]={id:k,label:draft.label,headRevisionId:v}
   if(!p.preferences.activeResumeId)p.preferences.activeResumeId=k
  },'已保存新修订'))set(null)
 }
 return <><header><h1>个人简历</h1><button className="circle" aria-label="添加简历" onClick={()=>open()}><Plus/></button></header>
 <p className="caption"><LockKeyhole/>仅存在当前浏览器，支持多份简历与历史修订。</p>
 {!active&&<Blank title="建立你的第一份简历" desc="先记录最拿手的一段经历，联系方式可以稍后填写。" icon={<FileText/>}><button className="primary" onClick={()=>open()}>新建简历</button></Blank>}
 {Object.values(w.resumes).map(r=>{const v=w.revisions[r.headRevisionId]
 return <section className="card" key={r.id}><header><h2>{r.label}</h2>{active===r.id?<span className="badge">主简历</span>:<button className="text" onClick={()=>edit(d=>{d.personal.preferences.activeResumeId=r.id})}>设为主简历</button>}</header>
 <p>{[v.body.name,v.body.role,v.body.city].filter(Boolean).join(' · ')||'意向待完善'}</p>
 {(['education','work','projects','skills','awards'] as const).map(k=>v.body[k]&&<div key={k}><b>{labels[k]}</b><p className="pre">{v.body[k]}</p></div>)}
 <div className="actions"><button className="soft" onClick={()=>hist(r.id)}><Clock3 size={17}/>历史修订</button><button className="primary" onClick={()=>open(r.id)}>编辑简历</button></div></section>})}
 {history&&<Sheet title="历史修订" close={()=>hist('')}><p>选择版本进行查看或另存修订，旧版会保留。</p>{Object.values(w.revisions).filter(v=>v.resumeId===history).reverse().map((v,i)=><Row key={v.id} title={localDate(v.createdAt)+(i?'':' · 当前')} sub={v.body.role||v.body.name} action={()=>{hist('');open(history,v.id)}}/>)}</Sheet>}
 {draft&&<Sheet title={draft.key?'编辑简历':'新建简历'} close={()=>set(null)}><div className="stack">
 <Field name="简历名称" value={draft.label} on={label=>set({...draft,label})}/>
 <ResumeImport apply={body=>set({...draft,body})}/>
 {(Object.keys(labels) as (keyof Body)[]).map(k=><Field key={k} name={labels[k]} value={draft.body[k]} on={value=>set({...draft,body:{...draft.body,[k]:value}})} textarea={['education','work','projects','skills','awards'].includes(k)}/>)}
 <button className="primary" onClick={submit}>保存修订</button></div></Sheet>}</>
}
function Practice(){
 const [i,pick]=useState(0)
 const questions=['请用一个具体项目介绍你最擅长解决的问题。','遇到资源不足或需求变化时，你如何取舍？','你怎样验证自己的工作给团队带来了价值？']
 return <><h1>面试练习</h1><Blank title="一分钟自练" icon={<Mic/>} desc={questions[i]}><p>按情境、任务、行动、结果四步口头作答。</p><button className="soft" onClick={()=>pick((i+1)%questions.length)}>换一道题</button></Blank></>
}
function readPath(){return (location.hash.slice(2)||'today').split('/')}
function App(){
 const [error,setError]=useState('')
 const [data,change]=useState(()=>{try{return readData()}catch{return null}})
 const [path,route]=useState(readPath),timer=useRef(0),update=useUpdate()
 const index=Math.max(0,tabs.findIndex(t=>t[0]===path[0]))
 const toast=(s:string)=>{setError(s);clearTimeout(timer.current);timer.current=window.setTimeout(()=>setError(''),3500)}
 useEffect(()=>{
  const move=()=>{route(readPath());document.querySelector('main')?.scrollTo(0,0);window.scrollTo(0,0)}
  const sync=(e:StorageEvent)=>{if(e.key===P+'root')location.reload()}
  window.addEventListener('hashchange',move);window.addEventListener('storage',sync)
  return ()=>{window.removeEventListener('hashchange',move);window.removeEventListener('storage',sync)}
 },[])
 const theme=data?.settings.appearance.theme
 const scale=data?.settings.appearance.fontScale??100
 useEffect(()=>{document.documentElement.style.fontSize=scale+'%'},[scale])
 useEffect(()=>{
 const media=matchMedia('(prefers-color-scheme:dark)')
 const apply=()=>{
  const dark=theme==='dark'||(theme==='system'&&media.matches)
  document.documentElement.dataset.theme=dark?'dark':'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#0f1012':'#f7f6f2')
 }
 apply();media.addEventListener('change',apply);return ()=>media.removeEventListener('change',apply)
 },[theme])
 if(!data)return <main><h1>暂时无法打开本地资料</h1><p>请检查浏览器存储权限和空间。现有记录未覆盖。</p><button className="primary" onClick={()=>location.reload()}>重试</button></main>
 const edit=(fn:(d:Data)=>void,msg='已保存在本机')=>{
  try{const next=structuredClone(data);fn(next);save(next);change(next);if(msg)toast(msg);return true}
  catch(e){const s=e instanceof DOMException?'存储空间不足或被禁用，请先备份。':(e as Error).message.slice(0,130)
  if(document.querySelector('dialog[open]'))alert(s);else toast(s);return false}
 }
 const views:ReactNode[]=[<Today/>,<Jobs/>,<Resumes/>,<Practice/>,<Settings/>]
 return <AppContext.Provider value={{data,edit,toast,update,path}}>
 <div className="statusFill" aria-hidden="true"/>
 <nav aria-label="主导航" style={{'--tab':index} as React.CSSProperties}><div className="brand"><img src="./icon.svg" alt=""/>职途<small>Career Atelier</small></div>
 {tabs.map(([route,short,long,Icon],i)=><a href={'#/'+route} key={route} aria-current={i===index?'page':undefined}><Icon/><span>{short}</span><b>{long}</b></a>)}
 <div className="device"><ShieldCheck/>个人空间<small>资料存储在当前浏览器</small></div></nav>
 <main className={index===0?'home':''}>{views[index]}</main>
 {error&&<div role="status" className="toast"><Check size={17}/>{error}</div>}
 {update.remote&&<div className="banner">新版 v{update.remote.version} · {update.remote.buildId.slice(-8)}<button onClick={update.later}>稍后</button><button className="primary" onClick={update.update}>现在更新</button></div>}
 </AppContext.Provider>
}
// 平时由 CSS 贴住视口底边。仅软键盘实际遮挡页面时避让。
const viewport=window.visualViewport
const installed=(navigator as Navigator & {standalone?:boolean}).standalone===true
if(installed)document.documentElement.dataset.iosApp='true'
function fitScreen(){
 if(!viewport)return
 const css=document.documentElement.style
 // iOS 桌面模式的固定布局视口可能比实际可见区域短一个状态栏。
 if(installed){
  css.setProperty('--visible-height',Math.round(viewport.height+viewport.offsetTop)+'px')
  document.documentElement.toggleAttribute('data-full-phone',innerWidth<=480&&innerHeight>=screen.height-1&&innerHeight>=800)
 }
 const keyboard=!!document.activeElement?.matches('input,textarea,select')&&innerHeight-viewport.height>100
 css.setProperty('--keyboard',keyboard?Math.max(0,Math.round(innerHeight-viewport.height-viewport.offsetTop))+'px':'0px')
 css.setProperty('--offset',keyboard?Math.round(viewport.offsetTop)+'px':'0px')
}
window.addEventListener('pageshow',fitScreen)
window.addEventListener('resize',fitScreen)
document.addEventListener('visibilitychange',()=>requestAnimationFrame(fitScreen))
viewport?.addEventListener('resize',fitScreen)
viewport?.addEventListener('scroll',fitScreen)
document.addEventListener('focusin',fitScreen)
document.addEventListener('focusout',()=>requestAnimationFrame(fitScreen))
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false})
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false})
fitScreen()
createRoot(document.getElementById('root')!).render(<App/>)
