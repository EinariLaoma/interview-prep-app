import { stages, type Person } from './storage.ts'

/** 首页“今天要做的”：从投递记录里推出来，不用使用者自己列。越急的越靠前。 */
export type Todo = { id: string; kind: 'late' | 'prepare' | 'offer' | 'next' | 'nudge' | 'decide'; title: string; sub: string; jobId: string }
const DAY = 86400000
type App = Person['applications'][string]
/** 已经过去的笔试或面试，最近的在前。取消的不算。 */
const held = (p: Person, a: App, now: number) => Object.values(p.agenda).filter(x => x.applicationId === a.id && x.status !== 'cancelled' && (x.kind === 'interview' || x.kind === 'test') && Date.parse(x.startAt) < now).sort((x, y) => y.startAt.localeCompare(x.startAt))
/** 最后一次有动静：进度变化、问过进度，或者刚面试完。 */
export const lastMove = (p: Person, a: App, now = Date.now()) => Math.max(Date.parse(a.history.at(-1)!.at) || 0, a.nudged ? Date.parse(a.nudged) : 0, Date.parse(held(p, a, now)[0]?.startAt ?? '') || 0)
/** Offer 对应的那次投递还没结束。没关联投递的旧记录，看这个岗位最近一次的状态。 */
export function offerLive(p: Person, o: { jobId: string; applicationId?: string }) {
  const all = Object.values(p.applications).filter(a => a.jobId === o.jobId), a = o.applicationId ? p.applications[o.applicationId] : all.find(a => a.stage !== 'archived') ?? all.at(-1)
  return a?.stage !== 'archived'
}
const clock = (t: number, now: number) => { const d = new Date(t), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY); return (days === 0 ? '今天 ' : days === 1 ? '明天 ' : days === 2 ? '后天 ' : d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日 ') + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }
export function todos(p: Person, now = Date.now()): Todo[] {
  const out: Todo[] = [], name = (id: string) => p.jobs[id]?.company ?? '', busy = new Set<string>()
  for (const a of Object.values(p.agenda).filter(a => a.status === 'open').sort((a, b) => a.startAt.localeCompare(b.startAt))) {
    const t = Date.parse(a.startAt)
    if (t < now) { out.push({ id: a.id, kind: 'late', jobId: a.jobId, title: '记一下' + a.title + '的结果', sub: name(a.jobId) + '，' + clock(t, now).replace(/ .*/, '') + '已经过了' }); busy.add(a.jobId) }
    else if (t - now < 2 * DAY && a.kind !== 'follow-up') { out.push({ id: a.id, kind: 'prepare', jobId: a.jobId, title: '准备' + a.title, sub: name(a.jobId) + '，' + clock(t, now) }); busy.add(a.jobId) }
  }
  for (const o of Object.values(p.offers)) if (o.expiresOn && offerLive(p, o)) {
    const left = Math.round((Date.parse(o.expiresOn + 'T00:00:00') - new Date(now).setHours(0, 0, 0, 0)) / DAY)
    if (left >= 0 && left <= 5) { out.push({ id: o.id, kind: 'offer', jobId: o.jobId, title: '答复' + o.label + '的 Offer', sub: left ? '还有 ' + left + ' 天到期' : '今天到期' }); busy.add(o.jobId) }
  }
  const apps = Object.values(p.applications).filter(a => a.stage !== 'archived')
  for (const a of apps) if (a.nextAction?.trim() && !busy.has(a.jobId)) { out.push({ id: a.id, kind: 'next', jobId: a.jobId, title: a.nextAction.trim(), sub: name(a.jobId) }); busy.add(a.jobId) }
  const quiet = apps.filter(a => ['applied', 'written', 'first', 'second', 'final'].includes(a.stage) && !busy.has(a.jobId) && now - lastMove(p, a, now) >= 7 * DAY && !Object.values(p.agenda).some(x => x.applicationId === a.id && x.status === 'open')).sort((a, b) => lastMove(p, a, now) - lastMove(p, b, now))
  for (const a of quiet) out.push({ id: a.id, kind: 'nudge', jobId: a.jobId, title: '问问' + name(a.jobId) + '的进度', sub: stages[a.stage] + '后 ' + Math.floor((now - lastMove(p, a, now)) / DAY) + ' 天没动静' })
  const moved = new Set(Object.values(p.applications).filter(a => a.stage !== 'watching').map(a => a.jobId))
  const idle = Object.values(p.jobs).filter(j => !moved.has(j.id) && !busy.has(j.id) && now - (Date.parse(j.captured) || now) >= 3 * DAY)
  if (idle.length) out.push({ id: 'idle', kind: 'decide', jobId: idle.length === 1 ? idle[0].id : '', title: idle.length === 1 ? idle[0].title + '，投还是不投' : '有 ' + idle.length + ' 个收藏还没投', sub: idle.length === 1 ? idle[0].company + '，收藏超过三天了' : '收藏超过三天了，挑合适的投出去' })
  return out
}
/** 跟进时可以直接发的话，在本机拼出来，不经过 AI。 */
export function nudgeText(p: Person, jobId: string) {
  const j = p.jobs[jobId], a = Object.values(p.applications).find(a => a.jobId === jobId && a.stage !== 'archived'), day = (s: string) => { const d = new Date(s); return '我在 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' }
  const went = !!a && ['written', 'first', 'second', 'final'].includes(a.stage)
  // 投递日期只能说投递。面试日期只有日程里真有这一场才写，否则说“之前”。
  const event = went ? held(p, a, Date.now()).find(x => x.title.includes(stages[a.stage])) : undefined
  const when = went ? event ? day(event.startAt) : '我之前' : a?.submittedAt ? day(a.submittedAt) : '我之前', round = went ? '参加了“' + j.title + '”的' + stages[a.stage] : '投递了“' + j.title + '”'
  return '您好，' + when + round + '，对这个岗位很感兴趣，想请问目前的进度。如果需要补充材料，我可以马上提供。谢谢。'
}
/** 路线图上五站各有几个。 */
export const stops = ['saved', 'applied', 'written', 'talk', 'offer'] as const
export type Stop = typeof stops[number]
export const stopNames: Record<Stop, string> = { saved: '收藏', applied: '已投', written: '笔试', talk: '面试', offer: 'Offer' }
export const stopOf = (s?: string): Stop | 'end' => !s || s === 'watching' ? 'saved' : s === 'archived' ? 'end' : s === 'applied' || s === 'written' || s === 'offer' ? s : 'talk'
export function countStops(p: Person) {
  const n: Record<Stop | 'end', number> = { saved: 0, applied: 0, written: 0, talk: 0, offer: 0, end: 0 }
  for (const j of Object.values(p.jobs)) { const all = Object.values(p.applications).filter(a => a.jobId === j.id), a = all.find(a => a.stage !== 'archived') ?? all.at(-1); n[stopOf(a?.stage)]++ }
  return n
}
/** 投出去的里面，有几个走到了笔试或更后面。 */
export function replies(p: Person) {
  const sent = Object.values(p.applications).filter(a => a.submittedAt)
  return { sent: sent.length, back: sent.filter(a => a.history.some(h => ['written', 'first', 'second', 'final', 'offer'].includes(h.to))).length }
}
