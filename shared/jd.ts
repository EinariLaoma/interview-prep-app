import { cityNames, cityOf, degreeOf, skillsOf, yearsOf } from './text.ts'

/** 岗位详情，按岗位编号分片存放，打开某个岗位时才下载它所在的那一小片。 */
export type Detail = { duty: string; need: string; count: number; dept: string; place: string; type: string; perks: string }
/** [职责, 要求, 招聘人数, 部门, 工作地址, 职位类别, 福利与工时] */
export type RawDetail = [string, string, number, string, string, string, string]
export const SHARDS = 1024
export const shardOf = (key: string) => { let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); return ((h >>> 0) % SHARDS).toString(16).padStart(3, '0') }
export const openDetail = (d: RawDetail): Detail => ({ duty: d[0], need: d[1], count: d[2], dept: d[3], place: d[4], type: d[5], perks: d[6] })
export const detailText = (d: Detail) => [d.duty && '岗位职责：\n' + d.duty, d.need && '任职要求：\n' + d.need].filter(Boolean).join('\n\n')

/** 官网正文常带网页标签和招聘专员的联系方式。标签去掉，联系方式不转载，要联系请去官网。 */
export function tidyBody(raw: unknown, max = 3000): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(/<\s*(?:br|\/p|\/div|\/li|\/h\d|\/tr)[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&(?:bull|middot);/g, '·').replace(/&[lr]dquo;/g, '"').replace(/&[lr]squo;/g, "'").replace(/&(?:mdash|ndash);/g, '–').replace(/&(?:ensp|emsp|thinsp);/g, ' ').replace(/&amp;/g, '&')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '（邮箱见官网）').replace(/(?<!\d)(?:\+?86[- ]?)?1[3-9]\d(?:[- ]?\d{4}){2}(?!\d)/g, '（电话见官网）').replace(/((?:微信|QQ|V信)(?:号|群)?\s*[:：]\s*)[\w-]{5,}/gi, '$1见官网')
    .replace(/\r/g, '').replace(/[ \t\u3000]+/g, ' ').split('\n').map(s => s.trim()).filter(Boolean).join('\n').slice(0, max)
}
/** 统一薪资写法：“17W-23W 元/年” → “17–23万/年”，“8000-12000 元/月” → “8–12K/月”。面议记为空。 */
export function salaryOf(raw: unknown): string {
  const s = String(raw ?? '').replace(/\s|,/g, ''), m = s.match(/(\d+(?:\.\d+)?)(W|万|K|千)?(?:元)?[-~—–至到](\d+(?:\.\d+)?)(W|万|K|千)?/i) ?? s.match(/(\d+(?:\.\d+)?)(W|万|K|千)?()()(?:元|\/|以上)/i)
  if (!m) return ''
  const unit = (u: string | undefined) => /W|万/i.test(u ?? '') ? 10000 : /K|千/i.test(u ?? '') ? 1000 : 1
  const a = +m[1] * unit(m[2] ?? m[4]), b = m[3] ? +m[3] * unit(m[4] ?? m[2]) : a
  const per = /天|日/.test(s) ? '天' : /年/.test(s) ? '年' : /时/.test(s) ? '小时' : '月', big = per === '年' ? 10000 : per === '月' ? 1000 : 1
  if (!(b > 0) || b < a || per === '月' && (b < 1000 || b > 500000) || per === '年' && (b < 10000 || b > 20000000) || per === '天' && b > 20000) return ''
  const f = (n: number) => String(Math.round(n / big * 10) / 10)
  return (a === b ? f(a) : f(a) + '–' + f(b)) + (per === '年' ? '万' : per === '月' ? 'K' : '元') + '/' + per
}

export type Facts = { cities: string[]; degree: number; years: number; salary: string; kind: string; tags: string[]; duty: string; need: string }
const LONG = [...cityNames].sort((a, b) => b.length - a.length)
/** 从搜索摘录里读出城市、学历、年限、薪资、职责和要求。读不到的留空，不猜。 */
export function factsOf(title: string, body: string): Facts {
  const text = title + '\n' + body, cities: string[] = []
  const labelled = text.match(/(?:工作地点|工作城市|工作地址|上班地点|地点)\s*[:：]?\s*([^\n，。；|]{2,24})/)?.[1]
  const first = labelled && LONG.find(c => labelled.includes(c)) || LONG.find(c => title.includes(c))
  if (first) cities.push(cityOf(first)); else cities.push(...LONG.filter(c => body.slice(0, 400).includes(c)).slice(0, 2))
  const pay = text.match(/\d+(?:\.\d+)?\s*(?:W|万|K|千)?\s*(?:元)?\s*[-~—–至到]\s*\d+(?:\.\d+)?\s*(?:W|万|K|千|元)\s*(?:元)?\s*(?:\/|每)?\s*(?:月|年|天|日)?/i)?.[0] ?? ''
  const cut = (re: RegExp) => { const m = re.exec(body); return m ? body.slice(m.index + m[0].length).split(/\n?\s*(?:#+\s*)?(?:任职要求|岗位要求|职位要求|任职资格|岗位职责|工作职责|职位描述|工作内容|福利待遇|公司介绍|工作地址|工作地点|联系方式|相关推荐|相似职位|职位亮点)\s*[】\]:：]?/)[0].replace(/^[\s:：】\]]+/, '').trim().slice(0, 1500) : '' }
  return {
    cities, degree: degreeOf('', text), years: yearsOf('', text), salary: pay && /K|W|万|千|元/i.test(pay) ? salaryOf(pay) : '', kind: kindOfText(title) || kindOfText(body.slice(0, 300)), tags: skillsOf(text).slice(0, 8),
    duty: cut(/(?:岗位职责|工作职责|工作内容|职位描述)\s*[】\]:：]?/), need: cut(/(?:任职要求|岗位要求|职位要求|任职资格)\s*[】\]:：]?/),
  }
}
/** 标题里写明的招聘类型。“2026届社会招聘”这类混写的以社招为准。 */
export const kindOfText = (s: string) => /实习/.test(s) ? '实习' : /社招|社会招聘/.test(s) ? '社招' : /校招|校园招聘|应届|秋招|春招|(?:20)?\d\d届|管培生/.test(s) ? '校招' : ''
