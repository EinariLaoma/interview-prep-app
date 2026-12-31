import {type Body,emptyBody} from './storage.ts'
import {skillsOf} from '../shared/text.ts'
// 简历只在本机解析，不上传。
export async function extract(file:File){
 if(file.size>10*1024*1024)throw Error('文件超过 10 MB，请分段粘贴文字。')
 if(/\.(txt|md|markdown)$/i.test(file.name))return file.text()
 const bytes=await file.arrayBuffer()
 if(/\.docx$/i.test(file.name)){
  const {unzipSync}=await import('fflate')
  let size=0
  const files=unzipSync(new Uint8Array(bytes),{filter:e=>{
   size+=e.originalSize
   if(size>32*1024*1024)throw Error('文档展开后过大')
   return e.name==='word/document.xml'
  }})
  if(!files['word/document.xml'])throw Error('未找到 DOCX 正文，请改用纯文本。')
  const {default:mammoth}=await import('mammoth/mammoth.browser')
  return (await mammoth.extractRawText({arrayBuffer:bytes})).value
 }
 if(!/\.pdf$/i.test(file.name))throw Error('请选择 PDF、DOCX、Markdown 或纯文本。')
 const [pdf,worker]=await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
 pdf.GlobalWorkerOptions.workerSrc=worker.default
 const task=pdf.getDocument({data:bytes,useWorkerFetch:false,useWasm:false,disableFontFace:true,stopAtErrors:true})
 try{
  const doc=await task.promise
  if(doc.numPages>40)throw Error('页数超过 40 页，请分段粘贴。')
  const pages=[]
  for(let i=1;i<=doc.numPages;i++){
   const page=await doc.getPage(i)
   const content=await page.getTextContent()
   pages.push(content.items.map(v=>'str'in v?v.str+(v.hasEOL?'\n':''):'').join(''))
   page.cleanup()
  }
  return pages.join('\n')
 }catch(e){
  if((e as Error).name==='PasswordException')throw Error('加密 PDF 无法直接读取，请先在设备上解密。')
  throw e
 }finally{await task.destroy()}
}
const headings:Record<string,keyof Body>={姓名:'name',电话:'phone',手机:'phone',邮箱:'email',意向城市:'city',城市:'city',求职意向:'role',目标岗位:'role',毕业院校:'school',公司:'company',教育背景:'education',教育经历:'education',工作经历:'work',实习经历:'work',项目经验:'projects',项目经历:'projects',技能:'skills',专业技能:'skills',证书:'awards',获奖经历:'awards'}
export function parse(text:string){
 const body=emptyBody()
 let key:keyof Body='work'
 for(const line of text.split(/\r?\n/)){
  const s=line.replace(/^#*\s*|\*\*/g,'').trim(),label=s.split(/[:：]/)[0].trim()
  if(Object.hasOwn(headings,label)){
   const field=headings[label]
   body[field]+='\n'+s.slice(label.length).replace(/^\s*[:：]\s*/,'')
   key=['education','work','projects','skills','awards'].includes(field)?field:'work'
  }else if(s)body[key]+='\n'+s
 }
 for(const k of Object.keys(body) as (keyof Body)[])body[k]=body[k].trim()
 body.phone||=text.match(/\b1[3-9]\d{9}\b/)?.[0]||''
 body.email||=text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||''
 body.skills||=skillsOf(text).join('、')
 return body
}
