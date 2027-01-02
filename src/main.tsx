import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BriefcaseBusiness, CalendarCheck2, CircleAlert, CircleCheck, Mic, Send, UserRound } from 'lucide-react'
import { AppContext, go, useApp } from './ui'
import { dropOldSecrets } from './keys'
import { P, behind, keepStorage, readData, save, type Data } from './storage'
import { Broken } from './broken'
import { useUpdate } from './pwa/update'
import { useFeedLoader } from './feed'
import { Backdrop } from './backdrop'
import { Today } from './today'
import { Jobs } from './jobs'
import { Track } from './track'
import { Prep } from './prep'
import { Me } from './me'
import './style.css'

const tabs = [['today', '今日', CalendarCheck2], ['jobs', '职位', BriefcaseBusiness], ['track', '投递', Send], ['prep', '准备', Mic], ['me', '我的', UserRound]] as const
/** 旧版地址仍然能打开。 */
const moved: Record<string, string> = { resumes: 'prep/resume', practice: 'prep', settings: 'me', 'jobs/pipeline': 'track', 'jobs/monitor': 'jobs', 'jobs/clips': 'track', 'jobs/detail': 'track' }
function readPath() { const p = location.hash.slice(2) || 'today', a = p.split('/'); return (moved[a.slice(0, 2).join('/')] ?? moved[a[0]] ?? p).split('/') }

/** 标签栏：点按切换，也可以按住透镜左右滑。 */
function TabBar() {
  const { path } = useApp(), index = Math.max(0, tabs.findIndex(t => t[0] === path[0])), bar = useRef<HTMLElement>(null), drag = useRef<{ x: number; on: boolean } | null>(null), [at, move] = useState<number | null>(null), skip = useRef(false)
  const where = (x: number) => { const r = bar.current!.getBoundingClientRect(); return Math.min(4, Math.max(0, (x - r.left - 4) / ((r.width - 8) / 5) - .5)) }
  const end = () => { if (drag.current?.on && at !== null) { skip.current = true; setTimeout(() => { skip.current = false }, 60); go(tabs[Math.round(at)][0]) } drag.current = null; move(null) }
  const shown = at === null ? index : Math.round(at)
  return <nav className={'tabbar glass' + (at !== null ? ' drag' : '')} aria-label="主导航" ref={bar} style={{ '--x': at ?? index } as CSSProperties}
    onPointerDown={e => { if (innerWidth < 900) drag.current = { x: e.clientX, on: false } }} onPointerMove={e => { const d = drag.current; if (!d) return; if (!d.on && Math.abs(e.clientX - d.x) > 9) { d.on = true; bar.current!.setPointerCapture(e.pointerId) } if (d.on) move(where(e.clientX)) }} onPointerUp={end} onPointerCancel={end} onClickCapture={e => { if (skip.current) { e.preventDefault(); e.stopPropagation() } }}>
    <div className="brand"><img src="./icon-192.png" alt="" /><span>职途<small>求职信息与准备</small></span></div><i className="lens" />
    {tabs.map(([k, name, Icon], i) => <a key={k} href={'#/' + k} draggable={false} data-on={i === shown} aria-current={i === index ? 'page' : undefined} onClick={() => { if (i === index) scrollTo({ top: 0, behavior: 'smooth' }) }}><Icon /><span>{name}</span></a>)}</nav>
}
function App() {
  const [data, change] = useState<Data | null>(() => { try { return readData() } catch { return null } }), [path, route] = useState(readPath), [msg, say] = useState<{ s: string; bad?: boolean; k: number } | null>(null), timer = useRef(0), update = useUpdate(), latest = useRef(data)
  latest.current = data
  useFeedLoader()
  const toast = (s: string, bad = false) => { say({ s, bad, k: Date.now() }); clearTimeout(timer.current); timer.current = window.setTimeout(() => say(null), bad ? 4500 : 2600) }
  const page = path[0]
  useEffect(() => { scrollTo(0, 0) }, [page, path[0] === 'prep' ? path[1] : ''])
  useEffect(() => {
    const move = () => route(readPath()), pull = () => { try { const d = readData(); latest.current = d; change(d) } catch { /* 正写到一半，下一次通知再读 */ } }, sync = (e: StorageEvent) => { if (e.key !== P + 'root') return; if (e.newValue) pull(); else location.reload() }, back = () => { if (!document.hidden && behind()) pull() }, scroll = () => { const e = document.querySelector<HTMLElement>('.edge'); if (e) { e.style.opacity = String(Math.min(1, Math.max(0, scrollY / 8))); e.style.setProperty('--fade', 24 + Math.min(40, Math.max(0, scrollY - 60) / 3) + 'px') } }
    addEventListener('hashchange', move); addEventListener('storage', sync); document.addEventListener('visibilitychange', back); addEventListener('scroll', scroll, { passive: true })
    void keepStorage(); dropOldSecrets()
    return () => { removeEventListener('hashchange', move); removeEventListener('storage', sync); document.removeEventListener('visibilitychange', back); removeEventListener('scroll', scroll) }
  }, [])
  const theme = data?.settings.appearance.theme ?? 'system', scale = data?.settings.appearance.fontScale ?? 100
  useEffect(() => { document.documentElement.style.fontSize = scale + '%' }, [scale])
  useLayoutEffect(() => {
    const media = matchMedia('(prefers-color-scheme:dark)'), apply = () => {
      const root = document.documentElement, dark = theme === 'dark' || (theme === 'system' && media.matches)
      root.dataset.theme = dark ? 'dark' : 'light'; root.dataset.page = page
      const color = getComputedStyle(root).getPropertyValue('--cap').trim()
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', color)
    }
    apply(); media.addEventListener('change', apply)
    return () => { media.removeEventListener('change', apply) }
  }, [theme, page])
  if (!data) return <Broken />
  const edit = (fn: (d: Data) => void, text = '已保存') => {
    try { if (behind()) latest.current = readData(); const next = structuredClone(latest.current!); fn(next); save(next); latest.current = next; change(next); if (text) toast(text); return true }
    catch (e) { toast(e instanceof DOMException ? '手机空间不足或浏览器不允许保存，请先备份' : (e as Error).message.slice(0, 120), true); return false }
  }
  const views: Record<string, ReactNode> = { today: <Today />, jobs: <Jobs />, track: <Track />, prep: <Prep />, me: <Me /> }
  return <AppContext.Provider value={{ data, edit, toast, update, path }}><Backdrop at={Math.max(0, tabs.findIndex(t => t[0] === page))} /><div className="edge" />{views[page] ?? views.today}<TabBar />
    {msg && <div role="status" key={msg.k} className={'toast glass' + (msg.bad ? ' bad' : '')}>{msg.bad ? <CircleAlert size={20} /> : <CircleCheck size={20} />}{msg.s}</div>}</AppContext.Provider>
}
// 主屏幕模式下部分系统报告的顶部安全区为 0，但页面其实铺满整屏，这里补上灵动岛高度。
const vv = window.visualViewport
function fit() {
  const root = document.documentElement, standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  const full = !!standalone && /iPhone/.test(navigator.userAgent) && innerWidth <= 480 && innerHeight >= screen.height - 1 && innerHeight >= 800
  // 系统自己画顶部那一条时，页面从它下面开始，标题贴近一些，不再空出一截
  root.style.setProperty('--lead', standalone && /iPhone/.test(navigator.userAgent) && !full ? '8px' : '18px')
  root.style.setProperty('--safe-top', full ? 'max(59px, env(safe-area-inset-top, 0px))' : 'env(safe-area-inset-top, 0px)')
  root.classList.toggle('kb', !!vv && innerHeight - vv.height > 120 && !!document.activeElement?.matches('input:not([type=checkbox]):not([type=range]),textarea'))
}
for (const e of ['pageshow', 'resize', 'focusin', 'focusout']) addEventListener(e, () => requestAnimationFrame(fit))
vv?.addEventListener('resize', fit)
fit()
createRoot(document.getElementById('root')!).render(<App />)
