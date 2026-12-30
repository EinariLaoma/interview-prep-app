import {useRef,useState} from 'react'
import {ShieldCheck,Database,KeyRound,Sun,Download,RotateCw,Trash2} from 'lucide-react'
import {Row,Sheet,Field,Choice,useApp} from './ui'
import {clearKeys,P,combine,decode,reset,clearAnalysis,type Data} from './storage'
import {getSecret,prepareTest,putSecret,safeBase,searchSecret,setSearchSecret,clearModelKeys} from './network'
import {sanitize} from './privacy'
import {build,built,version} from './pwa/update'
export default function Settings(){
 const {data,edit,toast,update}=useApp(),s=data.settings
 const [panel,open]=useState(''),[privacy,policy]=useState(s.privacy),[service,configure]=useState(s.services)
 const [real,R]=useState(''),[alias,A]=useState(''),[kind,K]=useState('姓名'),[sample,S]=useState('')
 const [token,T]=useState(''),[password,W]=useState(''),[error,E]=useState('')
 const [remember,keep]=useState(false)
 const [incoming,set]=useState<Data|null>(null),[test,preview]=useState<ReturnType<typeof prepareTest>|null>(null)
 const file=useRef<HTMLInputElement>(null)
 const close=()=>{open('');E('');T('');W('');R('');A('');S('');preview(null);set(null)}
 const theme=s.appearance.theme
 const scale=s.appearance.fontScale
 const resize=(fontScale:number)=>edit(d=>{d.settings.appearance.fontScale=fontScale},'')
 const conflicts=incoming?Object.entries(incoming.personal).reduce((n,[k,v])=>{
  if(['preferences','searchSettings','synonyms'].includes(k))return n
  const current=data.personal[k as keyof Data['personal']] as Record<string,unknown>
  return n+Object.entries(v).filter(([id,x])=>Object.hasOwn(current,id)&&JSON.stringify(x)!==JSON.stringify(current[id])).length
 },0):0
 function backup(){
  if(!confirm('备份包含真实个人资料和脱敏原词，请保存在安全位置。密钥与检索缓存不会导出。'))return
  const exportedAt=new Date().toISOString()
  const payload=JSON.stringify({schemaVersion:3,appVersion:version,exportedAt,data})
  if(/(?:sk-|tvly-|AIza)[\w-]{12,}/.test(payload))return toast('业务资料疑似包含密钥，请先移除')
  const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='career-atelier-'+exportedAt.slice(0,10)+'.backup.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
  localStorage.setItem(P+'lastExport',String(Date.now()));toast('已发起下载，请核对文件')
 }
 async function restore(mode:'merge'|'replace'){
  if(!incoming||!confirm(mode==='merge'?'保留现有设置，合并个人记录？':'确认覆盖当前资料？本机密钥和历史缓存将清除。'))return
  try{
   const next=mode==='merge'?combine(data,incoming):structuredClone(incoming)
   if(edit(d=>{delete d.demo;Object.assign(d,next)},'已恢复本机资料')){
    if(mode==='replace'){
     clearKeys();localStorage.removeItem(P+'lastExport')
     localStorage.setItem(P+'pendingProxy',next.settings.services.proxy)
     await clearAnalysis()
    }
    close()
   }
  }catch{E('导入或缓存清理未完成，请检查浏览器存储')}
 }
 function saveService(){
  try{
   if(service.baseUrl||token)safeBase(service.baseUrl)
   if(service.proxy||password)safeBase(service.proxy)
   const k=token||(s.services.baseUrl===service.baseUrl?getSecret(s.services):'')
   const w=password||(s.services.proxy===service.proxy?getSecret(s.services,true):'')
   if(!edit(d=>{d.settings.services=service}))return
   clearModelKeys();putSecret(service,k);putSecret(service,w,true)
   localStorage.removeItem(P+'pendingProxy');close()
  }catch{E('请检查 HTTPS 地址或本机存储空间')}
 }
 const result=(()=>{try{return sanitize(sample,privacy,Object.values(data.personal.revisions).map(r=>r.body))}catch{return null}})()
 return <><h1>我的与设置</h1>
 <section className="card"><h2><Sun/>外观</h2><div className="segment">{(['light','dark','system'] as const).map((t,i)=><button className={theme===t?'on':''} key={t} onClick={()=>edit(d=>{d.settings.appearance.theme=t},'')}>{['浅色','深色','跟随系统'][i]}</button>)}</div>
 <div className="fontControl">
 <header><h3>界面字号</h3><button className="text" onClick={()=>resize(100)} disabled={scale===100}>恢复默认</button></header>
 <div><button className="circle" aria-label="缩小字号" disabled={scale<=85} onClick={()=>resize(Math.max(85,scale-5))}>A−</button>
 <input type="range" aria-label="界面字号" aria-valuetext={scale+'%'} min="85" max="135" step="5" value={scale} onChange={e=>resize(+e.target.value)}/>
 <button className="circle" aria-label="放大字号" disabled={scale>=135} onClick={()=>resize(Math.min(135,scale+5))}>A+</button></div>
 <small>当前 {scale}% · 默认 100%，仅调整文字大小</small>
 </div></section>
 <section className="card slim">
 <Row icon={<ShieldCheck/>} title="隐私脱敏中心" sub="本地词库与发送预览" action={()=>{policy(s.privacy);open('privacy')}}/>
 <Row icon={<KeyRound/>} title="中文岗位搜索" sub={'Tavily Basic · '+(searchSecret()?'已设置':'添加自己的密钥')} action={()=>{keep(false);open('search')}}/>
 <Row icon={<KeyRound/>} title="模型与代理" sub="密钥按服务地址隔离" action={()=>{configure(s.services);open('model')}}/>
 </section>
 <section className="card"><h2><Database/>本地数据</h2>
 <p>换设备或改用主屏幕应用前，请先导出备份。请勿把备份提交到代码仓库。</p>
 <div className="actions"><button className="primary" onClick={backup}><Download size={16}/>导出备份</button><button className="soft" onClick={()=>file.current?.click()}>导入备份</button></div>
 <input type="file" accept=".json" hidden ref={file} onChange={async e=>{
 const f=e.target.files?.[0];e.target.value=''
 if(f)try{if(f.size>10000000)throw Error();set(decode(await f.text()));open('import')}catch{toast('备份格式、关联或版本异常，未导入')}
 }}/>
 <button className="text risk" onClick={async()=>{
 if(confirm('清空此浏览器的职途资料、密钥及缓存？')&&confirm('此操作无法撤销，确认彻底清空？'))try{await reset();location.hash='/today';location.reload()}catch{toast('未能彻底清空，请关闭其他页面后重试')}
 }}><Trash2 size={16}/>清空本地数据</button></section>
 <section className="card"><header><h2>职途 v{version}</h2><button className="text" onClick={()=>update.check(true)}><RotateCw size={16}/>检查更新</button></header>
 <small>构建于 {new Date(built).toLocaleString('zh-CN')} · {build.slice(-8)}</small><p role="status">{update.status}</p>
 <a className="text" href="https://github.com/EinariLaoma/interview-prep-app" target="_blank" rel="noreferrer">GitHub 公开仓库 ↗</a>
 <details><summary>添加到 iPhone 主屏幕</summary><p>用 Safari 打开应用，点分享，选择“添加到主屏幕”，开启“作为网页 App 打开”。请从同一图标使用。</p></details></section>
 {panel==='import'&&incoming&&<Sheet title="核对备份" close={close}><p>{Object.keys(incoming.personal.jobs).length} 个岗位 · {Object.keys(incoming.personal.resumes).length} 份简历 · {Object.keys(incoming.personal.sources).length} 条剪藏</p>
 <p>发现 {conflicts} 条同编号内容冲突。合并将保留本机设置和冲突的双方。覆盖会替换现有资料，导入的服务地址需重新核对。</p>
 <div className="actions"><button className="primary" onClick={()=>restore('merge')}>合并</button><button className="soft risk" onClick={()=>restore('replace')}>覆盖</button></div><p>{error}</p></Sheet>}
 {panel==='privacy'&&<Sheet title="隐私脱敏中心" close={close}><div className="stack">
 <div className="segment">{(['alias','placeholder','remove'] as const).map((m,i)=><button className={privacy.mode===m?'on':''} key={m} onClick={()=>policy({...privacy,mode:m})}>{['虚构替身','占位留空','彻底删除'][i]}</button>)}</div>
 <small>模型请求始终预览。自动识别可能有遗漏，请检查最终正文。</small>
 <Choice name="敏感词类型" value={kind} on={K} options={['姓名','院校','公司','项目','其他']}/>
 <div className="two"><Field name="原词" value={real} on={R}/><Field name="虚构替身" value={alias} on={A}/></div>
 <button className="soft" disabled={!real.trim()} onClick={()=>{policy({...privacy,terms:[...privacy.terms.filter(t=>t.real!==real.trim()),{real:real.trim(),alias:alias.trim(),kind}]});R('');A('')}}>添加词条</button>
 {privacy.terms.map((t,i)=><header key={i}><span>{t.real} → {t.alias||'自动分配'}</span><button className="text risk" onClick={()=>policy({...privacy,terms:privacy.terms.filter((_,n)=>i!==n)})}>移除</button></header>)}
 <Field name="本机预览 · 不发往外部" value={sample} on={S} textarea/>
 {sample&&<div className="sample pre">{result?<><small>已替换 {result.count} 处</small>{result.parts.map((p,i)=>p.hit?<mark key={i}>{p.content}</mark>:p.content)}</>:'检测到冲突或疑似凭据，请修改原文。'}</div>}
 <button className="primary" onClick={()=>{if(edit(d=>{d.settings.privacy=privacy}))close()}}>保存设置</button>
 </div></Sheet>}
 {panel==='search'&&<Sheet title="中文岗位搜索" close={close}><div className="stack">
 <p>仅直连 api.tavily.com。每次先核对公开检索词和预算。不会发送你的简历或将搜索密钥交给代理。零期测试密钥未保留。</p>
 <Field name="Tavily API Key" type="password" value={token} on={T}/>
 <label className="tick"><input type="checkbox" checked={remember} onChange={e=>keep(e.target.checked)}/>记住在本机（默认只保留本次会话）</label>
 <small>本机存储可被同源脚本读取，请勿在共用设备勾选。密钥不参与导出。</small>
 <button className="primary" disabled={!token.trim()} onClick={()=>{try{setSearchSecret(token.trim(),remember);close();toast('搜索密钥已保存')}catch{E('请检查密钥格式和存储权限')}}}>保存搜索密钥</button>
 <button className="text risk" onClick={()=>{setSearchSecret('');close()}}>清除搜索密钥</button><small className="risk">{error}</small></div></Sheet>}
 {panel==='model'&&<Sheet title="模型与代理" close={close}><div className="stack">
 <small>仅填写你信任的地址。代理能看到请求目标。本机记忆可能被同源脚本读取，建议只存会话。</small>
 <Field name="对话 Base URL" value={service.baseUrl} on={baseUrl=>configure({...service,baseUrl})} placeholder="https://…/v1"/>
 <Field name="模型" value={service.model} on={model=>configure({...service,model})}/>
 <Field type="password" name="API Key" value={token} on={T} placeholder="留空保留相同地址的密钥"/>
 <Field name="北森 Worker 地址" value={service.proxy} on={proxy=>configure({...service,proxy})} placeholder="可选 · HTTPS"/>
 <Field name="Worker 访问口令" type="password" value={password} on={W}/>
 <label className="tick"><input type="checkbox" checked={service.scope==='device'} onChange={e=>configure({...service,scope:e.target.checked?'device':'session'})}/>在本机记住对话密钥</label>
 <label className="tick"><input type="checkbox" checked={service.proxyScope==='device'} onChange={e=>configure({...service,proxyScope:e.target.checked?'device':'session'})}/>在本机记住代理口令</label>
 <small>默认仅本次会话。勾选后凭据将保存在浏览器本地存储，共用设备请勿勾选。</small>
 <button className="primary" onClick={saveService}>保存并确认地址</button>
 <button className="soft" onClick={()=>{try{preview(prepareTest(data));open('test')}catch{E('请先保存地址、模型与密钥')}}}>测试已保存的对话配置</button>
 <button className="text risk" onClick={()=>{clearKeys();close();toast('本机凭据已清除')}}>清除所有服务密钥</button>
 <small className="risk">{error}</small></div></Sheet>}
 {panel==='test'&&test&&<Sheet title="确认发送内容" close={close}><p>{test.destination}</p><div className="sample">{test.body}</div><p>仅测试对话接口，可能产生少量费用。</p><button className="primary" onClick={async()=>{close();try{await test.send();toast('连接成功')}catch{toast('连接失败，请检查地址、跨域与密钥')}}}>确认发送</button></Sheet>}
 </>
}
