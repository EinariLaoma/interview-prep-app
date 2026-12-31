import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blank, check, combine, decode, emptyBody, now, P, readData, reset, save } from '../src/storage.ts'
import { sanitize } from '../src/privacy.ts'
import { getSecret, putSecret, safeBase } from '../src/keys.ts'
import { parseQuestions, prepare, readStream } from '../src/ai.ts'
import { ics } from '../shared/ics.ts'
import { calculate, compare } from '../shared/offer.ts'
import { webSearch } from '../shared/websearch.ts'
import { canonical, expressions, planSearch } from '../shared/tavily.ts'
import { parse } from '../src/resume.ts'
import { families } from '../shared/text.ts'

class Store { m = new Map(); getItem(k) { return this.m.get(k) ?? null } setItem(k, v) { this.m.set(k, String(v)); this[k] = 1 } removeItem(k) { this.m.delete(k); delete this[k] } }
for (const n of ['localStorage', 'sessionStorage']) { const s = new Store(); Object.defineProperty(s, 'm', { enumerable: false }); Object.defineProperty(globalThis, n, { value: s, configurable: true }) }
const fakeKey = 'k-' + 'x'.repeat(20)
const sample = () => {
  const d = blank(), w = d.personal
  w.companies.c = { id: 'c', name: '示例', official: '', industry: '', notes: '' }
  w.jobs.j = { id: 'j', company: '示例', companyId: 'c', title: '工艺工程师', city: '常州', url: '', source: '手动添加', verified: false, date: '', salary: '', education: '', experience: '', captured: now(), description: '', kind: '校招', tags: ['涂布'] }
  w.resumes.r = { id: 'r', label: '主简历', headRevisionId: 'v' }
  w.revisions.v = { id: 'v', resumeId: 'r', body: { ...emptyBody(), name: '样例甲', company: '示范工坊' }, createdAt: now() }
  w.preferences.activeResumeId = 'r'
  w.applications.a = { id: 'a', jobId: 'j', stage: 'applied', history: [{ id: 'h', to: 'applied', at: now() }], submittedAt: now(), submittedRevisionId: 'v' }
  w.practice.p = { id: 'p', jobId: 'j', title: '练习', createdAt: now(), items: [{ q: '问', tip: '', topic: '', answer: '', feedback: '' }] }
  w.follows = ['calbjs']
  return d
}
const pack = (data, schemaVersion = 3) => JSON.stringify({ schemaVersion, exportedAt: now(), data })

test('资料写入、重读一致；清空后不留痕迹', async () => {
  const d = sample(); save(d)
  assert.deepEqual(readData(), check(d))
  await reset()
  assert.equal(Object.keys(localStorage).filter(k => k.startsWith(P)).length, 0)
  assert.deepEqual(readData(), blank())
})
test('旧版备份能恢复，新增字段自动补默认值', () => {
  const old = structuredClone(sample())
  for (const k of ['kind', 'degree', 'industries']) delete old.personal.preferences[k]
  delete old.personal.practice; delete old.personal.follows; delete old.personal.jobs.j.kind; delete old.personal.jobs.j.tags
  old.settings.appearance = { theme: 'dark' }
  const d = decode(pack(old))
  assert.deepEqual([d.personal.preferences.kind, d.personal.follows, d.settings.appearance.fontScale], ['', [], 100])
  assert.equal(d.personal.applications.a.submittedRevisionId, 'v')
  assert.throws(() => decode(pack({ ...old, apiKey: 'x' })), /禁止/)
  assert.throws(() => decode('坏文件'))
})
test('合并备份：同一份不重复，冲突两份都留，练习与关注一起合并', () => {
  const a = sample(), same = combine(a, a).personal
  assert.deepEqual([Object.keys(same.jobs).length, Object.keys(same.practice).length, same.follows.length], [1, 1, 1])
  const b = structuredClone(a); b.personal.revisions.v.body.role = '新方向'; b.personal.follows = ['cosmx']
  const m = combine(a, b).personal
  assert.equal(Object.keys(m.revisions).length, 2)
  assert.deepEqual(m.follows, ['calbjs', 'cosmx'])
})
test('没有简历也能记录投递；引用不存在的简历仍被拒绝', () => {
  const d = sample(); delete d.personal.applications.a.submittedRevisionId; check(d)
  d.personal.applications.a.submittedRevisionId = '不存在'
  assert.throws(() => check(d))
})
test('脱敏：三种方式都不泄露，化名可还原，密钥拦截', () => {
  const body = { ...emptyBody(), name: '样例甲', company: '示范工坊', school: '示范大学' }
  const input = ['样例甲', '示范工坊', '示范大学', '139' + '0'.repeat(8), 'a' + '@example.invalid', '微信号 test123'].join('，')
  for (const mode of ['alias', 'placeholder', 'remove']) {
    const out = sanitize(input, { mode, terms: [], previewBeforeSend: true }, [body])
    for (const w of input.split('，')) assert(!out.text.includes(w), mode + w)
    if (mode === 'alias') assert.equal(out.restore(out.text), input)
  }
  assert.throws(() => sanitize('tvly-' + '0'.repeat(16), blank().settings.privacy))
})
test('脱敏：经历正文里的学校和公司也会隐去，目标企业名不受影响', () => {
  const body = { ...emptyBody(), education: '毕业于示范理工大学 材料成型', work: '2023-2025 就职于样例新能源科技有限公司，负责涂布' }
  const out = sanitize('目标：招商局集团 工艺工程师\n' + body.education + '\n' + body.work, { mode: 'alias', terms: [], previewBeforeSend: true }, [body])
  assert(!out.text.includes('示范理工') && !out.text.includes('样例新能源')); assert(out.text.includes('招商局集团') && out.text.includes('涂布'))
  assert(out.restore(out.text).includes('示范理工大学'))
})
test('AI：发出的就是预览的内容，姓名公司不外发，回来后还原；密钥按地址隔离', async t => {
  const d = sample(), s = d.settings.services
  putSecret(s, fakeKey)
  assert.equal(getSecret({ ...s, baseUrl: 'https://other.example' }), '')
  assert.throws(() => safeBase('http://a.example')); assert.throws(() => safeBase('https://a.example?x=1'))
  const plan = prepare(d, '系统', '样例甲在示范工坊工作')
  assert(!plan.text.includes('样例甲') && !plan.text.includes('示范工坊') && plan.hidden === 2)
  let sent
  t.mock.method(globalThis, 'fetch', async (u, o) => { sent = [u, JSON.parse(o.body)]; const w = plan.text.slice(0, 3); return new Response('data: {"choices":[{"delta":{"content":"' + w[0] + '"}}]}\n\ndata: {"choices":[{"delta":{"content":"' + w.slice(1) + '好"}}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }) })
  const out = await plan.send(() => { })
  assert.equal(sent[0], 'https://api.deepseek.com/chat/completions')
  assert.equal(sent[1].model, 'deepseek-flash')
  assert.equal(sent[1].messages[1].content, plan.text)
  assert.equal(out, '样例甲好')
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 402 }))
  await assert.rejects(plan.send(() => { }), /余额不足/)
})
test('流式读取：跨块切断的行也能拼回来', async () => {
  const enc = new TextEncoder(), raw = 'data: {"choices":[{"delta":{"content":"你好"}}]}\n\ndata: {"choices":[{"delta":{"content":"呀"}}]}', bytes = enc.encode(raw)
  const body = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close() } })
  assert.equal(await readStream(new Response(body, { headers: { 'content-type': 'text/event-stream' } }), () => { }), '你好呀')
})
test('AI 出题结果解析容错', () => {
  assert.equal(parseQuestions('好的：\n```json\n[{"q":"题","topic":"专业","tip":"提示"}]\n```')[0].q, '题')
  assert.throws(() => parseQuestions('抱歉'), /格式不对/); assert.throws(() => parseQuestions('[]'), /没有给出/)
})
test('日历文件：世界时、两次提醒、长行折叠、特殊字符转义', () => {
  const s = ics({ id: '1', title: '示例公司，一面;带简历', start: '2027-01-06T06:00:00.000Z', note: '很长'.repeat(60), location: '常州' }, 0)
  assert.match(s, /DTSTART:20270106T060000Z\r\n/); assert.match(s, /DTEND:20270106T070000Z/); assert.match(s, /一面\\;带简历/)
  assert.equal(s.match(/BEGIN:VALARM/g).length, 2)
  for (const l of s.split('\r\n')) assert(new TextEncoder().encode(l).length <= 75)
  assert.throws(() => ics({ id: '1', title: '', start: 'x' }))
})
test('Offer：总包、时薪、缺项不按零计、反向指标', () => {
  const base = { id: 'o', jobId: 'j', kind: 'confirmed', currency: 'CNY', label: 'A', notes: '', monthlySalaryMinor: 1500000, guaranteedMonths: 14, extraAnnualBonusMinor: 0, annualSubsidyMinor: 600000, fundBaseMinor: 1500000, employerFundRate: .12, fundMonths: 12, daysPerYear: 250, workHoursPerDay: 9, roundTripMinutes: 60 }
  const c = calculate(base)
  assert.deepEqual([c.cash, c.fund, c.total, c.hourly], [21600000, 2160000, 23760000, 8640])
  assert.equal(calculate({ ...base, extraAnnualBonusMinor: undefined }).cash, null)
  const r = compare([base, { ...base, id: 'p', workHoursPerDay: 11 }])
  assert.deepEqual([r[0][3], r[1][3]], [100, 0])
})
test('全网搜索：限定域名、遇限流即停、不外发个人信息', async t => {
  assert(!canonical('https://liepin.com.evil.invalid', 2)); assert(!canonical('https://liepin.com/?token=a', 2))
  assert.throws(() => planSearch({ query: '139' + '0'.repeat(8), group: 0 }))
  let n = 0, last
  t.mock.method(globalThis, 'fetch', async () => { n++; return new Response('', { status: 429 }) })
  await webSearch(expressions('卷绕', '常州', ['绕线']), fakeKey, ['卷绕'], '常州', new AbortController().signal, (h, used, note) => { last = [h.length, used, note] })
  assert.equal(n, 1); assert.match(last[2], /已停止/)
})
test('简历文本分段；题库覆盖每个方向且字段完整', () => {
  const b = parse('姓名：小林\n教育背景\n某大学\n工作经历\n负责涂布\n专业技能\nPLC')
  assert.deepEqual([b.name, b.education, b.work, b.skills], ['小林', '某大学', '负责涂布', 'PLC'])
  const q = JSON.parse(readFileSync('data/questions.json', 'utf8'))
  for (const f of families) if (f !== '其他') assert(q[f]?.length >= 2, f)
  for (const x of Object.values(q).flat()) assert(x.length === 3 && x.every(Boolean))
})
test('企业名单：编号唯一、行业有效、都有核对用的名称', () => {
  const c = JSON.parse(readFileSync('data/companies.json', 'utf8')), i = JSON.parse(readFileSync('data/industries.json', 'utf8'))
  assert.equal(new Set(c.map(x => x.id)).size, c.length); assert(c.length >= 85)
  for (const x of c) assert(i.includes(x.industry) && x.alias.length && /^[a-z0-9-]+$/.test(x.id), x.id)
})
