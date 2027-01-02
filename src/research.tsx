import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, LoaderCircle, Telescope } from 'lucide-react'
import platforms from '../data/platforms.json'
import { provider } from '../shared/tavily'
import { kindsOf, wants } from '../shared/match'
import { familyOf } from '../shared/text'
import { aiReady, prepare, prompts } from './ai'
import { useFeed } from './feed'
import { searchSecret } from './keys'
import { checkPoints, groups, pickSources, shortName } from './evidence'
import { now, type Data, type Research } from './storage'
import { Avatar, Row, Section, Sheet, go, localDate, useApp } from './ui'

const topics = [['薪资', '薪资 工资 年终奖 待遇'], ['待遇', '福利 加班 作息 食宿 五险一金'], ['口碑', '员工评价 怎么样 值得去吗'], ['面试', '面试 面经 流程'], ['风险', '裁员 欠薪 劳动仲裁 处罚']] as const
async function run(data: Data, company: string, role: string, signal: AbortSignal, step: (s: string) => void) {
  const found: Parameters<typeof pickSources>[1] = []
  let lost = ''
  for (const [topic, words] of topics) {
    step('正在搜“' + topic + '”，' + (found.length + 1) + ' / ' + topics.length)
    try { found.push({ topic, list: await provider.look(searchSecret(), [shortName(company), topic === '薪资' || topic === '面试' ? role : '', words].filter(Boolean).join(' '), AbortSignal.any([signal, AbortSignal.timeout(25000)])) }) } catch (e) {
      signal.throwIfAborted()
      const m = (e as Error).message
      lost = /401|403/.test(m) ? '搜索密钥无效' : /429|432|433/.test(m) ? '搜索额度用完或请求太快' : '没连上搜索服务'
      break
    }
  }
  const sources = pickSources(company, found)
  if (!sources.length) throw Error(lost || '没有搜到提到这家企业的网页。企业名太短或太新时常见，可以用下面的平台自己看。')
  const base: Research = { id: company, company, role, at: now(), sum: '', pay: [], life: [], good: [], bad: [], interview: [], risk: [], sources }
  if (!aiReady()) return { r: base, note: lost }
  step('搜到 ' + sources.length + ' 个网页，正在整理')
  const job = '【目标企业】' + company + (role ? '\n【关注岗位】' + role : '') + '\n\n【网页摘录】\n' + sources.map((s, i) => '[' + (i + 1) + '] ' + s.title + '（' + s.host + '）\n' + s.text.slice(0, 420)).join('\n\n')
  try {
    const { dropped, ...points } = checkPoints((await prepare(data, prompts.research, { job, mine: '' }).send(() => { }, signal)).text, sources)
    return { r: { ...base, ...points }, note: [lost, dropped ? '有 ' + dropped + ' 条和来源对不上，已经去掉。' : ''].filter(Boolean).join('。') }
  } catch (e) { signal.throwIfAborted(); return { r: base, note: '网页已经搜到，但整理没成功：' + (e as Error).message } }
}

export function ResearchSheet({ company, role = '', close }: { company: string; role?: string; close: () => void }) {
  const { data, edit } = useApp(), { feed } = useFeed(), old = data.personal.research[company], key = searchSecret(), ctrl = useRef<AbortController | null>(null)
  const [busy, step] = useState(''), [msg, say] = useState('')
  useEffect(() => () => ctrl.current?.abort(), [])
  // 官网自己写明的薪资最可信，不用搜索就能看；同方向的排前面
  const paid = useMemo(() => { const f = familyOf(role), kinds = kindsOf(data.personal.preferences.kind); return (feed?.jobs ?? []).filter(j => j.company.n === company && j.salary).sort((a, b) => +wants(kinds, b.kind) - +wants(kinds, a.kind) || +(b.family === f) - +(a.family === f)) }, [feed, company, role, data.personal.preferences.kind])
  async function start() {
    const a = ctrl.current = new AbortController()
    say(''); step('准备中')
    try { const { r, note } = await run(data, company, role, a.signal, step); if (edit(d => { d.personal.research[company] = r }, '')) say(note) } catch (e) { if (!a.signal.aborted) say((e as Error).message) } finally { if (!a.signal.aborted) step('') }
  }
  const other = old && role && old.role && old.role !== role
  const any = old && groups.some(([k]) => old[k].length)
  return <Sheet title="企业调研" close={close} tall foot={key ? <button className="btn fill" disabled={!!busy} onClick={() => void start()}>{busy ? <><LoaderCircle className="spin" size={19} />{busy}</> : old ? other ? '按这个岗位重新调研' : '重新调研' : <><Telescope size={19} />开始调研</>}</button> : <button className="btn fill" onClick={() => go('me/search')}>去填写搜索密钥</button>}>
    <div className="hero"><Avatar name={company} size="xl" /><h1>{company}</h1>{role && <p className="muted">关注岗位：{role}</p>}</div>
    {msg && <section className="card"><p role="status">{msg}</p></section>}
    {!old && !busy && <section className="card stack tight"><h3>薪资、待遇、口碑、面试、风险</h3><p className="note">{key ? '会把企业名和岗位名发给搜索服务 Tavily，用 5 次额度。' + (aiReady() ? '搜到的公开网页摘录再交给 DeepSeek 整理。' : '填了 DeepSeek 密钥还能自动整理，现在只列出网页。') + '不会发送简历和个人信息。' : '需要一个 Tavily 搜索密钥，官网注册后每月有免费额度。没有密钥也能看官网薪资，或点下面的平台自己查。'}</p></section>}
    {other && <section className="card heads"><b>这是按“{old.role}”搜的</b><p className="note">待遇、口碑和风险说的是整家公司，可以照看。薪资和面试要按现在这个岗位重新调研才准，会再用 5 次搜索额度。</p></section>}
    {old?.sum && <section className="card"><p className="lead-text">{old.sum}</p></section>}
    {paid.length > 0 && <Section title="官网写明的薪资"><section className="list flat">{paid.slice(0, 5).map(j => <Row key={j.id} title={j.title} sub={j.cities.join('、') || '城市未写明'} value={<b className="num">{j.salary}</b>} />)}</section><p className="note">这家有 {paid.length} 个在招岗位写明了薪资，来自官网，比网友说法可靠。</p></Section>}
    {old && groups.map(([k, name]) => old[k].length > 0 && <Section key={k} title={name}><section className="card points">{old[k].map((x, i) => <p key={i}>{x.t}<span className="refs">{x.s.map(n => old.sources[n - 1] && <a key={n} href={old.sources[n - 1].url} target="_blank" rel="noopener noreferrer" aria-label={'来源 ' + n + '：' + old.sources[n - 1].title}>{n}</a>)}</span></p>)}</section></Section>)}
    {any && <p className="note">没出现的栏目，是这次没搜到可靠内容，不代表没有问题。{localDate(old.at)} 整理。网友说法有情绪和时效，薪资以面试时谈的和合同为准。</p>}
    {old && <Section title={any ? '来源' : '搜到的网页'}><section className="list flat">{old.sources.map((s, i) => <a key={s.url} className="row" style={{ alignItems: 'flex-start' }} href={s.url} target="_blank" rel="noopener noreferrer"><span className="t"><b className="clamp2">{i + 1}. {s.title}</b><small>{s.topic} · {s.host}</small>{!any && <small className="clamp4">{s.text}</small>}</span><ExternalLink size={16} color="var(--ink3)" /></a>)}</section></Section>}
    <Links text={shortName(company)} /></Sheet>
}
function Links({ text }: { text: string }) {
  const { toast } = useApp(), phone = matchMedia('(pointer:coarse)').matches, copy = () => navigator.clipboard?.writeText(text).then(() => toast('已复制“' + text + '”，到那边粘贴就行'), () => { })
  return <Section title="自己再看看"><section className="list" style={{ '--inset': '67px' } as React.CSSProperties}>{platforms.filter(x => x.group !== '招聘平台').map(x => { const u = phone ? x.mobile : x.desktop; return <Row key={x.name} lead={<Avatar name={x.name} size="sm" />} title={x.name} sub={u.includes('{q}') ? '带着企业名打开' : '打开后粘贴企业名'} href={u.replace('{q}', encodeURIComponent(text))} act={copy} /> })}</section></Section>
}
