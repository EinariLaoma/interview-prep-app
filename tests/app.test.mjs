import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blank, check, combine, decode, emptyBody, now, P, readData, reset, save } from '../src/storage.ts'
import { review } from '../src/privacy.ts'
import { dropOldSecrets, getSecret, putSecret } from '../src/keys.ts'
import { inspect, parseQuestions, prepare, readStream } from '../src/ai.ts'
import { resumeDocx } from '../src/docx.ts'
import { countStops, nudgeText, replies, todos } from '../src/plan.ts'
import { checkPoints, pickSources, shortName } from '../src/evidence.ts'
import { ics } from '../shared/ics.ts'
import { calculate, compare, takeHome } from '../shared/offer.ts'
import { webSearch } from '../shared/websearch.ts'
import { canonical, expressions, planSearch, provider } from '../shared/tavily.ts'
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
// 以下简历全部虚构；手机号、证件号拆开写，避免误中仓库扫描
const ph = '138' + '0013' + '8000', idn = '11010519491231' + '002X', mail = 'demo' + '@example.invalid'
const policy = (...terms) => ({ mode: 'alias', terms, previewBeforeSend: true })
const look = (mine, terms = [], job = '', bodies = []) => review({ job, mine }, policy(...terms), bodies)
const reals = r => r.items.map(i => i.kind + ':' + i.real)
const cv = ['【工作经历】', '王小样', '男 | 2003年5月 | 共青团员 | 籍贯安徽六安 | 汉族 | 未婚 | 23岁', '手机：' + ph, '微信：wxy_2003', 'QQ：12345678', mail, '身份证' + idn, '家庭住址：合肥市蜀山区黄山路100号3栋502室', 'github.com/wangxiaoyang',
  '2024.07-2024.09 国轩高科 工艺实习生，主管张伟', '2024年10月 - 至今 鑫锐达自动化 设备工程师', '部门经理陈建国直接带教，参与“蓝鲸项目”，良率从 92% 提升到 97%', '【教育背景】', '2021.09-2025.06 合肥工业大学 材料成型 学号2021210001', '导师：李教授', 'Hefei University of Technology', '小样负责汇报'].join('\n')
test('隐私识别：没写标签的姓名、属性、简称、英文校名、项目代号都能找到', () => {
  const got = reals(look(cv))
  for (const x of ['姓名:王小样', '姓名:小样', '性别:男', '出生年月:2003年5月', '政治面貌:共青团员', '籍贯:安徽六安', '民族:汉族', '婚育:未婚', '年龄:23', '电话:' + ph, '微信:wxy_2003', 'QQ:12345678', '邮箱:' + mail, '证件号:' + idn, '地址:合肥市蜀山区黄山路100号3栋502室', '主页:github.com/wangxiaoyang', '公司:国轩高科', '姓名:张伟', '公司:鑫锐达自动化', '姓名:陈建国', '项目代号:蓝鲸项目', '院校:合肥工业大学', '编号:2021210001', '姓名:李教授', '院校:Hefei University of Technology']) assert(got.includes(x), '漏掉 ' + x + '\n' + got.join('\n'))
})
test('隐私识别：换几种写法也能找到（标签带空格、称呼、英文简历、口语化经历）', () => {
  const cases = [
    ['姓    名：赵一鸣    性    别：女\n民    族：土家族    籍    贯：湖北省恩施市\n跟随刘工完成变流器测试', ['赵一鸣', '女', '土家族', '湖北省恩施市', '刘工']],
    ['欧阳子涵 | 女 | 25岁\n现住：上海市浦东新区张江镇碧波路500弄12号楼\n汇报对象：质量总监 Peter Wang\n宁波舜宇车载    2021/06–2022/06    品质工程师', ['欧阳子涵', '25', '上海市浦东新区张江镇碧波路500弄12号楼', 'Peter Wang', '宁波舜宇车载']],
    ['我叫孙浩，来自河南驻马店，做事踏实\n昆山XX电子厂 2017年-2019年 操作工\n与同事王磊一起改善，获厂长陈总表扬，证号 T320481199001', ['河南驻马店', '昆山XX电子厂', '王磊', '陈总', 'T320481199001']],
    ['Name: Chen Wei (陈伟)\nDOB: 1998-03-12   Gender: Male\nAddress: Room 502, No.100 Huangshan Road, Hefei\n2020.07 - Present  Contemporary Amperex Technology Co., Limited\nReported to Mr. Zhang; led project "Falcon"', ['Chen Wei (陈伟)', '1998-03-12', 'Male', 'Room 502, No.100 Huangshan Road, Hefei', 'Contemporary Amperex Technology Co., Limited', 'Mr. Zhang', 'Falcon']],
    ['马俊杰  已婚  1990年生\n2015年3月至2018年12月在东莞市长安镇宏发五金厂做钳工\n2019年至今在常州时代星云从事设备维修，班组长是老李\n家住常州市金坛区直溪镇', ['马俊杰', '1990年', '东莞市长安镇宏发五金厂', '常州时代星云', '老李', '常州市金坛区直溪镇']],
  ]
  for (const [s, want] of cases) { const got = look('【工作经历】\n' + s).items.map(i => i.real); for (const w of want) assert(got.includes(w), '漏掉 ' + w + '\n' + got.join('\n')) }
})
test('隐私识别：正常的工艺和技能描述不误伤', () => {
  const r = look(['【工作经历】', '项目管理', '负责生产计划与质量管理，高级工程师 3 人，对接供应商推动 8D 报告', '使用 Python、Node.js、PLC、SolidWorks 完成方案设计', '2023 年 5 月完成设备验收，连续 3 个月无停机，OEE 由 78% 提到 85%', '温度控制在 120 度，安全生产标准化', '【项目经历】', '锂电池卷绕机张力控制优化 2023.10-2024.05', '获国家奖学金，熟悉万用表、示波器', '参与公司涂布机改造，方案获得集团二等奖，员工培训 20 场', '对接西门子 S7-1500 PLC，施工阶段负责安全检查'].join('\n'))
  assert.deepEqual(reals(r), []); assert.equal(r.left, 0); assert(r.text.includes('完成方案设计'))
})
test('隐私：程序不自己编替代内容；有一项没处理就没有可发送的文本', () => {
  const r = look(cv)
  assert.equal(r.text, null); assert.equal(r.left, r.items.length); assert(r.items.every(i => !i.choice))
  const all = r.items.map(i => ({ real: i.real, kind: i.kind, alias: '', action: 'drop' }))
  assert.equal(look(cv, all.slice(1)).text, null)
  const done = look(cv, all)
  assert.equal(done.left, 0); for (const i of r.items) if (i.real.length > 1) assert(!done.text.includes(i.real), i.real)
  // 旧版词库里没填替代内容的词，不能当作已处理
  assert.equal(look('负责鲲鹏线', [{ real: '鲲鹏线', alias: '', kind: '其他', action: 'replace' }]).text, null)
})
test('隐私：替代内容的约束，还原准确', () => {
  const t = (real, alias, action = 'replace') => ({ real, alias, kind: '公司', action }), s = '就职于国轩高科，曾在蜂巢能源实习，负责涂布'
  const r = look(s, [t('国轩高科', '甲电池厂'), t('蜂巢能源', '乙电池厂')])
  assert.equal(r.text, '就职于甲电池厂，曾在乙电池厂实习，负责涂布'); assert.equal(r.restore(r.text), s); assert.deepEqual(r.aliases, ['甲电池厂', '乙电池厂'])
  for (const [a, b] of [['同名厂', '同名厂'], ['涂布', '乙电池厂'], ['原国轩高科', '乙电池厂'], ['蜂巢能源二厂', '乙电池厂'], ['甲', '乙电池厂']]) { const x = look(s, [t('国轩高科', a), t('蜂巢能源', b)]); assert.equal(x.text, null, a); assert(x.items.some(i => i.problem)) }
  // 联系方式不允许“照发”，其他误报可以
  assert.equal(look(ph, [{ real: ph, alias: '', kind: '电话', action: 'keep' }]).text, null)
  assert.equal(look('曾在国轩高科实习', [t('国轩高科', '', 'keep')]).text, '曾在国轩高科实习')
  // 名和姓名分别替换，长的先还原
  const n = look('【工作经历】\n王小样\n小样负责汇报', [{ real: '王小样', alias: '陈默言', kind: '姓名', action: 'replace' }, { real: '小样', alias: '默言', kind: '姓名', action: 'replace' }])
  assert.equal(n.text, '【工作经历】\n陈默言\n默言负责汇报'); assert.equal(n.restore(n.text), '【工作经历】\n王小样\n小样负责汇报')
  assert.throws(() => look('tvly-' + '0'.repeat(16)), /密钥/)
})
test('隐私：AI 改写了替代词能发现；岗位信息里的企业名不受影响，招聘方联系方式删掉', () => {
  const t = [{ real: '国轩高科', alias: '江城电池制造厂', kind: '公司', action: 'replace' }], r = look('曾在国轩高科实习，想加入招商局', t, '招商局集团 工艺工程师 ' + mail + '\n')
  assert(r.text.startsWith('招商局集团 工艺工程师 \n')); assert(r.text.endsWith('想加入招商局'))
  assert.deepEqual(r.altered('在江城电池制造厂做过'), []); assert.deepEqual(r.altered('在江城电池制造有限公司做过'), ['江城电池制造厂']); assert.deepEqual(r.altered('讲讲你的实习'), [])
})
test('AI：发出的就是看到的，没处理完发不出去，回来后还原；只连 DeepSeek', async t => {
  const d = sample(), mine = '样例甲在示范工坊工作'
  localStorage.setItem(P + 'credential_chat_https://other.example', 'old'); putSecret(fakeKey); localStorage.setItem(P + 'credential_chat_https://other.example', 'old'); dropOldSecrets()
  assert.equal(getSecret(), fakeKey); assert.equal(localStorage.getItem(P + 'credential_chat_https://other.example'), null)
  assert.throws(() => prepare(d, '系统', { job: '', mine }), /2 处个人信息没处理/)
  d.settings.privacy.terms = [{ real: '样例甲', alias: '周明远', kind: '姓名', action: 'replace' }, { real: '示范工坊', alias: '江城电池厂', kind: '公司', action: 'replace' }]
  const plan = prepare(d, '系统', { job: '', mine })
  assert.equal(plan.text, '周明远在江城电池厂工作'); assert.equal(plan.hidden, 2); assert.equal(inspect(d, { job: '', mine }).text, plan.text)
  assert(plan.system.includes('「周明远」') && !plan.system.includes('样例甲'))
  let sent
  t.mock.method(globalThis, 'fetch', async (u, o) => { sent = [u, JSON.parse(o.body), o.body]; return new Response('data: {"choices":[{"delta":{"content":"周"}}]}\n\ndata: {"choices":[{"delta":{"content":"明远好"}}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }) })
  const out = await plan.send(() => { })
  assert.equal(sent[0], 'https://api.deepseek.com/chat/completions'); assert.equal(sent[1].model, 'deepseek-flash')
  assert.deepEqual(sent[1].messages.map(m => m.content), [plan.system, plan.text]); assert(!/样例甲|示范工坊/.test(sent[2]))
  assert.deepEqual(out, { text: '样例甲好', altered: [] })
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 402 }))
  await assert.rejects(plan.send(() => { }), /余额不足/)
  const csp = readFileSync('index.html', 'utf8').match(/connect-src ([^;]+);/)[1]
  assert.equal(csp, "'self' https://api.deepseek.com https://api.tavily.com")
})
test('旧备份里的隐私设置能读入，旧的打码和免确认选项失效', () => {
  const d = blank(); const old = JSON.parse(JSON.stringify(d)); old.settings.privacy = { mode: 'remove', terms: [{ real: '鲲鹏线', alias: '', kind: '其他' }], previewBeforeSend: false }
  const v = decode(JSON.stringify({ schemaVersion: 3, exportedAt: now(), data: old })).settings.privacy
  assert.deepEqual(v, { mode: 'alias', terms: [{ real: '鲲鹏线', alias: '', kind: '其他', action: 'replace' }], previewBeforeSend: true })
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

test('企业调研：不相干的网页不要；没来源、编号不对、数字对不上的结论都去掉', () => {
  const r = (title, content, url) => ({ title, content, url })
  const src = pickSources('示例电池科技股份有限公司', [{ topic: '薪资', list: [r('示例电池工资', '示例电池工艺岗月薪 8000-12000 元，年终 2 个月', 'https://a.example/1'), r('别家工资', '另一家公司月薪 30000', 'https://a.example/2'), r('示例电池', '重复', 'https://a.example/1'), r('示例电池', '带令牌', 'https://a.example/3?token=x'), r('示例电池', 'http 的', 'http://a.example/4')] }, { topic: '口碑', list: [r('示例电池怎么样', '有人说加班多，单休', 'https://b.example/1')] }])
  assert.equal(shortName('宁德时代新能源科技股份有限公司'), '宁德时代新能源'); assert.equal(shortName('中国人保'), '中国人保'); assert.deepEqual(src.map(s => s.url), ['https://a.example/1', 'https://b.example/1'])
  const two = [{ title: '示例电池工资', url: 'https://a.example/1', host: 'a.example', text: '工艺岗月薪 8000-12000 元', topic: '薪资' }, { title: '示例电池怎么样', url: 'https://b.example/1', host: 'b.example', text: '有人说加班多', topic: '口碑' }]
  const out = checkPoints('```json\n' + JSON.stringify({ sum: '加班偏多', pay: [{ t: '工艺岗月薪 8000-12000 元', s: [1] }, { t: '月薪 15000 元', s: [1] }, { t: '月薪 8000 元', s: [2] }, { t: '没有来源', s: [] }, { t: '编号不存在', s: [9] }], bad: [{ t: '有人说加班多', s: [2, 2] }], life: 'x' }) + '\n```', two)
  assert.deepEqual(out.pay, [{ t: '工艺岗月薪 8000-12000 元', s: [1] }]); assert.deepEqual(out.bad, [{ t: '有人说加班多', s: [2] }]); assert.deepEqual(out.life, []); assert.equal(out.dropped, 4); assert.equal(out.sum, '加班偏多')
  assert.equal(checkPoints('{"sum":"平均 99999 元","pay":[{"t":"月薪 8000 元","s":[1]}]}', two).sum, ''); assert.throws(() => checkPoints('抱歉', two), /格式不对/)
})
test('企业调研：检索词不含个人信息，结果能存、能备份合并', async t => {
  let body; t.mock.method(globalThis, 'fetch', async (u, o) => { body = JSON.parse(o.body); return new Response(JSON.stringify({ results: [] })) })
  await provider.look('k', '示例电池 薪资', AbortSignal.timeout(1000)); assert.equal(body.query, '示例电池 薪资'); assert.equal(body.max_results, 8)
  await assert.rejects(provider.look('k', '139' + '0'.repeat(8), AbortSignal.timeout(1000)), /敏感/)
  const d = blank(), one = at => ({ id: '示例', company: '示例', role: '', at, sum: '', pay: [{ t: '月薪', s: [1] }], life: [], good: [], bad: [], interview: [], risk: [], sources: [{ title: 'a', url: 'https://a.example/1', host: 'a.example', text: 'b', topic: '薪资' }] })
  const e = blank(); d.personal.research['示例'] = one('2026-12-01T00:00:00.000Z'); e.personal.research['示例'] = one('2026-12-20T00:00:00.000Z')
  assert.equal(combine(d, e).personal.research['示例'].at, '2026-12-20T00:00:00.000Z'); assert.equal(combine(e, d).personal.research['示例'].at, '2026-12-20T00:00:00.000Z')
})

test('到手工资：与手算一致，年终奖取更省税的算法', () => {
  const o = x => ({ id: 'o', jobId: 'j', kind: 'estimate', currency: 'CNY', label: 'x', notes: '', ...x })
  // 月薪 10000、12 个月、公积金 8%：社保 1050，公积金 800；应纳税所得额 (10000-1850)*12-60000=37800；税 37800*10%-2520=1260
  const a = takeHome(o({ monthlySalaryMinor: 1000000, guaranteedMonths: 12, employerFundRate: .08 }))
  assert.deepEqual([a.social, a.fund, a.tax, a.month, a.year], [105000, 80000, 126000, 804500, 9654000])
  // 加 3 万年终：单独计税 30000*3%=900；并入则 67800*10%-2520=4260，比 1260+900 多，取单独
  const b = takeHome(o({ monthlySalaryMinor: 1000000, guaranteedMonths: 15, employerFundRate: .08 })); assert.equal(b.tax, 216000); assert.equal(b.bonus, 2910000)
  // 月薪 5000：不够起征点，年终并入更省
  const c = takeHome(o({ monthlySalaryMinor: 500000, guaranteedMonths: 13 })); assert.equal(c.tax, 0); assert.equal(c.month, 447500); assert.equal(c.year, 5870000)
  assert.equal(takeHome(o({ currency: 'USD', monthlySalaryMinor: 1 })), null); assert.equal(takeHome(o({})), null)
})
test('今天要做的：过期日程、两天内面试、到期 Offer、七天没动静、收藏没投', () => {
  const d = blank().personal, T = Date.parse('2027-01-10T02:00:00.000Z'), day = n => new Date(T + n * 86400000).toISOString()
  const job = (k, captured) => { d.companies.c ??= { id: 'c', name: '示例', official: '', industry: '', notes: '' }; d.jobs[k] = { id: k, company: '企业' + k, companyId: 'c', title: '岗位' + k, city: '', url: '', source: '', verified: false, date: '', salary: '', education: '', experience: '', captured, description: '' } }
  const app = (k, stage, at, o = {}) => { d.applications['a' + k] = { id: 'a' + k, jobId: k, stage, history: [{ id: 'h' + k, to: stage, at }], submittedAt: at, ...o } }, ev = (k, at, kind = 'interview') => { d.agenda['e' + k] = { id: 'e' + k, jobId: k, applicationId: 'a' + k, title: '一面', startAt: at, timezone: '', status: 'open', kind, location: '' } }
  for (const k of '12345678') job(k, day(k === '7' ? -5 : k === '8' ? -1 : -9))
  app('1', 'first', day(-3)); ev('1', day(-1)); app('2', 'first', day(-3)); ev('2', day(1)); app('3', 'offer', day(-3)); d.offers.o = { id: 'o', jobId: '3', kind: 'confirmed', currency: 'CNY', label: '企业3', expiresOn: new Date(T + 2 * 86400000).toLocaleDateString('sv'), notes: '' }
  app('4', 'applied', day(-8)); app('5', 'applied', day(-8), { nudged: day(-2) }); app('6', 'applied', day(-2), { nextAction: '补交作品集' })
  const t = todos(d, T); assert.deepEqual(t.map(x => x.kind + x.jobId), ['late1', 'prepare2', 'offer3', 'next6', 'nudge4', 'decide7'])
  assert(t[4].sub.includes('8 天')); assert(/企业|岗位4/.test(nudgeText(d, '4')) && !/undefined/.test(nudgeText(d, '4')))
  assert.deepEqual(countStops(d), { saved: 2, applied: 3, written: 0, talk: 2, offer: 1, end: 0 }); assert.deepEqual(replies(d), { sent: 6, back: 3 })
  check({ settings: blank().settings, personal: d })
})
test('简历导出 Word：内容完整、特殊字符不破坏文件，能被自己的导入功能读回来', async () => {
  const { default: mammoth } = await import('mammoth'), b = { ...emptyBody(), name: '示例', role: '工艺工程师', phone: '', education: '2021.09-2025.06 示例大学 材料', work: '2024.07-2024.09 示例工坊 实习\n• 良率 <92% 提升到 97% & 稳定', skills: 'SPC、DOE' }
  const text = (await mammoth.extractRawText({ buffer: Buffer.from(resumeDocx(b)) })).value
  for (const s of ['示例', '求职意向：工艺工程师', '教育背景', '2021.09-2025.06 示例大学 材料', '良率 <92% 提升到 97% & 稳定', 'SPC、DOE']) assert(text.includes(s), s)
  assert(!text.includes('项目经历'))
})
test('排除、订阅、AI 草稿能存，旧数据没有这些字段也能读，合并不丢', () => {
  const d = blank(), old = JSON.parse(JSON.stringify(d)); for (const k of ['skips', 'skipCompanies', 'viewed', 'alerts', 'drafts', 'checks']) delete old.personal[k]; delete old.personal.preferences.avoid
  const v = decode(JSON.stringify({ schemaVersion: 3, exportedAt: now(), data: old })); assert.deepEqual([v.personal.skips, v.personal.alerts, v.personal.preferences.avoid], [[], [], []])
  const e = blank(), f = { text: '工艺', cities: [], families: [], industries: [], kind: '', degree: 0, company: '' }
  d.personal.skips = ['a']; e.personal.skips = ['a', 'b']; d.personal.alerts = [{ id: 'x', name: '工艺', f }]; e.personal.alerts = [{ id: 'y', name: '工艺', f }, { id: 'z', name: '设备', f: { ...f, text: '设备' } }]; e.personal.drafts = { j: { id: 'j', hello: { at: now(), text: '您好' } } }
  const m = check(combine(d, e)).personal; assert.deepEqual(m.skips, ['a', 'b']); assert.equal(m.alerts.length, 2); assert.equal(m.drafts.j.hello.text, '您好')
})
