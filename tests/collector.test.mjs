import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { client, Blocked } from '../collector/http.ts'
import { beisen, beisenType, DISPLAY, postedDay, tencent, tidyTitle } from '../collector/sources.ts'
import { detailText, factsOf, flagList, flagsOf, scamOf, kindOfText, openDetail, salaryOf, shardOf, tidyBody } from '../shared/jd.ts'
import { merge, metaOf, report, shards } from '../collector/merge.ts'
import { decode, filterJobs, noFilter } from '../shared/feed.ts'
import { cityFromTitle, cityOf, dayOf, degreeOf, familyOf, skillsOf, yearsOf } from '../shared/text.ts'
import { FIT, kindsOf, monthly, rank, score, target, wants } from '../shared/match.ts'

const reply = x => new Response(typeof x === 'string' ? x : JSON.stringify(x), { status: 200 })
const id = n => 'c2e7d88e-45f7-43b1-a9a7-' + String(n).padStart(12, '0')
const entry = { id: 'demo', name: '示例电池', industry: '新能源', alias: ['示例'], portalId: id(0) }
// 字段形状取自 2026-12-31 中创新航官网公开详情接口的真实返回。
const row = (n, o = {}) => ({ Id: id(n), JobAdId: 230956311 + n, JobAdName: '电极工艺资深工程师（信阳）(J1438' + n + ')', PostDate: '2026-11-19T14:11:29', Category: '社会招聘', CategoryId: '1', Kind: '全职', LocNames: ['河南省·信阳市·潢川县'], Degree: '本科', YearsOfWorking: '3年', Duty: '负责合浆-涂布工序', Require: 'PFMEA', ...o })
const site = (all, opt = {}) => {
  const seen = []
  const f = async (url, init) => {
    if (!init?.body) return reply('<title>' + (opt.title ?? '示例电池公司') + '</title><script>{"PortalId":"' + id(9) + '"}</script>')
    const b = JSON.parse(init.body); seen.push(b)
    if (opt.small && b.PageSize > 10) return reply({ Count: all.length, Data: all.slice(0, 3) })
    const list = b.Category ? all.filter(r => r.CategoryId === b.Category[0]) : opt.needCategory ? [] : all
    // 没点名的字段返回空值，与真实接口一致。
    const blank = r => ({ ...r, LocNames: b.DisplayFields?.includes('LocId') ? r.LocNames : null, PostDate: b.DisplayFields?.includes('PostDate') ? r.PostDate : '0001-01-01T00:00:00' })
    return reply({ Count: list.length, Data: list.slice(b.PageIndex * b.PageSize, (b.PageIndex + 1) * b.PageSize).map(blank) })
  }
  return { seen, http: client(0, f) }
}

test('北森：请求点名全部展示字段，城市、日期、学历、年限齐全', async () => {
  const s = site([row(1)])
  const r = await beisen(entry, s.http, true)
  assert.deepEqual(s.seen[0].DisplayFields, DISPLAY)
  assert(DISPLAY.includes('LocId') && DISPLAY.includes('PostDate'))
  const j = r.jobs[0]
  assert.deepEqual([j.title, j.cities, j.degree, j.years, j.type], ['电极工艺资深工程师（信阳）', ['信阳'], 2, 3, 1])
  assert.equal(j.posted, dayOf(Date.parse('2026-11-19T04:00:00Z')))
  assert(j.tags.includes('涂布') && j.tags.includes('FMEA'))
  assert(r.complete)
})
test('北森：翻页取全；忽略大分页的站点自动改小页；必须分类的站点逐类取', async () => {
  const many = Array.from({ length: 241 }, (_, i) => row(i, { CategoryId: i % 3 ? '1' : '2', Category: i % 3 ? '社会招聘' : '校园招聘' }))
  for (const opt of [{}, { small: true }, { needCategory: true }]) {
    const s = site(many, opt), r = await beisen(entry, s.http, true)
    assert.equal(r.jobs.length, 241, JSON.stringify(opt))
    assert(r.complete)
    assert.equal(r.jobs.filter(j => j.type === 2).length, 81)
  }
})
test('北森：新站点标题写着别家单位时拒收，通用标题放行并留痕', async () => {
  await assert.rejects(beisen({ ...entry, portalId: undefined }, site([row(1)], { title: '另一家集团招聘' }).http, false), /标题不符/)
  const r = await beisen({ ...entry, portalId: undefined }, site([row(1)], { title: '社会招聘' }).http, false)
  assert.equal(r.jobs.length, 1); assert.match(r.note, /社会招聘/)
})
test('403 与 429 立即停，不重试', async () => {
  let n = 0
  const http = client(0, async () => { n++; return new Response('', { status: 429 }) })
  await assert.rejects(http.json('https://x.invalid'), Blocked)
  assert.equal(n, 1)
})
test('腾讯：中文日期与链接编号', async () => {
  const http = client(0, async () => reply({ Data: { Count: 1, Posts: [{ PostId: '2081596607568195584', RecruitPostName: '后台开发工程师', LocationName: '广州', LastUpdateTime: '2026年12月31日', RequireWorkYearsName: '三年以上工作经验', Responsibility: '' }] } }))
  const r = await tencent(entry, http)
  assert.deepEqual([r.jobs[0].cities, r.jobs[0].years, r.jobs[0].posted], [['广州'], 3, dayOf(Date.parse('2026-12-31T04:00:00Z'))])
})
const outcome = (jobs, o = {}) => [{ entry, result: { jobs, total: jobs.length, complete: true, ...o } }]
const found = (n, o = {}) => ({ key: id(n).replace(/-/g, ''), title: '涂布工艺工程师', type: 1, cities: ['常州'], posted: 0, degree: 2, years: 3, tags: ['涂布'], ...o })
test('合并：基线当天不算新上，之后新增与下线分别计数，首见日期保留', () => {
  const a = merge(null, outcome([found(1), found(2)]), 100, 'x')
  assert.equal(metaOf(a, 'h', 100).fresh, 0)
  const b = merge(a, outcome([found(2), found(3)]), 101, 'x')
  assert.deepEqual(b.companies[0].log, [[101, 1, 1]])
  assert.deepEqual(b.jobs.map(j => j[6]), [100, 101])
  assert.equal(metaOf(b, 'h', 101).fresh, 1)
  const again = merge(b, outcome([found(2), found(3)]), 101, 'x')
  assert.deepEqual(again.companies[0].log, [[101, 1, 1]], '同一天重跑不重复计数')
})
test('合并：失败、突然清空、未取全都不误判为下线；隔几天再采仍连续', () => {
  const a = merge(null, outcome([found(1), found(2)]), 100, 'x')
  assert.equal(merge(a, [{ entry, error: '连接失败' }], 105, 'x').companies[0].s, 'stale')
  assert.equal(merge(a, [{ entry, error: '连接失败' }], 105, 'x').jobs.length, 2)
  assert.equal(merge(a, outcome([]), 105, 'x').jobs.length, 2)
  const part = merge(a, outcome([found(1)], { complete: false, total: 9 }), 105, 'x')
  assert.equal(part.jobs.length, 2); assert.equal(part.companies[0].log[0][2], 0)
  const later = merge(a, outcome([found(1)]), 130, 'x')
  assert.equal(later.jobs[0][6], 100, '30 天没采，首见日期也不清零')
})
test('合并：之前一直没连上的企业，首次成功当天只建基线', () => {
  const a = merge(null, [{ entry, error: '连接失败' }], 100, 'x')
  const b = merge(a, outcome([found(1), found(2)]), 101, 'x')
  assert.deepEqual([b.companies[0].since, b.companies[0].log], [101, []])
  assert.deepEqual(merge(b, outcome([found(1), found(3)]), 102, 'x').companies[0].log, [[102, 1, 1]])
})
test('采集质量表统计城市填充率，公开数据不含职位描述', () => {
  const f = merge(null, outcome([found(1), found(2, { cities: [] })]), 100, 'x')
  assert.equal(report(f, outcome([])).cityRate, .5)
  assert(!JSON.stringify(f).includes('负责'))
})
test('解码：官网链接由编号还原，筛选支持同义词与全国岗位', () => {
  const now = Date.parse('2026-12-31T04:00:00Z'), t = dayOf(now)
  const f = decode(merge(null, outcome([found(1), found(2, { title: '绕线设备工程师', cities: ['全国'], type: 2, posted: t - 1 })]), t, new Date(now).toISOString()), now)
  assert.equal(f.jobs.find(j => j.kind === '校招').url, 'https://demo.zhiye.com/campus/detail?jobAdId=' + id(2))
  const words = JSON.parse(readFileSync('data/synonyms.json', 'utf8'))
  assert.equal(filterJobs(f.jobs, { ...noFilter, text: '卷绕' }, words).length, 1)
  assert.equal(filterJobs(f.jobs, { ...noFilter, cities: ['合肥'] }).length, 1)
  assert.equal(filterJobs(f.jobs, { ...noFilter, fresh: true }).length, 1)
})
test('文本解析：城市、学历、年限、技能、标题脱敏', () => {
  assert.deepEqual(['江苏省·常州市·金坛区', '安徽省·合肥市', '广东省·惠州市', '福建省·宁德市', '北京市·海淀区', '马来西亚·吉打', '重庆市·綦江区', '吉林省·长春市', '全国', '广州', '国外', '其他', '新加坡共和国'].map(cityOf), ['常州', '合肥', '惠州', '宁德', '北京', '马来西亚', '重庆', '长春', '全国', '广州', '海外', '', '新加坡'])
  assert.deepEqual(['工艺工程师（合肥）', '工艺工程师(无锡)', '厦门-设备工程师', '工艺工程师'].map(cityFromTitle), ['合肥', '无锡', '厦门', ''])
  assert.equal(degreeOf('', '本科及以上学历，硕士优先'), 2)
  assert.equal(degreeOf('', '硕士研究生及以上'), 3)
  assert.equal(degreeOf('', '沟通能力强'), 0)
  assert.equal(yearsOf('', '有3年以上工艺开发经验'), 3)
  assert.equal(yearsOf('', '五年以上相关工作经验'), 5)
  assert.equal(yearsOf('', '沟通能力强'), -1)
  assert(!skillsOf('Pythonic excellent').includes('Python'))
  assert.deepEqual(skillsOf('熟悉 PLC、Python 和涂布'), ['涂布', 'PLC', 'Python'])
  assert.equal(postedDay('0001-01-01T00:00:00'), 0)
  assert.equal(tidyTitle('工程师(J14381) 联系138' + '0'.repeat(8)), '工程师 联系')
  assert.equal(beisenType({ JobAdName: '研发实习生', Category: '校园招聘' }), 3)
  for (const [t, f] of [['电极工艺资深工程师', '工艺制造'], ['出货质量工程师', '质量测试'], ['BMS先进算法工程师', '算法数据'], ['关务专员', '供应链'], ['MES工程师', '软件开发'], ['数字电源硬件开发工程师', '电子硬件'], ['骨科医师（2027年校招）', '医药生物'], ['壳体开发助理工程师', '机械结构'], ['逻辑器件研发专家-Logic Device Expert', '电子硬件'], ['非车查勘定损岗', '金融财务'], ['电池系统工程师', '研发工程']]) assert.equal(familyOf(t), f, t)
})
test('匹配：存量岗位都能打分；方向不符封顶；缺依据的项不计零分', () => {
  const words = JSON.parse(readFileSync('data/synonyms.json', 'utf8'))
  const g = target({ roles: '工艺工程师', cities: '常州、合肥', kind: '社招', degree: '本科', industries: [], years: 3 }, '熟悉涂布、FMEA、精益生产', words)
  const job = { hay: '', title: '涂布工艺工程师', cities: ['常州'], kind: '社招', degree: 2, years: 3, tags: ['涂布', 'FMEA'] }
  assert.equal(score(job, g).value, 100)
  assert(score({ ...job, title: '财务经理' }, g).value <= 35)
  assert.equal(score({ ...job, tags: [], cities: [] }, g).value, 100)
  assert(score({ ...job, cities: ['深圳'] }, g).value < 85)
  assert.deepEqual(score({ ...job, tags: ['涂布', 'SPC'] }, g).lack, ['SPC'])
  assert(rank(90, 10) === 90 && rank(90, 120) === 85 && rank(90, 400) === 75)
  assert.equal(score(job, target({ roles: '', cities: '', kind: '', degree: '', industries: [] }, '', words)), null)
})

test('详情：职责、要求、薪资、部门随列表一起取回，联系方式不转载', async () => {
  const phone = '138' + '0013' + '8000', s = site([row(1, { Duty: '<p>负责涂布&nbsp;工序</p><p>联系 ' + phone + '</p>', Require: '本科及以上<br>熟悉 SPC\n简历发 hr' + '@example.invalid', Salary: '17W-23W 元/年', HeadCount: 3, Org: '制造中心', DetailAddress: '潢川县某路', ClassificationOne: '工艺类', Welfare: ['五险一金', '食宿'] })])
  const j = (await beisen(entry, s.http, true)).jobs[0], d = openDetail(j.detail)
  for (const k of ['Salary', 'HeadCount', 'Org', 'DetailAddress', 'Duty', 'Require']) assert(DISPLAY.includes(k))
  assert.equal(j.salary, '17–23万/年'); assert.deepEqual([d.duty, d.need, d.count, d.dept, d.place, d.type, d.perks], ['负责涂布 工序\n联系 （电话见官网）', '本科及以上\n熟悉 SPC\n简历发 （邮箱见官网）', 3, '制造中心', '潢川县某路', '工艺类', '五险一金，食宿'])
  assert(detailText(d).startsWith('岗位职责：'))
})
test('薪资统一写法，面议和不合理的数字留空', () => {
  for (const [a, b] of [['10K-15K 元/月', '10–15K/月'], ['8000-12000 元/月', '8–12K/月'], ['42W-50W 元/年', '42–50万/年'], ['1.5-2万/月', '15–20K/月'], ['200-300元/天', '200–300元/天'], ['面议', ''], ['', ''], [null, ''], ['0-0 元/月', ''], ['3-5年经验', '']]) assert.equal(salaryOf(a), b, String(a))
})
test('详情分片：新采的覆盖旧的，采集失败的企业沿用上一版，下线的不留', () => {
  const k = n => found(n).key, d = t => [t, '', 0, '', '', '', ''], a = merge(null, outcome([found(1), found(2)]), 100, 'x')
  const b = merge(a, [{ entry, error: '连接失败' }], 101, 'x'), old = { [k(1)]: d('旧一'), [k(2)]: d('旧二'), [k(9)]: d('已下线') }
  const keep = shards(b, [{ entry, error: '连接失败' }], () => old); assert.equal(keep.n, 2); assert.equal(keep.out.get(shardOf(k(1)))[k(1)][0], '旧一'); assert(![...keep.out.values()].some(x => x[k(9)]))
  const o = outcome([found(1, { detail: d('新一') }), found(2)]), c = shards(merge(a, o, 101, 'x'), o, () => old); assert.equal(c.out.get(shardOf(k(1)))[k(1)][0], '新一'); assert.equal(c.out.get(shardOf(k(2)))[k(2)][0], '旧二')
  assert.match(shardOf('abc'), /^[0-3][0-9a-f]{2}$/)
  assert.equal(decode(merge(null, outcome([found(1, { salary: '8–12K/月' })]), 100, 'x')).jobs[0].salary, '8–12K/月')
})
test('招聘类型：标题写着校招的按校招算；没选就只推社招，选了就只推选中的，可多选', async () => {
  const r = await beisen(entry, site([row(1, { JobAdName: '2027届校招-工艺工程师' }), row(2, { JobAdName: '2026届社会招聘 工艺工程师' })]).http, true)
  assert.deepEqual(r.jobs.map(j => j.type), [2, 1]); assert(!r.jobs[1].tags.includes('招聘')); assert.equal(kindOfText('咨询助理（校招）实习'), '实习')
  const job = kind => ({ hay: '', title: '工艺工程师', cities: ['常州'], kind, degree: 2, years: -1, tags: [] }), val = (pick, kind) => score(job(kind), target({ roles: '工艺工程师', cities: '常州', kind: pick, degree: '本科', industries: [] }, '', [])).value
  assert(val('', '社招') >= 90 && val('', '其他') >= 90); assert(val('', '校招') <= 30 && val('', '实习') <= 30)
  assert(val('社招', '校招') <= 30 && val('校招', '社招') <= 30); assert(val('校招', '校招') >= 90)
  assert(val('校招、实习', '实习') >= 90 && val('校招、实习', '社招') <= 30)
  assert.deepEqual(kindsOf('校招'), ['校招']); assert(wants([], '其他') && !wants([], '校招'))
})
test('网页摘录里读城市、学历、年限、薪资和要求，读不到就留空', () => {
  const f = factsOf('工艺工程师招聘', '工作地点：常州市金坛区\n薪资：10K-15K/月\n岗位职责：\n负责涂布工序\n任职要求：\n本科及以上学历，3年以上工作经验，熟悉 SPC\n公司介绍：示例')
  assert.deepEqual([f.cities, f.degree, f.years, f.salary, f.duty, f.need], [['常州'], 2, 3, '10–15K/月', '负责涂布工序', '本科及以上学历，3年以上工作经验，熟悉 SPC'])
  const e = factsOf('招聘信息', '欢迎加入'); assert.deepEqual([e.cities, e.degree, e.years, e.salary, e.kind, e.need], [[], 0, -1, '', '', ''])
  assert.equal(tidyBody('<b>a</b> &amp; b'), 'a & b'); assert.equal(tidyBody('&bull;负责 R&D'), '·负责 R&D')
})

test('留意事项：倒班、要出差、外包派遣、单休能标出，写明不需要的不误标', () => {
  const f = (b, t = '工艺工程师') => flagList(flagsOf(t, b)).join()
  for (const [b, want] of [['能适应倒班', '倒班'], ['两班制，包住', '倒班'], ['能接受长期出差', '要出差'], ['需适应国内外出差', '要出差'], ['劳务派遣用工', '外包派遣'], ['单休，月薪面议', '单休'], ['大小周，能接受夜班', '倒班,单休'],
    ['长白班，无需倒班', ''], ['无夜班，双休', ''], ['偶尔出差', ''], ['不需出差', ''], ['负责外包供应商管理', ''], ['负责职工及劳务派遣人员的管理工作', ''], ['劳动合同、社保、劳务派遣合规', ''], ['招聘劳务派遣人员1名', '外包派遣'], ['编制差旅出差报销制度', ''], ['每班产量统计', ''], ['物料号 99612', '']]) assert.equal(f(b), want, b)
  assert.equal(f('', '护士（第三方用工）'), '外包派遣'); assert.equal(f('', '工程师（外包岗）'), '外包派遣'); assert.equal(f('', '项目工程师(全球派遣)'), '')
  assert.deepEqual(scamOf('入职需交押金和服装费'), ['押金', '服装费']); assert.deepEqual(scamOf('五险一金'), [])
  const a = merge(null, outcome([found(1, { flags: 3 })]), 100, 'x'); assert.equal(decode(a).jobs[0].flags, 3); assert.equal(decode(merge(a, [{ entry, error: '断网' }], 101, 'x')).jobs[0].flags, 3)
})

test('匹配：应届、三年、五年、十年各自看到合适的；差两年以上和学历不够不进推荐，但说明原因', () => {
  const t = (years, o = {}) => target({ roles: '工艺工程师', cities: '', kind: '社招', degree: '本科', industries: [], years, ...o }, '', []), job = o => ({ hay: '', title: '工艺工程师', cities: [], kind: '社招', degree: 2, years: 3, tags: [], ...o }), v = (o, g) => score(job(o), g)
  const need = [0, 1, 3, 5, 8, 10], pass = y => need.filter(n => v({ years: n }, t(y)).value >= FIT)
  assert.deepEqual([pass(0), pass(3), pass(5), pass(10)], [[0, 1], [0, 1, 3], [0, 1, 3, 5], need])
  const low = v({ years: 5 }, t(3)); assert.equal(low.value, 55); assert.deepEqual(low.block, ['经验差 2 年'])
  const near = v({ years: 4 }, t(3)); assert(near.value >= 80 && /差 1 年/.test(near.parts.at(-1).note)); assert.deepEqual(near.block, [])
  // 十年的人看一年起的岗位：能投，但提醒资历偏高，排在合适的后面
  const over = v({ years: 1 }, t(10)); assert(over.value <= 78 && over.value < v({ years: 8 }, t(10)).value && /低于你的资历/.test(over.parts.at(-1).note))
  assert(v({ title: '助理工艺工程师', years: 0 }, t(8)).value <= 78); assert(v({ title: '资深工艺工程师', years: -1 }, t(1)).value <= 78)
  const edu = v({ degree: 3 }, t(5)); assert.equal(edu.value, 55); assert.deepEqual(edu.block, ['学历不够'])
  // 没填年限：不拦，但不给满分，并说清还没法核对什么
  const un = v({ years: 5 }, t(undefined)); assert(un.value >= FIT && un.value <= 85); assert.match(un.ask[0], /还没填工作年限/)
  assert.deepEqual(v({ kind: '校招', years: 3 }, t(undefined, { kind: '校招' })).block, ['经验差 3 年'], '只找校招时按没有经验算')
  // 期望薪资只和写明薪资的岗位比
  assert.deepEqual(monthly('10–15K/月'), [10000, 15000]); assert.deepEqual(monthly('18–24万/年'), [15000, 20000]); assert.equal(monthly('200元/天'), null); assert.equal(monthly(''), null)
  assert(v({ salary: '10–15K/月' }, t(3, { pay: 20000 })).value < v({ salary: '18–25K/月' }, t(3, { pay: 20000 })).value); assert.equal(v({}, t(3, { pay: 20000 })).parts.some(p => p.name === '薪资'), false)
})
test('腾讯只给更新时间：按首次出现算新上；少给的几个连续两次没见到才算下线', () => {
  const tx = { id: 'tencent', name: '腾讯', industry: '互联网与软件', alias: [], source: 'tencent' }, out = (ns, total) => [{ entry: tx, result: { jobs: ns.map(n => found(n, { posted: 102 })), total, complete: true, exact: ns.length >= total } }]
  const a = merge(null, out([1, 2, 3], 3), 100, 'x'), b = merge(a, out([1, 2, 4], 4), 102, 'x')
  assert.equal(metaOf(b, 'h', 102).fresh, 1, '只有新出现的 4 算新上'); assert.equal(b.jobs.length, 4); assert.equal(b.companies[0].log[0][2], 0); assert.deepEqual(b.companies[0].miss, [found(3).key])
  const back = merge(b, out([1, 2, 3, 4], 4), 103, 'x'); assert.equal(back.companies[0].miss, undefined); assert.equal(back.jobs.length, 4)
  const c = merge(b, out([1, 2, 4], 4), 103, 'x'); assert.equal(c.jobs.length, 3); assert.equal(c.companies[0].log.at(-1)[2], 1)
  assert.equal(merge(b, out([1, 2], 2), 103, 'x').jobs.length, 2, '官网给全了，没有的就是下线')
})
test('太久没更新的岗位不收录，但不记成下线', () => {
  const a = merge(null, outcome([found(1, { posted: 100 }), found(2)]), 500, 'x'), b = merge(a, outcome([found(1, { posted: 100 }), found(2)]), 501, 'x')
  assert.equal(b.jobs.length, 1); assert.deepEqual(b.companies[0].log, [[501, 0, 0]])
})
test('收录数突然掉一半以上：当天沿用上一版，第二天还这样才采信', () => {
  const many = Array.from({ length: 80 }, (_, i) => found(i + 1)), a = merge(null, outcome(many), 100, 'x'), b = merge(a, outcome(many.slice(0, 10)), 101, 'x')
  assert.deepEqual([b.jobs.length, b.companies[0].s, b.companies[0].drop], [80, 'stale', 101])
  assert.equal(merge(b, outcome(many.slice(0, 10)), 101, 'x').jobs.length, 80, '同一天再跑一次也不采信')
  const c = merge(b, outcome(many.slice(0, 10)), 102, 'x'); assert.deepEqual([c.jobs.length, c.companies[0].s, c.companies[0].drop], [10, 'ok', undefined])
  const ok = merge(b, outcome(many), 102, 'x'); assert.deepEqual([ok.jobs.length, ok.companies[0].drop], [80, undefined]); assert.equal(merge(a, outcome(many.slice(0, 60)), 101, 'x').jobs.length, 60)
})
test('技能词覆盖销售、财务、法务、设计、医护这些非工科岗位', () => {
  assert.deepEqual(skillsOf('负责短视频剪辑与私域社群，懂信息流投放'), ['短视频', '广告投放', '社群运营', '视频剪辑']); assert.deepEqual(skillsOf('持有中级会计，熟悉金蝶和全面预算'), ['会计', '会计职称', '财务软件', '预算管理'])
  assert(skillsOf('带团队 10 人，客户拓展').includes('团队管理')); assert(skillsOf('C# 与 .NET 开发').includes('C#'))
})

// —— 大易、自有域名、细分 ——
import { hotjob, collect } from '../collector/sources.ts'
import { inField, jobUrl, segments, siteUrl } from '../shared/feed.ts'
const hot = { id: 'h', name: '示例储能', industry: '新能源', alias: ['示例'], source: 'hotjob', host: 'SU00', seg: ['储能', '锂电池'] }
const hotSite = (lists, opt = {}) => { const calls = []; return { calls, http: client(0, async (url, init) => {
  const q = new URLSearchParams(init.body), pid = q.get('postId'); calls.push(pid ? 'd:' + pid : 'l:' + q.get('recruitType') + ':' + q.get('currentPage'))
  if (opt.closed) return reply({ type: 'error', msg: '该官网已关闭，无法继续访问!' })
  if (pid) { if (opt.bad === pid) throw Error('x'); return reply({ data: { postId: pid, education: '本科', workYears: '三年', workContent: '负责热仿真', serviceCondition: '熟悉 FMEA', salary: 'undefined' } }) }
  const all = lists[q.get('recruitType')] ?? [], n = +q.get('currentPage'); return reply({ data: { positonNum: all.length, pageForm: { totalPage: Math.ceil(all.length / 15), pageData: all.slice((n - 1) * 15, n * 15) } } })
}) } }
const hrow = (n, o = {}) => ({ postId: 'aa' + String(n).padStart(6, '0'), postName: '热管理工程师(0042' + n + ')', workPlaceStr: '珠海市-斗门区、全部地区', publishDate: '2026-12-' + String(1 + n % 28).padStart(2, '0'), ...o })
test('大易：三类分别翻页取全，标题去掉编号，详情补学历和年限，两边都挂的算社招', async () => {
  const s = hotSite({ 2: Array.from({ length: 17 }, (_, i) => hrow(i)), 1: [hrow(3), hrow(50, { postName: '2027届研发' })], 12: [] }), r = await hotjob(hot, s.http)
  assert.equal(r.jobs.length, 18); assert.deepEqual([r.jobs[0].title, r.jobs[0].cities, r.jobs[0].degree, r.jobs[0].years, r.jobs[0].salary], ['热管理工程师', ['珠海', '全国'], 2, 3, '']); assert(r.jobs[0].tags.includes('FMEA'))
  assert.equal(r.jobs.find(j => j.key === 'aa000003').type, 1); assert.equal(r.jobs.find(j => j.title === '2027届研发').type, 2); assert(s.calls.includes('l:2:2')); assert(r.complete && r.exact, '重复挂出的不算没取全')
})
test('大易：上次取过、标题和日期没变的不再取；单个详情失败不影响其他；官网关闭就报错', async () => {
  const rows = [hrow(1), hrow(2), hrow(3)], first = await hotjob(hot, hotSite({ 2: rows }).http), prior = k => { const j = first.jobs.find(x => x.key === k); return j && { ...j, full: k !== 'aa000002' } }
  const s = hotSite({ 2: rows }), r = await hotjob(hot, s.http, prior); assert.deepEqual(s.calls.filter(c => c[0] === 'd'), ['d:aa000002']); assert.equal(r.jobs.find(j => j.key === 'aa000001').degree, 2)
  assert.equal((await hotjob(hot, hotSite({ 2: rows }, { bad: 'aa000001' }).http)).jobs.length, 3)
  await assert.rejects(hotjob(hot, hotSite({}, { closed: true }).http), /已关闭/)
})
test('自有域名和大易的链接、细分字段都能从公开数据还原', async () => {
  const at = Date.parse('2027-01-02T04:00:00Z'), own = { ...entry, id: 'own', host: 'career.example.com', seg: ['光伏'] }, r1 = await collect(own, site([row(1)]).http, true), r2 = await collect(hot, hotSite({ 1: [hrow(1)] }).http, true)
  const f = decode(merge(null, [{ entry: own, result: r1 }, { entry: hot, result: r2 }], dayOf(at), new Date(at).toISOString()), at)
  assert.match(f.jobs.find(j => j.company.id === 'own').url, /^https:\/\/career\.example\.com\/social\/detail\?jobAdId=/); assert.equal(f.jobs.find(j => j.company.id === 'h').url, 'https://wecruit.hotjob.cn/SU00/pb/posDetail.html?postId=aa000001&postType=campus'); assert.equal(siteUrl('hotjob', 'h', 'SU00'), 'https://wecruit.hotjob.cn/SU00/pb/index.html')
  assert.deepEqual(f.segments.map(x => x[0]), ['锂电池', '储能', '光伏']); assert.equal(filterJobs(f.jobs, { ...noFilter, industries: ['新能源', '光伏'] }).length, 1)
  assert(jobUrl('beisen', 'a', 'b'.repeat(32), 1).startsWith('https://a.zhiye.com/'))
  assert(inField({ i: '新能源', g: ['储能'] }, ['新能源']) && !inField({ i: '新能源', g: ['储能'] }, ['新能源', '光伏']) && inField({ i: '金融' }, ['金融', '光伏']) && inField({ i: '金融' }, []))
})
test('企业名单：编号不重复，细分都在表里，直达地址都是网页，且不和已采集的重复', () => {
  const c = JSON.parse(readFileSync('data/companies.json', 'utf8')), p = JSON.parse(readFileSync('data/portals.json', 'utf8')), names = new Set(c.map(x => x.name))
  assert.equal(new Set(c.map(x => x.id)).size, c.length); assert.equal(names.size, c.length); assert.equal(new Set(p.map(x => x.name)).size, p.length)
  for (const x of [...c, ...p]) for (const s of x.seg ?? []) assert(segments.includes(s), x.name + s)
  for (const x of c) if (x.source === 'hotjob') assert.match(x.host, /^SU[0-9a-f]{24}$/, x.name)
  for (const x of p) { assert(!names.has(x.name), x.name); assert(x.url === '' && x.group === '新能源' || /^https?:\/\/[^\s]+$/.test(x.url), x.name) }
})
