import type { Meta, RawCompany, RawFeed, RawJob } from '../shared/feed.ts'
import { MAX_AGE, freshDay, isFresh } from '../shared/feed.ts'
import { shardOf, type RawDetail } from '../shared/jd.ts'
import type { Entry, Found, Result } from './sources.ts'

export type Outcome = { entry: Entry; result?: Result; error?: string }
type Kept = Found & { seen: number }

/** 把上一版公开数据和本次结果合成新版。上一版本身就是历史状态，不需要另存数据库。 */
export function merge(prev: RawFeed | null, outcomes: Outcome[], today: number, at: string): RawFeed {
  const before = new Map<string, { c: RawCompany; jobs: Map<string, Kept> }>()
  prev?.companies.forEach((c, i) => before.set(c.id, { c, jobs: new Map(prev.jobs.filter(j => j[0] === i).map(j => [j[2], {
    title: j[1], key: j[2], type: j[3], cities: j[4].map(n => prev.cities[n]), posted: j[5], seen: j[6], degree: j[7], years: j[8], tags: j[9].map(n => prev.tags[n]), salary: j[10] ?? '', flags: j[11] ?? 0,
  }])) }))
  const cities: string[] = [], tags: string[] = [], jobs: RawJob[] = [], companies: RawCompany[] = []
  const at_ = (table: string[], index: Map<string, number>, v: string) => index.get(v) ?? (index.set(v, table.push(v) - 1), table.length - 1)
  const ci = new Map<string, number>(), ti = new Map<string, number>()

  for (const { entry, result } of outcomes) {
    const old = before.get(entry.id), head = { id: entry.id, n: entry.name, i: entry.industry, src: entry.source ?? 'beisen', ...entry.host ? { h: entry.host } : {}, ...entry.seg?.length ? { g: entry.seg } : {} } as const
    // 失败，或突然返回空列表，都不当作“全部下线”。
    let usable = !!result && (result.jobs.length > 0 || !old?.jobs.size), drop: number | undefined
    // 原来有几十上百个，一下子少了一半以上，多半是官网改版或接口少给。先沿用上一版，第二天还这样才采信。
    if (usable && old && old.jobs.size >= 50 && result!.complete) {
      const live = [...old.jobs.values()].filter(j => !j.posted || today - j.posted <= MAX_AGE).length, got = result!.jobs.filter(f => !f.posted || today - f.posted <= MAX_AGE).length
      if (got < live / 2 && !(old.c.drop && today > old.c.drop)) { usable = false; drop = old.c.drop ?? today }
    }
    let list: Kept[], company: RawCompany
    if (!usable || !result) {
      list = old ? [...old.jobs.values()] : []
      company = old ? { ...old.c, ...head, s: 'stale', ...drop ? { drop } : {} } : { ...head, s: 'fail', c: 0, since: 0, last: 0, spark: [], log: [] }
    } else {
      const since = old?.c.since || today
      const now = new Map<string, Kept>(), aged = new Set<string>(), miss: string[] = []
      for (const f of result.jobs) {
        if (f.posted && today - f.posted > MAX_AGE) { aged.add(f.key); continue }
        now.set(f.key, { ...f, seen: old?.jobs.get(f.key)?.seen ?? today })
      }
      const base = !old?.c.last
      const added = !base ? [...now.keys()].filter(k => !old.jobs.has(k)).length : 0
      let gone = 0
      // 官网还列着、只是太久没更新的，不收录，也不算下线。没取全的全部保留；差几个的，连续两次没见到才算下线。
      for (const [k, j] of old?.jobs ?? []) {
        if (now.has(k) || aged.has(k)) continue
        if (!result.complete) now.set(k, j)
        else if (result.exact === false && !old!.c.miss?.includes(k)) { now.set(k, j); miss.push(k) }
        else gone++
      }
      list = [...now.values()]
      const spark = [...(old?.c.spark ?? []).filter(([d]) => d !== today), [today, list.length] as [number, number]].slice(-30)
      // 建立基线的那天，全部岗位都是第一次见到，不能算新增。
      const past = (old?.c.log ?? []).filter(([d]) => d !== since), same = past.find(([d]) => d === today)
      const log = since !== today ? [...past.filter(([d]) => d !== today), [today, added + (same?.[1] ?? 0), gone + (same?.[2] ?? 0)] as [number, number, number]].slice(-14) : []
      company = { ...head, s: result.complete ? 'ok' : 'partial', c: result.total, since, last: today, spark, log, ...miss.length ? { miss } : {} }
    }
    const index = companies.push(company) - 1
    for (const j of list) jobs.push([index, j.title, j.key, j.type, j.cities.map(c => at_(cities, ci, c)), j.posted, j.seen, j.degree, j.years, j.tags.map(t => at_(tags, ti, t)), j.salary ?? '', j.flags ?? 0])
  }
  return { v: 1, at, companies, cities, tags, jobs }
}
/** 详情按编号分片。这次没采到的岗位沿用上一版，已下线的不再保留。 */
export function shards(feed: RawFeed, outcomes: Outcome[], before: (shard: string) => Record<string, RawDetail>) {
  const now = new Map(outcomes.flatMap(o => o.result?.jobs ?? []).filter(j => j.detail).map(j => [j.key, j.detail!])), out = new Map<string, Record<string, RawDetail>>(), old = new Map<string, Record<string, RawDetail>>()
  let n = 0
  for (const j of feed.jobs) {
    const s = shardOf(j[2])
    if (!old.has(s)) old.set(s, before(s))
    const d = now.get(j[2]) ?? old.get(s)![j[2]]
    if (!d) continue
    n++; (out.get(s) ?? out.set(s, {}).get(s)!)[j[2]] = d
  }
  return { out, n }
}
export function metaOf(feed: RawFeed, hash: string, today: number): Meta {
  const days = new Map<number, [number, number, number]>()
  for (const c of feed.companies) for (const [d, a, g] of c.log) { const x = days.get(d) ?? [d, 0, 0]; x[1] += a; x[2] += g; days.set(d, x) }
  return {
    v: 1, at: feed.at, hash, jobs: feed.jobs.length, companies: feed.companies.length, ok: feed.companies.filter((c, i) => c.s !== 'fail' && feed.jobs.some(j => j[0] === i)).length,
    fresh: feed.jobs.filter(j => isFresh(freshDay(feed.companies[j[0]].src, j[5]), j[6], feed.companies[j[0]].since, today)).length, days: [...days.values()].sort((a, b) => a[0] - b[0]).slice(-14),
  }
}
/** 采集质量表：字段填充率直接写进运行摘要，城市再丢一次能立刻看见。 */
export function report(feed: RawFeed, outcomes: Outcome[]) {
  const pct = (n: number, d: number) => d ? Math.round(n * 100 / d) + '%' : '—'
  const rows = feed.companies.map((c, i) => {
    const jobs = feed.jobs.filter(j => j[0] === i), o = outcomes[i]
    return { name: c.n, state: { ok: '完整', partial: '未取全', stale: '沿用上次', fail: '失败' }[c.s], got: jobs.length, total: c.c, city: pct(jobs.filter(j => j[4].length).length, jobs.length), date: pct(jobs.filter(j => j[5]).length, jobs.length), kind: pct(jobs.filter(j => j[3]).length, jobs.length), note: o.error ?? o.result?.note ?? '' }
  })
  const n = feed.jobs.length, city = feed.jobs.filter(j => j[4].length).length, date = feed.jobs.filter(j => j[5]).length
  const okay = feed.companies.filter(c => c.s === 'ok').length
  return {
    n, cityRate: n ? city / n : 0, okay,
    markdown: ['## 国内岗位采集', '', `在招 **${n}** 个，完整 **${okay}/${feed.companies.length}** 家，城市填充 **${pct(city, n)}**，日期填充 **${pct(date, n)}**`, '',
      '|企业|状态|收录|官网总数|城市|日期|类型|说明|', '|---|---|---:|---:|---:|---:|---:|---|',
      ...rows.map(r => `|${r.name}|${r.state}|${r.got}|${r.total}|${r.city}|${r.date}|${r.kind}|${r.note.replace(/\|/g, '/')}|`)].join('\n'),
  }
}
