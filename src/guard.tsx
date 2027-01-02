import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleAlert } from 'lucide-react'
import { inspect } from './ai'
import { review, split, unmark, type Choice, type Input, type Item, type Review } from './privacy'
import type { Data } from './storage'
import { Field, Sheet, useApp, useLeave } from './ui'

const hints: Record<string, string> = { 姓名: '你来填，例如一个编的名字', 院校: '你来填，例如层次相近的虚构校名', 公司: '你来填，例如同行业的虚构公司名', 项目代号: '你来填，例如“产线改造项目”' }
export type Guard = { r: Review | null; error: string; terms: Choice[]; put: (real: string, kind: string, c: Partial<Choice> | null, keep?: boolean) => void; flush: () => void; data: Data; rest: (action: 'mask' | 'drop') => void }
/** 逐条决定个人信息怎么处理。输入时即时计算，失焦或点按钮时存到本机，下次不用重填。 */
export function useGuard(input: Input, whole = false): Guard {
  const { data: saved, edit } = useApp(), [terms, set] = useState(saved.settings.privacy.terms)
  const data = useMemo(() => ({ ...saved, settings: { ...saved.settings, privacy: { ...saved.settings.privacy, terms } } }), [saved, terms])
  const [r, error] = useMemo(() => { try { return [whole ? review(input, data.settings.privacy, Object.values(data.personal.revisions).map(r => r.body)) : inspect(data, input), ''] as const } catch (e) { return [null, (e as Error).message] as const } }, [data, input.job, input.mine])
  const store = (next: Choice[]) => { if (JSON.stringify(next) !== JSON.stringify(saved.settings.privacy.terms)) edit(d => { d.settings.privacy.terms = next }, '') }
  const swap = (list: Choice[], real: string, kind: string, c: Partial<Choice> | null) => c ? [...list.filter(t => t.real !== real), { real, kind, alias: '', action: 'replace' as const, ...c }] : list.filter(t => t.real !== real)
  return {
    r, error, terms, data, flush: () => store(terms),
    put(real, kind, c, later) { const next = swap(terms, real, kind, c); set(next); if (!later) store(next) },
    rest(action) { const next = (r?.items ?? []).filter(i => !i.choice || i.problem).reduce((l, i) => swap(l, i.real, i.kind, { action }), terms); set(next); store(next) },
  }
}
function Decide({ i, g }: { i: Item; g: Guard }) {
  const c = i.choice, mine = i.kind === '自己加的', typed = g.terms.find(t => t.real === i.real), ok = !!c && !i.problem
  return <article className={'decide' + (ok ? ' ok' : '')}><div className="what"><span className="tag">{i.kind}</span><b>{i.real}</b>{i.count > 1 && <small className="num">{i.count} 处</small>}<span className="state" role="img" aria-label={ok ? '已处理' : '待处理'}>{ok ? <Check size={17} /> : <CircleAlert size={17} />}</span></div>
    <input className="input" aria-label={'把 ' + i.real + ' 换成'} autoComplete="off" autoCapitalize="off" enterKeyHint="done" value={typed?.action === 'replace' ? typed.alias : ''} placeholder={c?.action === 'drop' ? '已删掉' : c?.action === 'mask' ? '已换成 XXX' : c?.action === 'keep' ? '原样发送' : hints[i.kind] ?? '换成什么，你来填'} onChange={e => g.put(i.real, i.kind, e.target.value || mine ? { alias: e.target.value } : null, true)} onBlur={g.flush} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
    {i.problem && <p className="bad">{i.problem}</p>}
    <div className="opts"><button className="chip" aria-pressed={c?.action === 'mask'} onClick={() => g.put(i.real, i.kind, c?.action === 'mask' ? null : { action: 'mask' })}>XXX</button><button className="chip" aria-pressed={c?.action === 'drop'} onClick={() => g.put(i.real, i.kind, c?.action === 'drop' ? null : { action: 'drop' })}>删掉</button>{!i.strict && !mine && <button className="chip" aria-pressed={c?.action === 'keep'} onClick={() => g.put(i.real, i.kind, c?.action === 'keep' ? null : { action: 'keep' })}>不是隐私，照发</button>}{mine && <button className="chip" onClick={() => g.put(i.real, i.kind, null)}>取消这个词</button>}</div></article>
}
/** 顺序在打开时就固定，处理完的不挪位置，免得点到一半列表跳动。 */
export function GuardList({ g }: { g: Guard }) {
  const r = g.r, [order] = useState(() => new Map(r?.items.map((i, n) => [i.real, n])))
  if (!r) return <section className="card"><p className="bad">{g.error}</p></section>
  const at = (i: Item) => order.get(i.real) ?? -1, items = [...r.items].sort((a, b) => at(a) - at(b)), bare = items.filter(i => !i.choice || i.problem).length
  if (!items.length) return <section className="card"><p className="muted">没有找到个人信息。程序不一定认得全，请再看一遍下面的全文。</p></section>
  return <section className="sect"><header><h2>{bare ? '还有 ' + bare + ' 项个人信息' : items.length + ' 项个人信息，都处理好了'}</h2></header>{bare > 0 && <div className="actions"><button className="btn small fill" onClick={() => g.rest('mask')}>{bare < items.length ? '剩下的都换成 XXX' : '全部换成 XXX'}</button><button className="btn small soft" onClick={() => g.rest('drop')}>{bare < items.length ? '剩下的都删掉' : '全部删掉'}</button></div>}{bare > 0 && <p className="note">或者在下面逐项填上虚构的内容。</p>}<div className="card decides">{items.map(i => <Decide key={i.real} i={i} g={g} />)}</div></section>
}
type Pick = { words: string[]; a: number; b: number } | { real: string }
/** 将要发出的全文。点任意一个词，都能把它加进要隐去的名单。 */
export function GuardText({ g, title = '将要发出的全文' }: { g: Guard; title?: string }) {
  const [pick, set] = useState<Pick | null>(null), r = g.r
  if (!r) return null
  function tap(e: React.MouseEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')
    if (!el) return
    const part = r!.parts[+el.dataset.k!]
    if (part.real) return set({ real: part.real })
    const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
    const c = doc.caretPositionFromPoint?.(e.clientX, e.clientY), range = c ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY), at = c?.offset ?? range?.startOffset
    if (at == null || (c?.offsetNode ?? range?.startContainer)?.parentElement !== el) return
    const words = split(unmark(part.text))
    let n = 0, i = 0
    while (i < words.length - 1 && n + words[i].length <= at) n += words[i++].length
    if (!/[\p{L}\p{N}]/u.test(words[i] ?? '') && i > 0) i--
    if (/[\p{L}\p{N}]/u.test(words[i] ?? '')) set({ words, a: i, b: i })
  }
  return <section className="sect"><header><h2>{title}</h2></header><p className="note">漏了什么，直接点那个词，就能换掉或删掉。</p><section className="card pre note outgoing" onClick={tap}>{r.parts.map((p, k) => p.state === 'plain' ? <span key={k} data-k={k}>{unmark(p.text)}</span> : <mark key={k} data-k={k} className={p.state + (p.text ? '' : ' cut')}>{p.text}</mark>)}</section>
    {pick && <WordSheet pick={pick} g={g} close={() => set(null)} />}</section>
}
function WordSheet({ pick, g, close }: { pick: Pick; g: Guard; close: () => void }) {
  const fixed = 'real' in pick, [a, A] = useState(fixed ? 0 : pick.a), [b, B] = useState(fixed ? 0 : pick.b)
  const real = (fixed ? pick.real : pick.words.slice(a, b + 1).join('')).trim(), old = g.terms.find(t => t.real === real), kind = g.r?.items.find(i => i.real === real)?.kind ?? old?.kind ?? '自己加的', [alias, type] = useState(old?.action === 'replace' ? old.alias : '')
  const can = (n: number) => !fixed && n >= 0 && n < pick.words.length && !pick.words[n].includes('\n') && b - a < 15
  return <Sheet title="隐去这个词" close={close} foot={<Acts real={real} alias={alias} put={c => g.put(real, kind, c)} />}>
    <p className="quote" style={{ textAlign: 'center' }}>{real}</p>
    {!fixed && <div className="actions"><button className="btn small soft" disabled={!can(a - 1)} onClick={() => A(a - 1)}><ArrowLeft size={17} />往前多选</button><button className="btn small soft" disabled={!can(b + 1)} onClick={() => B(b + 1)}>往后多选<ArrowRight size={17} /></button></div>}
    <Field name="换成什么" value={alias} on={type} placeholder={hints[kind] ?? '你来填'} hint="全文里出现的同一个词会一起处理，下次也记得。" /></Sheet>
}
function Acts({ real, alias, put }: { real: string; alias: string; put: (c: Partial<Choice>) => void }) {
  const leave = useLeave()
  return <><button className="btn soft" disabled={real.length < 2} onClick={() => { put({ action: 'drop' }); leave() }}>删掉</button><button className="btn soft" disabled={real.length < 2} onClick={() => { put({ action: 'mask' }); leave() }}>XXX</button><button className="btn fill" disabled={real.length < 2 || !alias.trim()} onClick={() => { put({ alias: alias.trim() }); leave() }}>换成这个</button></>
}
