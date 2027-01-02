import { cityOf, clean, dayOf, families, familyOf, type Family } from './text.ts'

/** 公开岗位数据的压缩格式。只含列表要用的字段；职责和要求的全文在 d/ 目录分片存放，见 jd.ts。 */
export type RawCompany = {
  id: string; n: string; i: string; src: Source
  /** ok 完整 · partial 未取全 · stale 本次失败沿用上次 · fail 尚无数据 */
  s: 'ok' | 'partial' | 'stale' | 'fail'
  /** 官网声明的在招总数 */
  c: number
  /** 首次建立基线的日期，基线当天出现的岗位不算“新上” */
  since: number
  /** 最近一次成功的日期 */
  last: number
  /** [日期, 在招数]，最多 30 天 */
  spark: [number, number][]
  /** [日期, 新增, 下线]，最多 14 天 */
  log: [number, number, number][]
  /** 官网没给全时，上一次没见到的岗位编号。连续两次都没见到才算下线 */
  miss?: string[]
  /** 收录数突然掉了一半以上的那天。先沿用上一版，第二天还是这样才采信 */
  drop?: number
  /** 北森用自己域名的写域名；大易写站点编号（SU 开头） */
  h?: string
  /** 新能源里的细分，可以有几个 */
  g?: string[]
}
export type Source = 'beisen' | 'tencent' | 'hotjob'
/** [企业序号, 标题, 岗位编号, 类型, 城市序号[], 发布日, 首次发现日, 学历, 年限, 技能序号[], 官网写明的薪资, 留意事项（按位，见 jd.ts 的 flagNames）] */
export type RawJob = [number, string, string, number, number[], number, number, number, number, number[], string?, number?]
export type RawFeed = { v: 1; at: string; companies: RawCompany[]; cities: string[]; tags: string[]; jobs: RawJob[] }
export type Meta = { v: 1; at: string; hash: string; jobs: number; companies: number; ok: number; fresh: number; days: [number, number, number][] }

export const kinds = ['其他', '社招', '校招', '实习'] as const
export type Kind = typeof kinds[number]
export type Company = RawCompany & { index: number; count: number; fresh: number; official: string }
export type Job = {
  id: string; key: string; company: Company; title: string; kind: Kind; cities: string[]
  posted: number; seen: number; degree: number; years: number; tags: string[]; family: Family
  salary: string; flags: number; isNew: boolean; url: string; hay: string
}
export type Feed = { at: number; today: number; companies: Company[]; jobs: Job[]; byId: Map<string, Job>; cities: [string, number][]; families: [Family, number][]; industries: [string, number][]; segments: [string, number][] }

/** 新能源内部的细分，按产业链顺序。 */
export const segments = ['锂电池', '固态电池', '储能', '电池材料', '锂电设备', '光伏', '风电', '氢能', '充换电', '电驱电控']
/** 行业和细分放在同一个多选里：只选大类就看整类；选了细分，就在细分里找，大类里的其他企业不再带出来。 */
export function inField(c: { i: string; g?: string[] }, picks: string[]) {
  if (!picks.length) return true
  const segs = picks.filter(x => segments.includes(x))
  if (segs.length && c.g?.some(x => segs.includes(x))) return true
  return picks.includes(c.i) && !(segs.length && c.g?.length)
}

const uuid = (k: string) => k.length === 32 ? k.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : k
export const packKey = (id: string) => id.replace(/-/g, '').toLowerCase()
// 页面文件叫 school.html，但详情页只认 campus；写成 school 会一直停在加载中
const hotPage = (kind: number) => kind === 2 ? 'campus' : kind === 3 ? 'intern' : 'society'
export function jobUrl(src: Source, company: string, key: string, kind: number, host = '') {
  if (src === 'hotjob') return 'https://wecruit.hotjob.cn/' + host + '/pb/posDetail.html?postId=' + key + '&postType=' + hotPage(kind)
  if (src === 'tencent') return 'https://careers.tencent.com/jobdesc.html?postId=' + key
  // 北森的详情页按编号取数，路径里的类别只影响页头，不影响内容。
  return 'https://' + (host || company + '.zhiye.com') + '/' + (kind === 2 ? 'campus' : kind === 3 ? 'intern' : 'social') + '/detail?jobAdId=' + uuid(key)
}
export function siteUrl(src: Source, id: string, host = '') {
  return src === 'hotjob' ? 'https://wecruit.hotjob.cn/' + host + '/pb/index.html' : src === 'tencent' ? 'https://careers.tencent.com/search.html' : 'https://' + (host || id + '.zhiye.com') + '/'
}
/** 新上：三天内发布，或三天内才首次被采到（基线当天除外）。 */
export const isFresh = (posted: number, seen: number, since: number, today: number) =>
  posted > 0 ? today - posted <= 3 && posted <= today + 1 : seen > since && today - seen <= 3

/** 腾讯给的是最后更新时间，不是发布时间，所以只按首次出现算新上。 */
export const freshDay = (src: Source, posted: number) => src === 'tencent' ? 0 : posted
/** 发布超过这么多天的不再收录。 */
export const MAX_AGE = 400

const tally = <T extends string>(list: T[]) => {
  const m = new Map<T, number>()
  for (const x of list) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}
export function decode(raw: RawFeed, now = Date.now()): Feed {
  if (raw?.v !== 1 || !Array.isArray(raw.jobs) || !Array.isArray(raw.companies)) throw Error('岗位数据格式不符')
  const today = dayOf(now)
  const companies: Company[] = raw.companies.map((c, index) => ({ ...c, index, count: 0, fresh: 0, official: siteUrl(c.src, c.id, c.h) }))
  const jobs: Job[] = []
  for (const [ci, title, key, k, cityIdx, posted, seen, degree, years, tagIdx, salary, flags] of raw.jobs) {
    const company = companies[ci]
    if (!company) continue
    const cities = cityIdx.map(i => raw.cities[i]), fresh = isFresh(freshDay(company.src, posted), seen, company.since, today)
    company.count++
    if (fresh) company.fresh++
    jobs.push({
      id: company.src + '/' + company.id + '/' + key, key, company, title, kind: kinds[k] ?? '其他', cities, posted, seen, degree, years,
      tags: tagIdx.map(i => raw.tags[i]), family: familyOf(title), salary: salary ?? '', flags: flags ?? 0, isNew: fresh,
      url: jobUrl(company.src, company.id, key, k, company.h), hay: clean(title + ' ' + company.n),
    })
  }
  // 同一天的岗位按编号打散，避免整屏都是同一家企业。
  jobs.sort((a, b) => (b.posted || b.seen) - (a.posted || a.seen) || (a.key < b.key ? -1 : 1))
  const fam = new Map(tally(jobs.map(j => j.family)))
  return {
    at: Date.parse(raw.at), today, companies, jobs, byId: new Map(jobs.map(j => [j.id, j])),
    cities: tally(jobs.flatMap(j => j.cities)), families: families.filter(f => fam.has(f)).map(f => [f, fam.get(f)!]),
    industries: tally(jobs.map(j => j.company.i)),
    segments: segments.map(s => [s, jobs.filter(j => j.company.g?.includes(s)).length] as [string, number]).filter(x => x[1]),
  }
}

export type Filter = { text: string; cities: string[]; families: string[]; industries: string[]; kind: string; degree: number; fresh: boolean; fit: boolean; company: string }
export const noFilter: Filter = { text: '', cities: [], families: [], industries: [], kind: '', degree: 0, fresh: false, fit: false, company: '' }
/** 空格分隔为“且”，词内按同义词组扩展为“或”。fit 要用匹配度判断，由调用的页面处理。 */
export function filterJobs(jobs: Job[], f: Filter, groups: string[][] = []) {
  const words = f.text.split(/[\s,，、]+/).map(clean).filter(Boolean).map(w => expand(w, groups))
  const cities = f.cities.map(c => cityOf(c) || c)
  return jobs.filter(j =>
    (!f.company || j.company.id === f.company) &&
    (!f.fresh || j.isNew) &&
    (!f.kind || j.kind === f.kind) &&
    (!f.families.length || f.families.includes(j.family)) &&
    inField(j.company, f.industries) &&
    (!f.degree || !j.degree || j.degree <= f.degree) &&
    (!cities.length || j.cities.some(c => c === '全国' || cities.includes(c))) &&
    words.every(any => any.some(w => j.hay.includes(w) || j.tags.some(t => clean(t) === w) || j.cities.some(c => c === w))))
}
export function expand(word: string, groups: string[][]) {
  const w = clean(word)
  const g = groups.find(g => g.some(x => clean(x) === w))
  return g ? [...new Set([w, ...g.map(clean)])] : [w]
}
