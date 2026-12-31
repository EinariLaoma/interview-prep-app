import { setTimeout as wait } from 'node:timers/promises'
// 如实标明身份。只读公开页面，不登录、不带 Cookie、不伪装浏览器、不处理验证码。
const UA = 'ZhituJobFeed/1.0 (+https://github.com/EinariLaoma/interview-prep-app)'
export class Blocked extends Error {}
export type Http = { json(url: string, init?: RequestInit): Promise<any>; text(url: string): Promise<string>; calls(): number }

/** 每个站点一个实例：请求串行、固定间隔。403/429 立即停止该站点，不换路重试。 */
export function client(gap = 350, request: typeof fetch = fetch): Http {
  let last = 0, n = 0
  async function send(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const pause = last + gap - Date.now()
    if (pause > 0) await wait(pause)
    last = Date.now(); n++
    let r: Response
    try {
      r = await request(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json, text/html', ...init.headers }, signal: AbortSignal.timeout(20000) })
    } catch (e) {
      if (!retry) throw Error('连接失败')
      await wait(gap * 6)
      return send(url, init, false)
    }
    if (r.status === 403 || r.status === 429) throw new Blocked('HTTP ' + r.status)
    if (r.status >= 500 && retry) { await wait(gap * 6); return send(url, init, false) }
    if (!r.ok) throw Error('HTTP ' + r.status)
    return r
  }
  return {
    calls: () => n,
    text: async url => (await send(url)).text(),
    async json(url, init) {
      const body = await (await send(url, init)).text()
      try { return JSON.parse(body) } catch { throw Error('返回的不是 JSON') }
    },
  }
}
export const post = (body: unknown, headers: Record<string, string> = {}): RequestInit =>
  ({ method: 'POST', headers: { 'Content-Type': 'application/json;charset=UTF-8', ...headers }, body: JSON.stringify(body) })
