import { A4, Pdf, type Face, type Glyph, type Style } from './pdf.ts'
import { moreOf } from './resume.ts'
import type { Body } from './storage.ts'

/** 把简历文字整理成“标题、时间、要点”，再按版式排到 A4 上。只在本机计算。 */
export type Line = { t: string; dot: boolean; lab: string }
export type Entry = { title: string; sub: string[]; date: string; lines: Line[] }
export type Part = { key: string; name: string; entries: Entry[] }
export type Doc = { name: string; role: string; contact: [string, string][]; more: [string, string][]; parts: Part[] }

const day = '(?:19|20)\\d{2}(?:\\s*[年./-]\\s*\\d{1,2}(?!\\d)\\s*月?|\\s*年)?', range = new RegExp(`(${day})\\s*[-–—~～至到]+\\s*(${day}|至今|今|现在|目前|now|present)`, 'i'), single = new RegExp(`^${day}(?=\\s|$|[|｜])|(?<=\\s|[|｜])${day}$`)
const bullet = /^(?:[•·●■▪◦◆➢▶*]\s*|[-–—]\s*(?=\D)|\d{1,2}[.、)）](?!\d)\s*|[(（]\d{1,2}[)）]\s*|[①②③④⑤⑥⑦⑧⑨⑩]\s*)/
const tidyDay = (s: string) => { const m = s.match(/(\d{4})(?:\D+(\d{1,2}))?/); return m ? m[1] + (m[2] ? '.' + m[2].padStart(2, '0') : '') : '至今' }
const cut = (s: string) => { const t = s.split(/\s*[|｜]\s*|\t+|\s{2,}|\s+[·•/]\s+/).map(x => x.replace(/^[\s,，、:：()（）\-–—]+(?=\S)|[\s,，、:：\-–—]+$/g, '')).filter(Boolean); if (t.length !== 1) return t; const w = t[0].split(/\s+/); return w.length > 1 && w.length < 5 && w.every(x => /[\u4e00-\u9fff]/.test(x)) ? w : t }
const plain = (s: string): Line => { const t = s.replace(bullet, ''), m = t.match(/^([^：:，。,；;（(\s]{2,8})[：:]\s*(?!\/\/)(.*)$/); return { t: m ? m[2] : t, dot: t !== s, lab: m ? m[1] + '：' : '' } }
export function entriesOf(key: string, text: string): Entry[] {
  const out: Entry[] = [], rows = text.split('\n').map(s => s.trim()).filter(Boolean), dated = ['education', 'work', 'projects'].includes(key)
  let wait = ''
  const open = (title: string, sub: string[], date: string) => { out.push({ title, sub, date, lines: [] }) }, last = () => { if (!out.length) open('', [], ''); return out.at(-1)! }
  rows.forEach((s, i) => {
    const line = plain(s), m = dated && !line.dot && s.length < 110 ? s.match(range) ?? s.match(single) : null
    if (m) {
      const date = m[2] ? tidyDay(m[1]) + ' – ' + tidyDay(m[2]) : tidyDay(m[0]), t = cut(s.replace(m[0], '  ').trim())
      if (t.length) { wait = ''; return open(t[0], t.slice(1), date) }
      // 时间单独占一行：上一行是短标题就归它，否则等下一行
      const e = out.at(-1), up = e?.lines.at(-1)
      if (e && !e.date && !e.lines.length) { e.date = date; return }
      if (e && up && !up.dot && !up.lab && up.t.length < 40 && !/[。；;，,]/.test(up.t)) { e.lines.pop(); if (!e.title && !e.lines.length) out.pop(); const w = cut(up.t); return open(w[0], w.slice(1), date) }
      wait = date; return
    }
    const short = !line.dot && !line.lab && s.length < 40 && !/[。；;，,]/.test(s)
    if (wait && short) { const w = cut(s); open(w[0], w.slice(1), wait); wait = ''; return }
    if (['work', 'projects'].includes(key) && short && rows[i + 1] && (bullet.test(rows[i + 1]) || plain(rows[i + 1]).lab)) { const e = out.at(-1); if (e && !e.lines.length && e.sub.length < 2 && e.date) { e.sub.push(...cut(s)); return } const w = cut(s); return open(w[0], w.slice(1), '') }
    last().lines.push(line)
  })
  return out
}
/** 算不算有工作经验：填过年限就按填的；没填就看经历里有没有一段满一年的。 */
export const workedOf = (years: number, b: Body) => years >= 0 ? years >= 1 : entriesOf('work', b.work).some(e => { const m = [...e.date.matchAll(/(\d{4})(?:\.(\d+))?/g)].map(x => +x[1] * 12 + +(x[2] ?? 6)), now = new Date(); return m.length > 0 && !/实习/.test(e.title + e.sub.join('')) && (m[1] ?? now.getFullYear() * 12 + now.getMonth() + 1) - m[0] >= 12 })
const names: Record<string, string> = { summary: '个人优势', education: '教育背景', work: '工作与实习经历', projects: '项目经历', skills: '专业技能', awards: '证书与成果' }
/** 有工作经验的先写经历，应届和刚起步的先写教育背景。 */
export const orderOf = (worked: boolean) => worked ? ['summary', 'work', 'projects', 'skills', 'education', 'awards'] as const : ['education', 'work', 'projects', 'skills', 'awards', 'summary'] as const
export const partName = (key: string, worked: boolean) => key === 'work' && worked ? '工作经历' : key === 'summary' && !worked ? '自我评价' : names[key]
/** 单独填的学校和公司，正文里没写到的补成一行，免得导出后丢了。 */
export const partText = (b: Body, k: keyof Body) => { const only = k === 'education' ? ['毕业院校', b.school.trim()] : k === 'work' ? ['任职公司', b.company.trim()] : ['', '']; return (only[1] && !b[k].includes(only[1]) ? only[0] + '：' + only[1] + '\n' : '') + b[k] }
export function docOf(b: Body, worked: boolean, more: boolean): Doc {
  return {
    name: b.name.trim() || '姓名', role: b.role.trim(), contact: ([['电话', b.phone], ['邮箱', b.email], ['城市', b.city]] as [string, string][]).map(([k, v]) => [k, v.trim()] as [string, string]).filter(x => x[1]), more: more ? moreOf(b.more) : [],
    parts: orderOf(worked).map(k => ({ key: k, name: partName(k, worked), entries: entriesOf(k, partText(b, k)) })).filter(p => p.entries.length),
  }
}

/* —— 文字断行 —— */
type Span = { s: string; st: Style }
type Put = Glyph & { x: number; st: Style }
type Row = { list: Put[]; w: number }
const wide = (c: string) => /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[\ud800-\udbff]/.test(c), noStart = /[，。；：！？、）》〉”’】」』％%…—·,.;:!?)\]]/, noEnd = /[（《〈“‘【「『(\[]/, han = /[\u3400-\u9fff]|[\ud840-\ud87f]/, latin = /[A-Za-z0-9]/
class Ink {
  pdf: Pdf
  constructor(pdf: Pdf) { this.pdf = pdf }
  /** 末行只剩两三个字时，把整段字距收一点点（不到 4%），让它少占一行。 */
  wrap(spans: Span[], width: number, justify = true): Row[] {
    const rows = this.fold(spans, width, width, justify), end = rows.at(-1)
    if (!justify || rows.length < 2 || end!.w > end!.list[0].st.size * 3.6) return rows
    const tight = this.fold(spans, width * 1.036, width, true)
    return tight.length < rows.length ? tight : rows
  }
  private fold(spans: Span[], width: number, real: number, justify: boolean): Row[] {
    const units: Put[][] = []
    let prev = ''
    for (const { s, st } of spans) for (const ch of s) {
      const g = { ...this.pdf.glyph(ch, st), x: 0, st } as Put, u = units.at(-1)
      // 汉字和字母数字之间留一点空，靠位置实现，不插入空格，复制出来的文字不变
      if (prev && (han.test(prev) && latin.test(ch) || latin.test(prev) && han.test(ch))) { const last = u!.at(-1)!; last.w += st.size * .16 }
      const join = u && (noEnd.test(prev) || ch !== ' ' && prev !== ' ' && noStart.test(ch) || ch !== ' ' && prev !== ' ' && !wide(ch) && !wide(prev))
      if (join) u!.push(g); else units.push([g])
      prev = ch
    }
    const rows: Put[][][] = [[]]
    let w = 0
    for (let u of units) {
      let uw = u.reduce((n, g) => n + g.w, 0)
      if (w + uw > width + .01 && u[0].ch !== ' ') {
        while (uw > width) { const part: Put[] = []; let n = 0; if (rows.at(-1)!.length) { rows.push([]); w = 0 } while (u.length > 1 && n + u[0].w <= width) { n += u[0].w; part.push(u[0]); u = u.slice(1) } if (!part.length) break; rows.at(-1)!.push(part); rows.push([]); uw -= n }
        if (w && rows.at(-1)!.length) rows.push([])
        w = 0
      }
      if (!rows.at(-1)!.length && u[0].ch === ' ' && rows.length > 1) continue
      rows.at(-1)!.push(u); w += uw
    }
    return rows.filter(r => r.length).map((r, i, all) => {
      while (r.length > 1 && r.at(-1)![0].ch === ' ') r.pop()
      const total = r.flat().reduce((n, g) => n + g.w, 0), size = r[0][0].st.size, slack = real - total, gap = r.length > 1 && (slack < 0 && real < 1e8 && width !== real || justify && i < all.length - 1 && slack > 0 && slack < size * 2 && slack / (r.length - 1) < size * .085) ? slack / (r.length - 1) : 0
      let x = 0
      const list = r.flatMap(u => { const o = u.map(g => { const q = { ...g, x }; x += g.w; return q }); x += gap; return o })
      return { list, w: x - gap }
    })
  }
  width(s: string, st: Style) { return this.wrap([{ s, st }], 1e9)[0]?.w ?? 0 }
  /** 写一行。y 是基线；align 为 1 时 x 是右边界，为 .5 时 x 是中点。 */
  row(x: number, y: number, r: Row, align = 0) { const from = x - r.w * align; for (let i = 0; i < r.list.length;) { const st = r.list[i].st, k = i; while (i < r.list.length && r.list[i].st === st) i++; this.pdf.run(from, y, r.list.slice(k, i), st) } }
  put(x: number, y: number, s: string, st: Style, align = 0) { const r = this.wrap([{ s, st }], 1e9)[0]; if (r) this.row(x, y, r, align); return r?.w ?? 0 }
}

/* —— 版心：从上往下排，放不下就换页 —— */
class Flow {
  y: number; page = 0; x: number; w: number; top: number; bottom: number
  turn: (page: number, from: Flow) => void = () => { }
  ink: Ink
  constructor(ink: Ink, x: number, w: number, y: number, top: number, bottom = A4.h - 46) { this.ink = ink; this.x = x; this.w = w; this.y = y; this.top = top; this.bottom = bottom }
  use() { this.ink.pdf.page(this.page) }
  need(h: number) { if (this.y + h <= this.bottom) return; const from = this.y; this.page++; this.use(); this.y = this.top; this.turn(from, this); this.use() }
  text(spans: Span[], lead: number, o: { x?: number; w?: number; align?: number; justify?: boolean; first?: (base: number) => void } = {}) {
    const x = this.x + (o.x ?? 0), w = (o.w ?? this.w - (o.x ?? 0)), rows = this.ink.wrap(spans, w, o.justify)
    rows.forEach((r, i) => { this.need(lead); const size = Math.max(...r.list.map(g => g.st.size)), base = this.y + lead / 2 + size * .36; if (!i) o.first?.(base); this.ink.row(o.align ? x + w * o.align : x, base, r, o.align); this.y += lead })
  }
}

export type Scale = { f: number; g: number }
type Ctx = { ink: Ink; d: Doc; c: string; k: Scale }
const mix = (c: string, n: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * n + 255 * (1 - n)).toString(16).padStart(2, '0')).join('')
const INK = '#1d2129', GREY = '#5f6775', HAIR = '#dcdfe5'
const R = (size: number, color = INK, track = 0): Style => ({ face: [0, 2], size, color, track }), B = (size: number, color = INK, track = 0): Style => ({ face: [1, 3], size, color, track })

type Look = { body: number; lead: number; dot: 'dot' | 'dash' | 'none'; dotColor: string; gutter: number; date: string; gap: number; stack?: boolean; between?: number }
/** 一个条目：标题、补充、时间，再加要点。gutter 大于 0 时时间放在左边栏。 */
function entry(fl: Flow, e: Entry, L: Look, k: Scale, first: boolean) {
  const f = L.body * k.f, lead = L.lead * k.f * (1 + (k.g - 1) * (k.g > 1 ? .18 : .4)), { ink } = fl, title = B(f * 1.07), sub = R(f, GREY), date = R(f * .93, L.date)
  const para = (l: Line) => {
    const ind = l.dot && L.dot !== 'none' ? f * 1.15 : 0
    if (!l.lab && !l.t) return
    fl.text([...l.lab ? [{ s: l.lab, st: B(f) }] : [], { s: l.t, st: R(f, '#2c323d') }], lead, { x: L.gutter + ind, first: y => { if (ind) { fl.use(); const x = fl.x + L.gutter; if (L.dot === 'dot') ink.pdf.dot(x + f * .28, y - f * .35, f * .13, L.dotColor); else ink.pdf.line(x + 1, y - f * .35, x + f * .55, y - f * .35, L.dotColor, .8) } } })
  }
  if (!first) fl.y += L.gap * k.g
  if (e.title) {
    fl.need(lead * (e.lines.length ? 2.2 : 1))
    const right = e.date && !L.gutter && !L.stack ? ink.width(e.date, date) + 14 : 0, room = fl.w - L.gutter - right, base = fl.y + lead / 2 + f * .385, subs = e.sub.join('　')
    if (e.date && L.gutter) ink.put(fl.x, base, e.date, date); else if (right) ink.put(fl.x + fl.w, base, e.date, date, 1)
    const one = ink.width(e.title, title) + f + ink.width(subs, sub)
    if (one <= room) fl.text([{ s: e.title, st: title }, ...subs ? [{ s: '　' + subs, st: sub }] : []], lead, { x: L.gutter, w: room })
    else { fl.text([{ s: e.title, st: title }], lead, { x: L.gutter, w: room, justify: false }); if (subs) fl.text([{ s: subs, st: sub }], lead, { x: L.gutter, justify: false }) }
    if (L.stack && e.date) fl.text([{ s: e.date, st: date }], lead * .92, { x: L.gutter })
    fl.y += 1.5 * k.g
  }
  e.lines.forEach((l, i) => { para(l); if (i < e.lines.length - 1) fl.y += (L.between ?? 1.6) * k.g })
}
function part(fl: Flow, p: Part, L: Look, k: Scale, title: (name: string) => void, space: number, h: number) {
  fl.y += space * k.g
  fl.need(h + L.lead * 2.4 * k.f)
  fl.use(); title(p.name)
  p.entries.forEach((e, i) => entry(fl, e, L, k, !i))
}
const chips = (list: [string, string][], label = false) => list.map(([k, v]) => label && k ? k + ' ' + v : v)
function inline(ink: Ink, x: number, y: number, list: string[], st: Style, gap: number, align = 0, max = 1e9, lead = st.size * 1.7) {
  let row: string[] = [], n = 0, at = y
  const flush = () => { if (!row.length) return; let p = x - (n - gap) * align; for (const s of row) p += ink.put(p, at, s, st) + gap; at += lead; row = []; n = 0 }
  for (const s of list) { const w = ink.width(s, st) + gap; if (n && n + w - gap > max) flush(); row.push(s); n += w }
  flush()
  return at - lead
}

/** 汉字之间拉开超过字号的一成，网申系统会当成空格，名字就读成“林 远 山”。所以字距封顶 9%。 */
const open = (size: number, want: number) => Math.min(want, size * .09)
/** 英文名不拉开字距；放不下就缩小字号。 */
const named = (ink: Ink, d: Doc, st: Style, max: number) => { const s = { ...st, track: /[A-Za-z]/.test(d.name) ? 0 : open(st.size, st.track ?? 0) }; while (ink.width(d.name, s) > max && s.size > 12) { s.size -= .5; s.track = open(s.size, s.track) } return s }
/** 求职意向和名字挤不下一行时，挪到联系方式那一行的最前面。 */
const beside = (ink: Ink, d: Doc, name: Style, role: Style, room: number) => !!d.role && ink.width(d.name, name) + ink.width(d.role, role) + 20 <= room

/* —— 八套版式 —— */
export type Template = { id: string; name: string; hint: string; serif?: boolean; color: string; draw: (c: Ctx) => Flow[] }
const clean: Template = {
  id: 'clean', name: '素简', hint: '留白多，网申最稳', color: '#1f3a68',
  draw({ ink, d, c, k }) {
    const x = 54, w = A4.w - x * 2, f = k.f
    const nm = named(ink, d, B(25, INK, 3), w), rs = R(11.5, c), by = beside(ink, d, nm, rs, w)
    ink.put(x, 76, d.name, nm); if (by) ink.put(x + w, 75, d.role, rs, 1)
    let y = inline(ink, x, 99, [...d.role && !by ? [d.role] : [], ...chips(d.contact), ...chips(d.more, true)], R(9.2, GREY), 20, 0, w)
    y += 16
    const fl = new Flow(ink, x, w, y, 54), L: Look = { body: 9.8, lead: 16.4, dot: 'dot', dotColor: c, gutter: 0, date: GREY, gap: 7 }
    d.parts.forEach((p, i) => part(fl, p, L, k, n => { ink.pdf.line(x, fl.y, x + w, fl.y, i ? HAIR : c, i ? .6 : 1.2); ink.put(x, fl.y + 19 * f, n, B(11 * f, c, 1)); fl.y += 27 * f }, i ? 12 : 0, 30))
    return [fl]
  },
}
const axis: Template = {
  id: 'axis', name: '左轴', hint: '时间在左，经历一目了然', color: '#1f5a4c',
  draw({ ink, d, c, k }) {
    const x = 48, w = A4.w - x * 2, g = 104
    ink.pdf.rect(x, 50, 30, 3.2, c)
    const nm = named(ink, d, B(28, INK, 2), w - g), by = beside(ink, d, nm, R(11, GREY), w - g)
    const nw = ink.put(x + g, 75, d.name, nm); if (by) ink.put(x + g + nw + 14, 74, d.role, R(11, GREY))
    let y = inline(ink, x + g, 98, [...d.role && !by ? [d.role] : [], ...chips(d.contact), ...chips(d.more, true)], R(9.1, GREY), 18, 0, w - g)
    y += 14
    const fl = new Flow(ink, x, w, y, 52), L: Look = { body: 9.7, lead: 16.2, dot: 'dash', dotColor: mix(c, .6), gutter: g, date: GREY, gap: 7 }
    d.parts.forEach((p, i) => { const date = p.entries[0].title && p.entries[0].date; part(fl, p, L, k, n => { ink.put(x + (date ? g : 0), fl.y + 12 * k.f, n, B(11 * k.f, c, 1)); if (date) fl.y += 20 * k.f }, i ? 15 : 8, 22) })
    return [fl]
  },
}
const song: Template = {
  id: 'song', name: '宋韵', hint: '宋体居中，稳重耐看', serif: true, color: '#22262e',
  draw({ ink, d, c, k }) {
    const x = 60, w = A4.w - x * 2, mid = A4.w / 2
    const nm = named(ink, d, B(26, INK, 10), w); ink.put(mid + (nm.track ?? 0) / 2, 78, d.name, nm, .5)
    let y = 98
    if (d.role) { ink.put(mid, y, d.role, R(11, GREY, 1), .5); y += 19 }
    y = inline(ink, mid, y, [...chips(d.contact), ...chips(d.more, true)], R(9.4, INK), 22, .5, w) + 15
    ink.pdf.line(x, y, x + w, y, c, 1.4); ink.pdf.line(x, y + 3, x + w, y + 3, c, .4)
    const fl = new Flow(ink, x, w, y + 4, 56), L: Look = { body: 10, lead: 17, dot: 'dot', dotColor: INK, gutter: 0, date: INK, gap: 7 }
    d.parts.forEach((p, i) => part(fl, p, L, k, n => { const s = B(12.2 * k.f, c, 1), nw = ink.width(n, s); ink.put(x, fl.y + 13 * k.f, n, s); ink.pdf.line(x + nw + 10, fl.y + 8.6 * k.f, x + w, fl.y + 8.6 * k.f, mix(c, .35), .5); fl.y += 23 * k.f }, i ? 12 : 14, 24))
    return [fl]
  },
}
const split = (d: Doc, side: string[]) => [d.parts.filter(p => side.includes(p.key)), d.parts.filter(p => !side.includes(p.key))]
const panel: Template = {
  id: 'panel', name: '深栏', hint: '左侧深色栏放技能和联系方式', color: '#1f3a68',
  draw({ ink, d, c, k }) {
    const P = 186, pale = mix(c, .22), [side, main] = split(d, ['skills', 'awards'])
    const paint = (page: number, deep = true) => { ink.pdf.page(page); ink.pdf.rect(0, 0, P, A4.h, deep ? c : mix(c, .07)) }
    paint(0)
    const a = new Flow(ink, 26, P - 50, 60, 54), done = new Set([0]), white = '#ffffff'
    a.turn = () => { if (!done.has(a.page)) { done.add(a.page); paint(a.page) } }
    // 左栏排不满第二页时，后面的页只留一层浅底色
    a.text([{ s: d.name, st: named(ink, d, B(25, white, 2), a.w) }], 34)
    if (d.role) a.text([{ s: d.role, st: R(10.6, pale) }], 17, { justify: false })
    const head = (n: string) => { a.y += 20 * k.g; a.need(46); a.use(); ink.put(a.x, a.y + 10, n, B(10.4, white, 1)); ink.pdf.line(a.x, a.y + 18, a.x + a.w, a.y + 18, mix(c, .55), .6); a.y += 25 }
    const info = [...d.contact, ...d.more]
    if (info.length) { head('联系方式'); for (const [n, v] of info) { if (n) a.text([{ s: n, st: R(8, mix(c, .45)) }], 12); a.text([{ s: v, st: R(9.2, white) }], 14.5, { justify: false }); a.y += 3 } }
    for (const p of side) { head(p.name); for (const e of p.entries) for (const l of [...e.title ? [{ t: [e.title, ...e.sub, e.date].filter(Boolean).join(' '), dot: false, lab: '' }] : [], ...e.lines]) { a.text([...l.lab ? [{ s: l.lab, st: B(9 * k.f, white) }] : [], { s: l.t, st: R(9 * k.f, '#eef1f6') }], 14.6 * k.f, { justify: false }); a.y += 3.5 * k.g } }
    const fl = new Flow(ink, P + 30, A4.w - P - 30 - 38, 48, 48), L: Look = { body: 9.5, lead: 16, dot: 'dot', dotColor: c, gutter: 0, date: GREY, gap: 8 }
    fl.turn = () => { if (!done.has(fl.page)) { done.add(fl.page); paint(fl.page, false) } }
    fl.use()
    main.forEach((p, i) => part(fl, p, L, k, n => { ink.put(fl.x, fl.y + 13 * k.f, n, B(12 * k.f, c, 1)); fl.y += 23 * k.f }, i ? 15 : 0, 24))
    return [fl, a]
  },
}
const band: Template = {
  id: 'band', name: '横幅', hint: '通栏色带，第一眼记住名字', color: '#46606e',
  draw({ ink, d, c, k }) {
    const x = 50, w = A4.w - x * 2, info = [...chips(d.contact), ...chips(d.more, true)], rows = Math.max(1, Math.ceil(info.length / 2)), H = Math.max(112, 62 + rows * 16)
    ink.pdf.rect(0, 0, A4.w, H, c)
    const s = R(9.3, '#ffffff'), side = Math.max(0, ...info.map(v => ink.width(v, s))) + (info.length > 4 ? 150 : 0)
    ink.put(x, H / 2 + (d.role ? 2 : 10), d.name, named(ink, d, B(27, '#ffffff', 3), w - side - 20)); if (d.role) ink.put(x + 1, H / 2 + 24, d.role, R(11, mix(c, .18)))
    let y = H / 2 - (info.length - 1) * 8 + 4
    if (info.length > 4) { const half = Math.ceil(info.length / 2); y = H / 2 - (half - 1) * 8 + 4; info.forEach((v, i) => ink.put(x + w - (i < half ? 0 : 150), y + (i % half) * 16, v, s, 1)) } else info.forEach((v, i) => ink.put(x + w, y + i * 16, v, s, 1))
    const fl = new Flow(ink, x, w, H + 22, 52), L: Look = { body: 9.8, lead: 16.4, dot: 'dot', dotColor: c, gutter: 0, date: GREY, gap: 7 }
    d.parts.forEach((p, i) => part(fl, p, L, k, n => { ink.pdf.rect(x, fl.y + 2.6 * k.f, 3, 12 * k.f, c); ink.put(x + 11, fl.y + 13 * k.f, n, B(12 * k.f, INK, 1)); fl.y += 23 * k.f }, i ? 14 : 0, 24))
    return [fl]
  },
}
const press: Template = {
  id: 'press', name: '刊印', hint: '杂志式大标题，适合有故事的经历', serif: true, color: '#8c3a2b',
  draw({ ink, d, c, k }) {
    const x = 56, w = A4.w - x * 2, g = 112
    const nm = named(ink, d, R(44, INK, 6), w), by = beside(ink, d, nm, R(12, c, 1), w)
    ink.put(x - 2, 100, d.name, nm); if (by) ink.put(x + w, 98, d.role, R(12, c, 1), 1)
    ink.pdf.line(x, 118, x + w, 118, INK, .7)
    const y = inline(ink, x, 135, [...d.role && !by ? [d.role] : [], ...chips(d.contact), ...chips(d.more, true)], R(9.3, GREY), 22, 0, w) + 10
    const fl = new Flow(ink, x + g, w - g, y, 56), L: Look = { body: 9.9, lead: 17, dot: 'none', dotColor: c, gutter: 0, date: c, gap: 9, stack: true, between: 3.4 }
    d.parts.forEach((p, i) => part(fl, p, L, k, n => { if (i) { ink.pdf.line(x, fl.y - 9 * k.g, x + w, fl.y - 9 * k.g, HAIR, .6) } ink.wrap([{ s: n, st: B(12 * k.f, INK, 1) }], g - 14, false).forEach((r, j) => ink.row(x, fl.y + (13 + j * 17) * k.f, r)) }, i ? 20 : 12, 26))
    return [fl]
  },
}
const dense: Template = {
  id: 'dense', name: '精炼', hint: '信息密度高，经历多也能收住', color: '#4a3b72',
  draw({ ink, d, c, k }) {
    const x = 42, w = A4.w - x * 2
    const nm = named(ink, d, B(21, c, 2), w), nw = ink.put(x, 62, d.name, nm); if (d.role) ink.put(x + nw + 10, 61, d.role, R(10.5, GREY))
    const top = chips(d.contact), rest = chips(d.more, true), sm = R(8.8, INK), used = nw + 24 + ink.width(d.role, R(10.5, GREY)), right = top.reduce((n, s) => n + ink.width(s, sm) + 14, 0)
    const y = used + right > w || rest.length ? inline(ink, x, 80, [...top, ...rest], R(8.8, GREY), 16, 0, w) : inline(ink, x + w, 61, top, sm, 14, 1)
    const fl = new Flow(ink, x, w, y + 13, 44, A4.h - 38), L: Look = { body: 9, lead: 14.6, dot: 'dot', dotColor: c, gutter: 0, date: GREY, gap: 4.5 }
    d.parts.forEach((p, i) => part(fl, p, L, k, n => { ink.pdf.rect(x, fl.y, w, 17 * k.f, mix(c, .09)); ink.pdf.rect(x, fl.y, 2.4, 17 * k.f, c); ink.put(x + 10, fl.y + 12.2 * k.f, n, B(10 * k.f, c, 1)); fl.y += 21.5 * k.f }, i ? 8 : 0, 22))
    return [fl]
  },
}
const grid: Template = {
  id: 'grid', name: '表格', hint: '国企、事业单位常用的样式', serif: true, color: '#22262e',
  draw({ ink, d, c, k }) {
    const x = 50, w = A4.w - x * 2, lab = 72, line = mix(c, .45), tint = mix(c, .05)
    ink.put(A4.w / 2 + 6, 70, '个人简历', B(21, INK, 12), .5)
    const fl = new Flow(ink, x + lab, w - lab, 92, 50)
    const cells: [string, string][] = [['姓名', d.name], ...d.role ? [['求职意向', d.role] as [string, string]] : [], ...d.contact, ...d.more.map(([a, b]) => [a || '其他', b] as [string, string])], half = w / 2, s = R(9.8)
    for (let i = 0; i < cells.length; i += 2) {
      const pair = cells.slice(i, i + 2), one = pair.length === 1, rows = pair.map(p => ink.wrap([{ s: p[1], st: s }], (one ? w : half) - lab - 18, false)), h = Math.max(25, Math.max(...rows.map(r => r.length)) * 15 + 10), y = fl.y
      fl.need(h)
      pair.forEach((p, j) => { const X = x + j * half; ink.pdf.rect(X, y, lab, h, tint); ink.put(X + lab / 2, y + h / 2 + 3.5, p[0], B(9.6, INK), .5); rows[j].forEach((r, n) => ink.row(X + lab + 9, y + h / 2 + 3.5 + (n - (rows[j].length - 1) / 2) * 15, r)); ink.pdf.line(X + lab, y, X + lab, y + h, line); if (j) ink.pdf.line(X, y, X, y + h, line) })
      ink.pdf.line(x, y, x + w, y, line, i ? .5 : 1); ink.pdf.line(x, y, x, y + h, line, .8); ink.pdf.line(x + w, y, x + w, y + h, line, .8)
      fl.y = y + h
    }
    const L: Look = { body: 9.7, lead: 16.2, dot: 'dot', dotColor: INK, gutter: 0, date: INK, gap: 6 }, inner = new Flow(ink, x + lab + 10, w - lab - 20, fl.y, 58, A4.h - 54)
    inner.page = fl.page
    d.parts.forEach(p => {
      let y0 = inner.y
      const box = (page: number, y1: number) => { ink.pdf.page(page); ink.pdf.line(x, y0, x + w, y0, line, page === 0 || y0 > 52 ? .5 : 1); for (const X of [x, x + lab, x + w]) ink.pdf.line(X, y0, X, y1, line, X === x + lab ? .5 : .8); ink.put(x + lab / 2, (y0 + y1) / 2 + 3.6, p.name.replace('与实习', ''), B(10, INK), .5) }
      inner.turn = () => { const now = inner.page; box(now - 1, A4.h - 46); ink.pdf.line(x, A4.h - 46, x + w, A4.h - 46, line, 1); y0 = 50; ink.pdf.page(now) }
      if (inner.y + 46 > inner.bottom) { ink.pdf.line(x, inner.y, x + w, inner.y, line, 1); inner.page++; inner.y = inner.top; y0 = 50 }
      inner.use(); inner.y += inner.y === inner.top ? 0 : 8 * k.g
      p.entries.forEach((e, i) => entry(inner, e, L, k, !i))
      inner.y += 8 * k.g; box(inner.page, inner.y)
    })
    ink.pdf.page(inner.page); ink.pdf.line(x, inner.y, x + w, inner.y, line, 1)
    return [inner]
  },
}
export const templates = [clean, axis, song, panel, band, press, dense, grid]
export const colors: [string, string][] = [['墨', '#22262e'], ['藏蓝', '#1f3a68'], ['松绿', '#1f5a4c'], ['青灰', '#46606e'], ['黛紫', '#4a3b72'], ['赭红', '#8c3a2b']]
export type Choice = { t: string; color: string; size: number; more: boolean }
export const noChoice: Choice = { t: 'clean', color: '', size: 0, more: false }

/**
 * 排一版。size 是字号档位（-1 紧凑、0 标准、1 舒展）。
 * 只有一点点溢到下一页时自动收紧间距，一页没排满时略微放松，不改文字。
 */
export function compose(body: Body, worked: boolean, o: Choice, faces: Face[]) {
  const t = templates.find(x => x.id === o.t) ?? clean, d = docOf(body, worked, o.more || t.id === 'grid'), base = [.94, 1, 1.06][o.size + 1] ?? 1, c = /^#[\da-f]{6}$/i.test(o.color) ? o.color : t.color
  const go = (k: Scale) => { const pdf = new Pdf(faces), f = t.draw({ ink: new Ink(pdf), d, c, k }), n = pdf.pages.length, fill = Math.max(...f.filter(x => x.page === n - 1).map(x => (x.y - 40) / (x.bottom - 40)), 0); return { pdf, n, fill } }
  let best = go({ f: base, g: 1 })
  if (best.n > 1 && best.fill < .3) for (const k of [{ f: base, g: .8 }, { f: base, g: .6 }, { f: base * .97, g: .7 }, { f: base * .95, g: .55 }, { f: base * .93, g: .45 }]) { const r = go(k); if (r.n < best.n) { best = r; break } }
  else if (best.n === 1 && best.fill < .84) for (const g of [1.9, 1.7, 1.5, 1.3, 1.15]) { const r = go({ f: base, g }); if (r.n === 1 && r.fill < .93) { best = r; break } }
  return best
}
