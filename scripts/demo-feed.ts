// 仅供本地看界面：生成合成岗位写入 public/feed（已被 .gitignore 忽略）。这些岗位不是真的，不能发布。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { merge, metaOf } from '../collector/merge.ts'
import type { Entry, Found } from '../collector/sources.ts'
import { dayOf, skillsOf } from '../shared/text.ts'
const entries: Entry[] = JSON.parse(readFileSync('data/companies.json', 'utf8'))
let seed = 42
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const titles = ['涂布工艺工程师', '卷绕设备工程师', '电芯开发工程师', '质量体系工程师', '出货质量工程师', '嵌入式软件工程师', '数字电源硬件开发工程师', 'BMS算法工程师', 'MES实施工程师', '机械开发工程师', '机器视觉工程师', '精益生产工程师', '采购工程师', '区域销售经理', '产品经理', '财务分析专员', '招聘专员', '售后技术支持工程师', '储能系统测试工程师', '电极工艺资深工程师', '正极材料研发工程师', '前端开发工程师', '数据分析师', '供应链计划专员']
const cities = ['常州', '合肥', '深圳', '珠海', '惠州', '宁德', '上海', '武汉', '成都', '苏州', '杭州', '北京', '广州', '信阳', '重庆']
const words = ['涂布', '卷绕', 'FMEA', 'SPC', 'DOE', '精益生产', 'PLC', '机器视觉', 'Python', 'MES', '嵌入式', 'C++', 'SolidWorks', '质量体系', '锂电', '项目管理', '电化学', 'BMS']
const today = dayOf(Date.now()), hex = () => Array.from({ length: 32 }, () => Math.floor(rnd() * 16).toString(16)).join('')
const make = (n: number): Found[] => Array.from({ length: n }, () => {
  const type = rnd() < .3 ? 2 : rnd() < .1 ? 3 : 1, title = (type === 2 ? '2027届 ' : '') + pick(titles) + (type === 3 ? '实习生' : '')
  return { key: hex(), title, type, cities: rnd() < .06 ? [] : rnd() < .85 ? [pick(cities)] : [pick(cities), pick(cities)], posted: today - Math.floor(rnd() ** 2.4 * 120), degree: pick([0, 1, 2, 2, 2, 3]), years: type > 1 ? 0 : pick([-1, 1, 3, 3, 5]), tags: skillsOf(title + ' ' + [pick(words), pick(words), pick(words), pick(words)].join(' ')) }
})
const sets = entries.map(e => ({ entry: e, jobs: make(20 + Math.floor(rnd() ** 2 * 260)) }))
let feed = null
for (let d = 9; d >= 0; d--) feed = merge(feed, sets.map(s => { const jobs = s.jobs.slice(Math.floor(rnd() * 6)).concat(make(d < 9 ? Math.floor(rnd() * 5) : 0)); s.jobs = jobs; return { entry: s.entry, result: { jobs, total: jobs.length, complete: true } } }), today - d, new Date().toISOString())
mkdirSync('public/feed', { recursive: true })
writeFileSync('public/feed/jobs.json', JSON.stringify(feed)); writeFileSync('public/feed/meta.json', JSON.stringify(metaOf(feed!, 'demo' + Date.now(), today)))
console.log(feed!.jobs.length, '个合成岗位')
