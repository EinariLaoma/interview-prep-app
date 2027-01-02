import { strToU8, zipSync } from 'fflate'
import type { Body } from './storage.ts'
const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const run = (s: string, o: { size?: number; bold?: boolean; color?: string } = {}) => `<w:r><w:rPr><w:rFonts w:ascii="Microsoft YaHei" w:hAnsi="Microsoft YaHei" w:eastAsia="Microsoft YaHei" w:cs="Microsoft YaHei"/>${o.bold ? '<w:b/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${(o.size ?? 10.5) * 2}"/></w:rPr><w:t xml:space="preserve">${x(s)}</w:t></w:r>`
const para = (inner: string, pr = '') => `<w:p><w:pPr>${pr}</w:pPr>${inner}</w:p>`
const sections: [keyof Body, string][] = [['education', '教育背景'], ['work', '工作与实习经历'], ['projects', '项目经历'], ['skills', '专业技能'], ['awards', '证书与成果']]
/** 把一版简历排成可以继续编辑的 Word 文件。只在本机生成。带日期的行当作经历标题加粗，其余原样排成正文。 */
export function resumeDocx(b: Body): Uint8Array {
  const line = [b.phone, b.email, b.city].filter(s => s.trim()).join('   |   '), out = [para(run(b.name.trim() || '姓名', { size: 20, bold: true }), '<w:spacing w:after="40"/>')]
  if (b.role.trim()) out.push(para(run('求职意向：' + b.role.trim(), { size: 11.5, color: '2B50F0', bold: true }), '<w:spacing w:after="40"/>'))
  if (line) out.push(para(run(line, { color: '465070' }), '<w:spacing w:after="60"/>'))
  for (const [k, name] of sections) {
    const rows = b[k].split('\n').map(s => s.trim()).filter(Boolean)
    if (!rows.length) continue
    out.push(para(run(name, { size: 13, bold: true, color: '1B2A6B' }), '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="3" w:color="2B50F0"/></w:pBdr><w:spacing w:before="220" w:after="90"/>'))
    for (const s of rows) {
      const head = /(?:19|20)\d{2}\s*[年./-]/.test(s) && s.length < 70, t = s.replace(/^[•·●■▪◦\-*]\s*/, ''), dot = t !== s
      out.push(para(run((dot ? '•  ' : '') + t, { bold: head }), `${head ? '<w:keepNext/>' : ''}<w:spacing w:before="${head ? 80 : 0}" w:after="40" w:line="320" w:lineRule="auto"/>${dot ? '<w:ind w:left="280" w:hanging="280"/>' : ''}`))
    }
  }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1080" w:bottom="1000" w:left="1080" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(doc),
  })
}
