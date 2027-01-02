import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Bookmark, Building2, Check, ChevronDown, ExternalLink, FileText, Flag, MessageCircleHeart, Mic, Pencil, Share2, EyeOff, Sparkles, Star, Telescope } from 'lucide-react'
import { MAX_AGE, type Company, type Feed, type Job } from '../shared/feed'
import { score, target, tier, type Score } from '../shared/match'
import { clean, dayOf, dayToDate, degrees, familyOf, skillsOf, type Family } from '../shared/text'
import { Done, Avatar, useCopy, useLeave, Field, Meter, Ring, Row, Sheet, ago, useApp, hueOf, go } from './ui'
import { detailText, flagList, flagsOf, scamOf } from '../shared/jd'
import { ResearchSheet } from './research'
import { groupsOf, resumeForAi, resumeText, useDetail, useFeed, useMatches } from './feed'
import { now, stages, type Person, type Posting } from './storage'
import { TrackSheet } from './track'
import { AddJob } from './jobs'
import { PracticeSheet, startPractice } from './prep'
import { AiSheet } from './assist'
import { prompts } from './ai'

/** 官网采集的岗位、手动添加的岗位，用同一种视图展示。 */
export type View = {
  id: string; title: string; company: string; companyId: string; cities: string[]; kind: string; degree: number; years: number; tags: string[]; family: Family; salary: string; flags: number
  url: string; posted: number; seen: number; desc: string; source: string; live: Job | null; status: 'open' | 'gone' | 'old' | 'manual'
}
export const yearsText = (n: number, kind = '') => n < 0 ? '未写明' : n === 0 ? kind === '社招' ? '不限' : '应届可投' : n + ' 年起'
export const fromJob = (j: Job): View => ({
  id: j.id, title: j.title, company: j.company.n, companyId: j.company.id, cities: j.cities, kind: j.kind, degree: j.degree, years: j.years, tags: j.tags, family: j.family, salary: j.salary, flags: j.flags,
  url: j.url, posted: j.posted, seen: j.seen, desc: '', source: '企业官网', live: j, status: 'open',
})
export function fromPosting(p: Posting, feed: Feed | null): View {
  const live = feed?.byId.get(p.id)
  if (live) return { ...fromJob(live), desc: p.description }
  const company = feed?.companies.find(c => c.src + '/' + c.id === p.id.split('/').slice(0, 2).join('/'))
  const text = p.title + '\n' + p.description
  return {
    id: p.id, title: p.title, company: p.company, companyId: p.companyId, cities: p.city.split(/[、,，]/).filter(Boolean), kind: p.kind || '其他',
    degree: Math.max(0, degrees.indexOf(p.education)), years: p.experience.includes('应届') ? 0 : Number(p.experience.match(/\d+/)?.[0] ?? -1), tags: p.tags ?? skillsOf(text).slice(0, 12), family: familyOf(p.title), salary: p.salary, flags: flagsOf(p.title, p.description),
    url: p.url, posted: Date.parse(p.date) ? dayOf(Date.parse(p.date)) : 0, seen: 0, desc: p.description, source: p.source, live: null,
    // 只有在这家企业本次采集完整时，才敢说岗位已下线。发布太久的岗位不再收录，官网可能还挂着。
    status: company?.s === 'ok' ? Date.parse(p.date) && dayOf(Date.now()) - dayOf(Date.parse(p.date)) > MAX_AGE ? 'old' : 'gone' : 'manual',
  }
}
export function toPosting(v: View): Posting {
  return {
    id: v.id, company: v.company, companyId: v.companyId, title: v.title, city: v.cities.join('、'), url: v.url, source: v.source, verified: !!v.live, date: v.posted ? dayToDate(v.posted).toISOString() : '',
    salary: v.salary, education: v.degree ? degrees[v.degree] : '', experience: v.years < 0 ? '' : v.years ? v.years + '年以上' : '应届可投', captured: now(), description: v.desc, kind: v.kind, tags: v.tags,
  }
}
export function ensureSaved(p: Person, v: View) {
  p.companies[v.companyId] ??= { id: v.companyId, name: v.company, official: v.live?.company.official ?? '', industry: v.live?.company.i ?? '', notes: '' }
  p.jobs[v.id] ??= toPosting(v)
}
export const activeOf = (p: Person, jobId: string) => Object.values(p.applications).find(a => a.jobId === jobId && a.stage !== 'archived')

export function JobRow({ job, score: s, open }: { job: Job; score?: Score; open: () => void }) {
  const { data } = useApp(), a = activeOf(data.personal, job.id), old = data.personal.viewed.includes(job.id)
  return <button className={'row job' + (old ? ' old' : '')} onClick={open}><Avatar name={job.company.n} />
    <span className="t"><b className="clamp2">{job.isNew && !old && <i className="dot-new" aria-label="新上" />}{job.title}</b><small className="clamp1">{job.company.n} · {job.cities.slice(0, 3).join('、') || '城市未写明'}{job.cities.length > 3 && ' 等'}</small>
      <span className="tags">{a ? <i className="tag green">{stages[a.stage]}</i> : data.personal.jobs[job.id] && <i className="tag blue">已收藏</i>}{job.kind !== '其他' && <i className="tag">{job.kind}</i>}{job.degree > 0 && <i className="tag">{degrees[job.degree]}</i>}{job.years > 0 && <i className="tag">{job.years} 年起</i>}{s?.block.map(t => <i className="tag red" key={t}>{t}</i>)}{flagList(job.flags).map(t => <i className="tag amber" key={t}>{t}</i>)}</span>{job.tags.length > 0 && <small className="clamp1 want">要求 {job.tags.slice(0, 5).join('、')}</small>}</span>
    <span className="side">{job.salary && <b className="pay num">{job.salary}</b>}{s && <Ring v={s.value} />}<small className="note num">{ago(dayOf(Date.now()) - (job.posted || job.seen))}</small></span></button>
}
export function PickCard({ job, score: s, why, open }: { job: Job; score: number; why: string; open: () => void }) {
  const [a] = hueOf(job.company.n), [, b] = hueOf(job.family + job.title)
  return <button className="pick" style={{ '--a': a, '--b': b } as CSSProperties} onClick={open}><span className="top"><Avatar name={job.company.n} /><Ring v={s} size="" /></span>
    <span><h3 className="clamp2">{job.title}</h3><span className="note clamp1">{job.company.n}</span></span>
    <span className="tags">{job.cities.slice(0, 2).map(c => <i className="tag" key={c}>{c}</i>)}{job.kind !== '其他' && <i className="tag">{job.kind}</i>}{job.isNew && <i className="tag blue">新上</i>}</span><span className="why clamp2">{why}</span></button>
}

export function JobSheet({ view: v, close }: { view: View; close: () => void }) {
  const { data, edit } = useApp(), p = data.personal, saved = p.jobs[v.id], app = activeOf(p, v.id)
  const { feed } = useFeed()
  const [panel, show] = useState<'' | 'track' | 'company' | 'practice' | 'ai' | 'desc' | 'research' | 'hello' | 'skip' | 'edit'>(''), [went, visited] = useState(false), [session, begin] = useState(''), [desc, write] = useState(saved?.description ?? v.desc)
  const goal = useMemo(() => target(p.preferences, resumeText(p), groupsOf(p)), [p])
  const more = useDetail(v.live), d = more.d, official = d ? detailText(d) : ''
  const full = { ...v, desc: official || saved?.description || v.desc, tags: v.tags.length ? v.tags : skillsOf(saved?.description ?? '') }
  const s = score({ hay: clean(v.title), title: v.title, cities: v.cities, kind: (['社招', '校招', '实习'].includes(v.kind) ? v.kind : '其他') as Job['kind'], degree: v.degree, years: v.years, tags: full.tags, salary: v.salary }, goal)
  // 记下看过，列表里会变淡、推荐里靠后
  useEffect(() => { if (v.live && !p.viewed.includes(v.id)) edit(d => { d.personal.viewed = [...d.personal.viewed, v.id].slice(-2000) }, '') }, [v.id])
  const draft = p.drafts[v.id], mine = () => ({ job: jobText(full), mine: '\n\n【我的简历】\n' + (resumeForAi(p) || '（还没有填写简历）') }), flags = flagList(v.flags || (official ? flagsOf(v.title, official) : 0)), scam = v.live ? [] : scamOf(full.desc), { toast } = useApp(), copy = useCopy()
  const keep = (k: 'resume' | 'hello') => (text: string) => { edit(d => { ensureSaved(d.personal, full); d.personal.drafts[v.id] = { ...d.personal.drafts[v.id], id: v.id, [k]: { at: now(), text } } }, '') }
  const send = async () => {
    const text = [v.company + ' ' + v.title, [v.cities.slice(0, 3).join('、'), v.kind !== '其他' && v.kind, v.degree && degrees[v.degree], v.years > 0 && yearsText(v.years), v.salary].filter(Boolean).join(' · '), v.url].filter(Boolean).join('\n')
    if (navigator.share && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ text }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
    copy(text, '岗位信息已复制，粘贴发给对方就行')
  }
  const today = dayOf(Date.now()), follow = p.follows.includes(v.companyId)
  const toggle = () => edit(d => {
    const w = d.personal
    if (!saved) return ensureSaved(w, full)
    if ([...Object.values(w.applications), ...Object.values(w.offers)].some(x => x.jobId === v.id)) throw Error('这个岗位已有投递或 Offer 记录，不能取消收藏')
    delete w.jobs[v.id]
  }, saved ? '已取消收藏' : '已收藏')
  const track = () => { if (saved || edit(d => ensureSaved(d.personal, full), '')) show('track') }
  const practice = () => { let id = ''; if (edit(d => { ensureSaved(d.personal, full); id = startPractice(d.personal, full) }, '')) { begin(id); show('practice') } }
  return <Sheet title={v.company} close={close} tall extra={<button className="icon-btn glass" aria-label="收藏" aria-pressed={!!saved} onClick={toggle}><Bookmark size={20} /></button>}
    foot={v.url ? went && !app ? <><button className="btn soft" onClick={track}><Check size={19} />投好了，记一笔</button><a className="btn fill" href={v.url} target="_blank" rel="noopener noreferrer">再打开官网</a></>
      : <a className="btn fill" href={v.url} target="_blank" rel="noopener noreferrer" onClick={() => visited(true)}>{v.live ? '去官网投递' : '打开原链接'}<ExternalLink size={18} /></a> : undefined}>
    <div className="hero"><Avatar name={v.company} size="xl" /><h1>{v.title}</h1><p className="muted">{v.company}{v.live && ' · ' + v.live.company.i}</p>
      <div className="tags">{v.status === 'open' ? <span className="tag green">官网在招</span> : v.status === 'gone' ? <span className="tag red">官网已下线</span> : v.status === 'old' ? <span className="tag amber">长期未更新</span> : <span className="tag">手动添加</span>}{v.live?.isNew && <span className="tag blue">新上</span>}{app && <span className="tag violet">{stages[app.stage]}</span>}</div></div>
    <div className="facts"><div><small>城市</small><b className="clamp2">{v.cities.slice(0, 2).join('、') || '未写明'}</b></div><div><small>类型</small><b>{v.kind === '其他' ? '未写明' : v.kind}</b></div><div><small>学历</small><b>{v.degree ? degrees[v.degree] : '未写明'}</b></div><div><small>经验</small><b>{yearsText(v.years, v.kind)}</b></div></div>
    {(v.salary || d && (d.count || d.dept || d.place || d.type || d.perks)) && <section className="list flat">{([['薪资', v.salary], ['招聘人数', d?.count ? d.count + ' 人' : ''], ['部门', d?.dept], ['职位类别', d?.type], ['工作地址', d?.place || (v.cities.length > 2 ? v.cities.join('、') : '')], ['福利', d?.perks]] as const).filter(x => x[1]).map(([k, t]) => <div className="row fact" key={k}><small>{k}</small><b>{t}</b></div>)}</section>}
    {flags.length > 0 && <section className="card heads"><b>留意：{flags.join('、')}</b><p className="note">官网的职责或要求里提到了，面试时问清楚频率、补贴和合同主体。</p></section>}
    {scam.length > 0 && <section className="card heads"><b className="bad">描述里出现了“{scam.join('”“')}”</b><p className="note">正规招聘不收费、不扣证件，请先核实这家公司。</p></section>}
    {more.status === 'loading' && <div className="skel" role="status" aria-label="正在取岗位要求" style={{ height: 150 }} />}
    {more.status === 'error' && <section className="card stack tight"><p className="muted">岗位要求没取到，可能是网络不稳。</p><button className="btn small soft" onClick={more.retry}>再试一次</button></section>}
    {d ? <>{d.need && <Fold title="任职要求" text={d.need} />}{d.duty && <Fold title="岗位职责" text={d.duty} />}</> : full.desc && more.status !== 'loading' && <Fold title="职位描述" text={full.desc} />}
    {more.status === 'none' && v.live && !full.desc && <p className="note">这家官网的列表里没有写要求，点下面“去官网投递”可以看原文。</p>}
    <section className="list"><Row icon={<Telescope />} color="#1287ad" title="调研这家企业" sub={p.research[v.company] ? '已调研过，点开查看' : '薪资、待遇、口碑、面试，点了才会去搜'} act={() => show('research')} /></section>
    {s ? <section className="card stack"><div style={{ display: 'flex', gap: 16, alignItems: 'center' }}><Ring v={s.value} size="xl" /><div><h2>{s.block.length ? s.block.join('，') : tier(s.value)}</h2><p className="note">按你的目标和主简历在本机计算，每一项都写明依据。</p></div></div>{s.parts.map(x => <Meter key={x.name} name={x.name} value={x.got} full={x.full} note={x.note} good={x.got >= x.full * .8} />)}{s.ask.length > 0 && <p className="note" style={{ color: 'var(--amber)' }}>还没法核对：{s.ask.join('；')}。</p>}{(s.ask.length > 0 || !goal.cities.length || !goal.skills.size) && <button className="btn small soft" onClick={() => go(goal.cities.length && !s.ask.length ? 'prep/resume' : 'me/goal')}>{goal.cities.length && !s.ask.length ? '放一份简历，再算技能' : '补全目标，算得更准'}</button>}</section>
      : <section className="list"><Row icon={<Flag />} title="看看这个岗位适不适合你" sub="先设置求职目标，就能算匹配度" act={() => go('me/goal')} /></section>}
    {full.tags.length > 0 && <section className="sect"><header><h2>岗位要的技能</h2></header><div className="tags">{full.tags.map(t => <span className={'tag' + (goal.skills.has(t) ? ' green' : '')} key={t}>{goal.skills.has(t) && <Check size={13} />}{t}</span>)}</div>{goal.skills.size > 0 && s && s.lack.length > 0 && <p className="note">灰色的几项简历里没写到。会就补进简历，不会就提前准备怎么说。</p>}</section>}
    <section className="list"><Row icon={<Flag />} color="#1fa862" title={app ? '更新投递进度' : '记录投递'} value={app ? stages[app.stage] : undefined} act={track} /><Row icon={<Mic />} color="#7b5cf0" title="按这个岗位练面试" act={practice} /><Row icon={<Sparkles />} color="#e2542f" title="AI 看看简历怎么改" sub={draft?.resume ? '上次的建议已保存，点开查看' : '对照岗位找差距，给出可替换的句子'} act={() => show('ai')} /><Row icon={<MessageCircleHeart />} color="#d63a72" title="写打招呼和自我介绍" sub={draft?.hello ? '已经写好，点开复制' : '打招呼、投递邮件、一分钟自我介绍'} act={() => show('hello')} />
      {saved && v.status === 'manual' && !v.live && !/^(?:beisen|tencent)\//.test(v.id) && <Row icon={<Pencil />} color="#4a5a7c" title="修改岗位信息" sub="企业、名称、城市、薪资、要求、链接" act={() => show('edit')} />}
      {!official && !(saved && v.status === 'manual') && <Row icon={<FileText />} color="#4a5a7c" title={full.desc ? '修改职位描述' : '补上职位描述'} sub="从官网复制过来，匹配和出题会更准" act={() => show('desc')} />}</section>
    {v.live && <section className="list"><Row icon={<Building2 />} title={v.company + '的全部岗位'} value={v.live.company.count + ' 个'} act={() => show('company')} /><Row icon={<Star />} color="#dd8408" title={follow ? '已关注这家企业' : '关注这家企业'} sub="有新岗位时在今日页提醒" act={() => edit(d => { const w = d.personal; w.follows = follow ? w.follows.filter(x => x !== v.companyId) : [...w.follows, v.companyId] }, follow ? '已取消关注' : '已关注')}><span className={'pill'}>{follow ? '取消' : '关注'}</span></Row></section>}
    <section className="list"><Row icon={<Share2 />} color="#1287ad" title="发给家人朋友看看" sub="把岗位信息和链接发给信得过的人，帮你参谋" act={() => void send()} />{v.live && !app && <Row icon={<EyeOff />} color="#838ca0" title="不合适，以后不看" act={() => show('skip')} />}</section>
    <p className="note">{v.posted ? (v.live?.company.src === 'tencent' ? '官网更新于 ' : '官网发布于 ') + ago(today - v.posted) + '。' : ''}{v.seen ? '职途首次发现于 ' + ago(today - v.seen) + '。' : ''}{v.live && feed ? '信息来自企业官网公开列表，' + new Date(feed.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 更新，以官网为准。' : '来源：' + v.source}</p>
    {panel === 'track' && <TrackSheet jobId={v.id} preset={went && !app ? 'applied' : undefined} close={() => show('')} />}
    {panel === 'research' && <ResearchSheet company={v.company} role={v.title.replace(/[（(【\[].*?[）)】\]]/g, '').trim().slice(0, 24)} close={() => show('')} />}
    {panel === 'company' && v.live && <CompanySheet company={v.live.company} close={() => show('')} />}
    {panel === 'practice' && <PracticeSheet id={session} close={() => show('')} />}
    {panel === 'ai' && <AiSheet title="简历修改建议" system={prompts.resume} last={draft?.resume} make={mine} done={keep('resume')} close={() => show('')} />}
    {panel === 'hello' && <AiSheet title="打招呼和自我介绍" system={prompts.hello} last={draft?.hello} make={mine} done={keep('hello')} close={() => show('')} />}
    {panel === 'edit' && <AddJob jobId={v.id} close={() => { show(''); close() }} />}
    {panel === 'skip' && <Sheet title="不想再看到" close={() => show('')}><SkipRows view={v} done={() => { close(); toast('已隐藏，可以在“我的 → 不想看的”里恢复') }} /></Sheet>}
    {panel === 'desc' && <Sheet title="职位描述" close={() => show('')} foot={<Done act={() => edit(d => { ensureSaved(d.personal, v); const j = d.personal.jobs[v.id]; j.description = desc.trim(); if (!v.live) j.tags = skillsOf(v.title + '\n' + desc).slice(0, 12) })}><Pencil size={18} />保存</Done>}><Field name="粘贴职位描述" area rows={14} value={desc} on={write} placeholder="在官网长按复制职责和要求，粘贴到这里。只存在你的手机上。" /></Sheet>}
  </Sheet>
}
function SkipRows({ view: v, done }: { view: View; done: () => void }) {
  const { edit } = useApp(), leave = useLeave(), hide = (fn: Parameters<typeof edit>[0]) => { if (edit(fn, '')) { leave(); done() } }
  return <><p className="muted">隐藏后不再出现在列表和推荐里，随时可以恢复。</p><section className="list flat"><Row title="只隐藏这个岗位" sub={v.title} act={() => hide(d => { d.personal.skips = [...new Set([...d.personal.skips, v.id])].slice(-5000) })} /><Row title={'不看 ' + v.company + ' 的所有岗位'} act={() => hide(d => { if (!d.personal.skipCompanies.some(c => c.id === v.companyId)) d.personal.skipCompanies.push({ id: v.companyId, name: v.company }); d.personal.follows = d.personal.follows.filter(x => x !== v.companyId) })} /></section></>
}
function Fold({ title, text }: { title: string; text: string }) {
  const long = text.length > 420 || text.split('\n').length > 12, [open, set] = useState(!long)
  return <section className="sect"><header><h2>{title}</h2></header><section className="card jd"><p className={'pre' + (open ? '' : ' fold')}>{text}</p>{!open && <button className="more" onClick={() => set(true)}>展开全部<ChevronDown size={17} /></button>}</section></section>
}
export const jobText = (v: Pick<View, 'title' | 'company' | 'cities' | 'kind' | 'degree' | 'years' | 'tags' | 'desc'>) =>
  '【目标岗位】\n' + [v.company + ' ' + v.title, v.cities.join('、'), v.kind, v.degree ? degrees[v.degree] : '', v.years > 0 ? v.years + ' 年经验' : ''].filter(Boolean).join(' · ') + (v.tags.length ? '\n技能：' + v.tags.join('、') : '') + (v.desc ? '\n职位描述：\n' + v.desc.slice(0, 6000) : '')

export function CompanySheet({ company: c, close }: { company: Company; close: () => void }) {
  const { feed } = useFeed(), { data, edit } = useApp(), { map } = useMatches(data.personal), [view, open] = useState<View | null>(null), [n, more] = useState(40), [dig, research] = useState(false)
  const jobs = useMemo(() => (feed?.jobs ?? []).filter(j => j.company.id === c.id).sort((a, b) => (map.get(b.id)?.value ?? 0) - (map.get(a.id)?.value ?? 0)), [feed, c, map])
  const follow = data.personal.follows.includes(c.id), max = Math.max(1, ...c.spark.map(x => x[1])), today = dayOf(Date.now())
  const week = c.log.filter(x => today - x[0] < 7), added = week.reduce((s, x) => s + x[1], 0), gone = week.reduce((s, x) => s + x[2], 0)
  return <Sheet title={c.n} close={close} tall extra={<button className="icon-btn glass" aria-label="关注企业" aria-pressed={follow} onClick={() => edit(d => { const w = d.personal; w.follows = follow ? w.follows.filter(x => x !== c.id) : [...w.follows, c.id] }, follow ? '已取消关注' : '已关注，有新岗位会提醒')}><Star size={20} /></button>}>
    <div className="hero"><Avatar name={c.n} size="xl" /><h1>{c.n}</h1><p className="muted">{c.i}</p></div>
    <div className="facts"><div><small>在招</small><b className="num">{c.count}</b></div><div><small>近三天新上</small><b className="num">{c.fresh}</b></div><div><small>七天新增</small><b className="num">{c.log.length ? added : '—'}</b></div><div><small>七天下线</small><b className="num">{c.log.length ? gone : '—'}</b></div></div>
    <section className="list"><Row icon={<Telescope />} color="#1287ad" title="调研这家企业" sub={data.personal.research[c.n] ? '已调研过，点开查看' : '薪资、待遇、口碑、面试，点了才会去搜'} act={() => research(true)} /></section>{dig && <ResearchSheet company={c.n} close={() => research(false)} />}
    {c.spark.length > 2 && <section className="card stack tight"><h3>在招数量变化</h3><div className="spark" role="img" aria-label={'从 ' + c.spark[0][1] + ' 个到 ' + c.spark.at(-1)![1] + ' 个'}>{c.spark.map(([d, v]) => <i key={d} style={{ '--v': v * 100 / max } as CSSProperties} />)}</div></section>}
    {c.s === 'ok' && c.c > c.count && <p className="note">官网共列出 {c.c} 个，其中 {c.c - c.count} 个太久没更新或没取到，没有收录。</p>}
    {c.s !== 'ok' && <p className="note">{c.s === 'partial' ? '官网共 ' + c.c + ' 个岗位，这次没有取全，完整列表请看官网。' : c.drop ? '官网这次给的岗位突然少了一大半，先显示上次的，明天再核对。' : '最近一次更新没连上官网，显示的是上次的结果。'}</p>}
    <section className="list"><Row icon={<ExternalLink />} title="打开招聘官网" sub={new URL(c.official).hostname} href={c.official} /></section>
    <section className="list">{jobs.slice(0, n).map(j => <JobRow key={j.id} job={j} score={map.get(j.id)} open={() => open(fromJob(j))} />)}</section>
    {jobs.length > n && <button className="btn soft wide" onClick={() => more(n + 60)}>再看 {Math.min(60, jobs.length - n)} 个</button>}
    {view && <JobSheet view={view} close={() => open(null)} />}
  </Sheet>
}
