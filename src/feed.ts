import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { decode, type Feed, type Meta } from '../shared/feed'
import { rank, score, target, type Score } from '../shared/match'
import type { Job } from '../shared/feed'
import type { Person } from './storage'
import { flagNames, openDetail, shardOf, type Detail, type RawDetail } from '../shared/jd'
import synonyms from '../data/synonyms.json'
import { P } from './storage'

// 岗位数据：先用本机缓存秒开，再比对版本号，有更新才下载。
/** 列表和推荐里要不要显示这个岗位：排除点过“不合适”的岗位、不想看的企业，以及带有想避开的事项的岗位。 */
export function useVisible(p: Person) {
  return useMemo(() => {
    const skips = new Set(p.skips), firms = new Set(p.skipCompanies.map(c => c.id)), avoid = flagNames.reduce((n, f, i) => p.preferences.avoid.includes(f) ? n | 1 << i : n, 0)
    return (j: Job) => !skips.has(j.id) && !firms.has(j.company.id) && !(j.flags & avoid)
  }, [p.skips, p.skipCompanies, p.preferences.avoid])
}
export type FeedState = { status: 'loading' | 'ready' | 'empty' | 'error'; feed: Feed | null; meta: Meta | null; busy: boolean; note: string }
let state: FeedState = { status: 'loading', feed: null, meta: null, busy: false, note: '' }
const subs = new Set<() => void>()
const set = (p: Partial<FeedState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
const NAME = P + 'feed', KEY = './feed/jobs.json', META = './feed/meta.json'
const store = async () => 'caches' in window ? caches.open(NAME).catch(() => null) : null

export async function refresh() {
  if (state.busy) return
  set({ busy: true, note: '' })
  try {
    const c = await store()
    if (!state.feed) {
      const [a, b] = await Promise.all([c?.match(KEY), c?.match(META)])
      if (a && b) try { set({ feed: decode(await a.json()), meta: await b.json(), status: 'ready' }) } catch { await c?.delete(KEY) }
    }
    const r = await fetch(META + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(12000) })
    if (r.status === 404) { if (!state.feed) set({ status: 'empty' }); return }
    if (!r.ok) throw Error()
    const meta: Meta = await r.clone().json()
    if (meta.v !== 1) throw Error()
    if (state.feed && state.meta?.hash === meta.hash) return
    const j = await fetch(KEY + '?h=' + meta.hash, { signal: AbortSignal.timeout(90000) })
    if (!j.ok) throw Error()
    const keep = j.clone(), feed = decode(await j.json())
    set({ feed, meta, status: 'ready' })
    await Promise.all([c?.put(KEY, keep), c?.put(META, r)]).catch(() => { })
  } catch {
    set(state.feed ? { note: '没连上网络，先显示上次的岗位' } : { status: 'error' })
  } finally { set({ busy: false }) }
}
export function useFeed() {
  return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)
}
/** 岗位详情：打开哪个岗位才取它所在的那一片（几十 KB），取过的断网也能看。 */
const pieces = new Map<string, Promise<Record<string, RawDetail>>>()
async function piece(s: string) {
  const path = './feed/d/' + s + '.json', c = await store()
  try {
    const r = await fetch(path + '?h=' + (state.meta?.hash ?? ''), { signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw Error()
    await c?.put(path, r.clone()).catch(() => { })
    return await r.json() as Record<string, RawDetail>
  } catch (e) { const old = await c?.match(path); if (old) return await old.json() as Record<string, RawDetail>; throw e }
}
export type DetailState = { status: 'none' | 'loading' | 'ready' | 'error'; d: Detail | null; retry: () => void }
export function useDetail(job: Job | null): DetailState {
  const [v, set] = useState<{ id: string; status: DetailState['status']; d: Detail | null }>({ id: '', status: 'loading', d: null }), [n, again] = useState(0)
  useEffect(() => {
    if (!job) return
    let live = true
    const s = shardOf(job.key), k = (state.meta?.hash ?? '') + s
    if (!pieces.has(k)) pieces.set(k, piece(s).catch(e => { pieces.delete(k); throw e }))
    pieces.get(k)!.then(x => { if (live) set({ id: job.id, status: x[job.key] ? 'ready' : 'none', d: x[job.key] ? openDetail(x[job.key]) : null }) }, () => { if (live) set({ id: job.id, status: 'error', d: null }) })
    return () => { live = false }
  }, [job, n])
  const mine = job && v.id === job.id
  return { status: !job ? 'none' : mine ? v.status : 'loading', d: mine ? v.d : null, retry: () => { set({ id: '', status: 'loading', d: null }); again(n + 1) } }
}
export function useFeedLoader() {
  useEffect(() => {
    void refresh()
    const wake = () => { if (!document.hidden && (!state.meta || Date.now() - Date.parse(state.meta.at) > 6 * 3600000)) void refresh() }
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])
}

export type Hit = { job: Job; score: Score }
let memo: { key: string; feed: Feed | null; map: Map<string, Score>; list: Hit[] } = { key: '', feed: null, map: new Map(), list: [] }
export const groupsOf = (p: Person) => [...p.synonyms, ...synonyms as string[][]]
export const resumeText = (p: Person) => {
  const v = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body
  return v ? [v.role, v.education, v.work, v.projects, v.skills, v.awards].join('\n') : ''
}
/** 给 AI 看的简历：分段带标题，既方便模型理解，也让隐私识别知道哪一段是学校、哪一段是公司。 */
export const resumeForAi = (p: Person) => {
  const v = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body
  const years = p.preferences.years
  return v ? ([['工作年限', years < 0 ? '' : years ? years + ' 年' : '应届或不到 1 年'], ['求职意向', v.role], ['教育背景', v.education], ['工作经历', v.work], ['项目经历', v.projects], ['专业技能', v.skills], ['证书与成果', v.awards]] as const).filter(x => x[1].trim()).map(([k, s]) => '【' + k + '】\n' + s.trim()).join('\n') : ''
}
/** 全部在招岗位都打分，不再只看“新增”。 */
export function useMatches(p: Person) {
  const { feed } = useFeed()
  const resume = resumeText(p), key = JSON.stringify([p.preferences, resume, p.synonyms])
  return useMemo(() => {
    if (memo.key === key && memo.feed === feed) return memo
    const t = target(p.preferences, resume, groupsOf(p)), map = new Map<string, Score>(), list: Hit[] = []
    if (feed && t.ready) for (const job of feed.jobs) {
      if (t.industries.length && !t.industries.includes(job.company.i)) continue
      const s = score(job, t)
      if (s) { map.set(job.id, s); if (s.value >= 60) list.push({ job, score: s }) }
    }
    const at = (h: Hit) => rank(h.score.value, (feed?.today ?? 0) - (h.job.posted || h.job.seen))
    list.sort((a, b) => at(b) - at(a) || (b.job.posted || b.job.seen) - (a.job.posted || a.job.seen))
    return memo = { key, feed, map, list }
  }, [key, feed])
}
