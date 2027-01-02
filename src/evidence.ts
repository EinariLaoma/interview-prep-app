import { tidyBody } from '../shared/jd.ts'
import { clean } from '../shared/text.ts'
import { goodLink, type Research } from './storage.ts'

export const groups = [['pay', '薪资'], ['life', '待遇和作息'], ['good', '大家说好的'], ['bad', '大家吐槽的'], ['interview', '面试'], ['risk', '要留意的']] as const
type Key = typeof groups[number][0]
type Source = Research['sources'][number]
/** “宁德时代新能源科技股份有限公司” → “宁德时代新能源”，用来判断网页说的是不是这一家。 */
export const shortName = (s: string) => s.replace(/[（(].*?[）)]/g, '').replace(/(?:股份|控股|科技|实业)*(?:有限责任公司|有限公司|集团公司|集团|公司)$/, '').trim() || s
export function pickSources(company: string, found: { topic: string; list: { title: string; content: string; url: string }[] }[]): Source[] {
  const name = clean(shortName(company)), seen = new Map<string, Source>()
  for (const { topic, list } of found) for (const r of list) {
    const title = tidyBody(r.title, 120), text = tidyBody(r.content, 700)
    // 没提到这家企业的网页直接丢掉，避免把别家的薪资算到它头上
    if (!title || !text || !name || !clean(title + text).includes(name) || !goodLink(r.url) || seen.has(r.url)) continue
    seen.set(r.url, { title, url: r.url, host: new URL(r.url).hostname.replace(/^www\./, ''), text, topic })
  }
  return [...seen.values()].slice(0, 30)
}
const unitOf = (u = '') => /万|w/i.test(u) ? '万' : /千|k/i.test(u) ? '千' : /%|％/.test(u) ? '%' : /小时/.test(u) ? '小时' : /天/.test(u) ? '天' : /薪|个月/.test(u) ? '月数' : ''
type Num = { n: string; u: string; at: number }
/** 文字里的数字和它的单位。“8-12K”里的 8 没写单位，跟着 12 走。 */
function numbers(s: string): Num[] {
  const list = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(万|千|w(?![a-z])|k(?![a-z])|%|％|小时|天|薪|个月)?/gi)].map(m => ({ n: m[1], u: unitOf(m[2]), at: m.index, end: m.index + m[0].length }))
  for (let i = list.length - 2; i >= 0; i--) if (!list[i].u && list[i + 1].u && /^\s*[-~—–至到]\s*$/.test(s.slice(list[i].end, list[i + 1].at))) list[i].u = list[i + 1].u
  return list
}
/** 数字附近写的是月、年、天还是小时。写法对不上的，数字相同也不算有依据。 */
const periodOf = (s: string) => [[/月薪|每月|\/\s*月|一个月|月收入|底薪/, '月'], [/年薪|年包|每年|\/\s*年|一年|年收入|年总包/, '年'], [/日薪|每天|\/\s*天|日结/, '天'], [/时薪|每小时|\/\s*小时/, '时']].filter(([re]) => (re as RegExp).test(s)).map(x => x[1] as string)
function supported(claim: string, source: string) {
  const c = claim.normalize('NFKC').replace(/(?<=\d),(?=\d)/g, ''), t = source.normalize('NFKC').replace(/(?<=\d),(?=\d)/g, ''), have = numbers(t)
  return numbers(c).every(x => {
    const want = periodOf(c.slice(Math.max(0, x.at - 8), x.at + 14))
    return have.some(y => {
      if (y.n !== x.n || x.u !== y.u && (x.u || y.u)) return false
      const near = periodOf(t.slice(Math.max(0, y.at - 8), y.at + 14))
      return !want.length || !near.length || want.some(w => near.includes(w))
    })
  })
}
/** 模型的整理结果逐条核对：没有来源、编号不存在、数字在所引来源里找不到，或者单位、月薪年薪对不上的，一律不要。 */
export function checkPoints(raw: string, sources: Source[]) {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}')
  let j: Record<string, unknown>
  try { j = JSON.parse(raw.slice(a, b + 1)) } catch { throw Error('整理结果的格式不对，请重试') }
  const backed = (t: string, ids: number[]) => supported(t, ids.map(i => sources[i - 1].title + ' \n ' + sources[i - 1].text).join(' \n '))
  let dropped = 0
  const out = Object.fromEntries(groups.map(([k]) => [k, (Array.isArray(j[k]) ? j[k] as unknown[] : []).flatMap(x => {
    const o = x as { t?: unknown; s?: unknown }, t = typeof o?.t === 'string' ? o.t.trim().slice(0, 200) : '', s = [...new Set((Array.isArray(o?.s) ? o.s : [o?.s]).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= sources.length))]
    if (t && s.length && backed(t, s)) return [{ t, s }]
    dropped++; return []
  }).slice(0, 6)])) as Record<Key, Research['pay']>
  const sum = typeof j.sum === 'string' ? j.sum.trim().slice(0, 200) : ''
  return { ...out, sum: groups.some(([k]) => out[k].length) && backed(sum, sources.map((_, i) => i + 1)) ? sum : '', dropped }
}
