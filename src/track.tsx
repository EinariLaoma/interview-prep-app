import { useMemo, useState } from 'react'
import { BriefcaseBusiness, CalendarPlus, Check, ChevronDown, Plus, Scale, ScrollText, Trash2 } from 'lucide-react'
import { calculate, compare, money as cash, offerSchema, raise, takeHome, type Offer } from '../shared/offer'
import { ics } from '../shared/ics'
import { Avatar, Done, Empty, go, Field, Page, Row, Section, Select, Sheet, ago, localDate, useApp, useLeave } from './ui'
import { id, now, stages, type Person } from './storage'
import { JobSheet, activeOf, fromPosting, type View } from './job'
import { AddJob } from './jobs'
import { SignSheet } from './sign'
import { offerLive, replies, stopNames, stopOf, stops, type Stop } from './plan'
import { Again, useBase, useKept } from './kept'
import { useFeed } from './feed'

type Stage = keyof typeof stages
const flow: Stage[] = ['watching', 'applied', 'written', 'first', 'second', 'final', 'offer']
const names: Record<Stage, string> = { ...stages, watching: '收藏', archived: '已结束' }
type Tab = 'all' | Stop | 'end'
const tabs: [Tab, string][] = [['all', '全部'], ...stops.map(k => [k, k === 'saved' ? '待投递' : stopNames[k]] as [Tab, string]), ['end', '已结束']]
let first: Tab = 'all'
/** 从首页的路线图带着阶段跳进来。 */
export const openTrack = (t: Tab) => { first = t; go('track') }

/** 优先调起系统分享面板存进日历，不支持时下载 .ics。 */
export async function toCalendar(p: Person, agendaId: string) {
  const a = p.agenda[agendaId], j = p.jobs[a.jobId]
  const file = new File([ics({ id: a.id, title: j.company + ' · ' + a.title, start: a.startAt, location: a.location, note: j.title, url: j.url || undefined })], 'mianshi.ics', { type: 'text/calendar' })
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return } }
  const url = URL.createObjectURL(file), el = document.createElement('a')
  el.href = url; el.download = 'mianshi.ics'; el.click()
  setTimeout(() => URL.revokeObjectURL(url), 8000)
}
export const upcoming = (p: Person) => Object.values(p.agenda).filter(a => a.status === 'open').sort((a, b) => a.startAt.localeCompare(b.startAt))
export function Agenda({ limit = 9, skip = [] }: { limit?: number; skip?: string[] }) {
  const { data, edit } = useApp(), p = data.personal, list = upcoming(p).filter(a => !skip.includes(a.id)).slice(0, limit)
  return <section className="list">{list.map(a => {
    const t = Date.parse(a.startAt), late = t < Date.now(), d = new Date(t)
    return <div className="row" key={a.id} style={{ '--inset': '78px' } as React.CSSProperties}><span className="avatar" style={{ '--a': late ? '#b9c0cf' : '#ff8d7d', '--b': late ? '#8a93a6' : '#e0453a', fontSize: 0 } as React.CSSProperties}><span style={{ display: 'grid', justifyItems: 'center', lineHeight: 1.1, position: 'relative' }}><small style={{ fontSize: 11, fontWeight: 600 }}>{d.getMonth() + 1} 月</small><b style={{ fontSize: 20 }}>{d.getDate()}</b></span></span>
      <span className="t"><b>{a.title}</b><small>{d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} · {p.jobs[a.jobId].company}{late ? ' · 已过' : ''}</small></span>
      {late ? <button className="btn small soft" onClick={() => edit(x => { x.personal.agenda[a.id].status = 'done' }, '已完成')}>完成</button> : <button className="icon-btn" aria-label="加入手机日历" style={{ color: 'var(--accent)' }} onClick={() => void toCalendar(p, a.id)}><CalendarPlus size={22} /></button>}</div>
  })}</section>
}

export function Track() {
  const { data } = useApp(), p = data.personal, { feed } = useFeed()
  const [tab, set] = useState<Tab>(() => { const t = first; first = 'all'; return t }), [view, open] = useState<View | null>(null), [track, edit] = useState(''), [add, adding] = useState(false), [offer, setOffer] = useState<Offer | null>(null), [sign, check] = useState(false)
  const rows = useMemo(() => Object.values(p.jobs).map(j => {
    const all = Object.values(p.applications).filter(a => a.jobId === j.id), a = activeOf(p, j.id) ?? all.at(-1)
    return { j, a, stage: a?.stage as Stage | undefined, at: Date.parse(a?.history.at(-1)?.at ?? j.captured) || 0 }
  }).sort((a, b) => b.at - a.at), [p])
  const shown = rows.filter(r => tab === 'all' ? r.stage !== 'archived' : stopOf(r.stage) === tab), offers = Object.values(p.offers), rate = replies(p)
  return <Page title="投递" sub={rate.sent ? '投了 ' + rate.sent + ' 个，' + rate.back + ' 个有回音' : rows.length ? '收藏了 ' + rows.length + ' 个，还没开始投' : '从收藏到 Offer，都记在这里'} tools={<button className="icon-btn glass" aria-label="手动添加岗位" onClick={() => adding(true)}><Plus size={22} /></button>}>
    {upcoming(p).length > 0 && <Section title="接下来"><Agenda /></Section>}
    {!rows.length ? <Empty icon={<BriefcaseBusiness size={34} />} title="还没有岗位" action={<><a className="btn fill" href="#/jobs">去挑岗位</a><button className="btn plain" onClick={() => adding(true)}>手动添加一个</button></>}>在职位页收藏，或把在 BOSS、公众号看到的岗位加进来，进度就能一起管。</Empty>
      : <section className="sect"><div className="chips scroll">{tabs.map(([k, n]) => { const c = rows.filter(r => k === 'all' ? r.stage !== 'archived' : stopOf(r.stage) === k).length; return <button key={k} className={'chip' + (tab === k ? ' on' : '')} aria-pressed={tab === k} onClick={() => set(k)}>{n}<span className="num" style={{ opacity: .6 }}>{c}</span></button> })}</div>
        {shown.length ? <div className="stack tight">{shown.map(({ j, a, stage, at }) => {
          const v = fromPosting(j, feed), days = Math.floor((Date.now() - at) / 86400000), n = flow.indexOf(stage ?? 'watching'), hint = a?.nextAction || (stage === 'applied' && days >= 7 ? '投了 ' + days + ' 天还没动静，可以去官网查进度' : '')
          return <article className="card stack tight" key={j.id}><button style={{ display: 'flex', gap: 13, alignItems: 'center', minHeight: 48 }} onClick={() => open(v)}><Avatar name={j.company} /><span className="t" style={{ flex: 1, minWidth: 0 }}><h3 className="clamp1">{j.title}</h3><span className="note clamp1">{j.company}{v.cities.length > 0 && ' · ' + v.cities.slice(0, 2).join('、')}</span></span>{v.status === 'gone' && <span className="tag red">已下线</span>}</button>
            {stage !== 'archived' && <div className={'stepper' + (stage === 'offer' ? ' win' : '')} aria-hidden>{flow.slice(1).map((s, i) => <i key={s} className={n > i ? 'on' : ''} />)}</div>}
            {hint && <p className="note" style={{ color: 'var(--amber)' }}>{hint}</p>}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><span className="note">{names[stage ?? 'watching']} · {ago(days)}</span><span style={{ display: 'flex', gap: 8 }}>{stage === 'offer' && <button className="btn small soft" onClick={() => setOffer(offers.find(o => o.applicationId === a?.id) ?? offers.find(o => o.jobId === j.id && !o.applicationId) ?? blankOffer(j.id, a?.id, j.company))}>薪资</button>}<button className="btn small soft" onClick={() => edit(j.id)}>{stage && stage !== 'watching' ? '更新进度' : '我投了'}</button></span></div></article>
        })}</div> : <p className="muted" style={{ textAlign: 'center', padding: 24 }}>这一栏还没有岗位</p>}</section>}
    {offers.length > 0 && <Offers list={offers} edit={setOffer} />}
    {rows.length > 0 && <section className="list"><Row icon={<ScrollText />} color="#0f8f68" title="签约前核对" sub="试用期、社保、违约金，逐条对照再签字" act={() => check(true)} /></section>}{sign && <SignSheet close={() => check(false)} />}
    {view && <JobSheet view={view} close={() => open(null)} />}{track && <TrackSheet jobId={track} preset={activeOf(p, track) && activeOf(p, track)!.stage !== 'watching' ? undefined : 'applied'} close={() => edit('')} />}{add && <AddJob close={() => adding(false)} />}{offer && <OfferSheet row={offer} close={() => setOffer(null)} />}
  </Page>
}

/** 存的是世界时，时间框要的是本地时间。 */
const stamp = (iso: string) => { const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
export function TrackSheet({ jobId, preset, close }: { jobId: string; preset?: Stage; close: () => void }) {
  const { data, edit } = useApp(), p = data.personal, j = p.jobs[jobId], active = activeOf(p, jobId), past = Object.values(p.applications).filter(a => a.jobId === jobId && a !== active)
  const [stage, set] = useState<Stage>(preset ?? active?.stage ?? 'applied'), main = p.resumes[p.preferences.activeResumeId]
  const planned = Object.values(p.agenda).filter(a => a.status === 'open' && a.applicationId === active?.id).sort((a, b) => a.startAt.localeCompare(b.startAt))
  // 已经约了一场还没开始的，默认就是改那一场；要另约时再点“另加一场”
  const from = (k: string) => { const a = p.agenda[k]; return a ? { id: k, title: a.title, when: stamp(a.startAt), place: a.location } : { id: '', title: '', when: '', place: '' } }
  const ahead = planned.find(a => Date.parse(a.startAt) > Date.now()), [rev, pick] = useState(active?.submittedRevisionId ?? (active?.submittedAt ? '' : j.matchRevisionId ?? main?.headRevisionId ?? '')), [event, ev] = useState(() => from(ahead?.id ?? '')), [more, show] = useState(false)
  const k = useKept('track_' + jobId, { next: active?.nextAction ?? '', memo: '', q: '', n: '' }), f = k.value, up = (x: Partial<typeof f>) => k.set({ ...f, ...x }), same = useBase(JSON.stringify([active, planned]))
  const sent = !['watching', 'archived'].includes(stage), at = flow.indexOf(stage)
  const guess = stage === 'written' ? '笔试' : ['first', 'second', 'final'].includes(stage) ? names[stage] : '跟进'
  function save() {
    const time = now()
    if (!same()) return false
    const ok = edit(d => {
      const w = d.personal, active = activeOf(w, jobId), k = active?.id ?? id(), memo = f.memo.trim()
      if (event.when && !Number.isFinite(Date.parse(event.when))) throw Error('日程时间不完整')
      const changed = !active || active.stage !== stage || memo
      w.applications[k] = { id: k, jobId, stage, history: [...active?.history ?? [], ...changed ? [{ id: id(), from: active?.stage, to: stage, at: time, memo }] : []], nextAction: f.next.trim(), submittedAt: active?.submittedAt ?? (sent ? time : undefined), submittedRevisionId: active?.submittedRevisionId ?? (sent && rev ? rev : undefined), nudged: changed ? undefined : active?.nudged }
      if (stage !== 'archived' && (event.when || event.id)) {
        const old = w.agenda[event.id], e = old?.id ?? id()
        if (!event.when) old.status = 'cancelled'
        else w.agenda[e] = { id: e, jobId, applicationId: k, title: event.title.trim() || guess, startAt: old && stamp(old.startAt) === event.when ? old.startAt : new Date(event.when).toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, status: 'open', kind: old?.kind ?? (stage === 'written' ? 'test' : ['first', 'second', 'final'].includes(stage) ? 'interview' : 'follow-up'), location: event.place.trim() }
      }
      if (f.q.trim() || f.n.trim()) { const e = id(); w.interviewNotes[e] = { id: e, applicationId: k, revisionId: w.applications[k].submittedRevisionId, stage, happenedAt: time, questions: f.q.split('\n').map(x => x.trim()).filter(Boolean), notes: f.n.trim() } }
      // 记过进度，就说明已经过去的那场有结果了；投递结束，没开始的也不用去了
      for (const x of Object.values(w.agenda)) if (x.applicationId === k && x.status === 'open') { if (stage === 'archived') x.status = 'cancelled'; else if (Date.parse(x.startAt) < Date.now()) x.status = 'done' }
    }, '进度已保存')
    if (ok) k.clear()
    return ok
  }
  const notes = Object.values(p.interviewNotes).filter(n => p.applications[n.applicationId]?.jobId === jobId)
  return <Sheet title="投递进度" close={close} tall foot={<Done act={save}>保存</Done>}>
    <div style={{ display: 'flex', gap: 13, alignItems: 'center' }}><Avatar name={j.company} /><div style={{ minWidth: 0 }}><h3 className="clamp1">{j.title}</h3><p className="note">{j.company}</p></div></div>
    <section className="card stages" role="radiogroup" aria-label="当前进度">{flow.map((s, i) => { const h = active?.history.filter(x => x.to === s).at(-1); return <button key={s} role="radio" aria-checked={s === stage} className={'stage' + (s === stage ? ' now' : at > i ? ' past' : '')} onClick={() => set(s)}><i><Check size={14} strokeWidth={3} /></i><b>{names[s]}</b>{h && <small>{localDate(h.at)}</small>}</button> })}</section>
    {active && <button className={'btn wide ' + (stage === 'archived' ? 'danger' : 'plain')} onClick={() => set(stage === 'archived' ? active.stage : 'archived')}>{stage === 'archived' ? '保存后结束这次投递，点此撤回' : '没通过或不去了，结束这次投递'}</button>}
    <Again k={k} />
    {stage !== 'archived' && <section className="card stack"><h3>{event.id ? '已约好的时间' : '安排' + (guess === '跟进' ? '一次跟进' : guess + '时间')}</h3>
      {planned.length > 0 && <div className="chips" role="group" aria-label="已有日程">{planned.map(a => <button key={a.id} className={'chip' + (event.id === a.id ? ' on' : '')} aria-pressed={event.id === a.id} onClick={() => ev(from(a.id))}>{a.title} {localDate(a.startAt)}</button>)}<button className={'chip' + (event.id ? '' : ' on')} aria-pressed={!event.id} onClick={() => ev(from(''))}><Plus />另加一场</button></div>}
      <Field name="时间" type="datetime-local" value={event.when} on={when => ev({ ...event, when })} />{event.when && <><Field name="叫什么" value={event.title} placeholder={guess} on={title => ev({ ...event, title })} /><Field name="地点或会议号" value={event.place} on={place => ev({ ...event, place })} /></>}
      {event.id && <button className="btn small soft" style={{ justifySelf: 'start' }} onClick={() => ev({ ...event, when: event.when ? '' : from(event.id).when })}>{event.when ? '取消这一场' : '保存后取消这一场，点此撤回'}</button>}
      <p className="note">{event.id ? '改了时间，保存后要重新加进手机日历，旧的那条请在日历里删掉。' : '保存后可以在“接下来”里一键加进手机日历，会提前一天和一小时提醒。'}</p></section>}
    <section className="card stack"><Field name="下一步要做什么" value={f.next} on={next => up({ next })} placeholder="例如 周三前补交作品集" />
      <button className="more" aria-expanded={more} onClick={() => show(!more)}>{more ? '收起' : '记录面试问题、简历版本和备注'}<ChevronDown size={17} style={{ transform: more ? 'rotate(180deg)' : '' }} /></button>
      {more && <><Field name="面试问了什么（每行一题）" area value={f.q} on={q => up({ q })} /><Field name="复盘" area value={f.n} on={n => up({ n })} placeholder="哪题没答好，下次怎么说" />{sent && Object.keys(p.revisions).length > 0 && (active?.submittedRevisionId ? <p className="note">投的是 {localDate(p.revisions[active.submittedRevisionId].createdAt)} 保存的简历版本，之后改简历不影响这条记录。</p> : <Select name="投的哪一版简历" value={rev} on={pick} options={[['', '不记录'], ...Object.values(p.revisions).reverse().slice(0, 30).map(r => [r.id, p.resumes[r.resumeId].label + ' · ' + localDate(r.createdAt)] as [string, string])]} />)}<Field name="备注" value={f.memo} on={memo => up({ memo })} /></>}</section>
    {notes.length > 0 && <Section title="面试记录">{notes.reverse().map(n => <section className="card stack tight" key={n.id}><p className="note">{names[n.stage]} · {localDate(n.happenedAt)}</p>{n.questions.map((q, i) => <p key={i}>· {q}</p>)}{n.notes && <p className="muted pre">{n.notes}</p>}</section>)}</Section>}
    {past.length > 0 && <Section title="以前投过"><section className="list flat">{past.map(a => <Row key={a.id} title={names[a.history.at(-2)?.to ?? a.stage] + '后结束'} sub={localDate(a.history.at(-1)!.at)} />)}</section></Section>}
  </Sheet>
}

/* —— Offer —— */
const blankOffer = (jobId: string, applicationId: string | undefined, label: string): Offer => ({ id: id(), jobId, applicationId, label, currency: 'CNY', kind: 'estimate', notes: '' })
const PRESENT = 'present'
const pct = (x: number) => (x >= 0 ? '多 ' : '少 ') + Math.abs(Math.round(x * 100)) + '%'
function Offers({ list, edit }: { list: Offer[]; edit: (o: Offer) => void }) {
  const { data } = useApp(), p = data.personal, here = p.present, live = list.filter(o => offerLive(p, o)), base = live[0]?.currency ?? 'CNY'
  const same = [...here?.currency === base ? [here] : [], ...live.filter(o => o.currency === base)], shown = same.slice(0, 5), out = list.length + (here ? 1 : 0) - shown.length, calc = shown.map(calculate), rank = shown.length > 1 ? compare(shown) : [], money = (n: number | null) => cash(n, base)
  const why = [list.length - live.length && list.length - live.length + ' 份已结束', live.length + (here ? 1 : 0) - same.length && live.length + (here ? 1 : 0) - same.length + ' 份币种不同', same.length - shown.length && '一次最多比 5 份'].filter(Boolean).join('，')
  const axes = [['现金年包', '月薪 × 保证月数 + 年终 + 补贴', money], ['单位公积金', '一年由单位缴的部分', money], ['现金时薪', '现金 ÷ 全年工作加通勤时间', money], ['每天工时', '', (n: number | null) => n === null ? '没填' : n + ' 小时'], ['往返通勤', '', (n: number | null) => n === null ? '没填' : n + ' 分钟']] as const
  const row = (o: Offer, now = false) => { const c = calculate(o), up = now ? null : raise(o, here); return <Row key={o.id} title={o.label} sub={[now ? '用来和 Offer 比' : !offerLive(p, o) ? '已结束' : o.kind === 'confirmed' ? '已确认' : '口头或预估', c.total != null ? '含单位公积金' : c.cash != null && '只算现金', !now && offerLive(p, o) && o.expiresOn && o.expiresOn + ' 前答复', up && '比现在' + pct(up.rate)].filter(Boolean).join(' · ')} value={<b className="num">{cash(c.total ?? c.cash, o.currency)}</b>} act={() => edit(o)} /> }
  return <Section title="Offer 对比"><section className="list flat">{here ? row(here, true) : <Row title="加上现在这份工作" sub="填一次，就能看出每份 Offer 涨了多少" act={() => edit({ ...blankOffer(PRESENT, undefined, '现在这份工作'), id: PRESENT, kind: 'confirmed' })} />}{list.map(o => row(o))}</section>
    {shown.length > 1 ? <section className="card bars">{axes.map(([n, tip, f], k) => { const max = Math.max(1, ...calc.map(c => c.axes[k] ?? 0)); return <div key={n}><h3><span>{n}</span><span className="note">{tip}</span></h3>{shown.map((o, i) => { const v = calc[i].axes[k]; return <div className={'b' + (rank[i][k] === 100 ? ' best' : '')} key={o.id}><span className="clamp1">{o.label}</span><div className={'track' + (rank[i][k] === 100 ? ' g' : '')}><i style={{ '--v': v == null ? 0 : v * 100 / max } as React.CSSProperties} /></div><span className="num">{f(v)}</span></div> })}</div> })}<p className="note">绿色是这一项里更好的那个。税前口径，没填的项不参与比较。{out > 0 && '没放进来的：' + why + '。'}</p></section>
      : <p className="note" style={{ display: 'flex', gap: 8 }}><Scale size={17} />再加一个同币种的 Offer，或者填上现在这份工作，就能逐项对比。{out > 0 && why && '（' + why + '）'}</p>}</Section>
}
const offerFields = [['monthlySalaryMinor', '税前月薪（元）', 100], ['guaranteedMonths', '一年发几个月', 1], ['extraAnnualBonusMinor', '另外的年终奖（元）', 100], ['annualSubsidyMinor', '一年补贴合计（元）', 100], ['fundBaseMinor', '公积金基数（元/月）', 100], ['employerFundRate', '单位公积金比例（%）', .01], ['socialBaseMinor', '社保基数（元/月）', 100], ['fundMonths', '公积金缴几个月', 1], ['daysPerYear', '一年上班天数', 1], ['workHoursPerDay', '每天工时', 1], ['roundTripMinutes', '往返通勤（分钟）', 1]] as const
function OfferSheet({ row, close }: { row: Offer; close: () => void }) {
  const { data, edit, toast } = useApp(), here = row.id === PRESENT, saved = here ? data.personal.present : data.personal.offers[row.id], [check, sign] = useState(false), same = useBase(JSON.stringify(saved ?? null))
  const kept = useKept('offer_' + row.jobId, { v: { ...row, id: '' }, raw: Object.fromEntries(offerFields.map(([k, , s]) => [k, row[k] == null ? '' : String(+(row[k]! / s).toFixed(4))])) as Record<string, string> }), { v, raw } = kept.value, set = (v: Offer) => kept.set({ v, raw }), type = (raw: Record<string, string>) => kept.set({ v, raw }), money = (n: number | null) => cash(n, v.currency)
  const next = { ...v, id: row.id, ...Object.fromEntries(offerFields.map(([k, , s]) => { const n = parseFloat(raw[k]); return [k, Number.isFinite(n) ? s === 100 ? Math.round(n * 100) : +(n * s).toFixed(6) : undefined] })) } as Offer, c = calculate(next), net = takeHome(next), high = net && next.socialBaseMinor == null && (next.fundBaseMinor ?? next.monthlySalaryMinor ?? 0) > 2_500_000
  function save() {
    if (next.guaranteedMonths === 0) { toast('一年发几个月至少填 1，不知道就空着', true); return false }
    const r = offerSchema.safeParse(next)
    if (!r.success) { toast('有一项数字超出合理范围，请检查', true); return false }
    if (!same()) return false
    const ok = edit(d => { if (here) d.personal.present = r.data; else d.personal.offers[row.id] = r.data }, here ? '已保存，可以和 Offer 比了' : 'Offer 已保存')
    if (ok) kept.clear()
    return ok
  }
  return <Sheet title={here ? '现在这份工作' : 'Offer 薪资'} close={close} tall foot={<Done act={save}>保存</Done>}>
    <div className="hero"><small className="muted">税前总包（现金 + 单位公积金）</small><h1 className="num" style={{ fontSize: '2.2rem' }}>{money(c.total ?? c.cash)}</h1>{c.total == null && c.cash != null && <p className="note">还没算公积金</p>}</div>
    <Again k={kept} />
    {net && <section className="card stack tight"><h3>税后到手估算</h3><div className="facts bare"><div><small>平均每月</small><b className="num">{money(net.month)}</b></div><div><small>每月社保</small><b className="num">{money(net.social)}</b></div><div><small>每月公积金</small><b className="num">{money(net.fund)}</b></div><div><small>一年到手</small><b className="num">{money(net.year)}</b></div></div><p className="note">按个人社保 10.5%、公积金比例与单位相同、年终奖选更省税的计税方式估算，没算房租等专项扣除。年初到手会多一些，年底少一些。各地社保基数有上下限，以工资条为准。{next.employerFundRate == null && '还没填公积金比例，现在按不缴算，实际到手会少一些。'}</p>{high && <p className="note" style={{ color: 'var(--amber)' }}>月薪较高时，社保一般按当地上限缴，不会按全额。在下面填上当地的社保基数上限，估算才准。</p>}</section>}
    <section className="card stack"><Field name="名称" value={v.label} on={label => set({ ...v, label })} /><div className="two">{offerFields.slice(0, 4).map(([k, n]) => <Field key={k} name={n} type="number" value={raw[k]} on={s => type({ ...raw, [k]: s })} />)}</div><p className="note">不知道就空着，确定没有填 0。</p></section>
    <section className="card stack"><h3>社保公积金与时间</h3><div className="two">{offerFields.slice(4).map(([k, n]) => <Field key={k} name={n} type="number" value={raw[k]} on={s => type({ ...raw, [k]: s })} />)}</div></section>
    <section className="card stack"><div className="two">{!here && <Select name="状态" value={v.kind} on={k => set({ ...v, kind: k as Offer['kind'] })} options={[['estimate', '口头或预估'], ['confirmed', '已确认']]} />}<Select name="币种" value={v.currency} on={k => set({ ...v, currency: k as Offer['currency'] })} options={[['CNY', '人民币'], ['USD', '美元'], ['HKD', '港币'], ['EUR', '欧元']]} /></div>{!here && <Field name="答复截止日" type="date" value={v.expiresOn ?? ''} on={s => set({ ...v, expiresOn: s || undefined })} />}<Field name="备注" area value={v.notes} on={notes => set({ ...v, notes })} /></section>
    {!here && data.personal.jobs[row.jobId] && <section className="list"><Row icon={<ScrollText />} color="#0f8f68" title="签约前核对" sub="拿到合同后，按这一家逐条勾" act={() => sign(true)} /></section>}{check && <SignSheet jobId={row.jobId} close={() => sign(false)} />}
    {saved && <RemoveOffer name={here ? '这份记录' : '这份 Offer'} remove={() => { kept.clear(); edit(d => { if (here) delete d.personal.present; else delete d.personal.offers[row.id] }, '已删除') }} />}
  </Sheet>
}
function RemoveOffer({ name, remove }: { name: string; remove: () => void }) {
  const leave = useLeave()
  return <button className="btn danger wide" onClick={() => { if (confirm('删除' + name + '？')) { remove(); leave() } }}><Trash2 size={18} />删除</button>
}
