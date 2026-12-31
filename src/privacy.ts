import type {Body,Policy} from './storage.ts'
const escape=(s:string)=>s.replace(/[-/\\^$*+?.()|[\]{}]/g,'\\$&')
const auto:[string,RegExp][]=[
 ['证件',/(?<!\d)\d{17}[\dXx](?!\d)/g],
 ['主页',/(?:https?:\/\/|www\.|github\.com\/)[^\s，。；、]+/gi],
 ['邮箱',/[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}/g],
 ['电话',/(?<!\d)(?:\+?86[- ]?)?1[3-9](?:[- ]?\d){9}(?!\d)|0\d{2,3}[- ]?\d{7,8}(?:-\d+)?/g],
 ['微信',/(?:微信号?|wx|wechat)\s*[:：]?\s*[\w-]{5,}/gi],
 ['地址',/(?:住址|家庭地址|现居地址|联系地址|地址)\s*[:：]?\s*[^\n，；。]+|[\u4e00-\u9fff]{2,8}(?:市|区|县)[^\n，；。]{2,40}?(?:路|街|巷)[^\n，；。]{1,30}(?:号|室|栋)/g]
]
export function sanitize(input:string,policy:Policy,bodies:Body[]=[]){
 if(/(?:sk-|tvly-|AIza)[\w-]{10,}/.test(input))throw Error('检测到疑似凭据，请先删除')
 const terms=policy.terms.slice()
 for(const b of bodies)for(const [kind,field] of [['姓名','name'],['院校','school'],['公司','company'],['电话','phone'],['邮箱','email']] as const)if(b[field])terms.push({kind,real:b[field],alias:''})
 // 经历正文里出现的学校和公司也要隐去，不能只认单独填写的栏位。
 for(const b of bodies){
  const text=[b.education,b.work,b.projects,b.awards,b.skills].join('\n')
  for(const [kind,re] of [['院校',/[\u4e00-\u9fff]{2,14}?(?:大学|学院|职业技术学校)/g],['公司',/[\u4e00-\u9fff（）()]{2,24}?(?:股份有限公司|有限责任公司|有限公司|集团公司|集团|研究院|研究所)/g]] as const)
   for(const m of text.matchAll(re)){
    const real=m[0].replace(/^(?:毕业于|就读于|就职于|任职于|曾在|现在|目前在|在|于)/,'')
    if(real.length>2&&!terms.some(t=>t.real===real))terms.push({kind,real,alias:''})
   }
 }
 const spans:{at:number;real:string;kind:string;alias:string}[]=[]
 for(const term of terms)if(term.real.trim())for(const m of input.matchAll(new RegExp(escape(term.real),'gi')))spans.push({...term,at:m.index!,real:m[0]})
 for(const [kind,re] of auto)for(const m of input.matchAll(re))spans.push({at:m.index!,kind,real:m[0],alias:''})
 spans.sort((a,b)=>a.at-b.at||b.real.length-a.real.length)
 const used=new Map<string,string>(),aliases=new Map<string,string>()
 let end=0,text='',count=0
 const parts:{content:string;hit:boolean}[]=[]
 for(const s of spans){
  if(s.at<end)continue
  let v=used.get(s.real)
  if(v===undefined){
   const n=used.size+1
   const label=s.kind==='地址'?'位置':s.kind
   v=policy.mode==='remove'?'':policy.mode==='placeholder'?'['+label+n+'已隐藏]':s.alias||({姓名:'林知行',公司:'星辰示例科技',院校:'华东某理工高校'} as Record<string,string>)[s.kind]||'〈虚构'+label+n+'〉'
   if(policy.mode==='alias'){
    if(!v.trim()||terms.some(t=>t.real&&v!.includes(t.real)))throw Error('替身与敏感词冲突，请修改词库')
    while(input.includes(v)||aliases.has(v))v+='·'+n
    aliases.set(v,s.real)
   }
   used.set(s.real,v)
  }
  const prefix=input.slice(end,s.at)
  text+=prefix+v;parts.push({content:prefix,hit:false},{content:v,hit:true})
  end=s.at+s.real.length;count++
 }
 text+=input.slice(end);parts.push({content:input.slice(end),hit:false})
 if(terms.some(t=>t.real&&text.toLowerCase().includes(t.real.toLowerCase()))||auto.some(([,re])=>new RegExp(re.source,'i').test(text)))throw Error('仍有疑似隐私残留，请修改词库或原文')
 return {text,count,parts,restore:(s:string)=>aliases.size?s.replace(new RegExp([...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|'),'g'),m=>aliases.get(m)!):s}
}
