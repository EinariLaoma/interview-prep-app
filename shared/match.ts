import { expand, type Job } from './feed.ts'
import { clean, cityOf, degrees, skillsOf } from './text.ts'

export type Goal = { roles: string; cities: string; kind: string; degree: string; industries: string[] }
export type Target = { roles: string[][]; cities: string[]; kinds: string[]; degree: number; industries: string[]; skills: Set<string>; ready: boolean }
export type Part = { name: string; got: number; full: number; note: string }
export type Score = { value: number; parts: Part[]; have: string[]; lack: string[] }

const split = (s: string) => s.split(/[,，、;；/\n]+/).map(x => x.trim()).filter(Boolean)
/** 想找的招聘类型，可以多选，用顿号分隔存放。 */
export const kindsOf = (s: string) => split(s).filter(k => ['社招', '校招', '实习'].includes(k))
/** 没选类型时只给社招：校招和实习有身份门槛，不能替使用者默认。官网没写明类型的一律保留。 */
export const wants = (kinds: string[], kind: string) => kind === '其他' || (kinds.length ? kinds.includes(kind) : kind === '社招')
export function target(goal: Goal, resume: string, groups: string[][]): Target {
  const roles = split(goal.roles).map(r => expand(r, groups))
  return {
    roles, cities: split(goal.cities).map(c => cityOf(c) || c), kinds: kindsOf(goal.kind), degree: Math.max(0, degrees.indexOf(goal.degree)),
    industries: goal.industries, skills: new Set(skillsOf(resume)), ready: roles.length > 0,
  }
}
/**
 * 透明的加权打分，没有黑箱：方向 45、城市 20、技能 25、门槛 10。
 * 岗位或个人资料缺少某项依据时，这一项不参与，也不按零分处理。
 */
export function score(job: Pick<Job, 'hay' | 'title' | 'cities' | 'kind' | 'degree' | 'years' | 'tags'>, t: Target): Score | null {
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
  const gate: string[] = []
  let ok = 1, known = false
  const fits = wants(t.kinds, job.kind)
  if (job.kind !== '其他') { known ||= t.kinds.length > 0 || !fits; if (!fits) { ok = 0; gate.push('这是' + job.kind + (t.kinds.length ? '，你选的是' + t.kinds.join('、') : '，你的目标里没有选')) } }
  if (t.degree && job.degree) { known = true; if (job.degree > t.degree) { ok -= .7; gate.push('要求' + degrees[job.degree]) } }
  if (t.kinds.length && !t.kinds.includes('社招') && job.years > 0) { known = true; ok -= .6; gate.push('要求 ' + job.years + ' 年经验') }
  if (known) parts.push({ name: '投递门槛', got: 10 * Math.max(0, ok), full: 10, note: gate.join('，') || '学历和类型符合' })
  const full = parts.reduce((s, p) => s + p.full, 0), got = parts.reduce((s, p) => s + p.got, 0)
  // 方向不对时封顶，避免“城市对、技能对、但不是这行”的岗位排到前面。
  // 招聘类型不对就投不了，不管方向多对都不推荐。
  const cap = !fits ? 30 : best >= .9 ? 100 : best >= .5 ? 78 : best ? 60 : 35
  return { value: Math.round(Math.min(cap, got * 100 / full)), parts, have, lack }
}
function partial(title: string, role: string) {
  const core = role.replace(/(高级|资深|初级|助理)?(工程师|专员|经理|主管|助理|实习生|管培生|师|员|岗)$/, '')
  if (core.length >= 2 && title.includes(core)) return .85
  if (core.length < 4) return 0
  const grams = Array.from({ length: core.length - 1 }, (_, i) => core.slice(i, i + 2))
  const n = grams.filter(g => title.includes(g)).length / grams.length
  return n >= .5 ? .4 : 0
}
export const tier = (v: number) => v >= 80 ? '很匹配' : v >= 60 ? '较匹配' : v >= 40 ? '可以看看' : '关联不大'
/** 排序用：发布超过两个月的岗位逐渐后移，最多扣 15 分。显示的匹配度不受影响。 */
export const rank = (value: number, ageDays: number) => value - Math.min(15, Math.max(0, ageDays - 60) / 12)
