import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Search, X } from 'lucide-react'
import type { Data } from './storage'
import type { useUpdate } from './pwa/update'

export type Context = { data: Data; edit: (fn: (d: Data) => void, message?: string) => boolean; toast: (s: string, bad?: boolean) => void; update: ReturnType<typeof useUpdate>; path: string[] }
export const AppContext = createContext<Context>(null!)
export const useApp = () => useContext(AppContext)
export const go = (s: string) => { location.hash = '/' + s }
export const localDate = (v: string | number) => new Date(v).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
export const ago = (days: number) => days <= 0 ? '今天' : days === 1 ? '昨天' : days < 30 ? days + ' 天前' : days < 365 ? Math.floor(days / 30) + ' 个月前' : '一年前'

/* —— 弹层：可下拉关闭、可叠放、键盘可退出 —— */
const Leave = createContext<() => void>(() => { })
/** 弹层内部用它关闭，能保留退场动画。 */
export const useLeave = () => useContext(Leave)
let open = 0
export function Sheet({ title, children, close, foot, tall, extra }: { title: string; children: ReactNode; close: () => void; foot?: ReactNode; tall?: boolean; extra?: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), [out, setOut] = useState(false)
  const latest = useRef(close); latest.current = close
  const gone = useRef(false)
  const leave = useCallback(() => {
    if (gone.current) return
    gone.current = true
    setOut(true)
    setTimeout(() => latest.current(), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 280)
  }, [])
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null, el = layer.current!
    const below = [document.getElementById('root')!, ...document.querySelectorAll<HTMLElement>('.layer')].filter(x => x !== el && !x.inert)
    below.forEach(x => { x.inert = true })
    open++; document.documentElement.classList.add('locked')
    box.current!.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.isComposing && !el.inert) { e.stopPropagation(); leave() } }
    const nav = () => latest.current()
    addEventListener('keydown', key); addEventListener('hashchange', nav)
    return () => {
      removeEventListener('keydown', key); removeEventListener('hashchange', nav)
      below.forEach(x => { x.inert = false })
      if (!--open) document.documentElement.classList.remove('locked')
      before?.focus?.({ preventScroll: true })
    }
  }, [])
  const drag = useRef<{ y: number; t: number } | null>(null)
  const move = (e: React.PointerEvent) => {
    if (!drag.current) return
    const dy = e.clientY - drag.current.y
    box.current!.style.setProperty('--dy', (dy > 0 ? dy : dy / 6) + 'px')
  }
  const end = (e: React.PointerEvent) => {
    if (!drag.current) return
    const dy = e.clientY - drag.current.y, v = dy / Math.max(1, e.timeStamp - drag.current.t)
    drag.current = null
    box.current!.classList.remove('dragging')
    if (dy > 130 || (dy > 24 && v > .6)) return leave()
    box.current!.classList.add('back'); box.current!.style.setProperty('--dy', '0px')
  }
  return createPortal(<div className={'layer' + (out ? ' out' : '')} ref={layer}>
    <div className="scrim" onClick={leave} />
    <div role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} className={'sheet' + (tall ? ' tall' : '')}>
      <div className="bar" onPointerDown={e => { if ((e.target as Element).closest('button,a') || innerWidth >= 900) return; drag.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); box.current!.classList.remove('back'); box.current!.classList.add('dragging') }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <button className="icon-btn glass" aria-label="关闭" onClick={leave}><X size={20} /></button>
        <h2 className="clamp1">{title}</h2>{extra ?? <span />}
      </div>
      <Leave.Provider value={leave}><div className={'body' + (foot ? ' hasfoot' : '')}>{children}</div>{foot && <div className="foot">{foot}</div>}</Leave.Provider>
    </div></div>, document.body)
}
/** 底部按钮里需要“做完就收起”时用。 */
export function Done({ children, act, className = 'btn fill', disabled }: { children: ReactNode; act: () => boolean | void; className?: string; disabled?: boolean }) {
  const leave = useLeave()
  return <button className={className} disabled={disabled} onClick={() => { if (act() !== false) leave() }}>{children}</button>
}

/* —— 基础组件 —— */
export function Page({ title, sub, tools, children }: { title: string; sub?: ReactNode; tools?: ReactNode; children: ReactNode }) {
  return <main className="page"><header className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{tools && <div className="tools">{tools}</div>}</header>{children}</main>
}
export const Section = ({ title, more, act, children }: { title: string; more?: string; act?: () => void; children: ReactNode }) =>
  <section className="sect"><header><h2>{title}</h2>{more && act && <button className="more" onClick={act}>{more}<ChevronRight size={17} /></button>}</header>{children}</section>
export function Row({ title, sub, value, icon, color, act, href, lead, children }: { title: ReactNode; sub?: ReactNode; value?: ReactNode; icon?: ReactNode; color?: string; act?: () => void; href?: string; lead?: ReactNode; children?: ReactNode }) {
  const inner = <>{lead}{icon && <span className="glyph" style={{ '--c': color ?? '#2b50f0' } as CSSProperties}>{icon}</span>}<span className="t"><b>{title}</b>{sub && <small>{sub}</small>}</span>{value != null && <span className="v">{value}</span>}{children}{(act || href) && !children && <ChevronRight className="chev" size={18} />}</>
  return href ? <a className="row" href={href} target="_blank" rel="noopener noreferrer" onClick={act}>{inner}</a> : act ? <button className="row" onClick={act}>{inner}</button> : <div className="row">{inner}</div>
}
const hues: [string, string][] = [['#5aa8ff', '#1f5fe0'], ['#ff9a6b', '#e2542f'], ['#52d3a2', '#0f8f68'], ['#a78bff', '#6340d6'], ['#ffc24d', '#dd8408'], ['#ff8fb1', '#d63a72'], ['#5fd4e8', '#1287ad'], ['#8c9bb8', '#4a5a7c'], ['#8fd36a', '#3f8f2e'], ['#f08bdc', '#a23bb0']]
export const hueOf = (s: string) => hues[[...s].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % hues.length]
export function Avatar({ name, size = '' }: { name: string; size?: string }) {
  const [a, b] = hueOf(name), s = name.replace(/^(中国|浙江|北京|上海|深圳)(?=..)/, '')
  return <span aria-hidden className={'avatar ' + size} style={{ '--a': a, '--b': b } as CSSProperties}>{/^[\x20-\x7e]/.test(s) ? s.slice(0, 1).toUpperCase() : s.slice(0, 1)}</span>
}
export const Ring = ({ v, size = '' }: { v: number; size?: string }) =>
  <span className={'ring num ' + size + (v >= 80 ? ' hi' : v >= 60 ? ' mid' : ' lo')} style={{ '--v': v } as CSSProperties} aria-label={'匹配度 ' + v}>{v}</span>
export function Segment<T extends string>({ value, on, options, label }: { value: T; on: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return <div className="seg" role="tablist" aria-label={label} style={{ '--n': options.length, '--i': Math.max(0, options.findIndex(o => o[0] === value)) } as CSSProperties}><i />{options.map(([k, name]) => <button role="tab" key={k} aria-selected={k === value} onClick={() => on(k)}>{name}</button>)}</div>
}
export function Field({ name, value, on, placeholder = '', area = false, type = 'text', hint, rows = 4 }: { name: string; value: string; on: (s: string) => void; placeholder?: string; area?: boolean; type?: string; hint?: ReactNode; rows?: number }) {
  return <label className="field">{name}{area ? <textarea value={value} placeholder={placeholder} rows={rows} onChange={e => on(e.target.value)} /> : <input autoComplete="off" autoCapitalize="off" value={value} placeholder={placeholder} type={type} inputMode={type === 'number' ? 'decimal' : undefined} onChange={e => on(e.target.value)} />}{hint && <small>{hint}</small>}</label>
}
export const Select = ({ name, value, on, options }: { name: string; value: string; on: (v: string) => void; options: readonly (readonly [string, string])[] }) =>
  <label className="field">{name}<select value={value} onChange={e => on(e.target.value)}>{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
export const Chips = ({ options, value, on, label }: { options: readonly string[]; value: string[]; on: (v: string[]) => void; label: string }) =>
  <div className="chips" role="group" aria-label={label}>{options.map(o => <button key={o} className={'chip' + (value.includes(o) ? ' on' : '')} aria-pressed={value.includes(o)} onClick={() => on(value.includes(o) ? value.filter(x => x !== o) : [...value, o])}>{o}</button>)}</div>
const list = (s: string) => s.split(/[,，、;；\n]+/).map(x => x.trim()).filter(Boolean)
export { list as splitWords }
/** 输入后回车或失焦成词，存储仍是顿号分隔的文本。 */
export function TagField({ name, value, on, placeholder, suggest = [] }: { name: string; value: string; on: (s: string) => void; placeholder: string; suggest?: string[] }) {
  const [text, type] = useState(''), words = list(value)
  const add = (s: string) => { const next = [...new Set([...words, ...list(s)])]; on(next.join('、')); type('') }
  const rest = suggest.filter(s => !words.includes(s)).slice(0, 10)
  return <div className="field"><span>{name}</span><div className="input taginput">{words.map(w => <button key={w} className="chip" aria-label={'移除 ' + w} onClick={() => on(words.filter(x => x !== w).join('、'))}>{w}<X /></button>)}
    <input aria-label={name} value={text} placeholder={words.length ? '再加一个' : placeholder} enterKeyHint="done" onChange={e => /[,，、]$/.test(e.target.value) ? add(e.target.value) : type(e.target.value)} onBlur={() => text.trim() && add(text)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim()) add(text) } else if (e.key === 'Backspace' && !text && words.length) on(words.slice(0, -1).join('、')) }} /></div>
    {rest.length > 0 && <div className="chips">{rest.map(s => <button key={s} className="chip" onClick={() => add(s)}>{s}</button>)}</div>}</div>
}
export function SearchBox({ value, on, placeholder, label }: { value: string; on: (s: string) => void; placeholder: string; label: string }) {
  return <div className="find glass" role="search"><Search size={19} /><input type="search" enterKeyHint="search" aria-label={label} value={value} placeholder={placeholder} onChange={e => on(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />{value && <button aria-label="清空" onClick={() => on('')}><X size={18} /></button>}</div>
}
export const Empty = ({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) =>
  <section className="card empty"><div className="art glass">{icon}</div><h2>{title}</h2><p>{children}</p>{action}</section>
export const Meter = ({ name, value, full, note, good }: { name: string; value: number; full: number; note?: string; good?: boolean }) =>
  <div className="meter"><b>{name}</b><span className="num muted">{Math.round(value)} / {full}</span><div className={'track' + (good ? ' g' : '')}><i style={{ '--v': value * 100 / full } as CSSProperties} /></div>{note && <small>{note}</small>}</div>
/** 分批渲染长列表，滚到底自动续上。 */
export function useMore(total: number, step = 40, key = '') {
  const [n, set] = useState(step), end = useRef<HTMLDivElement>(null)
  useEffect(() => { set(step) }, [key])
  useEffect(() => {
    if (!end.current || n >= total) return
    const o = new IntersectionObserver(e => { if (e[0].isIntersecting) set(x => x + step) }, { rootMargin: '900px' })
    o.observe(end.current)
    return () => o.disconnect()
  }, [n, total])
  return { n, end: <div ref={end} aria-hidden /> }
}
/** 复制文字；不支持时提示手动长按。 */
export function useCopy() {
  const { toast } = useApp()
  return (s: string, done = '已复制') => { const fail = () => toast('没能自动复制，请长按文字复制', true); if (!navigator.clipboard) return fail(); navigator.clipboard.writeText(s).then(() => toast(done), fail) }
}
export async function shareFile(f: File) {
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false } }
  const u = URL.createObjectURL(f), a = document.createElement('a')
  a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 8000)
  return true
}
const headRe = /^[“"「【]?(亮点|改进|参考说法|匹配点|缺口|这样改|打招呼|邮件|自我介绍)[”"」】]?\s*[:：]?\s*(.*)$/
/** 模型输出只当纯文本渲染，按小标题分块，每块可以单独复制。 */
export function AiText({ text, copy: can = true }: { text: string; copy?: boolean }) {
  const copy = useCopy(), blocks: { head: string; body: string[] }[] = [{ head: '', body: [] }]
  for (const l of text.replace(/\*\*|^#+\s*/gm, '').split('\n')) { const m = l.trim().match(headRe); if (m) blocks.push({ head: m[1], body: m[2] ? [m[2]] : [] }); else blocks.at(-1)!.body.push(l) }
  return <>{blocks.map(b => ({ ...b, text: b.body.join('\n').replace(/\n{2,}/g, '\n').trim() })).filter(b => b.head || b.text).map((b, i) => <section className="card ai" key={i}>{(b.head || can) && <header>{b.head && <h3>{b.head}</h3>}{can && b.text && <button className="pill" onClick={() => copy(b.text)}>复制</button>}</header>}{b.text}</section>)}</>
}
