import { useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, BellRing, Check, ChevronRight, CircleHelp, ClipboardCheck, Database, Gauge, Handshake, MessageCircle, Mic, NotebookPen, Star } from 'lucide-react'
import { filterJobs } from '../shared/feed'
import { Avatar, Done, Row, Section, Sheet, go, localDate, useApp, useCopy } from './ui'
import { groupsOf, useFeed, useMatches, useVisible, type Hit } from './feed'
import { JobRow, JobSheet, PickCard, fromJob, fromPosting, type View } from './job'
import { Agenda, TrackSheet, openTrack, upcoming } from './track'
import { openJobs } from './jobs'
import { countStops, nudgeText, stopNames, stops, todos, type Todo } from './plan'
import { P, now } from './storage'
import { FIT, kindsOf, wants } from '../shared/match'

const why = (h: Hit) => { const best = [...h.score.parts].filter(p => p.got >= p.full * .6).sort((a, b) => b.full - a.full).slice(0, 2).map(p => p.note); return best.join('；') || h.score.parts[0].note }
const spots = [[9, 70], [30, 44], [51, 62], [72, 36], [92, 22]], legs = ['M9 70C17 70 21 44 30 44', 'M30 44C39 44 43 62 51 62', 'M51 62C59 62 64 36 72 36', 'M72 36C80 36 84 22 92 22']
/** 首页签名：求职像一条路，五站是收藏、已投、笔试、面试、Offer，走到哪里就亮到哪里。 */
function Route() {
  const { data } = useApp(), n = countStops(data.personal), far = stops.reduce((m, k, i) => n[k] ? i : m, -1)
  return <div className="route"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path className="way" d={legs.join('')} />{legs.slice(0, Math.max(0, far)).map(d => <path key={d} className="went" d={d} />)}</svg>
    {stops.map((k, i) => <button key={k} className={'stop' + (n[k] ? ' on' : '')} style={{ '--x': spots[i][0] + '%', '--y': spots[i][1] + '%' } as CSSProperties} onClick={() => openTrack(k)}><i className="num">{n[k]}</i>{stopNames[k]}</button>)}</div>
}
const looks: Record<Todo['kind'], [React.ReactNode, string]> = { late: [<NotebookPen />, '#e2542f'], prepare: [<Mic />, '#7b5cf0'], offer: [<Handshake />, '#0f8f68'], next: [<ClipboardCheck />, '#2b50f0'], nudge: [<MessageCircle />, '#dd8408'], decide: [<CircleHelp />, '#1287ad'] }
function NudgeSheet({ jobId, close }: { jobId: string; close: () => void }) {
  const { data, edit } = useApp(), p = data.personal, copy = useCopy(), [text, write] = useState(() => nudgeText(p, jobId)), j = p.jobs[jobId]
  return <Sheet title="问问进度" close={close} foot={<><button className="btn soft" onClick={() => copy(text, '已复制，去发给招聘方吧')}>复制</button><Done act={() => edit(d => { const a = Object.values(d.personal.applications).find(a => a.jobId === jobId && a.stage !== 'archived'); if (a) a.nudged = now() }, '记下了，七天后还没动静会再提醒')}>我问过了</Done></>}>
    <div style={{ display: 'flex', gap: 13, alignItems: 'center' }}><Avatar name={j.company} /><div style={{ minWidth: 0 }}><h3 className="clamp1">{j.title}</h3><p className="note">{j.company}</p></div></div>
    <label className="field">可以这样问<textarea rows={6} value={text} onChange={e => write(e.target.value)} /></label>
    <section className="list flat">{j.url && <Row title="去官网看进度" sub="登录后在“我的投递”里看" href={j.url} />}</section><p className="note">超过两周没有回音，多半是没通过初筛。别只等这一家，继续投。</p></Sheet>
}
export function Today() {
  const { data } = useApp(), p = data.personal, { feed, meta, status, note } = useFeed(), { list: all, map } = useMatches(p), ok = useVisible(p), [view, open] = useState<View | null>(null), [nudge, ask] = useState(''), [track, record] = useState(''), [more, show] = useState(false)
  const hour = new Date().getHours(), body = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body, goal = !!p.preferences.roles.trim(), list = useMemo(() => all.filter(h => ok(h.job)), [all, ok])
  const fresh = useMemo(() => feed?.jobs.filter(j => j.isNew && ok(j)) ?? [], [feed, ok]), good = useMemo(() => fresh.filter(j => (map.get(j.id)?.value ?? 0) >= FIT), [fresh, map]), rest = useMemo(() => { const k = kindsOf(p.preferences.kind); return goal ? fresh.filter(j => wants(k, j.kind)).length : 0 }, [fresh, goal, p.preferences.kind])
  // 推荐优先给没收藏、没看过的；同一家企业最多两张，避免被一家刷屏。
  const picks = useMemo(() => { const n = new Map<string, number>(), seen = new Set(p.viewed); return list.slice(0, 400).filter(h => { if (p.jobs[h.job.id]) return false; const c = (n.get(h.job.company.id) ?? 0) + 1; n.set(h.job.company.id, c); return c <= 2 }).map((h, i) => [h.score.value + (h.job.isNew ? 8 : 0) - (seen.has(h.job.id) ? 30 : 0) - i / 1000, h] as const).sort((a, b) => b[0] - a[0]).slice(0, 10).map(x => x[1]) }, [list, p.jobs, p.viewed])
  const followed = fresh.filter(j => p.follows.includes(j.company.id)), gone = feed ? Object.values(p.jobs).map(j => fromPosting(j, feed)).filter(v => v.status === 'gone' && !Object.values(p.applications).some(a => a.jobId === v.id && a.stage !== 'watching')) : []
  const alerts = useMemo(() => { const g = groupsOf(p); return p.alerts.map(a => ({ a, n: filterJobs(fresh, { ...a.f, fresh: true, fit: false }, g).filter(j => !a.f.fit || (map.get(j.id)?.value ?? 0) >= FIT).length })) }, [p.alerts, p.synonyms, fresh, map])
  const steps = [{ done: goal, t: '说说你想找什么', s: '岗位、城市、社招还是校招', to: 'me/goal' }, { done: !!body, t: '放一份简历进来', s: '在本机解析，用来算匹配度', to: 'prep/resume' }, { done: Object.keys(p.jobs).length > 0, t: '收藏第一个岗位', s: '之后的进度都能记在投递页', to: 'jobs' }], left = steps.filter(s => !s.done).length
  const exported = Number(localStorage.getItem(P + 'lastExport')), stale = Object.keys(p.applications).length + Object.keys(p.revisions).length > 2 && (!exported || Date.now() - exported > 14 * 86400000), plan = todos(p), agenda = upcoming(p).filter(a => !plan.some(t => t.id === a.id))
  const doTodo = (t: Todo) => t.kind === 'nudge' ? ask(t.jobId) : t.kind === 'late' || t.kind === 'next' ? record(t.jobId) : t.kind === 'offer' ? openTrack('offer') : t.jobId ? open(fromPosting(p.jobs[t.jobId], feed)) : openTrack('saved')
  const count = (goal ? good : fresh).length
  return <main className="page"><header className="hello"><small>{new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</small><h1>{hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好'}{body?.name && '，' + body.name.trim().slice(0, 6)}</h1></header>
    <section className="voyage"><div className="lead"><div><small>{!feed ? status === 'loading' ? '正在取今天的岗位' : '岗位还没更新到' : goal ? '近三天新上，适合你的' : '近三天新上的岗位'}</small><strong className="num">{feed ? count.toLocaleString() : '—'}<em>个</em></strong></div><button className="go" onClick={() => openJobs(goal ? { fresh: count > 0, fit: true } : { fresh: count > 0 }, goal ? 'match' : 'time')}>{goal && feed && !count ? '看合适的' : '去看看'}<ChevronRight size={17} /></button></div>
      <Route /><p className="note">{meta ? '来自 ' + meta.ok + ' 家企业官网，' + localDate(meta.at) + ' 更新' : status === 'error' ? '网络不通，稍后会自动再试' : '每天早上从企业官网自动更新'}{note && '。' + note}</p>{goal && rest > count && <button className="all" onClick={() => openJobs({ fresh: true }, 'match')}>看全部 {rest.toLocaleString()} 个新上<ChevronRight size={16} /></button>}</section>
    {goal && p.preferences.years < 0 && kindsOf(p.preferences.kind).every(k => k === '社招') && <section className="list"><Row icon={<Gauge />} color="#dd8408" title="填上工作年限" sub="填了才能分清哪些岗位经验够，推荐会准很多" act={() => go('me/goal')} /></section>}
    <div className="cols"><div>
      {left > 0 && <section className="card"><h2>{left === 3 ? '三步开始' : '还差 ' + left + ' 步'}</h2><div className="steps">{steps.map((s, i) => <button key={s.t} className={'step' + (s.done ? ' done' : '')} disabled={s.done} onClick={() => go(s.to)}><span className="n">{s.done ? <Check size={18} strokeWidth={3} /> : i + 1}</span><span className="t"><b>{s.t}</b>{!s.done && <small>{s.s}</small>}</span>{!s.done && <ArrowRight size={19} color="var(--accent)" />}</button>)}</div></section>}
      {plan.length > 0 && <Section title="今天要做的" more={plan.length > 4 ? more ? '收起' : '全部 ' + plan.length + ' 件' : undefined} act={() => show(!more)}><section className="list">{plan.slice(0, more ? 99 : 4).map(t => <Row key={t.kind + t.id} icon={looks[t.kind][0]} color={looks[t.kind][1]} title={t.title} sub={t.sub} act={() => doTodo(t)} />)}</section></Section>}
      {agenda.length > 0 && <Section title="接下来" more="全部" act={() => go('track')}><Agenda limit={3} skip={plan.map(t => t.id)} /></Section>}
      {picks.length > 0 && <Section title="为你挑的" more="全部" act={() => openJobs({}, 'match')}><div className="deck">{picks.map(h => <PickCard key={h.job.id} job={h.job} score={h.score.value} why={why(h)} open={() => open(fromJob(h.job))} />)}</div></Section>}
      {goal && feed && !picks.length && <section className="card stack tight"><h3>暂时没有特别匹配的</h3><p className="muted">可以放宽城市，或给岗位多写几个叫法。</p><button className="btn soft" onClick={() => go('me/goal')}>调整目标</button></section>}
      {!goal && fresh.length > 0 && <Section title="刚刚上新" more="全部" act={() => openJobs({ fresh: true })}><section className="list">{fresh.slice(0, 5).map(j => <JobRow key={j.id} job={j} open={() => open(fromJob(j))} />)}</section></Section>}</div><div>
      {alerts.length > 0 && <Section title="订阅的搜索"><section className="list">{alerts.map(({ a, n }) => <Row key={a.id} icon={<BellRing />} color={n ? '#2b50f0' : '#838ca0'} title={a.name} sub={n ? '近三天新上 ' + n + ' 个' : '近三天没有新的'} act={() => openJobs(a.f, a.f.fit ? 'match' : 'time')} />)}</section></Section>}
      {followed.length > 0 && <Section title="关注的企业上新"><section className="list">{followed.slice(0, 4).map(j => <JobRow key={j.id} job={j} score={map.get(j.id)} open={() => open(fromJob(j))} />)}</section></Section>}
      {gone.length > 0 && <Section title="收藏的岗位下线了"><section className="list" style={{ '--inset': '67px' } as CSSProperties}>{gone.slice(0, 4).map(v => <Row key={v.id} lead={<Avatar name={v.company} size="sm" />} title={v.title} sub={v.company} act={() => open(v)} />)}</section></Section>}
      {feed && <Section title="上新最多的企业" more="全部" act={() => go('jobs')}><section className="list" style={{ '--inset': '67px' } as CSSProperties}>{[...feed.companies].filter(c => !p.skipCompanies.some(x => x.id === c.id)).sort((a, b) => b.fresh - a.fresh || b.count - a.count).slice(0, 5).map(c => <Row key={c.id} lead={<Avatar name={c.n} size="sm" />} title={c.n} sub={c.i + (c.fresh ? ' · 近三天新上 ' + c.fresh : '')} value={<span className="num">{c.count}</span>} act={() => openJobs({ company: c.id, text: '' })} />)}</section></Section>}
      {stale && <section className="list"><Row icon={<Database />} color="#dd8408" title="该备份一次了" sub="资料只存在这台设备上" act={() => go('me/backup')} /></section>}
      {feed && !p.follows.length && goal && <section className="list"><Row icon={<Star />} color="#dd8408" title="关注几家想去的企业" sub="它们上新时会显示在这里" act={() => go('jobs')} /></section>}</div></div>
    {view && <JobSheet view={view} close={() => open(null)} />}{nudge && <NudgeSheet jobId={nudge} close={() => ask('')} />}{track && <TrackSheet jobId={track} close={() => record('')} />}
  </main>
}
