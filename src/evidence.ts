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
/** 模型的整理结果逐条核对：没有来源、编号不存在、或数字在所引来源里找不到的，一律不要。 */
export function checkPoints(raw: string, sources: Source[]) {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}')
  let j: Record<string, unknown>
  try { j = JSON.parse(raw.slice(a, b + 1)) } catch { throw Error('整理结果的格式不对，请重试') }
  const digits = (s: string) => s.normalize('NFKC').replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []
  const backed = (t: string, ids: number[]) => { const have = new Set(ids.flatMap(i => digits(sources[i - 1].title + ' ' + sources[i - 1].text))); return digits(t).every(n => have.has(n)) }
  let dropped = 0
  const out = Object.fromEntries(groups.map(([k]) => [k, (Array.isArray(j[k]) ? j[k] as unknown[] : []).flatMap(x => {
    const o = x as { t?: unknown; s?: unknown }, t = typeof o?.t === 'string' ? o.t.trim().slice(0, 200) : '', s = [...new Set((Array.isArray(o?.s) ? o.s : [o?.s]).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= sources.length))]
    if (t && s.length && backed(t, s)) return [{ t, s }]
    dropped++; return []
  }).slice(0, 6)])) as Record<Key, Research['pay']>
  const sum = typeof j.sum === 'string' ? j.sum.trim().slice(0, 200) : ''
  return { ...out, sum: groups.some(([k]) => out[k].length) && backed(sum, sources.map((_, i) => i + 1)) ? sum : '', dropped }
}
