// 仅供本地看界面：生成合成岗位写入 public/feed（已被 .gitignore 忽略）。这些岗位不是真的，不能发布。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { merge, metaOf, shards } from '../collector/merge.ts'
import type { Entry, Found } from '../collector/sources.ts'
import { dayOf, skillsOf } from '../shared/text.ts'
const entries: Entry[] = JSON.parse(readFileSync('data/companies.json', 'utf8'))
let seed = 42
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const titles = ['涂布工艺工程师', '卷绕设备工程师', '电芯开发工程师', '质量体系工程师', '出货质量工程师', '嵌入式软件工程师', '数字电源硬件开发工程师', 'BMS算法工程师', 'MES实施工程师', '机械开发工程师', '机器视觉工程师', '精益生产工程师', '采购工程师', '区域销售经理', '产品经理', '财务分析专员', '招聘专员', '售后技术支持工程师', '储能系统测试工程师', '电极工艺资深工程师', '正极材料研发工程师', '前端开发工程师', '数据分析师', '供应链计划专员']
const cities = ['常州', '合肥', '深圳', '珠海', '惠州', '宁德', '上海', '武汉', '成都', '苏州', '杭州', '北京', '广州', '信阳', '重庆']
const words = ['涂布', '卷绕', 'FMEA', 'SPC', 'DOE', '精益生产', 'PLC', '机器视觉', 'Python', 'MES', '嵌入式', 'C++', 'SolidWorks', '质量体系', '锂电', '项目管理', '电化学', 'BMS']
const today = dayOf(Date.now()), hex = () => Array.from({ length: 32 }, () => Math.floor(rnd() * 16).toString(16)).join('')
const make = (n: number): Found[] => Array.from({ length: n }, () => {
  const type = rnd() < .3 ? 2 : rnd() < .1 ? 3 : 1, title = (type === 2 ? '2027届 ' : '') + pick(titles) + (type === 3 ? '实习生' : '')
  return { key: hex(), title, type, cities: rnd() < .06 ? [] : rnd() < .85 ? [pick(cities)] : [pick(cities), pick(cities)], posted: today - Math.floor(rnd() ** 2.4 * 120), degree: pick([0, 1, 2, 2, 2, 3]), years: type > 1 ? 0 : pick([-1, 1, 3, 3, 5]), flags: rnd() < .12 ? 1 : rnd() < .12 ? 2 : rnd() < .05 ? 4 : 0, salary: rnd() < .3 ? pick(['10–15K/月', '17–23万/年', '8–12K/月']) : '', detail: ['1. 负责' + pick(words) + '工序的工艺开发与参数优化\n2. 跟进试产、量产异常，完成原因分析\n3. 编写作业指导书并培训操作人员\n4. 与设备、质量部门一起推进改善\n'.repeat(1 + Math.floor(rnd() * 3)), '1. 本科及以上学历，材料、机械、自动化等相关专业\n2. 熟悉 ' + pick(words) + '、' + pick(words) + '\n3. 能接受倒班和出差', Math.floor(rnd() * 6), pick(['制造中心', '研究院', '品质部']), '', pick(['技术类', '工艺类']), ''], tags: skillsOf(title + ' ' + [pick(words), pick(words), pick(words), pick(words)].join(' ')) }
})
const sets = entries.map(e => ({ entry: e, jobs: make(20 + Math.floor(rnd() ** 2 * 260)) }))
let feed = null, last: { entry: Entry; result: { jobs: Found[]; total: number; complete: boolean } }[] = []
for (let d = 9; d >= 0; d--) feed = merge(feed, last = sets.map(s => { const jobs = s.jobs.slice(Math.floor(rnd() * 6)).concat(make(d < 9 ? Math.floor(rnd() * 5) : 0)); s.jobs = jobs; return { entry: s.entry, result: { jobs, total: jobs.length, complete: true } } }), today - d, new Date().toISOString())
mkdirSync('public/feed', { recursive: true })
writeFileSync('public/feed/jobs.json', JSON.stringify(feed)); writeFileSync('public/feed/meta.json', JSON.stringify(metaOf(feed!, 'demo' + Date.now(), today)))
console.log(feed!.jobs.length, '个合成岗位')
const d = shards(feed!, last, () => ({}))
mkdirSync('public/feed/d', { recursive: true })
for (const [k, v] of d.out) writeFileSync('public/feed/d/' + k + '.json', JSON.stringify(v))
console.log(d.n, '份合成详情')
