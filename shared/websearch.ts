import { factsOf, tidyBody, type Facts } from './jd.ts'
import { canonical, provider, scoreHit, type Expression } from './tavily.ts'
export type WebHit = { url: string; host: string; title: string; text: string; group: number; exact: boolean; place: boolean; facts: Facts; body: string }
/** 只查公开索引，不访问搜索结果里的网站。遇到限流或异常立即停，不自动重试。 */
export async function webSearch(items: Expression[], key: string, words: string[], city: string, signal: AbortSignal, emit: (hits: WebHit[], used: number, note: string) => void) {
  const seen = new Map<string, WebHit>()
  let used = 0
  for (const item of items) {
    if (signal.aborted) return
    used++
    let results
    try { results = (await provider.search(key, item, AbortSignal.any([signal, AbortSignal.timeout(25000)]))).results } catch (e) {
      if (signal.aborted) return
      const m = (e as Error).message
      emit([...seen.values()], used, /401/.test(m) ? '密钥无效' : /429|432/.test(m) ? '额度用完或请求过快，已停止' : '没连上搜索服务，已停止')
      return
    }
    for (const hit of results) {
      const u = canonical(hit.url, item.group), title = String(hit.title ?? '').trim()
      if (!u || !title || seen.has(u.href)) continue
      const text = tidyBody(hit.content, 1200), raw = tidyBody(hit.raw_content, 8000), m = scoreHit(title, text, words, city)
      if (words.length && !m.inText) continue
      // 网页全文里只有一份“任职要求”时，才当作单个岗位的详情页来读；列表页混着很多岗位，不能拿来用
      const single = (raw.match(/任职要求|岗位要求|职位要求|任职资格/g) ?? []).length, body = single >= 1 && single <= 2 ? raw : text
      seen.set(u.href, { url: u.href, host: u.hostname, title: title.slice(0, 120), text, group: item.group, exact: m.inTitle, place: !city || m.place, facts: factsOf(title, body), body: text })
    }
    emit([...seen.values()].sort((a, b) => +b.exact - +a.exact || +b.place - +a.place), used, '')
  }
}
