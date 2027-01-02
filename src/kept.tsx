import { useEffect, useRef, useState } from 'react'
import { History } from 'lucide-react'
import { P } from './storage'

/**
 * 没保存的表单内容随手存一份在本机：误点关闭、页面被手机系统回收后都还在。
 * 只有原记录没变过才接着用，避免旧草稿盖掉新内容。保存成功后自动清掉；不进备份。
 */
const at = (name: string) => P + 'form_' + name
export function peek<T>(name: string, base?: T): T | null {
  try { const r = JSON.parse(localStorage.getItem(at(name)) || 'null') as { base: string; value: T } | null; return r && (base === undefined || r.base === JSON.stringify(base)) ? r.value : null } catch { return null }
}
export const drop = (name: string) => { try { localStorage.removeItem(at(name)) } catch { /* 存不了也就不用清 */ } }
export function useKept<T>(name: string, base: T) {
  const [first] = useState(base), [found] = useState(() => peek(name, base)), [value, set] = useState<T>(found ?? base), [again, seen] = useState(!!found), done = useRef(false), live = useRef(value)
  live.current = value
  const store = () => { if (done.current) return; const a = JSON.stringify(first), b = JSON.stringify(live.current); try { if (a === b) drop(name); else localStorage.setItem(at(name), JSON.stringify({ base: a, value: live.current })) } catch { /* 空间不足时放弃草稿，不影响正在填的内容 */ } }
  useEffect(() => { const t = setTimeout(store, 300); return () => clearTimeout(t) }, [value])
  useEffect(() => { const hide = () => { if (document.hidden) store() }; document.addEventListener('visibilitychange', hide); addEventListener('pagehide', store); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', store); store() } }, [])
  return { value, set, again, clear: () => { done.current = true; drop(name) }, reset: () => { set(first); seen(false); drop(name) } }
}
export const Again = ({ k }: { k: { again: boolean; reset: () => void } }) => k.again ? <p className="note hid again"><span><History size={16} />接着上次没保存的内容</span><button className="more" onClick={k.reset}>不要了，重新填</button></p> : null
/** 打开表单时记下原记录，保存时如果别的窗口改过，先问一句。 */
export function useBase(sig: string) {
  const first = useRef(sig)
  return () => first.current === sig || confirm('这条记录刚在别的窗口改过。用这里的内容覆盖吗？')
}
