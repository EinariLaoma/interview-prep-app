import {type Body,type Person,emptyBody} from './storage.ts'
import {cityNames,skillsOf} from '../shared/text.ts'
// 简历只在本机解析，不上传。
export async function openPdf(data:Uint8Array){
 const [pdf,worker]=await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
 pdf.GlobalWorkerOptions.workerSrc=worker.default
 return pdf.getDocument({data,useWorkerFetch:false,useWasm:false,disableFontFace:true,stopAtErrors:true})
}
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
 const task=await openPdf(new Uint8Array(bytes))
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
const headings:Record<string,keyof Body>={姓名:'name',电话:'phone',手机:'phone',手机号:'phone',联系电话:'phone',邮箱:'email',电子邮箱:'email',意向城市:'city',城市:'city',所在城市:'city',现居:'city',现居地:'city',求职意向:'role',目标岗位:'role',应聘岗位:'role',毕业院校:'school',公司:'company',任职公司:'company',最近任职公司:'company',
 教育背景:'education',教育经历:'education',学历:'education',工作经历:'work',工作经验:'work',实习经历:'work',工作与实习经历:'work',工作或实习经历:'work',工作及实习经历:'work',实习与工作经历:'work',项目经验:'projects',项目经历:'projects',技能:'skills',专业技能:'skills',技能特长:'skills',个人技能:'skills',证书:'awards',证书与成果:'awards',获奖经历:'awards',荣誉证书:'awards',荣誉奖项:'awards',资格证书:'awards',自我评价:'summary',个人优势:'summary',个人总结:'summary',自我介绍:'summary',个人评价:'summary',个人简介:'summary',自我描述:'summary'}
const parts=['education','work','projects','skills','awards','summary']
/** 第一行常常只写名字，没有“姓名”两个字。 */
const nameLike=(s:string)=>/^[\u4e00-\u9fff·]{2,4}$/.test(s)&&!/简历|求职|个人|应聘|信息/.test(s)||/^[A-Z][a-z]+(?: [A-Z][a-z]+){1,2}$/.test(s)
/** “籍贯：江苏；政治面貌：党员”拆成一条条。没写名目的，名目留空。 */
export const moreOf=(s:string)=>s.split(/[\n;；|｜]/).map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^([^：:]{1,8})[：:]\s*(.*)$/);return (m?[m[1].replace(/\s/g,''),m[2]]:['',x]) as [string,string]}).filter(x=>x[1])
const personal='籍\\s*贯|性\\s*别|民\\s*族|年\\s*龄|出生年月日?|出生日期|出生时间|生\\s*日|政治面貌|婚姻状况|婚育状况|婚\\s*否|身\\s*高|体\\s*重|健康状况|户口所在地|户籍所在地|户\\s*籍|户\\s*口|生源地|祖\\s*籍|家庭住址|家庭地址|现住址|通讯地址|联系地址|住\\s*址|微\\s*信号?|QQ号?|身份证号?码?|兴趣爱好'
const inHead='姓\\s*名|联系电话|手机号码?|手\\s*机|电\\s*话|电子邮箱|邮\\s*箱|E-?mail|求职意向|应聘岗位|目标岗位|意向城市|所在城市|现居地|现居|毕业院校|学\\s*历|专\\s*业'
const labelled=new RegExp('(?<![\\u4e00-\\u9fff])('+personal+'|'+inHead+')\\s*[:：]\\s*(.*?)(?=\\s*[|｜;；,，]?\\s*(?:'+personal+'|'+inHead+')\\s*[:：]|$)','gi')
const isPersonal=new RegExp('^(?:'+personal+')$')
/** 没写名目、但一看就是个人信息的：男、28 岁、汉族、中共党员、未婚、1998.05 出生。 */
const bare:[string,RegExp][]=[['性别',/^[男女]$/],['年龄',/^\d{2}\s*岁$/],['民族',/^[\u4e00-\u9fff]{1,4}族$/],['政治面貌',/^(?:中共(?:预备)?党员|预备党员|党员|共青团员|团员|群众)$/],['婚姻状况',/^(?:未婚|已婚|离异)(?:未育|已育)?$/],['出生年月',/^(?:19|20)\d{2}[年./-]\s*\d{1,2}\s*月?\s*(?:出生|生)$/]]
export function parse(text:string){
 const body=emptyBody()
 let key:keyof Body='work',inside=false,seen=false
 for(const line of text.split(/\r?\n/)){
  const s=line.replace(/^#*\s*|\*\*/g,'').trim(),label=s.split(/[:：]/)[0].trim()
  if(!s)continue
  const top=!seen;seen=true
  // 籍贯、性别这类单独收进“其他个人信息”，不混进经历；一行写了好几项的先拆开
  const pairs=[...s.matchAll(labelled)],own=pairs.filter(m=>isPersonal.test(m[1]))
  if(!inside&&pairs.length>1||own.length&&!(inside&&key!=='work'&&key!=='education'&&pairs.length<2)){
   for(const m of pairs){
    const k=m[1].replace(/\s/g,''),v=m[2].replace(/[\s|｜;；,，]+$/,'').trim();if(!v)continue
    const f=headings[k]??(/^e-?mail$/i.test(k)?'email':/^手机/.test(k)?'phone':undefined)
    if(isPersonal.test(m[1]))body.more+='\n'+k+'：'+v
    else if(f&&!parts.includes(f))body[f]||=v
    else body.education+='\n'+k+'：'+v
   }
   const rest=s.replace(labelled,'').replace(/[\s|｜;；,，]+/g,' ').trim()
   if(rest)body[key]+='\n'+rest
   continue
  }
  if(!inside){
   const bits=s.split(/\s*[|｜/,，]\s*|\s{2,}|\s+(?=[男女]\b)/).filter(Boolean),hit=bits.map(x=>bare.find(r=>r[1].test(x)))
   if(hit.some(Boolean)){
    const rest=bits.filter((x,i)=>{if(hit[i]){body.more+='\n'+hit[i]![0]+'：'+x.replace(/\s*(?:出生|生)$/,'');return false}return true}).filter(x=>!/@|1[3-9]\d[- ]?\d{4}[- ]?\d{4}/.test(x))
    for(const x of rest)if(isCity(x))body.city||=x.replace(/市$/,'');else if(!body.name&&nameLike(x))body.name=x;else body[key]+='\n'+x
    continue
   }
  }
  if(Object.hasOwn(headings,label)){
   const field=headings[label],rest=s.slice(label.length).replace(/^\s*[:：]\s*/,'')
   if(parts.includes(field)){key=field;inside=true;if(rest)body[key]+='\n'+rest}
   // 正文里的“公司：某某”既填进单独的一栏，也留在原处，不然经历就看不出是哪家的
   else{if(rest&&!body[field])body[field]=rest;if(inside)body[key]+='\n'+s}
  }else if(top&&nameLike(s))body.name=s
  else if(!inside&&/[|｜]/.test(s)&&/@|1[3-9]\d{9}/.test(s)||!inside&&isCity(s)){
   // 开头那行联系方式：认出城市，电话邮箱下面统一找，其余丢回正文
   for(const x of s.split(/[|｜]/).map(x=>x.trim()).filter(Boolean))if(isCity(x))body.city||=x.replace(/市$/,'');else if(!/@|1[3-9]\d[- ]?\d{4}[- ]?\d{4}/.test(x))body[key]+='\n'+x
  }else body[key]+='\n'+s
 }
 for(const k of Object.keys(body) as (keyof Body)[])body[k]=body[k].trim()
 body.more=[...new Set(body.more.split('\n'))].join('\n')
 body.phone||=text.match(/\b1[3-9]\d{9}\b/)?.[0]||''
 body.email||=text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||''
 body.skills||=skillsOf(text).join('、')
 return body
}
const isCity=(s:string)=>cityNames.includes(s.replace(/市$/,''))
export const resumeText = (p: Person) => {
  const v = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body
  return v ? [v.role, v.education, v.work, v.projects, v.skills, v.awards, v.summary].join('\n') : ''
}
/** 给 AI 看的简历：姓名、电话、邮箱、城市、籍贯这些单独的栏位根本不放进来；正文里的由 privacy.ts 换掉。分段带标题，既方便模型理解，也让隐私识别知道哪一段是学校、哪一段是公司。 */
export const resumeForAi = (p: Person) => {
  const v = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body
  const years = p.preferences.years
  return v ? ([['工作年限', years < 0 ? '' : years ? years + ' 年' : '应届或不到 1 年'], ['求职意向', v.role], ['教育背景', v.education], ['工作经历', v.work], ['项目经历', v.projects], ['专业技能', v.skills], ['证书与成果', v.awards], ['自我评价', v.summary]] as const).filter(x => x[1].trim()).map(([k, s]) => '【' + k + '】\n' + s.trim()).join('\n') : ''
}
