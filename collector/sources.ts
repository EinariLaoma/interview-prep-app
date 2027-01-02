import { packKey, type Source } from '../shared/feed.ts'
import { cityFromTitle, cityOf, dayOf, degreeOf, skillsOf, yearsOf } from '../shared/text.ts'
import { flagsOf, kindOfText, salaryOf, tidyBody, type RawDetail } from '../shared/jd.ts'
import { Blocked, post, type Http } from './http.ts'

export type Entry = { id: string; name: string; industry: string; alias: string[]; portalId?: string; source?: Source; seg?: string[]; /** 北森的自有域名，或大易的站点编号 */ host?: string }
export type Found = { key: string; title: string; type: number; cities: string[]; posted: number; degree: number; years: number; tags: string[]; salary?: string; flags?: number; detail?: RawDetail }
/** 上一版里这个岗位的记录，以及是否已经有详情。 */
export type Prior = (key: string) => (Found & { full: boolean }) | undefined
export type Result = { jobs: Found[]; total: number; complete: boolean; /** false 表示比官网声明的总数少几个，缺的不能马上当下线 */ exact?: boolean; note?: string }

const text = (x: unknown) => typeof x === 'string' ? x.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim() : ''
/** 标题里偶尔混入联系方式，公开数据里一律去掉。 */
export const tidyTitle = (s: string) => text(s).replace(/[（(]J?\d{3,8}[）)]/g, '').replace(/[\w.+-]+@[\w.-]+/g, '').replace(/1[3-9]\d{9}/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)
/** 无效日期（如 0001-01-01）记 0。 */
export function postedDay(v: unknown): number {
  if (typeof v === 'number') return v > 1e12 ? dayOf(v) : 0
  const m = String(v ?? '').match(/(20\d\d)\D{1,2}(\d{1,2})\D{1,2}(\d{1,2})/)
  return m ? dayOf(Date.UTC(+m[1], +m[2] - 1, +m[3]) - 8 * 3600000) : 0
}
function build(o: { key: string; title: string; type: number; places: string[]; posted: unknown; degree?: string; years?: string; duty: string; need: string; salary?: unknown; more?: [unknown, unknown, unknown, unknown, unknown] }): Found | null {
  const title = tidyTitle(o.title), key = packKey(o.key)
  if (!title || !/^[a-z0-9]{4,40}$/.test(key)) return null
  const duty = tidyBody(o.duty), need = tidyBody(o.need), body = duty + '\n' + need, [count, dept, place, type, perks] = o.more ?? []
  // 分类写着社招、标题却写着“校招”“2027届”的，以标题为准
  if (o.type < 2 && kindOfText(title) === '校招') o.type = 2
  const cities = [...new Set(o.places.map(cityOf).filter(Boolean))]
  if (!cities.length) { const c = cityFromTitle(o.title); if (c) cities.push(c) }
  return {
    key, title, type: o.type, cities: cities.slice(0, 6), posted: postedDay(o.posted), degree: degreeOf(o.degree ?? '', body),
    years: o.type > 1 && !o.years ? 0 : yearsOf(o.years ?? '', body), tags: skillsOf((title + '\n' + body).replace(/(?:社会|校园|公开|实习生?)招聘|招聘(?:公告|人数|流程|官网)/g, ' ')).slice(0, 12),
    salary: salaryOf(o.salary), flags: flagsOf(title, body), detail: duty || need ? [duty, need, Math.min(999, Math.max(0, Number(count) || 0)), tidyBody(dept, 40), tidyBody(place, 80), tidyBody(type, 30), tidyBody(perks, 200)] : undefined,
  }
}

// ---------- 北森 ----------
// 关键：不在 DisplayFields 里点名的字段，接口一律返回空值。旧版没带这个参数，城市、日期、学历才会全部“缺失”。
export const DISPLAY = ['Category', 'Kind', 'LocId', 'PostDate', 'Degree', 'YearsOfWorking', 'Salary', 'HeadCount', 'Org', 'DetailAddress', 'ClassificationOne', 'Duty', 'Require', 'Welfare', 'WorkTime']
export const PORTAL = /"PortalId"\s*:\s*"([a-f0-9-]{36})"/i
type Row = Record<string, unknown>
export function beisenType(row: Row, asked = 0) {
  const c = text(row.Category), id = +String(row.CategoryId ?? '')
  if (/实习/.test(c + text(row.Kind) + text(row.JobAdName))) return 3
  if (/校园|校招|应届/.test(c)) return 2
  if (/社会|社招/.test(c)) return 1
  return [1, 2, 3].includes(id) ? id : asked || (/20\d\d届|应届|管培/.test(text(row.JobAdName)) ? 2 : 0)
}
export async function beisen(c: Entry, http: Http, known: boolean): Promise<Result> {
  const base = 'https://' + (c.host ?? c.id + '.zhiye.com')
  let portalId = c.portalId ?? '', note = ''
  if (!portalId || !known) {
    const html = await http.text(base + '/')
    portalId ||= html.match(PORTAL)?.[1] ?? ''
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() ?? ''
    // 只有当页面明确写着另一家单位时才拒绝；通用标题（如“社会招聘”）放行并留痕。
    if (!c.alias.some(a => title.includes(a))) {
      if (/公司|集团|银行|证券|大学|医院/.test(title)) throw Error('站点标题不符：' + title.slice(0, 30))
      note = '站点标题：' + (title.slice(0, 30) || '空')
    }
  }
  const all = new Map<string, Found>()
  async function pull(filter: { PortalId: string; Category?: string[] }) {
    let size = 100, total = 0, rows = 0
    for (let page = 0; page < (size === 100 ? 100 : 300); page++) {
      const d = await http.json(base + '/api/Jobad/GetJobAdPageList', post(
        { PageIndex: page, PageSize: size, KeyWords: '', SpecialType: 0, LocId: [], ...filter, DisplayFields: DISPLAY },
        { Origin: base, Referer: base + '/social/jobs' }))
      const list: Row[] = Array.isArray(d?.Data) ? d.Data : d?.Data?.List ?? []
      total = Math.max(total, Number(d?.Count ?? d?.Data?.Count ?? 0))
      // 个别站点忽略大分页，静默少给。发现首页数量对不上时，改用每页 10 条从头取。
      if (page === 0 && size === 100 && list.length < Math.min(size, total)) { size = 10; page = -1; continue }
      if (!list.length) break
      for (const r of list) {
        const f = build({
          key: text(r.Id), title: text(r.JobAdName), type: beisenType(r, +(filter.Category?.[0] ?? 0)),
          places: Array.isArray(r.LocNames) ? r.LocNames.map(text) : [text(r.LocNames)], posted: r.PostDate, degree: text(r.Degree), years: text(r.YearsOfWorking),
          duty: String(r.Duty ?? ''), need: String(r.Require ?? ''), salary: r.Salary, more: [r.HeadCount, r.Org, r.DetailAddress, r.ClassificationOne, [r.Welfare, r.WorkTime].flat().filter(x => typeof x === 'string' && x).join('，')],
        })
        rows++
        if (f && !all.has(f.key)) all.set(f.key, f)
      }
      if (rows >= total) break
    }
    return total
  }
  let total = portalId ? await pull({ PortalId: portalId }) : 0
  if (!total) for (const k of ['1', '2', '3']) total += await pull({ PortalId: '', Category: [k] })
  return { jobs: [...all.values()], total, complete: all.size >= total, note }
}

// ---------- 腾讯 ----------
export async function tencent(_: Entry, http: Http): Promise<Result> {
  const all = new Map<string, Found>()
  let total = 0
  for (let page = 1; page <= 40; page++) {
    const d = await http.json('https://careers.tencent.com/tencentcareer/api/post/Query?keyword=&pageIndex=' + page + '&pageSize=100&language=zh-cn&area=cn')
    const list: Row[] = d?.Data?.Posts ?? []
    total = Math.max(total, Number(d?.Data?.Count ?? 0))
    if (!list.length) break
    for (const r of list) {
      const f = build({ key: String(r.PostId ?? ''), title: text(r.RecruitPostName), type: 1, places: [text(r.LocationName)], posted: r.LastUpdateTime, years: text(r.RequireWorkYearsName), duty: String(r.Responsibility ?? ''), need: '', more: [0, r.BGName, '', r.CategoryName, ''] })
      if (f) all.set(f.key, f)
    }
    if (page * 100 >= total) break
  }
  return { jobs: [...all.values()], total, complete: all.size >= total * .98, exact: all.size >= total }
}

// ---------- 大易 ----------
// 列表接口不带正文，学历和职责要逐个岗位再取一次。每次只补一部分，新发布的优先，已有的不重复取。
const DETAILS = 160, SPAN = 200_000
const form = (o: Record<string, string>): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) })
const real = (v: unknown) => v === 'undefined' || v === 'null' ? '' : text(v)
export async function hotjob(c: Entry, http: Http, prior: Prior = () => undefined, now = Date.now): Promise<Result> {
  const api = (path: string, o: Record<string, string>) => http.json('https://wecruit.hotjob.cn/wecruit/positionInfo/' + path + '/' + c.host + '?iSaJAx=isAjax&request_locale=zh_CN', form(o))
  // 同一个岗位两边都挂时，以先看到的社招为准
  const kinds: [string, number][] = [['2', 1], ['1', 2], ['12', 3]], rows = new Map<string, [Row, number]>(), start = now()
  // listed 数的是列表给出的条数。同一岗位社招校招都挂时会重复，拿去重后的数量和总数比，会误判成没取全
  let total = 0, listed = 0
  for (const [code, type] of kinds) for (let page = 1; page <= 200; page++) {
    const d = await api('listPosition', { isFrompb: 'true', recruitType: code, pageSize: '15', currentPage: String(page) })
    if (d?.type === 'error') throw Error(text(d.msg).slice(0, 40) || '官网返回错误')
    const list: Row[] = d?.data?.pageForm?.pageData ?? []
    listed += list.length
    for (const r of list) { const k = packKey(String(r.postId ?? '')); if (k && !rows.has(k)) rows.set(k, [r, type]) }
    if (page === 1) total += Number(d?.data?.positonNum ?? 0) || list.length
    if (!list.length || page >= Number(d?.data?.pageForm?.totalPage ?? 1)) break
  }
  const make = (k: string, r: Row, type: number, d?: Row) => build({
    key: k, title: real(d?.postName) || real(r.postName), type, places: (real(r.workPlaceStr) || real(d?.workPlaceStr)).split(/[、,，]/).map(s => /全部地区|全国/.test(s) ? '全国' : s), posted: real(r.publishDate) || real(d?.publishDate),
    degree: real(d?.education) || real(r.educationStr), years: (real(d?.workYears) || real(r.workYears)).replace(/^无经验$/, '经验不限'), duty: String(d?.workContent ?? ''), need: String(d?.serviceCondition ?? ''), salary: real(d?.salary) || real(r.salary), more: [r.recruitNumStr, '', '', real(r.postTypeName), ''],
  })
  const out = new Map<string, Found>(), queue: [string, Row, number, number][] = []
  for (const [k, [r, type]] of rows) {
    const f = make(k, r, type), p = prior(k)
    if (!f) continue
    // 标题和发布日期都没变，就沿用上次读到的学历、年限、技能，不再重复取
    const same = p && p.title === f.title && (!f.posted || p.posted === f.posted)
    out.set(k, same ? { ...p, type, detail: undefined } : f)
    if (!same || !p.full) queue.push([k, r, type, f.posted])
  }
  queue.sort((a, b) => b[3] - a[3])
  let n = 0
  for (const [k, r, type] of queue) {
    if (n >= DETAILS || now() - start > SPAN) break
    n++
    const d = await api('listPositionDetail', { postId: k }).catch(e => { if (e instanceof Blocked) throw e; return null })
    const f = d?.data && make(k, r, type, d.data)
    if (f) out.set(k, f)
  }
  return { jobs: [...out.values()], total, complete: listed >= total * .98, exact: listed >= total, note: queue.length > n ? '还有 ' + (queue.length - n) + ' 个岗位的详情，下次接着取' : '' }
}
export const collect = (c: Entry, http: Http, known: boolean, prior?: Prior) => c.source === 'tencent' ? tencent(c, http) : c.source === 'hotjob' ? hotjob(c, http, prior) : beisen(c, http, known)
export { Blocked }
