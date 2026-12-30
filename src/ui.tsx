import {createContext,useContext,useEffect,useRef,type ReactNode} from 'react'
import {X,ChevronRight} from 'lucide-react'
import type {Data} from './storage'
import type {useUpdate} from './pwa/update'
export type Context={data:Data;edit:(fn:(d:Data)=>void,message?:string)=>boolean;toast:(s:string)=>void;update:ReturnType<typeof useUpdate>;path:string[]}
export const AppContext=createContext<Context>(null!)
export const useApp=()=>useContext(AppContext)
export function Sheet({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
 return <dialog aria-label={title} ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><div className="sheet"><header><h2>{title}</h2><button className="circle" aria-label="关闭" onClick={close}><X size={19}/></button></header>{children}</div></dialog>
}
export const localDate=(v:string|number)=>new Date(v).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
export function Row({title,sub,action,icon}:{title:string;sub?:string;action:()=>void;icon?:ReactNode}){
 return <button className="row" onClick={action}>{icon}<span className="grow"><b>{title}</b>{sub&&<small>{sub}</small>}</span><ChevronRight size={18}/></button>
}
export const go=(s:string)=>{location.hash='/'+s}
export function Field({name,value,on,placeholder='',textarea=false,type='text'}:{name:string;value:string;on:(s:string)=>void;placeholder?:string;textarea?:boolean;type?:string}){
 return <label>{name}{textarea?<textarea value={value} placeholder={placeholder} rows={4} onChange={e=>on(e.target.value)}/>:<input autoComplete="off" value={value} placeholder={placeholder} onChange={e=>on(e.target.value)} type={type}/>}</label>
}
export function Choice({name,value,on,options}:{name:string;value:string;on:(v:string)=>void;options:string[]}){
 return <label>{name}<select value={value} onChange={e=>on(e.target.value)}>{options.map(o=><option key={o} value={o}>{o||'不限'}</option>)}</select></label>
}
export function Blank({icon,title,desc,children}:{icon:ReactNode;title:string;desc:string;children?:ReactNode}){
 return <section className="card blank"><div className="emblem">{icon}</div><h2>{title}</h2><p>{desc}</p>{children}</section>
}
