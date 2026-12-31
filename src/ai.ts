import { sanitize } from './privacy.ts'
import { endpointOf, getSecret } from './keys.ts'
import type { Data } from './storage.ts'

export type Plan = { host: string; model: string; text: string; hidden: number; send: (onText: (s: string) => void, signal?: AbortSignal) => Promise<string> }
export const aiReady = (data: Data) => !!getSecret(data.settings.services)
/**
 * 所有发往模型的内容都只能从这里走：先脱敏，再生成“看到什么就发什么”的预览。
 * send 发送的就是预览里的 text，返回后把替身还原成真实姓名、公司。
 */
export function prepare(data: Data, system: string, user: string): Plan {
  const s = data.settings.services, secret = getSecret(s), { base, model } = endpointOf(s)
  if (!secret) throw Error('请先在“我的 → AI 助手”里填写密钥')
  const profiles = Object.values(data.personal.revisions).map(r => r.body)
  const safe = sanitize(user.slice(0, 16000), data.settings.privacy, profiles)
  if (safe.text.includes(secret)) throw Error('内容里含有密钥，已拦截')
  return {
    host: new URL(base).hostname, model, text: safe.text, hidden: safe.count,
    async send(onText, signal) {
      const r = await fetch(base + '/chat/completions', {
        method: 'POST', credentials: 'omit', cache: 'no-store', signal,
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: safe.text }] }),
      }).catch(e => { throw e.name === 'AbortError' ? e : Error('连不上 ' + new URL(base).hostname + '，请检查网络') })
      if (!r.ok) throw Error(({ 401: '密钥无效', 402: '账户余额不足', 404: '模型名不对', 429: '请求太频繁，稍后再试' } as Record<number, string>)[r.status] ?? '服务返回错误 ' + r.status)
      const full = await readStream(r, t => onText(safe.restore(t)), signal)
      if (!full.trim()) throw Error('模型没有返回内容，请重试')
      return safe.restore(full)
    },
  }
}
export async function readStream(r: Response, onText: (s: string) => void, signal?: AbortSignal) {
  if (!r.headers.get('content-type')?.includes('event-stream')) {
    const text = String((await r.json())?.choices?.[0]?.message?.content ?? '')
    onText(text)
    return text
  }
  const reader = r.body!.getReader(), dec = new TextDecoder()
  let buf = '', full = ''
  for (;;) {
    signal?.throwIfAborted()
    const { done, value } = await reader.read()
    buf += done ? '\n' : dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop()!
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, '').trim()
      if (!line.startsWith('data:') || data === '[DONE]') continue
      try { const d = JSON.parse(data)?.choices?.[0]?.delta?.content; if (d) { full += d; onText(full) } } catch { /* 半行或心跳，跳过 */ }
    }
    if (done) return full
  }
}
const FACT = '你是一位在中国招聘市场工作多年的面试教练，用简体中文回答，语言直接、具体、口语化。只依据给出的材料，材料没写的经历、数字、公司信息一律不要编造；需要用户补充时写“（请补充：…）”。'
export const prompts = {
  questions: FACT + '根据岗位和简历出 8 道最可能被问到的面试题：3 道专业题、2 道简历深挖题、2 道行为题、1 道反问建议。只输出 JSON 数组，每项形如 {"q":"题目","topic":"专业|简历|行为|反问","tip":"考察什么、从哪几点答，40 字以内"}，不要输出其他文字。',
  feedback: FACT + '点评用户对面试题的回答。依次写三段，每段以小标题开头：“亮点”一到两点；“改进”最重要的两到三点，每点说清怎么改；“参考说法”用用户自己的素材改写成 150 字以内能直接说出口的版本。不要打分，不要客套。',
  resume: FACT + '对照目标岗位审阅简历。依次写三段，每段以小标题开头：“匹配点”三条以内；“缺口”三条以内，注明是真没有还是没写出来；“这样改”给出三条可以直接替换进简历的句子，写明替换哪一句。',
}
export type Question = { q: string; topic: string; tip: string }
export function parseQuestions(text: string): Question[] {
  const a = text.indexOf('['), b = text.lastIndexOf(']')
  if (a < 0 || b <= a) throw Error('模型返回的格式不对，请重试')
  let list: unknown
  try { list = JSON.parse(text.slice(a, b + 1)) } catch { throw Error('模型返回的格式不对，请重试') }
  const out = (list as Record<string, unknown>[]).filter(x => typeof x?.q === 'string' && x.q).slice(0, 12)
    .map(x => ({ q: String(x.q).slice(0, 300), topic: String(x.topic ?? '专业').slice(0, 6), tip: String(x.tip ?? '').slice(0, 300) }))
  if (!out.length) throw Error('模型没有给出题目，请重试')
  return out
}
