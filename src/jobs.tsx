import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownWideNarrow, Bell, BellRing, Building2, ChevronDown, CloudOff, Compass, Ellipsis, ExternalLink, Globe, LoaderCircle, PencilLine, SearchX, SlidersHorizontal } from 'lucide-react'
import { filterJobs, noFilter, segments, type Company, type Filter, type Job } from '../shared/feed'
import { clean, cityOf, degrees, skillsOf } from '../shared/text'
import { factsOf, salaryOf, scamOf } from '../shared/jd'
import { Again, useBase, useKept } from './kept'
import { FIT, kindsOf, rank, wants } from '../shared/match'
import { expressions } from '../shared/tavily'
import { webSearch, type WebHit } from '../shared/websearch'
import platforms from '../data/platforms.json'
import portalData from '../data/portals.json'
import bossCities from '../data/boss_cities.json'
import { Avatar, Chips, Done, Empty, Field, Page, Row, SearchBox, Section, Select, Sheet, go, useApp, useMore } from './ui'
import { groupsOf, refresh, useFeed, useMatches, useVisible } from './feed'
import { CompanySheet, JobRow, JobSheet, fromJob, yearsText, type View } from './job'
import { ResearchSheet } from './research'
import { id, now } from './storage'
import { searchSecret } from './keys'

const portals: Portal[] = portalData
type Panel = '' | 'city' | 'family' | 'filter' | 'more' | 'companies' | 'web' | 'platforms' | 'add'
let kept: { f: Filter; sort: string } = { f: noFilter, sort: '' }
/** 从今日页带条件跳进来。 */
export const openJobs = (f: Partial<Filter>, sort = 'time') => { kept = { f: { ...noFilter, ...f }, sort }; go('jobs') }

export function Jobs() {
  const { data } = useApp(), p = data.personal, { feed, status, note, busy } = useFeed(), { map, list } = useMatches(p)
  const [f, setF] = useState(kept.f), [sort, setSort] = useState(kept.sort), [panel, show] = useState<Panel>(''), [view, open] = useState<View | null>(null), [company, pick] = useState<Company | null>(null)
  useEffect(() => { kept = { f, sort } }, [f, sort])
  const goal = map.size > 0, by = sort || (goal ? 'match' : 'time'), slow = useDeferredValue(f), groups = useMemo(() => groupsOf(p), [p.synonyms])
  // 设了目标以后，没选的招聘类型默认收起，并说明收起了多少；点了上面的类型按钮就按按钮来。
  const ok = useVisible(p), skips = useMemo(() => new Set([...p.skips, ...p.skipCompanies.map(c => c.id)]), [p.skips, p.skipCompanies]), { edit } = useApp()
  const [all, setAll] = useState(false), kinds = kindsOf(p.preferences.kind), strict = goal && !f.kind && !all
  const matched = useMemo(() => feed ? filterJobs(feed.jobs, slow, groups).filter(j => !skips.has(j.id) && !skips.has(j.company.id) && (!slow.fit || !goal || (map.get(j.id)?.value ?? 0) >= FIT)) : [], [feed, slow, groups, skips, map, goal])
  const pass = useMemo(() => (j: Job) => (!strict || wants(kinds, j.kind)) && (all || ok(j)), [strict, all, ok, p.preferences.kind])
  const hidden = useMemo(() => matched.filter(j => !pass(j)).length, [matched, pass])
  const sign = (x: Partial<Filter>) => JSON.stringify([x.text, x.cities, x.families, x.industries, x.kind, x.degree, x.company, !!x.fit]), alert = p.alerts.find(a => sign(a.f) === sign(f))
  const subscribe = () => edit(d => {
    const w = d.personal
    if (alert) { w.alerts = w.alerts.filter(a => a.id !== alert.id); return }
    if (w.alerts.length >= 30) throw Error('最多订阅 30 个搜索，先去掉几个')
    const c = feed?.companies.find(c => c.id === f.company)?.n
    w.alerts.push({ id: id(), name: [f.text.trim(), c, f.cities.slice(0, 3).join('、'), f.families.slice(0, 2).join('、'), f.industries.slice(0, 2).join('、'), f.kind, f.fit && '适合我的'].filter(Boolean).join(' · ') || degrees[f.degree] + '可投', f: { ...f } })
  }, alert ? '已取消订阅' : '已订阅，有新上会显示在今日页')
  const jobs = useMemo(() => {
    const out = hidden ? matched.filter(pass) : matched
    if (!feed) return out
    const at = (j: Job) => rank(map.get(j.id)?.value ?? -1, feed.today - (j.posted || j.seen))
    return by === 'match' && goal ? out.map(j => [at(j), j] as const).sort((a, b) => b[0] - a[0]).map(x => x[1]) : out
  }, [feed, matched, hidden, pass, by, map])
  const { n, end } = useMore(jobs.length, 40, JSON.stringify([slow, by]))
  const extra = f.industries.length + +!!f.degree, asked = !!(f.text.trim() || f.cities.length || f.families.length || f.kind || f.company || extra || f.fit && goal), any = asked || f.fresh
  const set = (x: Partial<Filter>) => setF({ ...f, ...x })
  return <Page title="职位" sub={feed ? feed.companies.filter(c => c.count).length + ' 家企业官网，在招 ' + feed.jobs.length.toLocaleString() + ' 个' : '直接来自企业招聘官网'} tools={<button className="icon-btn glass" aria-label="更多找岗位的方式" onClick={() => show('more')}><Ellipsis size={22} /></button>}>
    <div className="stack tight"><SearchBox label="搜索职位" value={f.text} on={text => set({ text })} placeholder="岗位、企业或技能" />
      <div className="chips scroll"><button className={'chip' + (f.fresh ? ' on' : '')} aria-pressed={f.fresh} onClick={() => set({ fresh: !f.fresh })}>新上</button>
        {goal && <button className={'chip' + (f.fit ? ' on' : '')} aria-pressed={f.fit} onClick={() => set({ fit: !f.fit })}>适合我的</button>}
        <button className={'chip' + (f.cities.length ? ' on' : '')} onClick={() => show('city')}>{f.cities.length ? f.cities.slice(0, 2).join('、') + (f.cities.length > 2 ? ' 等' : '') : '城市'}<ChevronDown /></button>
        <button className={'chip' + (f.families.length ? ' on' : '')} onClick={() => show('family')}>{f.families.length ? f.families[0] + (f.families.length > 1 ? ' 等' : '') : '方向'}<ChevronDown /></button>
        {(['社招', '校招', '实习'] as const).map(k => <button key={k} className={'chip' + (f.kind === k ? ' on' : '')} aria-pressed={f.kind === k} onClick={() => set({ kind: f.kind === k ? '' : k })}>{k}</button>)}
        <button className={'chip' + (extra ? ' on' : '')} onClick={() => show('filter')}><SlidersHorizontal />筛选{extra ? ' ' + extra : ''}</button></div></div>
    {status === 'loading' && <div className="stack tight" role="status" aria-label="正在取岗位"><div className="skel" /><div className="skel" /><div className="skel" /></div>}
    {status === 'error' && <Empty icon={<CloudOff size={34} />} title="没取到岗位数据" action={<button className="btn fill" onClick={() => void refresh()}>{busy ? '正在重试' : '再试一次'}</button>}>网络不通或太慢。下面的招聘平台和官网入口仍然能用。</Empty>}
    {status === 'empty' && <Empty icon={<LoaderCircle size={34} />} title="第一批岗位还在路上" action={<button className="btn fill" onClick={() => show('platforms')}>先去招聘平台看看</button>}>岗位每天早上自动从企业官网更新，第一次更新完成后会显示在这里。</Empty>}
    {note && <p className="note">{note}</p>}
    {feed && <section className="sect"><header><h2 className="num">{jobs.length.toLocaleString()} 个岗位</h2><span style={{ display: 'flex', gap: 14 }}>{asked && <button className="more" aria-pressed={!!alert} style={{ gap: 5 }} onClick={subscribe}>{alert ? <BellRing size={16} /> : <Bell size={16} />}{alert ? '已订阅' : '订阅'}</button>}{goal && <button className="more" style={{ gap: 6 }} onClick={() => setSort(by === 'match' ? 'time' : 'match')}><ArrowDownWideNarrow size={17} />{by === 'match' ? '按匹配度' : '按时间'}</button>}</span></header>
      {f.company && feed && <p className="note hid"><span>只看 {feed.companies.find(c => c.id === f.company)?.n}</span><button className="more" onClick={() => set({ company: '' })}>看全部企业</button></p>}
      {hidden > 0 && <p className="note hid"><span>{[strict && (kinds.length ? '只看' + kinds.join('、') : '没选校招和实习'), p.preferences.avoid.length && '避开' + p.preferences.avoid.join('、')].filter(Boolean).join('，')}，收起 <b className="num">{hidden.toLocaleString()}</b> 个</span><button className="more" onClick={() => setAll(true)}>一起看</button><button className="more" onClick={() => go('me/goal')}>改目标</button></p>}
      {all && (goal || p.preferences.avoid.length > 0) && !f.kind && <p className="note hid"><span>正在显示全部。</span><button className="more" onClick={() => setAll(false)}>只看符合目标的</button></p>}
      {!goal && <section className="list"><Row icon={<Compass />} title="告诉我你想找什么" sub="设好目标，岗位就能按匹配度排序" act={() => go('me/goal')} /></section>}
      {jobs.length ? <div className="list jobs-grid">{jobs.slice(0, n).map(j => <JobRow key={j.id} job={j} score={map.get(j.id)} open={() => open(fromJob(j))} />)}</div>
        : <Empty icon={<SearchX size={34} />} title="没有符合的岗位" action={<>{any ? <button className="btn fill" onClick={() => setF(noFilter)}>清除筛选</button> : null}<button className="btn plain" onClick={() => show('web')}>去全网找</button></>}>换个说法，或者放宽城市试试。</Empty>}{end}</section>}
    {panel === 'city' && <CitySheet value={f.cities} on={cities => set({ cities })} close={() => show('')} />}
    {panel === 'family' && <Sheet title="方向" close={() => show('')} foot={<Done act={() => { }}>看 {jobs.length} 个岗位</Done>}><Chips label="方向" options={feed?.families.map(x => x[0]) ?? []} value={f.families} on={families => set({ families })} /><p className="note">按岗位名称归类，拿不准时直接搜关键词更准。</p></Sheet>}
    {panel === 'filter' && <Sheet title="筛选" close={() => show('')} foot={<><button className="btn soft" onClick={() => set({ industries: [], degree: 0 })}>重置</button><Done act={() => { }}>看 {jobs.length} 个岗位</Done></>}><section className="sect"><h2>我的学历</h2><Chips label="学历" options={degrees.slice(1)} value={f.degree ? [degrees[f.degree]] : []} on={v => set({ degree: v.length ? degrees.indexOf(v.at(-1)!) : 0 })} /><p className="note">隐藏要求更高的岗位，没写明学历的保留。</p></section><section className="sect"><h2>行业</h2><Chips label="行业" options={feed?.industries.map(x => x[0]) ?? []} value={f.industries} on={industries => set({ industries })} /></section>{!!feed?.segments.length && <section className="sect"><h2>新能源细分</h2><Chips label="新能源细分" options={feed.segments.map(x => x[0])} value={f.industries} on={industries => set({ industries })} /></section>}</Sheet>}
    {panel === 'more' && <Sheet title="更多找岗位的方式" close={() => show('')}><section className="list"><Row icon={<Building2 />} title="按企业看" sub={'已接入 ' + (feed?.companies.length ?? '') + ' 家官网，另有 ' + portals.length + ' 家可直达，可按锂电、储能等细分看'} act={() => show('companies')} /><Row icon={<Compass />} color="#1fa862" title="招聘平台和口碑" sub="BOSS、猎聘、国聘、小红书、企查查等" act={() => show('platforms')} /><Row icon={<Globe />} color="#7b5cf0" title="全网搜索" sub="用搜索引擎补充没接入的企业" act={() => show('web')} /><Row icon={<PencilLine />} color="#dd8408" title="手动添加岗位" sub="把别处看到的岗位加进来一起管" act={() => show('add')} /></section></Sheet>}
    {panel === 'companies' && <Companies open={pick} close={() => show('')} />}{panel === 'web' && <Web role={f.text || p.preferences.roles.split('、')[0]} city={f.cities[0] || p.preferences.cities.split('、')[0]} close={() => show('')} />}{panel === 'platforms' && <Platforms words={[f.text || p.preferences.roles.split('、')[0], f.cities[0] || p.preferences.cities.split('、')[0]]} close={() => show('')} />}{panel === 'add' && <AddJob close={() => show('')} />}
    {company && <CompanySheet company={company} close={() => pick(null)} />}{view && <JobSheet view={view} close={() => open(null)} />}
  </Page>
}

function CitySheet({ value, on, close }: { value: string[]; on: (v: string[]) => void; close: () => void }) {
  const { feed } = useFeed(), { data } = useApp(), [q, type] = useState('')
  const mine = data.personal.preferences.cities.split('、').map(cityOf).filter(Boolean), all = (feed?.cities ?? []).filter(([c]) => !['全国', '海外'].includes(c))
  const shown = q ? all.filter(([c]) => c.includes(q.trim())) : all.slice(0, 48), toggle = (c: string) => on(value.includes(c) ? value.filter(x => x !== c) : [...value, c])
  return <Sheet title="城市" close={close} tall foot={<><button className="btn soft" onClick={() => on([])}>不限</button><Done act={() => { }}>好了</Done></>}><SearchBox label="搜索城市" value={q} on={type} placeholder="搜索城市" />
    {!q && mine.length > 0 && <section className="sect"><h2>我的意向城市</h2><Chips label="意向城市" options={[...new Set(mine)]} value={value} on={on} /></section>}
    <section className="sect"><h2>{q ? '搜索结果' : '岗位最多的城市'}</h2><div className="chips">{shown.map(([c, n]) => <button key={c} className={'chip' + (value.includes(c) ? ' on' : '')} aria-pressed={value.includes(c)} onClick={() => toggle(c)}>{c}<span className="num" style={{ opacity: .55, fontSize: '.8rem' }}>{n}</span></button>)}</div>{!shown.length && <p className="muted">已接入的企业在这里暂时没有岗位。</p>}</section></Sheet>
}
function Companies({ open, close }: { open: (c: Company) => void; close: () => void }) {
  const { feed } = useFeed(), { data } = useApp(), [q, type] = useState(''), [seg, S] = useState(''), follows = data.personal.follows, direct = portals.filter(x => (!seg || x.seg?.includes(seg)) && clean(x.name + x.group + (x.seg ?? []).join('')).includes(clean(q)))
  const list = (feed?.companies ?? []).filter(c => c.count > 0 && (!seg || c.g?.includes(seg)) && clean(c.n + c.i + (c.g ?? []).join('')).includes(clean(q))).sort((a, b) => +follows.includes(b.id) - +follows.includes(a.id) || b.count - a.count)
  return <Sheet title="按企业看" close={close} tall><SearchBox label="搜索企业" value={q} on={type} placeholder="企业名或行业" />
    <div className="chips scroll" style={{ marginBlock: -8 }}>{segments.map(s => <button key={s} className={'chip' + (seg === s ? ' on' : '')} aria-pressed={seg === s} onClick={() => S(seg === s ? '' : s)}>{s}</button>)}</div>
    {list.length > 0 && <p className="note num">{list.length} 家每天自动更新岗位{direct.length > 0 && '，下面还有 ' + direct.length + ' 家只能去官网看'}</p>}
    <section className="list" style={{ '--inset': '77px' } as React.CSSProperties}>{list.map(c => <Row key={c.id} lead={<Avatar name={c.n} />} title={c.n} sub={(c.g?.join('、') || c.i) + (c.fresh ? ' · 新上 ' + c.fresh : '') + (c.s === 'fail' ? ' · 暂未取到' : '')} value={<span className="num">{c.count || ''}</span>} act={() => open(c)} />)}</section>
    {direct.length > 0 && <Section title="去官网看"><p className="note">这些官网不公开岗位列表，或者要在网页里才能看，程序读不到。看中的可以手动添加回来。</p><Portals list={direct} /></Section>}
    {!list.length && !direct.length && <p className="muted">没有收录这家。可以用全网搜索，或在“招聘平台和口碑”里找。</p>}</Sheet>
}
type Portal = { name: string; group: string; url: string; seg?: string[] }
/** 没找到官网招聘页的，只能按名字去搜，写明白，不冒充官网。 */
const Portals = ({ list }: { list: Portal[] }) => <section className="list" style={{ '--inset': '67px' } as React.CSSProperties}>{list.map(x => <Row key={x.name} lead={<Avatar name={x.name} size="sm" />} title={x.name} sub={(x.seg?.join('、') ?? x.group) + (x.url ? '' : ' · 没找到招聘页，点开搜索')} href={x.url || 'https://www.baidu.com/s?wd=' + encodeURIComponent(x.name + ' 官网 招聘')} />)}</section>
export function Platforms({ words, close }: { words: string[]; close: () => void }) {
  const { toast } = useApp(), [role, r] = useState(words[0] ?? ''), [city, c] = useState(words[1] ?? ''), phone = matchMedia('(pointer:coarse)').matches, text = [role, city].filter(Boolean).join(' ')
  const link = (x: typeof platforms[number]) => {
    const code = (bossCities as Record<string, string>)[cityOf(city)], u = phone ? x.mobile : x.desktop
    return u.replace('{q}', encodeURIComponent(text)).replace(code ? '{city}' : 'city={city}&', code ?? '')
  }
  const copy = () => { if (text) navigator.clipboard?.writeText(text).then(() => toast('已复制“' + text + '”，到那边粘贴就行'), () => { }) }
  return <Sheet title="招聘平台和口碑" close={close} tall><div className="two"><Field name="岗位" value={role} on={r} placeholder="例如 工艺工程师" /><Field name="城市" value={city} on={c} placeholder="例如 常州" /></div>
    {[...new Set(platforms.map(x => x.group))].map(g => <Section key={g} title={g}><section className="list" style={{ '--inset': '67px' } as React.CSSProperties}>{platforms.filter(x => x.group === g).map(x => <Row key={x.name} lead={<Avatar name={x.name} size="sm" />} title={x.name} sub={(phone ? x.mobile : x.desktop).includes('{q}') ? '带着关键词打开' : '打开后粘贴关键词'} href={link(x)} act={copy} />)}</section></Section>)}
    <Section title="没接入的重点企业"><p className="note">这些官网没有公开可读的岗位列表，只能点进去看。新能源企业在“按企业看”里，可以按细分找。</p><Portals list={portals.filter(x => x.group !== '新能源')} /></Section></Sheet>
}

type Draft = { company: string; title: string; city: string; url: string; kind: string; desc: string; salary: string; degree: string; years: string }
/** 手动添加，或修改手动加进来的岗位（jobId）。没填的学历、年限、薪资会从描述里认。 */
export function AddJob({ close, preset, jobId = '' }: { close: () => void; preset?: { title: string; url: string; text: string; company?: string; city?: string; kind?: string; salary?: string }; jobId?: string }) {
  const { data, edit, toast } = useApp(), j = data.personal.jobs[jobId], old = Object.values(data.personal.sources), same = useBase(JSON.stringify(j ?? null))
  const k = useKept<Draft>('job_' + (jobId || preset?.url || 'new'), { company: j?.company ?? preset?.company ?? '', title: j?.title ?? preset?.title ?? '', city: j?.city ?? preset?.city ?? '', url: j?.url ?? preset?.url ?? '', kind: j ? j.kind === '其他' ? '' : j.kind ?? '' : preset?.kind ?? '', desc: j?.description ?? preset?.text ?? '', salary: j?.salary ?? preset?.salary ?? '', degree: j?.education ?? '', years: j?.experience.match(/\d+/)?.[0] ?? '' })
  const v = k.value, up = (x: Partial<Draft>) => k.set({ ...v, ...x }), tags = skillsOf(v.title + '\n' + v.desc).slice(0, 12), found = useMemo(() => factsOf(v.title, v.desc), [v.title, v.desc])
  function save() {
    if (!v.company.trim() || !v.title.trim()) { toast('至少填企业和岗位名称', true); return false }
    if (!same()) return false
    const ok = edit(d => {
      const w = d.personal, k = jobId || id(), name = v.company.trim(), c = Object.values(w.companies).find(x => x.name === name)?.id ?? id(), years = v.years.trim() ? Number(v.years) : found.years
      w.companies[c] ??= { id: c, name, official: '', industry: '', notes: '' }
      w.jobs[k] = { ...w.jobs[k] ?? { id: k, source: '手动添加', verified: false, date: '', captured: now() }, company: name, companyId: c, title: v.title.trim(), city: v.city.split(/[,，、\s]+/).filter(Boolean).map(x => cityOf(x) || x).join('、') || found.cities.join('、'), url: v.url.trim(), salary: salaryOf(v.salary) || v.salary.trim() || found.salary, education: v.degree || (found.degree ? degrees[found.degree] : ''), experience: years > 0 ? Math.round(years) + '年以上' : years === 0 ? '应届可投' : '', description: v.desc.trim(), kind: v.kind || found.kind || '其他', tags }
    }, jobId ? '已修改' : '已添加到投递页')
    if (ok) k.clear()
    return ok
  }
  return <Sheet title={jobId ? '修改岗位信息' : '手动添加岗位'} close={close} tall foot={<Done act={save}>{jobId ? '保存' : '添加'}</Done>}><Again k={k} /><section className="card stack"><div className="two"><Field name="企业" value={v.company} on={company => up({ company })} /><Field name="城市" value={v.city} on={city => up({ city })} /></div><Field name="岗位名称" value={v.title} on={title => up({ title })} /><div className="two"><Select name="类型" value={v.kind} on={kind => up({ kind })} options={[['', found.kind ? '从描述看是' + found.kind : '不确定'], ['社招', '社招'], ['校招', '校招'], ['实习', '实习']]} /><Select name="学历要求" value={v.degree} on={degree => up({ degree })} options={[['', found.degree ? '从描述看是' + degrees[found.degree] : '没写'], ...degrees.slice(1).map(x => [x, x] as [string, string])]} /></div><div className="two"><Field name="要几年经验" type="number" value={v.years} placeholder={found.years >= 0 ? '从描述看是 ' + found.years : '没写就空着'} on={years => up({ years })} /><Field name="薪资" value={v.salary} placeholder={found.salary || '例如 15-25K'} on={salary => up({ salary })} /></div><Field name="链接（可不填）" type="url" value={v.url} on={url => up({ url })} placeholder="https://" /></section>
    <section className="card stack"><Field name="职位描述（可不填）" area rows={8} value={v.desc} on={desc => up({ desc })} placeholder="粘贴职责和要求，用来算匹配度和出面试题" />{tags.length > 0 && <div className="tags">{tags.map(t => <span className="tag blue" key={t}>{t}</span>)}</div>}{scamOf(v.desc).length > 0 && <p className="bad">描述里出现了“{scamOf(v.desc).join('”“')}”。正规招聘不收费、不扣证件，请先核实这家公司。</p>}</section>
    {!jobId && old.length > 0 && <Section title="以前的剪藏"><section className="list flat">{old.reverse().map(s => <details key={s.id}><summary className="row"><span className="t"><b>{s.title}</b><small>{data.personal.companies[s.companyId]?.name}</small></span></summary><p className="pre note" style={{ padding: '0 16px 16px' }}>{s.excerpt}</p></details>)}</section></Section>}</Sheet>
}

function Web({ role: r0, city: c0, close }: { role: string; city: string; close: () => void }) {
  const { data } = useApp(), kinds = kindsOf(data.personal.preferences.kind), [all, setAll] = useState(false), key = searchSecret(), [role, r] = useState(r0 ?? ''), [city, c] = useState(c0 ?? ''), [hits, put] = useState<WebHit[] | null>(null), [busy, work] = useState(false), [msg, say] = useState(''), [look, view] = useState<WebHit | null>(null), ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  async function run() {
    const g = groupsOf(data.personal).find(g => g.some(w => clean(w) === clean(role))) ?? [], words = [...new Set([role.trim(), ...g])].slice(0, 5)
    const a = ctrl.current = new AbortController()
    work(true); put([]); say('')
    try { await webSearch(expressions(role, city, g), key, words, city, a.signal, (h, used, note) => { put(h); say(note || '用了 ' + used + ' 次搜索额度') }) } catch (e) { say((e as Error).message) } finally { work(false) }
  }
  const fits = (h: WebHit) => all || !h.facts.kind || wants(kinds, h.facts.kind), shown = (hits ?? []).filter(fits), off = (hits ?? []).length - shown.length
  return <Sheet title="全网搜索" close={close} tall foot={key ? <button className="btn fill" disabled={busy || !role.trim()} onClick={() => void run()}>{busy ? '搜索中' : '搜索'}</button> : <button className="btn fill" onClick={() => go('me/search')}>去填写搜索密钥</button>}>
    <div className="two"><Field name="岗位" value={role} on={r} /><Field name="城市" value={city} on={c} placeholder="不限" /></div><p className="note">{key ? '只会把上面两个词发给搜索服务 Tavily，每次用 3 次额度。结果来自搜索引擎，可能过期，要点进原网站确认。' : '需要一个 Tavily 搜索密钥，官网注册后每月有免费额度。不填也不影响其他功能。'}</p>
    {off > 0 && <p className="note hid"><span>{kinds.length ? '只看' + kinds.join('、') : '没选校招和实习'}，收起 {off} 条</span><button className="more" onClick={() => setAll(true)}>一起看</button></p>}
    {shown.length > 0 && <section className="list flat">{shown.map(h => <button key={h.url} className="row hit" onClick={() => view(h)}><span className="t"><b className="clamp2">{h.title}</b><small>{h.host}</small><FactTags h={h} /><small className="clamp3">{h.facts.need || h.facts.duty || h.body}</small></span></button>)}</section>}
    {hits && !hits.length && !busy && <p className="muted">没有找到相关结果，换个岗位名称试试。</p>}{msg && <p className="note" role="status">{msg}</p>}{look && <HitSheet hit={look} close={() => view(null)} />}</Sheet>
}

const FactTags = ({ h: { facts: f } }: { h: WebHit }) => <span className="tags">{f.cities.map(c => <i className="tag green" key={c}>{c}</i>)}{f.salary && <i className="tag amber">{f.salary}</i>}{f.kind && <i className="tag">{f.kind}</i>}{f.degree > 0 && <i className="tag">{degrees[f.degree]}</i>}{f.years >= 0 && <i className="tag">{yearsText(f.years)}</i>}</span>
/** 搜索结果先在应用里看清楚城市、要求，再决定打开原网页或加进投递。 */
function HitSheet({ hit: h, close }: { hit: WebHit; close: () => void }) {
  const f = h.facts, [panel, show] = useState<'' | 'add' | 'research'>(''), company = h.title.match(/[\u4e00-\u9fffA-Za-z（）()]{2,24}?(?:股份有限公司|有限责任公司|有限公司|集团)/)?.[0] ?? '', [name, rename] = useState(company)
  return <Sheet title="搜索结果" close={close} tall foot={<><button className="btn soft" onClick={() => show('add')}>加到我的岗位</button><a className="btn fill" href={h.url} target="_blank" rel="noopener noreferrer">打开原网页<ExternalLink size={18} /></a></>}>
    <div className="hero"><h1>{h.title}</h1><p className="muted">{h.host}</p></div>
    <div className="facts"><div><small>城市</small><b className="clamp2">{f.cities.join('、') || '没读到'}</b></div><div><small>薪资</small><b>{f.salary || '没读到'}</b></div><div><small>学历</small><b>{f.degree ? degrees[f.degree] : '没读到'}</b></div><div><small>经验</small><b>{f.years < 0 ? '没读到' : yearsText(f.years)}</b></div></div>
    {f.need && <section className="sect"><h2>任职要求</h2><section className="card jd"><p className="pre">{f.need}</p></section></section>}{f.duty && <section className="sect"><h2>岗位职责</h2><section className="card jd"><p className="pre">{f.duty}</p></section></section>}
    {!f.need && !f.duty && <section className="sect"><h2>网页摘录</h2><section className="card jd"><p className="pre">{h.body}</p></section></section>}
    <section className="card stack"><Field name="调研哪家企业" value={name} on={rename} placeholder="填企业名" /><button className="btn small soft" disabled={name.trim().length < 2} onClick={() => show('research')}>查薪资、待遇和口碑</button></section>
    <p className="note">内容由程序从网页里读出来，可能不全或过期，投递前请打开原网页确认。</p>
    {panel === 'add' && <AddJob preset={{ title: h.title, url: h.url, text: [f.duty, f.need].filter(Boolean).join('\n\n') || h.body, company: name, city: f.cities.join('、'), kind: f.kind, salary: f.salary }} close={() => show('')} />}{panel === 'research' && <ResearchSheet company={name.trim()} close={() => show('')} />}</Sheet>
}
