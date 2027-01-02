import { zlibSync } from 'fflate'

/** 只做简历用得到的那一小部分 PDF：嵌入裁剪过的字体、写字、画线和色块。全部在本机生成，文字可以选中和搜索。 */
export type Face = { data: Uint8Array; units: number; count: number; gid: (cp: number) => number; adv: (gid: number) => number; table: (tag: string) => [number, number]; loca: (gid: number) => number }
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

export function openFace(data: Uint8Array): Face {
  const v = view(data), tables = new Map<string, [number, number]>()
  for (let i = 0, n = v.getUint16(4); i < n; i++) { const at = 12 + i * 16; tables.set(String.fromCharCode(...data.subarray(at, at + 4)), [v.getUint32(at + 8), v.getUint32(at + 12)]) }
  const table = (t: string) => { const x = tables.get(t); if (!x) throw Error('字体文件不完整'); return x }
  const head = table('head')[0], hhea = table('hhea')[0], hmtx = table('hmtx')[0], loca = table('loca')[0], cmap = table('cmap')[0], long = v.getUint16(head + 50) === 1, many = v.getUint16(hhea + 34)
  const map = new Map<number, number>()
  for (let i = 0, n = v.getUint16(cmap + 2); i < n; i++) {
    const at = cmap + v.getUint32(cmap + 4 + i * 8 + 4), format = v.getUint16(at)
    if (format === 12) for (let g = 0, k = v.getUint32(at + 12); g < k; g++) { const p = at + 16 + g * 12, a = v.getUint32(p), b = v.getUint32(p + 4), s = v.getUint32(p + 8); for (let c = a; c <= b; c++) map.set(c, s + c - a) }
    if (format === 4) { const seg = v.getUint16(at + 6) / 2, end = at + 14, start = end + seg * 2 + 2, delta = start + seg * 2, off = delta + seg * 2; for (let s = 0; s < seg; s++) { const a = v.getUint16(start + s * 2), b = v.getUint16(end + s * 2), d = v.getUint16(delta + s * 2), r = v.getUint16(off + s * 2); for (let c = a; c <= b && c < 0xffff; c++) { const g = r ? v.getUint16(off + s * 2 + r + (c - a) * 2) : c; if (g) map.set(c, map.get(c) ?? (r ? g + d : c + d) & 0xffff) } } }
  }
  return { data, units: v.getUint16(head + 18), count: v.getUint16(table('maxp')[0] + 4), table, gid: cp => map.get(cp) ?? 0, adv: g => v.getUint16(hmtx + Math.min(g, many - 1) * 4), loca: g => long ? v.getUint32(loca + g * 4) : v.getUint16(loca + g * 2) * 2 }
}

/** 只留用到的字形。编号不变，没用到的留空，省得改写组合字形里的引用。 */
function subset(f: Face, used: Set<number>) {
  const v = view(f.data), glyf = f.table('glyf')[0], all = new Set([0, ...used]), queue = [...all]
  for (let g = queue.pop(); g !== undefined; g = queue.pop()) {
    const a = glyf + f.loca(g)
    if (f.loca(g + 1) === f.loca(g) || v.getInt16(a) >= 0) continue
    for (let p = a + 10, flags = 32; flags & 32;) { flags = v.getUint16(p); const c = v.getUint16(p + 2); if (!all.has(c)) { all.add(c); queue.push(c) } p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0) }
  }
  const size = (g: number) => f.loca(g + 1) - f.loca(g) + 3 & ~3, body = new Uint8Array([...all].reduce((n, g) => n + size(g), 0)), loca = new Uint8Array((f.count + 1) * 4), hmtx = new Uint8Array(f.count * 4), lv = view(loca), hv = view(hmtx), src = f.table('hmtx')[0], many = v.getUint16(f.table('hhea')[0] + 34)
  let at = 0
  for (let g = 0; g < f.count; g++) {
    lv.setUint32(g * 4, at)
    if (!all.has(g)) continue
    body.set(f.data.subarray(glyf + f.loca(g), glyf + f.loca(g + 1)), at); at += size(g)
    hv.setUint16(g * 4, f.adv(g)); hv.setInt16(g * 4 + 2, v.getInt16(g < many ? src + g * 4 + 2 : src + many * 4 + (g - many) * 2))
  }
  lv.setUint32(f.count * 4, at)
  const copy = (t: string) => { const [a, n] = f.table(t); return f.data.slice(a, a + n) }, head = copy('head'), hhea = copy('hhea')
  view(head).setUint16(50, 1); view(head).setUint32(8, 0); view(hhea).setUint16(34, f.count)
  const parts: [string, Uint8Array][] = [['glyf', body], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['loca', loca], ['maxp', copy('maxp')]]
  const sum = (b: Uint8Array) => { const x = new Uint8Array(b.length + 3 & ~3); x.set(b); const d = view(x); let n = 0; for (let i = 0; i < x.length; i += 4) n = n + d.getUint32(i) >>> 0; return n }
  const out = new Uint8Array(12 + parts.length * 16 + parts.reduce((n, p) => n + (p[1].length + 3 & ~3), 0)), o = view(out)
  o.setUint32(0, 0x10000); o.setUint16(4, parts.length); o.setUint16(6, 64); o.setUint16(8, 2); o.setUint16(10, parts.length * 16 - 64)
  let p = 12 + parts.length * 16, headAt = 0
  parts.forEach(([t, b], i) => { const r = 12 + i * 16; for (let k = 0; k < 4; k++) out[r + k] = t.charCodeAt(k); o.setUint32(r + 4, sum(b)); o.setUint32(r + 8, p); o.setUint32(r + 12, b.length); out.set(b, p); if (t === 'head') headAt = p; p += b.length + 3 & ~3 })
  o.setUint32(headAt + 8, 0xb1b0afba - sum(out) >>> 0)
  return out
}

export const A4 = { w: 595.28, h: 841.89 }
const num = (n: number) => String(Math.round(n * 100) / 100), hex4 = (n: number) => n.toString(16).padStart(4, '0')
const rgb = (c: string) => [1, 3, 5].map(i => num(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ')
const utf16 = (s: string) => [...Array(s.length).keys()].map(i => hex4(s.charCodeAt(i))).join('')
/** 一种字重可以由几个文件拼成：常用字在前，生僻字在后，逐字挑有的那个。 */
export type Style = { face: number[]; size: number; color: string; track?: number }
export type Glyph = { ch: string; face: number; gid: number; w: number }

export class Pdf {
  pages: string[][] = [[]]; at = 0
  private used: Map<number, string>[]
  missing = new Set<string>()
  faces: Face[]
  constructor(faces: Face[]) { this.faces = faces; this.used = faces.map(() => new Map()) }
  page(n: number) { while (this.pages.length <= n) this.pages.push([]); this.at = n }
  glyph(ch: string, s: Style): Glyph {
    const cp = ch.codePointAt(0)!
    for (const face of s.face) { const f = this.faces[face], gid = f?.gid(cp) ?? 0; if (gid) return { ch, face, gid, w: f.adv(gid) / f.units * s.size + (s.track ?? 0) } }
    if (ch.trim()) this.missing.add(ch)
    return { ch, face: s.face[0], gid: 0, w: s.size + (s.track ?? 0) }
  }
  /** 每个字的横向位置由排版算好，这里照着写，差值放进 TJ。x、y 从页面左上角量，y 是基线。 */
  run(x: number, y: number, list: (Glyph & { x: number })[], s: Style) {
    const out = this.pages[this.at]
    for (let i = 0; i < list.length;) {
      const face = list[i].face, f = this.faces[face], from = i
      let bits = '<', pen = list[i].x
      for (; i < list.length && list[i].face === face; i++) {
        const g = list[i], shift = (pen - g.x) / s.size * 1000
        if (Math.abs(shift) > .5) { bits += '>' + num(shift) + '<'; pen = g.x }
        bits += hex4(g.gid); pen += f.adv(g.gid) / f.units * s.size
        if (!this.used[face].has(g.gid)) this.used[face].set(g.gid, g.ch)
      }
      out.push(`BT /F${face} ${num(s.size)} Tf ${rgb(s.color)} rg ${num(x + list[from].x)} ${num(A4.h - y)} Td [${bits}>] TJ ET`)
    }
  }
  rect(x: number, y: number, w: number, h: number, color: string) { this.pages[this.at].push(`${rgb(color)} rg ${num(x)} ${num(A4.h - y - h)} ${num(w)} ${num(h)} re f`) }
  line(x1: number, y1: number, x2: number, y2: number, color: string, width = .5) { this.pages[this.at].push(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(A4.h - y1)} m ${num(x2)} ${num(A4.h - y2)} l S`) }
  dot(x: number, y: number, r: number, color: string) {
    const k = r * .5523, Y = A4.h - y, p = (...a: number[]) => a.map(num).join(' ')
    this.pages[this.at].push(`${rgb(color)} rg ${p(x + r, Y)} m ${p(x + r, Y + k, x + k, Y + r, x, Y + r)} c ${p(x - k, Y + r, x - r, Y + k, x - r, Y)} c ${p(x - r, Y - k, x - k, Y - r, x, Y - r)} c ${p(x + k, Y - r, x + r, Y - k, x + r, Y)} c f`)
  }
  build(title: string): Uint8Array {
    const enc = new TextEncoder(), objs: (Uint8Array | null)[] = [null], add = (b: string | Uint8Array | null) => objs.push(typeof b === 'string' ? enc.encode(b) : b) - 1
    const stream = (data: Uint8Array, extra = '') => { const z = zlibSync(data, { level: 6 }), a = enc.encode(`<< /Length ${z.length} /Filter /FlateDecode ${extra}>>\nstream\n`), b = enc.encode('\nendstream'), o = new Uint8Array(a.length + z.length + b.length); o.set(a); o.set(z, a.length); o.set(b, a.length + z.length); return o }
    const catalog = add(null), tree = add(null), fonts: string[] = []
    this.used.forEach((used, i) => {
      if (!used.size) return
      const f = this.faces[i], gids = [...used.keys()].sort((a, b) => a - b), name = 'ZT' + String.fromCharCode(65 + i) + 'AAA+Noto' + i, v = view(f.data), k = 1000 / f.units, box = [0, 1, 2, 3].map(n => Math.round(v.getInt16(f.table('head')[0] + 36 + n * 2) * k)).join(' '), up = Math.round(v.getInt16(f.table('hhea')[0] + 4) * k), down = Math.round(v.getInt16(f.table('hhea')[0] + 6) * k)
      const font = subset(f, new Set(gids)), file = add(stream(font, `/Length1 ${font.length} `))
      const desc = add(`<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [${box}] /ItalicAngle 0 /Ascent ${up} /Descent ${down} /CapHeight 733 /StemV 80 /FontFile2 ${file} 0 R >>`)
      const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /DW 1000 /W [${gids.map(g => g + ' [' + num(f.adv(g) * k) + ']').join(' ')}] /CIDToGIDMap /Identity >>`)
      const rows: string[] = []
      for (let n = 0; n < gids.length; n += 100) { const part = gids.slice(n, n + 100); rows.push(part.length + ' beginbfchar\n' + part.map(g => `<${hex4(g)}> <${utf16(used.get(g)!)}>`).join('\n') + '\nendbfchar') }
      const uni = add(stream(enc.encode(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${rows.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`)))
      fonts.push(`/F${i} ${add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`)} 0 R`)
    })
    const kids = this.pages.map(p => { const c = add(stream(enc.encode(p.join('\n')))); return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << ${fonts.join(' ')} >> >> /Contents ${c} 0 R >>`) })
    objs[catalog] = enc.encode(`<< /Type /Catalog /Pages ${tree} 0 R /Lang (zh-CN) /ViewerPreferences << /DisplayDocTitle true >> >>`)
    objs[tree] = enc.encode(`<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`)
    const info = add(`<< /Title <feff${utf16(title)}> >>`), chunks: Uint8Array[] = [new Uint8Array([...enc.encode('%PDF-1.7\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10])], offs: number[] = []
    let size = chunks[0].length
    const push = (b: Uint8Array) => { chunks.push(b); size += b.length }
    for (let i = 1; i < objs.length; i++) { offs[i] = size; push(enc.encode(i + ' 0 obj\n')); push(objs[i]!); push(enc.encode('\nendobj\n')) }
    const xref = size
    push(enc.encode(`xref\n0 ${objs.length}\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`))
    const out = new Uint8Array(size); let p = 0
    for (const c of chunks) { out.set(c, p); p += c.length }
    return out
  }
}
