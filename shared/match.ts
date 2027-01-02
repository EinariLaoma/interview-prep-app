import { expand, type Job } from './feed.ts'
import { clean, cityOf, degrees, skillsOf } from './text.ts'

/** years 是工作年限，-1 表示没填；pay 是期望月薪（元），0 表示没填。 */
export type Goal = { roles: string; cities: string; kind: string; degree: string; industries: string[]; years?: number; pay?: number }
export type Target = { roles: string[][]; cities: string[]; kinds: string[]; degree: number; years: number; pay: number; industries: string[]; skills: Set<string>; ready: boolean }
export type Part = { name: string; got: number; full: number; note: string }
/** block 是明确不符合的条件；ask 是官网写了、但使用者没填所以核对不了的条件。 */
export type Score = { value: number; parts: Part[]; have: string[]; lack: string[]; block: string[]; ask: string[] }

const split = (s: string) => s.split(/[,，、;；/\n]+/).map(x => x.trim()).filter(Boolean)
/** 想找的招聘类型，可以多选，用顿号分隔存放。 */
export const kindsOf = (s: string) => split(s).filter(k => ['社招', '校招', '实习'].includes(k))
/** 没选类型时只给社招：校招和实习有身份门槛，不能替使用者默认。官网没写明类型的一律保留。 */
export const wants = (kinds: string[], kind: string) => kind === '其他' || (kinds.length ? kinds.includes(kind) : kind === '社招')
export function target(goal: Goal, resume: string, groups: string[][]): Target {
  const roles = split(goal.roles).map(r => expand(r, groups))
  return {
    roles, cities: split(goal.cities).map(c => cityOf(c) || c), kinds: kindsOf(goal.kind), degree: Math.max(0, degrees.indexOf(goal.degree)),
    // 只找校招或实习的，没填年限就按没有工作经验算
    years: (goal.years ?? -1) >= 0 ? goal.years! : kindsOf(goal.kind).length && !kindsOf(goal.kind).includes('社招') ? 0 : -1, pay: goal.pay ?? 0,
    industries: goal.industries, skills: new Set(skillsOf(resume)), ready: roles.length > 0,
  }
}
/** 把“10–15K/月”“17–23万/年”换成每月多少元的区间。日薪、时薪不换算。 */
export function monthly(salary: string): [number, number] | null {
  const m = salary.match(/^([\d.]+)(?:–([\d.]+))?(K\/月|万\/年)$/)
  if (!m) return null
  const k = m[3] === 'K/月' ? 1000 : 10000 / 12
  return [+m[1] * k, +(m[2] ?? m[1]) * k]
}
const junior = /助理|初级|应届|\d\d届|管培|储备|实习|学徒/, senior = /资深|高级|专家|负责人|架构师/, chief = /总监|总经理|部长|首席/
/**
 * 透明的加权打分，没有黑箱：方向 45、城市 20、技能 25、条件 10、薪资 10。
 * 岗位或个人资料缺少某项依据时，这一项不参与，也不按零分处理。
 * 学历不够、经验差两年以上，封顶 55 分，不会进推荐，但列表里仍然看得到。
 */
export function score(job: Pick<Job, 'hay' | 'title' | 'cities' | 'kind' | 'degree' | 'years' | 'tags'> & { salary?: string }, t: Target): Score | null {
  if (!t.ready) return null
  const parts: Part[] = []
  const title = clean(job.title), tags = job.tags.map(clean)
  let best = 0, hit = ''
  for (const words of t.roles) {
    const exact = words.findIndex(w => title.includes(w))
    // 用户写的原词满分；同义词略低；只在技能要求里出现再低一档；只命中局部字词最低。
    const v = exact === 0 ? 1 : exact > 0 ? .9 : words.some(w => tags.includes(w)) ? .6 : partial(title, words[0])
    if (v > best) { best = v; hit = exact >= 0 ? words[exact] : words[0] }
  }
  parts.push({ name: '岗位方向', got: 45 * best, full: 45, note: best >= .9 ? '标题对得上“' + hit + '”' : best > .5 ? '职位要求里提到“' + hit + '”' : best ? '标题部分相关' : '和你的目标方向不同' })
  if (t.cities.length && job.cities.length) {
    const c = job.cities.find(c => t.cities.includes(c)), all = job.cities.includes('全国')
    parts.push({ name: '工作城市', got: c ? 20 : all ? 14 : 0, full: 20, note: c ? c + '，在意向城市内' : all ? '全国范围，需确认具体地点' : job.cities.slice(0, 2).join('、') + '，不在意向城市' })
  }
  const have = job.tags.filter(x => t.skills.has(x)), lack = job.tags.filter(x => !t.skills.has(x))
  if (t.skills.size && job.tags.length) {
    const need = Math.min(job.tags.length, 5)
    parts.push({ name: '技能覆盖', got: 25 * Math.min(1, have.length / need), full: 25, note: '写明的 ' + job.tags.length + ' 项里你有 ' + have.length + ' 项' })
  }
  const gate: string[] = [], block: string[] = [], ask: string[] = []
  let ok = 1, known = false, top = 100
  const fits = wants(t.kinds, job.kind)
  if (job.kind !== '其他') { known ||= t.kinds.length > 0 || !fits; if (!fits) { ok = 0; gate.push('这是' + job.kind + (t.kinds.length ? '，你选的是' + t.kinds.join('、') : '，你的目标里没有选')) } }
  if (job.degree > 1 && !t.degree) ask.push('要求' + degrees[job.degree] + '，你还没填学历')
  if (t.degree && job.degree) { known = true; if (job.degree > t.degree) { ok -= .7; top = 55; gate.push('要求' + degrees[job.degree] + '，你填的是' + degrees[t.degree]); block.push('学历不够') } }
  if (t.years < 0) { if (job.years > 1) { ask.push('要求 ' + job.years + ' 年经验，你还没填工作年限'); top = Math.min(top, 85) } }
  else {
    const short = job.years - t.years
    if (job.years >= 0) known = true
    if (short >= 2) { ok -= .7; top = 55; gate.push('要求 ' + job.years + ' 年经验，你是 ' + (t.years || '不到 1') + ' 年'); block.push('经验差 ' + short + ' 年') }
    else if (short === 1) { ok -= .3; gate.push('要求 ' + job.years + ' 年经验，差 1 年，可以试试') }
    // 资历明显高于岗位，或标题写着资深、自己刚起步：能投，但要提醒
    else if (t.years >= 5 && (job.years > 0 && t.years - job.years >= 6 || junior.test(job.title))) { known = true; ok -= .4; top = Math.min(top, 78); gate.push((job.years > 0 ? '只要求 ' + job.years + ' 年' : '标题偏初级') + '，可能低于你的资历') }
    else if (job.kind !== '校招' && (t.years < 3 && job.years < 3 && senior.test(job.title) || t.years < 5 && job.years < 5 && chief.test(job.title))) { known = true; ok -= .4; top = Math.min(top, 78); gate.push('职位级别偏高，投之前看清要求') }
    // 年限越接近越靠前；官网没写年限的排在写明且对得上的后面
    else if (job.years > 0) { if (t.years - job.years >= 4) ok -= .1; gate.push('要求 ' + job.years + ' 年经验，你够') }
    else if (job.years === 0 && t.years >= 3) { ok -= .2; gate.push('不限经验') }
    else if (job.years < 0 && t.years >= 3) { known = true; ok -= .2; gate.push('官网没写要几年经验') }
  }
  if (known) parts.push({ name: '投递条件', got: 10 * Math.max(0, ok), full: 10, note: gate.join('，') || '学历和类型符合' })
  const pay = t.pay ? monthly(job.salary ?? '') : null
  if (pay) parts.push({ name: '薪资', got: 10 * Math.min(1, Math.max(0, pay[1] / t.pay * 2 - 1)), full: 10, note: pay[1] >= t.pay ? '上限够到你的期望' : '上限比你的期望低 ' + Math.round((1 - pay[1] / t.pay) * 100) + '%' })
  const full = parts.reduce((s, p) => s + p.full, 0), got = parts.reduce((s, p) => s + p.got, 0)
  // 方向不对时封顶，避免“城市对、技能对、但不是这行”的岗位排到前面。
  // 招聘类型不对就投不了，不管方向多对都不推荐。
  const cap = Math.min(top, !fits ? 30 : best >= .9 ? 100 : best >= .5 ? 78 : best ? 60 : 35)
  return { value: Math.round(Math.min(cap, got * 100 / full)), parts, have, lack, block, ask }
}
function partial(title: string, role: string) {
  const core = role.replace(/(高级|资深|初级|助理)?(工程师|专员|经理|主管|助理|实习生|管培生|师|员|岗)$/, '')
  if (core.length >= 2 && title.includes(core)) return .85
  if (core.length < 4) return 0
  const grams = Array.from({ length: core.length - 1 }, (_, i) => core.slice(i, i + 2))
  const n = grams.filter(g => title.includes(g)).length / grams.length
  return n >= .5 ? .4 : 0
}
/** 进不进推荐的分界线。首页计数、推荐、订阅和列表都用这一条。 */
export const FIT = 60
export const tier = (v: number) => v >= 80 ? '很匹配' : v >= 60 ? '较匹配' : v >= 40 ? '可以看看' : '关联不大'
/** 排序用：发布超过两个月的岗位逐渐后移，最多扣 15 分。显示的匹配度不受影响。 */
export const rank = (value: number, ageDays: number) => value - Math.min(15, Math.max(0, ageDays - 60) / 12)
