import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react'
import { aiReady, prepare, type Plan } from './ai'
import { AI } from './keys'
import { AiText, Sheet, go, useApp } from './ui'

/** 统一的 AI 弹层：先给看要发什么（可关闭），再流式显示结果。 */
export function AiSheet({ title, system, make, done, close, render }: { title: string; system: string; make: () => string; done?: (text: string) => void; close: () => void; render?: (text: string, busy: boolean) => React.ReactNode }) {
  const { data } = useApp(), ready = aiReady(data), ctrl = useRef<AbortController | null>(null)
  const [plan, set] = useState<Plan | null>(null), [text, write] = useState(''), [error, fail] = useState(''), [busy, work] = useState(false), began = useRef(false)
  async function run(p: Plan) {
    const a = ctrl.current = new AbortController()
    work(true); fail(''); write('')
    try { const full = await p.send(write, a.signal); write(full); done?.(full) } catch (e) { if (!a.signal.aborted) fail((e as Error).message) } finally { if (ctrl.current === a) work(false) }
  }
  function start() { try { const p = prepare(data, system, make()); set(p); return p } catch (e) { fail((e as Error).message); return null } }
  useEffect(() => { if (ready && !began.current) { began.current = true; const p = start(); if (p && !data.settings.privacy.previewBeforeSend) void run(p) } }, [ready])
  useEffect(() => () => ctrl.current?.abort(), [])
  const waiting = plan && !busy && !text && !error
  return <Sheet title={title} close={close} tall foot={!ready ? <button className="btn fill" onClick={() => go('me/ai')}>去填写密钥</button> : waiting ? <button className="btn fill" onClick={() => void run(plan)}><Sparkles size={19} />发送给 {plan.host.includes('deepseek') ? AI.name : plan.host}</button> : error ? <button className="btn fill" onClick={() => { const p = start(); if (p) void run(p) }}>重试</button> : undefined}>
    {!ready && <section className="card empty"><div className="art glass"><Sparkles size={32} /></div><h2>先接上 AI 助手</h2><p>填一个 DeepSeek 密钥就能用。密钥只存在这台设备上。</p></section>}
    {waiting && <><section className="card stack tight"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={20} color="var(--green)" />发送前确认</h3><p className="note">下面就是会发出去的全部内容，已隐去 {plan.hidden} 处个人信息。不想每次确认，可以在“我的 → 隐私保护”里关掉。</p></section><section className="card pre note">{plan.text}</section></>}
    {busy && !text && <p className="muted" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LoaderCircle className="spin" size={20} />正在想，一般十几秒</p>}
    {text && (render ? render(text, busy) : <section className="card"><AiText text={text} /></section>)}
    {error && <section className="card"><h3>没有成功</h3><p className="muted">{error}</p></section>}
    {text && !busy && <p className="note">AI 可能说错，涉及数字和经历的句子请自己核对。</p>}
  </Sheet>
}
