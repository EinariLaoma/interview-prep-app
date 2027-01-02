// 每日采集入口：node collector/run.ts --prev 上一版.json --out public/feed [--only id,id]
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RawFeed } from '../shared/feed.ts'
import { dayOf } from '../shared/text.ts'
import { client } from './http.ts'
import { SHARDS, shardOf, type RawDetail } from '../shared/jd.ts'
import { merge, metaOf, report, shards, type Outcome } from './merge.ts'
import { collect, type Entry, type Prior } from './sources.ts'

const arg = (k: string) => { const i = process.argv.indexOf('--' + k); return i < 0 ? '' : process.argv[i + 1] }
const out = arg('out') || 'public/feed', only = arg('only').split(',').filter(Boolean)
const entries: Entry[] = JSON.parse(readFileSync('data/companies.json', 'utf8')).filter((c: Entry) => !only.length || only.includes(c.id))
const prev: RawFeed | null = arg('prev') && existsSync(arg('prev')) ? JSON.parse(readFileSync(arg('prev'), 'utf8')) : null
const known = new Set(prev?.companies.filter(c => c.last > 0).map(c => c.id))
const outcomes: Outcome[] = entries.map(entry => ({ entry }))

// 上一版的详情分片放在 --prev 文件旁边的 d 目录
const prevDir = arg('prev') ? join(arg('prev'), '..', 'd') : '', cache = new Map<string, Record<string, RawDetail>>()
const shard = (s: string) => { if (!cache.has(s)) { const f = join(prevDir, s + '.json'); let v = {}; try { if (prevDir && existsSync(f)) v = JSON.parse(readFileSync(f, 'utf8')) } catch { /* 坏掉的分片当作没有 */ } cache.set(s, v) } return cache.get(s)! }
/** 逐个取详情的来源用得上：已经有的不再重复取。 */
const priorOf = (id: string): Prior => {
  const i = prev?.companies.findIndex(c => c.id === id) ?? -1, map = new Map(prev?.jobs.filter(j => j[0] === i).map(j => [j[2], j]))
  return k => { const j = map.get(k); return j && { key: k, title: j[1], type: j[3], cities: j[4].map(n => prev!.cities[n]), posted: j[5], degree: j[7], years: j[8], tags: j[9].map(n => prev!.tags[n]), salary: j[10] ?? '', flags: j[11] ?? 0, full: !!shard(shardOf(k))[k] } }
}

// 大易的各家官网其实是同一台服务器，最多两家同时取；其余每家一个域名，可以多几家一起。
const shared = outcomes.filter(o => o.entry.source === 'hotjob'), rest = outcomes.filter(o => o.entry.source !== 'hotjob')
async function worker(queue: Outcome[]) {
  for (let o = queue.shift(); o; o = queue.shift()) {
    const http = client(), t = Date.now()
    try { o.result = await collect(o.entry, http, known.has(o.entry.id), priorOf(o.entry.id)) } catch (e) { o.error = (e as Error).message }
    console.log(`${o.entry.name}\t${o.error ?? o.result!.jobs.length + ' / ' + o.result!.total}\t${http.calls()} 次\t${Date.now() - t} ms`)
  }
}
await Promise.all([...Array.from({ length: 6 }, () => worker(rest)), ...Array.from({ length: 2 }, () => worker(shared))])
// 跨国网络偶尔抖动：连接失败的站点隔一会儿再逐个试一次。被拒绝（403、429）的不再试。
const again = outcomes.filter(o => o.error === '连接失败' || o.error?.startsWith('HTTP 5'))
if (again.length) {
  await new Promise(r => setTimeout(r, 30000))
  for (const o of again) try { o.result = await collect(o.entry, client(800), known.has(o.entry.id), priorOf(o.entry.id)); delete o.error; console.log(o.entry.name + '\t补采 ' + o.result.jobs.length) } catch (e) { o.error = (e as Error).message; console.log(o.entry.name + '\t补采仍失败：' + o.error) }
}

const now = new Date(), today = dayOf(now.getTime())
const feed = merge(prev, outcomes, today, now.toISOString()), body = JSON.stringify(feed)
const summary = report(feed, outcomes)
// 先把上一版的详情全部读进内存，因为输出可能写到同一处。
const details = shards(feed, outcomes, shard)
summary.markdown += `\n\n岗位职责或要求：**${details.n}/${feed.jobs.length}** 个，官网写明薪资：**${feed.jobs.filter(j => j[10]).length}** 个`
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.markdown + '\n')
else console.log(summary.markdown)
if (!feed.jobs.length) { console.error('没有取到任何岗位，不覆盖上一版'); process.exit(1) }
// 城市大面积丢失过一次（接口改了字段）。上一版正常、这一版丢了，就不发布这一版。
const before = prev?.jobs.length ? prev.jobs.filter(j => j[4].length).length / prev.jobs.length : 0
if (before >= .9 && summary.cityRate < .8) { console.error('::error::城市填充率从 ' + Math.round(before * 100) + '% 掉到 ' + Math.round(summary.cityRate * 100) + '%，不覆盖上一版，请检查接口字段'); process.exit(1) }
if (summary.cityRate < .8) console.error('::warning::城市填充率低于 80%，请检查 DisplayFields 是否仍然有效')
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'jobs.json'), body)
writeFileSync(join(out, 'meta.json'), JSON.stringify(metaOf(feed, createHash('sha256').update(body).digest('hex').slice(0, 12), today)))

const dir = join(out, 'd')
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
for (let i = 0; i < SHARDS; i++) { const s = i.toString(16).padStart(3, '0'); writeFileSync(join(dir, s + '.json'), JSON.stringify(details.out.get(s) ?? {})) }
console.log('详情 ' + details.n + ' / ' + feed.jobs.length)
