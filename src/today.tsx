import { useMemo, useState } from 'react'
import { ArrowRight, Check, Database, Star } from 'lucide-react'
import { Avatar, Row, Section, go, localDate, useApp } from './ui'
import { useFeed, useMatches, type Hit } from './feed'
import { JobRow, JobSheet, PickCard, fromJob, fromPosting, type View } from './job'
import { Agenda, upcoming } from './track'
import { openJobs } from './jobs'
import { P } from './storage'

export const skyOf = (h: number) => h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'
/** 首页签名：随时间变化的天空，一条路通向远处。 */
function Sky() {
  return <div className="sky" aria-hidden><div className="orb" /><svg viewBox="0 0 440 430" preserveAspectRatio="none"><path className="r1" d="M0 118C62 66 112 92 168 112S300 40 372 82 420 104 440 98V430H0Z" /><path className="r2" d="M0 176C84 128 150 186 236 160S374 122 440 154V430H0Z" /><path className="road" strokeWidth="2.5" d="M286 152C268 160 306 168 288 178" /><path className="road" strokeWidth="6" d="M288 178C254 192 330 202 296 222" /><path className="r3" d="M0 250C110 206 206 252 304 228S404 214 440 226V430H0Z" /><path className="road" strokeWidth="13" d="M296 226C226 250 352 278 262 318" /><path className="road" strokeWidth="26" d="M262 318C196 346 300 380 220 430" /></svg></div>
}
const why = (h: Hit) => { const best = [...h.score.parts].filter(p => p.got >= p.full * .6).sort((a, b) => b.full - a.full).slice(0, 2).map(p => p.note); return best.join('；') || h.score.parts[0].note }
export function Today() {
  const { data } = useApp(), p = data.personal, { feed, meta, status, note } = useFeed(), { list, map } = useMatches(p), [view, open] = useState<View | null>(null)
  const hour = new Date().getHours(), body = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body, goal = !!p.preferences.roles.trim()
  const fresh = useMemo(() => feed?.jobs.filter(j => j.isNew) ?? [], [feed]), good = useMemo(() => fresh.filter(j => (map.get(j.id)?.value ?? 0) >= 60), [fresh, map])
  // 推荐优先给没收藏过的；同一家企业最多两张，避免被一家刷屏。
  const picks = useMemo(() => { const n = new Map<string, number>(); return list.slice(0, 400).filter(h => { if (p.jobs[h.job.id]) return false; const c = (n.get(h.job.company.id) ?? 0) + 1; n.set(h.job.company.id, c); return c <= 2 }).map((h, i) => [h.score.value + (h.job.isNew ? 8 : 0) - i / 1000, h] as const).sort((a, b) => b[0] - a[0]).slice(0, 10).map(x => x[1]) }, [list, p.jobs])
  const followed = fresh.filter(j => p.follows.includes(j.company.id)), gone = feed ? Object.values(p.jobs).map(j => fromPosting(j, feed)).filter(v => v.status === 'gone' && !Object.values(p.applications).some(a => a.jobId === v.id && a.stage !== 'watching')) : []
  const steps = [{ done: goal, t: '说说你想找什么', s: '岗位、城市、校招还是社招', to: 'me/goal' }, { done: !!body, t: '放一份简历进来', s: '在本机解析，用来算匹配度', to: 'prep/resume' }, { done: Object.keys(p.jobs).length > 0, t: '收藏第一个岗位', s: '之后的进度都能记在投递页', to: 'jobs' }], left = steps.filter(s => !s.done).length
  const exported = Number(localStorage.getItem(P + 'lastExport')), stale = Object.keys(p.applications).length + Object.keys(p.revisions).length > 2 && (!exported || Date.now() - exported > 14 * 86400000), agenda = upcoming(p)
  return <main className="page"><Sky /><header className="hello"><small>{new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</small><h1>{hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 13 ? '中午好' : hour < 18 ? '下午好' : '晚上好'}{body?.name && '，' + body.name.trim().slice(0, 6)}</h1></header>
    <section className="big glass"><div className="lead"><small>{!feed ? status === 'loading' ? '正在取今天的岗位' : '岗位还没更新到' : goal ? '近三天新上，适合你的' : '近三天新上的岗位'}</small><strong className="num">{feed ? (goal ? good : fresh).length.toLocaleString() : '—'}<em>个</em></strong></div>
      <div className="trio"><button onClick={() => openJobs({}, goal ? 'match' : 'time')}><b className="num">{goal ? list.length.toLocaleString() : feed?.jobs.length.toLocaleString() ?? '—'}</b><span>{goal ? '在招且匹配' : '全部在招'}</span></button><button onClick={() => openJobs({ fresh: true })}><b className="num">{feed ? fresh.length.toLocaleString() : '—'}</b><span>全部新上</span></button><button onClick={() => go('track')}><b className="num">{Object.values(p.applications).filter(a => !['watching', 'archived'].includes(a.stage)).length}</b><span>投递中</span></button></div>
      <p className="note" style={{ color: 'inherit', opacity: .78 }}>{meta ? '来自 ' + meta.ok + ' 家企业官网，' + localDate(meta.at) + ' 更新' : status === 'error' ? '网络不通，稍后会自动再试' : '每天早上从企业官网自动更新'}{note && '。' + note}</p></section>
    <div className="cols"><div>
      {agenda.length > 0 && <Section title="接下来" more="全部" act={() => go('track')}><Agenda limit={3} /></Section>}
      {left > 0 && <section className="card"><h2>{left === 3 ? '三步开始' : '还差 ' + left + ' 步'}</h2><div className="steps">{steps.map((s, i) => <button key={s.t} className={'step' + (s.done ? ' done' : '')} disabled={s.done} onClick={() => go(s.to)}><span className="n">{s.done ? <Check size={18} strokeWidth={3} /> : i + 1}</span><span className="t"><b>{s.t}</b>{!s.done && <small>{s.s}</small>}</span>{!s.done && <ArrowRight size={19} color="var(--accent)" />}</button>)}</div></section>}
      {picks.length > 0 && <Section title="为你挑的" more="全部" act={() => openJobs({}, 'match')}><div className="deck">{picks.map(h => <PickCard key={h.job.id} job={h.job} score={h.score.value} why={why(h)} open={() => open(fromJob(h.job))} />)}</div></Section>}
      {goal && feed && !picks.length && <section className="card stack tight"><h3>暂时没有特别匹配的</h3><p className="muted">可以放宽城市，或给岗位多写几个叫法。</p><button className="btn soft" onClick={() => go('me/goal')}>调整目标</button></section>}
      {!goal && fresh.length > 0 && <Section title="刚刚上新" more="全部" act={() => openJobs({ fresh: true })}><section className="list">{fresh.slice(0, 5).map(j => <JobRow key={j.id} job={j} open={() => open(fromJob(j))} />)}</section></Section>}</div><div>
      {followed.length > 0 && <Section title="关注的企业上新"><section className="list">{followed.slice(0, 4).map(j => <JobRow key={j.id} job={j} score={map.get(j.id)?.value} open={() => open(fromJob(j))} />)}</section></Section>}
      {gone.length > 0 && <Section title="收藏的岗位下线了"><section className="list" style={{ '--inset': '67px' } as React.CSSProperties}>{gone.slice(0, 4).map(v => <Row key={v.id} lead={<Avatar name={v.company} size="sm" />} title={v.title} sub={v.company} act={() => open(v)} />)}</section></Section>}
      {feed && <Section title="上新最多的企业" more="全部" act={() => go('jobs')}><section className="list" style={{ '--inset': '67px' } as React.CSSProperties}>{[...feed.companies].sort((a, b) => b.fresh - a.fresh || b.count - a.count).slice(0, 5).map(c => <Row key={c.id} lead={<Avatar name={c.n} size="sm" />} title={c.n} sub={c.i + (c.fresh ? ' · 近三天新上 ' + c.fresh : '')} value={<span className="num">{c.count}</span>} act={() => openJobs({ company: c.id, text: '' })} />)}</section></Section>}
      {stale && <section className="list"><Row icon={<Database />} color="#dd8408" title="该备份一次了" sub="资料只存在这台设备上" act={() => go('me/backup')} /></section>}
      {feed && !p.follows.length && goal && <section className="list"><Row icon={<Star />} color="#dd8408" title="关注几家想去的企业" sub="它们上新时会显示在这里" act={() => go('jobs')} /></section>}</div></div>
    {view && <JobSheet view={view} close={() => open(null)} />}
  </main>
}
