import { strToU8, zipSync } from 'fflate'
import { entriesOf, orderOf, partName, partText } from './layout.ts'
import { moreOf } from './resume.ts'
import type { Body } from './storage.ts'
const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
type Mark = { size?: number; bold?: boolean; color?: string }
/** 与所选模板同风格：同样的主色、黑体或宋体、标题居左或居中。单栏，方便继续改。 */
export type WordLook = { color: string; serif: boolean; center: boolean; more: boolean }
const para = (inner: string, pr = '') => `<w:p><w:pPr>${pr}</w:pPr>${inner}</w:p>`
/** 把一版简历排成可以继续编辑的 Word 文件。只在本机生成。 */
export function resumeDocx(b: Body, worked = false, look: WordLook = { color: '#2b50f0', serif: false, center: false, more: false }): Uint8Array {
  const c = look.color.slice(1).toUpperCase(), cn = look.serif ? 'SimSun' : 'Microsoft YaHei', en = look.serif ? 'Times New Roman' : cn, mid = look.center ? '<w:jc w:val="center"/>' : ''
  const run = (s: string, o: Mark = {}) => `<w:r><w:rPr><w:rFonts w:ascii="${en}" w:hAnsi="${en}" w:eastAsia="${cn}" w:cs="${en}"/>${o.bold ? '<w:b/>' : ''}<w:color w:val="${o.color ?? '1D2129'}"/><w:sz w:val="${(o.size ?? 10.5) * 2}"/></w:rPr><w:t xml:space="preserve">${x(s)}</w:t></w:r>`, tab = '<w:r><w:tab/></w:r>'
  const line = [b.phone, b.email, b.city].map(s => s.trim()).filter(Boolean).join('   |   '), more = look.more ? moreOf(b.more).map(([k, v]) => k ? k + '：' + v : v).join('   |   ') : ''
  const out = [para(run(b.name.trim() || '姓名', { size: 20, bold: true }), '<w:spacing w:after="40"/>' + mid)]
  if (b.role.trim()) out.push(para(run('求职意向：' + b.role.trim(), { size: 11.5, color: c, bold: true }), '<w:spacing w:after="40"/>' + mid))
  if (line) out.push(para(run(line, { color: '5F6775' }), '<w:spacing w:after="60"/>' + mid))
  if (more) out.push(para(run(more, { color: '5F6775' }), '<w:spacing w:after="60"/>' + mid))
  for (const k of orderOf(worked)) {
    const list = entriesOf(k, partText(b, k))
    if (!list.length) continue
    out.push(para(run(partName(k, worked), { size: 13, bold: true, color: c }), `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="${c}"/></w:pBdr><w:spacing w:before="240" w:after="90"/>`))
    for (const e of list) {
      if (e.title || e.date) out.push(para(run(e.title, { bold: true }) + (e.sub.length ? run('   ' + e.sub.join('   '), { color: '5F6775' }) : '') + (e.date ? tab + run(e.date, { color: '5F6775' }) : ''), '<w:keepNext/><w:tabs><w:tab w:val="right" w:pos="9746"/></w:tabs><w:spacing w:before="90" w:after="30" w:line="320" w:lineRule="auto"/>'))
      for (const l of e.lines) out.push(para(run((l.dot ? '•  ' : '')) + (l.lab ? run(l.lab, { bold: true }) : '') + run(l.t), `<w:spacing w:after="40" w:line="320" w:lineRule="auto"/>${l.dot ? '<w:ind w:left="280" w:hanging="280"/>' : ''}`))
    }
  }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1080" w:bottom="1000" w:left="1080" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(doc),
  })
}
