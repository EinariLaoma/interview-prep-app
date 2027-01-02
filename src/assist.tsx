import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react'
import { aiReady, overflow, prepare, type Reply } from './ai'
import { GuardList, GuardText, useGuard } from './guard'
import { AI } from './keys'
import type { Input } from './privacy'
import { AiText, Sheet, go } from './ui'

type Props = { last?: { at: string; text: string }; title: string; system: string; make: () => Input; done?: (text: string) => void; close: () => void; render?: (text: string, busy: boolean) => React.ReactNode }
/** 所有 AI 功能共用：先逐条处理个人信息、看过全文，再由使用者点发送。没有跳过的开关。 */
export function AiSheet(props: Props) {
  return aiReady() ? <Flow {...props} /> : <Sheet title={props.title} close={props.close} tall foot={<button className="btn fill" onClick={() => go('me/ai')}>去填写密钥</button>}><section className="card empty"><div className="art glass"><Sparkles size={32} /></div><h2>先接上 AI 助手</h2><p>填一个 DeepSeek 密钥就能用。密钥只存在这台设备上。</p></section></Sheet>
}
function Flow({ title, system, make, done, close, render, last }: Props) {
  const [input] = useState(make), g = useGuard(input), ctrl = useRef<AbortController | null>(null)
  const [stage, to] = useState<'check' | 'run' | 'end'>(last ? 'end' : 'check'), [text, write] = useState(last?.text ?? ''), [error, fail] = useState(''), [altered, warn] = useState<string[]>([])
  useEffect(() => () => ctrl.current?.abort(), [])
  async function run() {
    const a = ctrl.current = new AbortController()
    fail(''); write(''); warn([]); to('run'); g.flush()
    try {
      const reply: Reply = await prepare(g.data, system, input).send(write, a.signal)
      write(reply.text); warn(reply.altered); done?.(reply.text)
    } catch (e) { if (!a.signal.aborted) fail((e as Error).message) } finally { if (!a.signal.aborted) to('end') }
  }
  const left = g.r?.left ?? 1, [ready] = useState(left === 0), rules = () => { try { return prepare(g.data, system, input).system } catch { return system } }
  return <Sheet title={title} close={close} tall foot={stage === 'check' ? <button className="btn fill" disabled={left > 0} onClick={() => void run()}>{!g.r ? '现在不能发送' : left ? '还有 ' + left + ' 项没处理' : <><Sparkles size={19} />发送给 {AI.name}</>}</button> : stage === 'end' && error ? <><button className="btn soft" onClick={() => { fail(''); to('check') }}>回去检查</button><button className="btn fill" onClick={() => void run()}>重试</button></> : stage === 'end' && !render ? <button className="btn soft" onClick={() => to('check')}>重新写一份</button> : undefined}>
    {stage === 'check' && <><section className="card stack tight"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={20} color="var(--green)" />{left ? '先隐去个人信息，再发送' : 'AI 只会看到隐私版'}</h3><p className="note">{left ? '可以一键换成 XXX，也可以自己填虚构的内容，程序不会替你编。' : '下面的全文就是会发出去的全部内容。'}真实信息只留在这台设备上，收到回答后自动换回来；光写 XXX 的地方要你自己补。</p></section>
      {overflow(input) > 0 && <section className="card"><p className="note" style={{ color: 'var(--amber)' }}>内容太长，简历末尾约 {overflow(input)} 字这次不会发出去。下面看到的全文，就是会发出的全部内容。</p></section>}
      {ready && g.r?.items.length ? <details><summary className="more" style={{ width: 'max-content' }}>改一改已隐去的 {g.r.items.length} 项</summary><div style={{ marginTop: 12 }}><GuardList g={g} /></div></details> : <GuardList g={g} />}<GuardText g={g} />
      <details><summary className="more" style={{ width: 'max-content' }}>一起发出的写作要求</summary><section className="card pre note" style={{ marginTop: 12 }}>{rules()}</section></details></>}
    {stage === 'run' && !text && <p className="muted" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LoaderCircle className="spin" size={20} />正在想，一般十几秒</p>}
    {text && stage !== 'check' && !(error && render) && (render ? render(text, stage === 'run') : <AiText text={text} copy={stage === 'end'} />)}
    {error && stage === 'end' && <section className="card"><h3>没有成功</h3><p className="muted">{error}</p></section>}
    {altered.length > 0 && <section className="card"><h3>有替代词没能换回来</h3><p className="muted">AI 改写了{altered.map(a => '「' + a + '」').join('、')}。用之前请把这几处改回真实名称。</p></section>}
    {text && stage === 'end' && !error && <p className="note">已保存在这个岗位下，下次打开还在。AI 可能说错，涉及数字和经历的句子请自己核对。</p>}
  </Sheet>
}
