import type { Body, Policy } from './storage.ts'
import companies from '../data/companies.json' with { type: 'json' }
import employers from '../data/employers.json' with { type: 'json' }
import { moreOf } from './resume.ts'

/**
 * 发给 AI 之前的隐私处理。
 * 规则：程序只负责找出疑似个人信息，绝不自己编替代内容。每一处都要由使用者决定——
 * 换成自己填的词、写成 XXX、删掉，或确认它不是隐私。只要还有一处没决定，就拿不到可以发送的文本。
 */
export type Choice = Policy['terms'][number]
/** job 是岗位信息（公开内容），mine 是简历、回答这些个人内容。只在 mine 里找，但替换对全文生效。 */
export type Input = { job: string; mine: string }
/** strict：姓名、联系方式、籍贯和证件这类，不允许选“保留原样”。loose：性别、年龄等属性，替代内容可以重复，也不参与还原。 */
export type Item = { real: string; kind: string; strict: boolean; loose: boolean; count: number; choice?: Choice; problem: string }
export type Part = { text: string; state: 'plain' | 'todo' | 'done' | 'keep'; real?: string }
export type Review = { items: Item[]; left: number; parts: Part[]; text: string | null; hidden: number; aliases: string[]; restore: (s: string) => string; altered: (raw: string) => string[] }

const STRICT = ['证件号', '电话', '邮箱', '微信', 'QQ', '主页', '地址', '编号']
const LOOSE = ['性别', '年龄', '出生年月', '民族', '政治面貌', '婚育', '籍贯']
export const isStrict = (kind: string) => STRICT.includes(kind)
/** 写成 XXX 时保留一点类别，AI 才看得懂是学校还是公司。带类别的能换回真名；光是 XXX 的换不回来，留给本人补。 */
const maskOf = (kind: string, real: string) => kind === '公司' ? 'XXX公司' : kind !== '院校' ? 'XXX' : /中学|高中/.test(real) ? 'XXX中学' : /学院|技校|技师|专科/.test(real) && !/大学/.test(real) ? 'XXX学院' : 'XXX大学'
const SECRET = /(?:sk-|tvly-|AIza)[\w-]{10,}/
const esc = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
const CN = '\u4e00-\u9fff'

const surnames = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付傅方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩明佘池查麻苑迟邝'
const double = '欧阳|上官|司马|诸葛|夏侯|东方|皇甫|尉迟|公孙|慕容|令狐|司徒|端木|长孙|南宫'
const person = `(?:(?:${double})[${CN}]{1,2}|[${surnames}][${CN}]{1,2})`
/** 开头像姓、其实是常见词或地名的，不当作姓名。 */
const notName = /^(?:高级|高效|高中|高等|高职|高压|高温|金工|金属|金融|金相|方向|方案|方法|方式|成型|成绩|成果|成都|成本|安全|安徽|安装|安排|安庆|安阳|任职|任务|任教|项目|计算|计划|管理|管培|常州|常用|常熟|江苏|江西|江门|江阴|马鞍|石家|石油|温州|温度|沈阳|徐州|宁波|宁夏|宁德|武汉|黄山|黄石|金华|连云|连续|包头|包装|施工|程序|程控|华东|华南|华北|华中|华为|时间|车间|车辆|单位|单片|单体|万科|万达|万元|全国|全部|全程|全职|全日|全自|解决|解析|应用|应届|应聘|严格|盛虹|明确|明阳|和|段落|关于|关键|关注|路线|文员|文档|文化|文学|文字|史|易|向|查|古|边|师范|时|商务|商业|农|米|司机|桂林|柳州|兰州|蓝图|蓝牙|白班|牛津|龙岩|康复|尚未|曲线|游戏|简历|简介|简单|纪律|纪要|章节|党员|席|冷却|冷压|冷轧|荣誉|荣获|景观|游|阳极|阳光|左右|毕业|毕设|季度|季军|房产|符合|贺|苏州|郑州|杭州|广|莫|顾客|顾问|雷达|汤|陶瓷|毛利|钱|齐|焦|谷歌|尤其|欧盟|麦|费用|卫生|池州|周期|周报|周末|林业|马达|田|白|黄|余|夏令|温控|丁)/
const ending = /(?:工程|工艺|技术|设备|生产|质量|项目|大学|学院|专业|本科|硕士|博士|班|部|课|组|系|厂|市|省|县|区|员|师|长|岗|类|性|化|费|率|量|表|图)$/
const isName = (s: string) => { const t = s.replace(/\s/g, ''); return new RegExp('^' + person + '$').test(t) && !notName.test(t) && !(t.length === 3 && ending.test(t)) }

const famous = [...new Set([...companies.flatMap(c => [c.name, ...c.alias]), ...employers])].filter(s => s.length > 1 && !/^(?:国投|理想|通威)$/.test(s)).sort((a, b) => b.length - a.length)
const famousRe = new RegExp(famous.map(s => /^[\x20-\x7e]+$/.test(s) ? `(?<![A-Za-z])${esc(s)}(?![A-Za-z])` : esc(s)).join('|'), 'g')
const schoolShort = `(?:清华|北大|复旦|浙大|南大|武大|华科|西交|上交|哈工大|哈工程|北航|北理工?|南航|南理工?|西工大|合工大|华工|华理|中科大|国科大|同济|东南大学|中南大学|厦大|山大|川大|重大机械|电子科大|西电|北邮|南邮|(?![助管处整物代料办经原修护]理工|[${CN}][助管处整物代料办经原修护]理工)[${CN}]{1,2}(?:工大|理工|科大|师大|交大|财大|农大|医大|林大|矿大|海大|工程大))`
const nations = '汉|回|满|蒙古|藏|维吾尔|壮|苗|彝|土家|布依|侗|瑶|白|朝鲜|哈尼|黎|傣|哈萨克|傈僳|仡佬|拉祜|东乡|佤|水|纳西|羌|土|仫佬|锡伯|柯尔克孜|达斡尔|景颇|毛南|撒拉|布朗|塔吉克|阿昌|普米|鄂温克|怒|京|基诺|德昂|保安|裕固|塔塔尔|畲|高山'
const politics = '中共预备党员|中共党员|预备党员|共产党员|共青团员|中共|党员|团员|民主党派|无党派人士'
const provinces = '北京|天津|上海|重庆|河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|台湾|内蒙古|广西|西藏|宁夏|新疆|香港|澳门'
const sep = '(?=$|[\\s|｜/·,，;；、。])'
const head = '(?<=^|[\\s|｜/·,，;；、。:：])'

/** 取正则里第一个分组作为真实内容；没有分组就取整段。 */
const rules: [string, RegExp][] = [
  ['证件号', /(?<!\d)\d{17}[\dXx](?!\d)/g],
  ['证件号', /(?:护照号?|身份证号?码?|通行证号?)\s*[:：]?\s*([A-Za-z]{0,2}\d{6,17}[\dXx]?)/g],
  ['邮箱', /[\w.%+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/g],
  ['主页', /(?:https?:\/\/|www\.)[^\s，。；、|｜]+|(?<![\w@.])[\w-]+(?:\.[\w-]+)*\.(?:com|cn|net|io|me|org|top|xyz|site|dev)(?:\/[^\s，。；、|｜]*)?(?![\w.])/gi],
  ['电话', /(?<!\d)(?:\+?86[- ]?)?1[3-9](?:[- ]?\d){9}(?!\d)|(?<!\d)0\d{2,3}[- ]?\d{7,8}(?:-\d+)?(?!\d)|\+\d{1,3}[- ]?\d[\d -]{6,13}\d/g],
  ['微信', /(?:微信号?|wechat|weixin|vx|wx)\s*(?:id|号)?\s*[:：]\s*([A-Za-z\d][\w-]{4,})/gi],
  ['微信', /(?:微信号?|wechat|weixin|vx|wx)\s*(?=[\w-]*[\d_])([A-Za-z\d][\w-]{4,})|(?<![A-Za-z\d])(wxid_\w+)/gi],
  ['QQ', /(?:QQ|扣扣|企鹅)\s*(?:号码?)?\s*[:：]?\s*(\d{5,12})/gi],
  ['编号', /(?:学号|工号|准考证号?|考生号|证书(?:编号|号码?)|证号|编号|专利号|软著登记号|员工编号)\s*(?:为|是)?\s*[:：]?\s*([A-Za-z]{0,4}[\d][\w.-]{3,})/g],
  ['数字串', /(?<![A-Za-z\d.])[A-Z]{0,3}\d{8,}(?![\d.])/g],
  ['地址', /\bAddress\s*[:：]\s*([^\n|｜;；]{4,80})/gi],
  ['地址', /(?:家庭住址|现住址|住\s*址|现住|现居住地|居住地|通讯地址|联系地址|家庭地址|现居地址|地\s*址)\s*[:：]?\s*([^\n，；。|｜]{2,60})/g],
  ['地址', new RegExp(`(?:现居住?于?|居住于|家住|常住)\\s*[:：]?\\s*([${CN}]{2,12}?)${sep}`, 'gm')],
  ['地址', new RegExp(`[${CN}]{2,8}(?:市|区|县)[^\\n，；。|｜]{1,30}?(?:路|街|巷|道|镇|村)[^\\n，；。|｜]{1,20}?(?:号|室|栋|幢|组)(?:[\\d${CN}]{0,8}(?:室|单元|楼|栋))?|[${CN}]{2,12}(?:小区|花园|公寓|家园|新村|苑)\\s*\\d+\\s*(?:号楼|栋|幢|单元|室|号)[\\d${CN}-]{0,10}`, 'g')],
  ['籍贯', new RegExp(`(?:籍\\s*贯|户籍所在地|户籍|户口所在地|户口|生源地|出生地|祖\\s*籍)\\s*[:：]?\\s*([${CN}]{2,14}(?:[-—·/][${CN}]{2,8})?)`, 'g')],
  ['籍贯', new RegExp(`(?:来自|老家在?|家在|出生于|生于)\\s*[:：]?\\s*((?:${provinces})[${CN}]{0,8}?)(?=$|[\\s|｜，,。；;、的])`, 'gm')],
  ['性别', /性\s*别\s*[:：]?\s*([男女])/g],
  ['性别', new RegExp(`${head}([男女])(?:性|生)?${sep}`, 'gm')],
  ['性别', /(?:Gender|Sex)\s*[:：]?\s*(Male|Female)/gi],
  ['年龄', /(?<!\d)([1-6]\d)\s*(?:周岁|岁)/g],
  ['年龄', /年\s*龄\s*[:：]?\s*(\d{2})/g],
  ['出生年月', /(?:出生年月日?|出生日期|出生时间|出生于|生日|生于|出生|DOB|Date of Birth)\s*[:：]?\s*((?:19|20)?\d{2}\s*[年./-]\s*\d{1,2}(?:\s*月)?(?:\s*[./-]?\s*\d{1,2}\s*日?)?)/gi],
  ['出生年月', /((?:19|20)\d{2}\s*年(?:\s*\d{1,2}\s*月)?(?:\s*\d{1,2}\s*日)?)\s*(?:出生|生(?![产命活物成涯态源]))/g],
  ['出生年月', /(?<!\d)([6-9]\d|0\d)后(?![\u4e00-\u9fff])/g],
  ['民族', new RegExp(`(?:民\\s*族\\s*[:：]?\\s*)((?:${nations})族?)${sep}|((?:${nations})族)(?![${CN}]*(?:馆|自治|文化))`, 'gm')],
  ['政治面貌', new RegExp(politics, 'g')],
  ['政治面貌', new RegExp(`(?:政治面貌\\s*[:：]?\\s*|${head})(群众)${sep}`, 'gm')],
  ['婚育', /未婚未育|已婚已育|已婚未育|未婚|已婚|离异/g],
  ['院校', new RegExp(`[${CN}]{2,14}?(?:大学|学院|职业技术学校|技工学校|技师学院|专科学校|中学|高中|高级中学)(?:[（(][${CN}]{2,6}[）)])?`, 'g')],
  ['院校', new RegExp(`(?<![${CN}])${schoolShort}(?![${CN}]*(?:标准|平板))`, 'g')],
  ['院校', /(?:[A-Z][\w&.'-]*,?[ \t]){0,5}(?:University|College|Institute|Polytechnic)(?:[ \t]+of(?:[ \t]+(?:and|[A-Z][\w&-]*)){1,5})?/g],
  ['公司', new RegExp(`[${CN}A-Za-z（）()]{2,26}?(?:股份有限公司|有限责任公司|有限公司|集团公司|分公司|集团|研究院|研究所|事务所|工作室|设计院)`, 'g')],
  ['公司', /(?:[A-Z][\w&.'-]*,?[ \t]){1,5}(?:Co\.?,?[ \t]*(?:Ltd\.?|Limited)|Ltd\.?|Inc\.?|Corp(?:oration)?\.?|LLC|GmbH|Group|Limited)(?![a-z])/g],
  ['公司', new RegExp(`[${CN}A-Za-z]{2,16}?(?:五金|电子|电器|机械|塑胶|塑料|食品|服装|制衣|家具|化工|模具|印刷|纺织|玩具|加工|制造|汽配|配件|铸造|轴承|制药|电池|钢铁|水泥)厂`, 'g')],
  ['公司', famousRe],
  ['项目代号', /(?:project|项目)\s*["“]([^"”\n]{2,20})["”]/gi],
  ['项目代号', /(?:项目代号|代号|Project)\s*[:：]?\s*([A-Z][\w-]{1,20})/g],
  ['项目代号', new RegExp(`[“"「『]([^”"」』\\n，。；]{2,16}?(?:项目|计划|工程|平台|系统|专项))[”"」』]`, 'g')],
  ['项目代号', new RegExp(`[“"「『]([^”"」』\\n，。；]{2,16})[”"」』](?=\\s*(?:项目|计划|工程|平台|系统|专项|产品|课题))`, 'g')],
]
const lead = /^(?:毕业于|就读于|就职于|任职于|供职于|入职|加入|曾在|现在|目前在|以及|参与|负责|我在|我是|来自|在|于|与|和|到|从|是|为)+/
const title = `(?:父亲|母亲|配偶|妻子|丈夫|leader|Leader|mentor|Mentor|姓名|导师|指导老师|指导教师|主管|直属上级|上级|领导|组长|班长|联系人|紧急联系人|证明人|推荐人|师傅|带教|负责人|同事|HR)`
const called = `(?:教授|副教授|讲师|老师|博士|经理|总监|主任|院士|工程师|师傅|总经理)`
const duty = /工程师|实习|经理|助理|专员|主管|总监|技术员|操作|文员|研究员|学徒|顾问|代表|主任|组长|班长|店员|讲师|教师|干事|部长|会长|主席|委员|队长|岗|生$|员$|师$|部$|课$|组$|中心$|车间$|工段$|负责|参与|[。，；：:]/
const study = /专业|本科|专科|大专|硕士|博士|学士|研究生|GPA|绩点|排名|学位|课程|工程|科学|技术|材料|机械|自动化|管理|经济|会计|金融|数学|物理|化学|设计|英语|法学|[。，；：:]/
const date = '(?:19|20)\\d{2}\\s*(?:[年./-]\\s*\\d{1,2}(?:\\s*月)?(?:\\s*[./-]?\\s*\\d{1,2}\\s*日)?|年)?'
const range = new RegExp(`${date}\\s*[-–—~～至到\\s]*[-–—~～至到][-–—~～至到\\s]*(?:${date}|今|现在|now|present)`, 'i')

/** 全角字母数字换成半角，长度不变，避免用全角绕过识别。 */
const half = (s: string) => s.replace(/[０-９Ａ-Ｚａ-ｚ＠．＿]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))

/** 两个字的企业简称容易撞上普通词（“完成方案”里的“成方”），借系统分词确认它是独立的词。 */
const words = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null
export const split = (s: string) => words ? [...words.segment(s)].map(x => x.segment) : [...s]
function standsAlone(text: string, at: number, size: number) {
  const from = Math.max(0, at - 12), near = text.slice(from, at + size + 12), cuts = new Set<number>([0])
  let n = 0
  for (const w of split(near)) cuts.add(n += w.length)
  return cuts.has(at - from) && cuts.has(at - from + size)
}
type Found = { at: number; real: string; kind: string }
function detect(text: string, bodies: Body[], job: string): Found[] {
  const out: Found[] = []
  const add = (at: number, real: string, kind: string) => { const s = real.trim(); if (s) out.push({ at: at + real.indexOf(s), real: s, kind }) }
  // 简历里单独填写的栏位，以及姓名去掉姓之后的叫法
  for (const b of bodies) for (const [kind, v] of [['姓名', b.name], ['院校', b.school], ['公司', b.company], ['电话', b.phone], ['邮箱', b.email]] as const) for (const s of v.split(/[\n、，,;；|｜]/).map(x => x.trim()).filter(x => x.length > 1)) {
    for (const m of text.matchAll(new RegExp(esc(s), 'gi'))) add(m.index, m[0], kind)
  }
  // “其他个人信息”那一栏里写的，每一条都算。只认“名目：内容”的写法，免得一个“男”字到处命中
  for (const b of bodies) for (const [k, v] of moreOf(b.more)) if (k) for (const m of text.matchAll(new RegExp(esc(k) + '\\s*[:：]\\s*(' + esc(half(v)) + ')', 'g'))) add(m.index + m[0].length - m[1].length, m[1], LOOSE.includes(k) ? k : /户|祖籍|生源/.test(k) ? '籍贯' : /生日|出生/.test(k) ? '出生年月' : '个人信息')
  const own = bodies.map(b => [b.education, b.work, b.projects, b.awards, b.skills, b.company].join('\n')).join('\n')
  for (const [kind, re] of rules) for (const m of text.matchAll(re)) {
    let real = m.slice(1).find(x => x != null) ?? m[0], at = m.index + m[0].lastIndexOf(real)
    if (kind === '院校' || kind === '公司') {
      // 前面粘着的动词、介词不算名称的一部分：“方案获得某某集团”“就读于某某大学”
      const cut = (real.match(/^.*(?:获得|参与|负责|属于|隶属|毕业|就读|就职|任职|入职|加入|[在于的了被由])/)?.[0].length ?? 0) || (real.match(lead)?.[0].length ?? 0)
      if (cut && real.length - cut < 2) continue
      if (cut) { real = real.slice(cut); at += cut }
      // 回答里提到要应聘的企业不算隐私；但自己简历里也有这家，就仍然要处理
      if (kind === '公司' && job.includes(real) && !own.includes(real)) continue
      if (/^(?:大学|学院|中学|高中|集团|研究院|研究所|分公司|本公司|该公司|我公司|有限公司)$/.test(real) || /^(?:所在|学校|某|各|多所|全国|重点|普通|本科)/.test(real) && real.length < 6) continue
    }
    if (kind === '地址') { const cut = real.match(/^(?:现居住?于?|居住于|家住|常住)/)?.[0].length ?? 0; real = real.slice(cut); at += cut }
    if (re === famousRe && /^\s*(?:S7|PLC|伺服|变频|机器人|触摸屏|驱动器|传感器)/.test(text.slice(at + real.length))) continue
    if (re === famousRe && real.length === 2 && !standsAlone(text, at, 2)) continue
    add(at, real, kind)
  }
  for (const m of text.matchAll(new RegExp(`(${title}|经理)\\s*(?:为|是|[:：])?\\s*(${person})(?=([${CN}]?))`, 'g'))) {
    // 后面还连着别的字时（“主管张伟带我”），第三个字若是常见动词就只取前两个
    let name = m[2]
    if (m[3] && name.length === 3 && (name[2] + m[3] === '一起' || /[带指负直和与的说让给批配协对在是为教去来做]$/.test(name))) name = name.slice(0, 2)
    if (notName.test(name) || m[3] && (name.length < 3 && !/[带指负直和与的说让给批配协对在是为教去来做一]/.test(m[2].slice(2) || m[3]) || ending.test(name))) continue
    add(m.index + m[0].lastIndexOf(m[2]), name, '姓名')
  }
  for (const m of text.matchAll(new RegExp(`(?:姓\\s*名|Name)\\s*[:：]\\s*([^\\n|｜,，;；\\s]{2,24}(?: [^\\n|｜,，;；\\s]{1,16}){0,2})`, 'gi'))) add(m.index + m[0].lastIndexOf(m[1]), m[1], '姓名')
  for (const m of text.matchAll(new RegExp(`(?:(?<![${CN}])|(?<=导师|主管|老师|领导|跟随|师从|师傅|在|由|向|和|与))((?:${double})|[${surnames}])[${CN}]{0,2}?${called}`, 'g'))) if (!notName.test(m[0]) && !/^(?:高级?|项目?|安全|全|时|商务|师)/.test(m[0])) add(m.index, m[0], '姓名')
  // “刘工”“陈总”这类称呼，以及职务后面的英文名
  for (const m of text.matchAll(new RegExp(`(?:(?<![${CN}])|(?<=[随从由向和与给对长理任管]))((?:${double})|[${surnames}])(?:工(?![程艺业作具序人时位装段厂件会资龄种况])|总(?![体结成共量数装计经线是分部额监])|厂长|部长|科长|课长|主管|姐|哥)`, 'g'))) if (!/^[施金高于向和全时经]/.test(m[0])) add(m.index, m[0], '姓名')
  for (const m of text.matchAll(new RegExp(`(?:(?<![${CN}])|(?<=[是跟随和与向由]))[老小][${surnames}](?=$|[\\s，,。；;、）)带教指说])`, 'gm'))) add(m.index, m[0], '姓名')
  for (const m of text.matchAll(/\b(?:Mr|Ms|Mrs|Dr|Prof)\.?[ \t]+[A-Z][a-z]+(?:[ \t][A-Z][a-z]+)?/g)) add(m.index, m[0], '姓名')
  for (const m of text.matchAll(new RegExp(`(?:${title}|总监|经理|主任|工程师)\\s*(?:[:：]\\s*)?([A-Z][a-z]+[ \\t][A-Z][a-z]+)(?![a-z])`, 'g'))) add(m.index + m[0].lastIndexOf(m[1]), m[1], '姓名')
  // 逐行看：没写“姓名：”的名字，以及日期旁边没写全称的公司、学校
  let at = 0, seen = 0, zone = ''
  for (const line of text.split('\n')) {
    const s = line.trim(), tokens = [...line.matchAll(/[^\s|｜\t,，;；·]+/g)]
    if (/^【/.test(s) || /^[\W_]*(?:教育|工作|实习|项目|校园|专业技能|证书|获奖)[\u4e00-\u9fff]{0,4}[\W_]*$/.test(s) && /教育|经历|经验|背景|技能|证书|获奖/.test(s)) { if (/^【/.test(s)) seen = 0; zone = s }
    else if (s) {
      const personal = /(?:^|[\s|｜,，/·])[男女](?:$|[\s|｜,，/·])|籍贯|民族|政治面貌|党员|团员|群众|未婚|已婚|\d\s*岁|求职意向|应届/.test(line), ranged = range.test(line), first = tokens[0]
      if (first) {
        const spaced = s.match(/^[\u4e00-\u9fff][ \u3000]+[\u4e00-\u9fff](?:[ \u3000]+[\u4e00-\u9fff])?(?=\s|[|｜,，]|$)/)
        if (spaced && seen < 3 && isName(spaced[0])) add(at + line.indexOf(s), spaced[0], '姓名')
        else if (isName(first[0]) && (tokens.length === 1 || personal || seen < 3)) add(at + first.index!, first[0], '姓名')
        else if (seen < 3 && /^[A-Z][a-z]+(?:[ \t][A-Z][a-z]+){1,2}$/.test(s) && !/Experience|Education|Skills?|Projects?|Summary|Engineer|Resume|Manager|Work|Profile/.test(s)) add(at + line.indexOf(s), s, '姓名')
      }
      if (personal && !/[-–—~～至]/.test(line.replace(/^\s*-/, ''))) for (const m of line.matchAll(/(?<!\d)((?:19|20)\d{2}\s*[年./]\s*\d{1,2}(?:\s*月)?(?:\s*[./]?\s*\d{1,2}\s*日?)?)(?!\d)/g)) add(at + m.index, m[1], '出生年月')
      else if (seen < 5 && /^(?:19|20)\d{2}\s*[年./-]\s*\d{1,2}(?:\s*月)?(?:\s*[./-]?\s*\d{1,2}\s*日?)?$/.test(s) && !/至今/.test(line)) add(at + line.indexOf(s), s, '出生年月')
      if (ranged && !personal && !/项目|技能|证书/.test(zone)) for (const t of line.replace(new RegExp(date, 'g'), x => ' '.repeat(x.length)).matchAll(/[^\s|｜\t,，;；·]+/g)) {
        const school = /教育/.test(zone), skip = t[0].match(/^(?:[-–—~～至今到]|在)+/)?.[0].length ?? 0, w = t[0].slice(skip).replace(/(?:做|从事|担任|任职|任)[\u4e00-\u9fff]*$/, ''), from = at + t.index + skip
        if (w.length < 2 || w.length > 20 || !/[\u4e00-\u9fffA-Za-z]{2}/.test(w) || /^(?:现在|now|present)$/i.test(w) || /^[（(]/.test(w) || duty.test(w) || (school || !zone) && study.test(w) || /项目|课题|比赛|大赛|奖|证书|志愿|社团|学生会/.test(w)) continue
        // 这一行已经认出了公司或学校，就不再猜
        if (out.some(f => ['院校', '公司'].includes(f.kind) && f.at >= at && f.at < at + line.length && !(f.at >= from && f.at + f.real.length <= from + w.length))) break
        add(from, w, school ? '院校' : '公司')
        break
      }
      seen++
    }
    at += line.length + 1
  }
  // 认出全名后，正文里只写名不写姓的地方也算
  for (const name of new Set(out.filter(f => f.kind === '姓名' && /^[\u4e00-\u9fff]{3}$/.test(f.real) && !/教授|老师|博士|经理|总监|主任|院士|师傅/.test(f.real)).map(f => f.real))) for (const m of text.matchAll(new RegExp(esc(name.slice(1)), 'g'))) add(m.index, m[0], '姓名')
  return out
}
const clash = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase())
export function review(input: Input, policy: Policy, bodies: Body[] = []): Review {
  const job = half(input.job), mine = half(input.mine).replace(/\r/g, ''), all = job + mine, shift = job.length
  if (SECRET.test(all)) throw Error('内容里有疑似密钥，请先删掉')
  // 岗位描述里偶尔带招聘方的联系方式，与求职者无关，直接删掉
  const publicDrops: Found[] = []
  for (const [kind, re] of rules) if (['证件号', '邮箱', '电话', '微信', 'QQ'].includes(kind)) for (const m of job.matchAll(re)) publicDrops.push({ at: m.index, real: m[0], kind })
  const found = detect(mine, bodies, job).map(f => ({ ...f, at: f.at + shift }))
  const kinds = new Map<string, string>(), choice = new Map(policy.terms.filter(t => t.real.trim()).map(t => [half(t.real.trim()), t]))
  for (const f of found) if (!kinds.has(f.real) || isStrict(f.kind)) kinds.set(f.real, f.kind)
  for (const [real, t] of choice) if (!kinds.has(real)) kinds.set(real, t.kind || '自己加的')
  // 同一个词在全文任何位置都按同一决定处理；一个字的（如性别）只处理识别到的那一处
  const spans = [...found]
  for (const [real, kind] of kinds) if (real.length > 1) for (const m of all.matchAll(new RegExp(/^[\x20-\x7e]+$/.test(real) ? `(?<![A-Za-z\\d])${esc(real)}(?![A-Za-z\\d])` : esc(real), 'gi'))) spans.push({ at: m.index, real, kind })
  const own = new Set(publicDrops)
  const queue = [...spans, ...publicDrops].sort((a, b) => a.at - b.at || b.real.length - a.real.length)
  const counts = new Map<string, number>(), cut: Found[] = []
  let end = 0
  for (const s of queue) { if (s.at < end) continue; cut.push(s); end = s.at + s.real.length; if (!own.has(s)) counts.set(s.real, (counts.get(s.real) ?? 0) + 1) }

  const self = new Set(bodies.map(b => half(b.name.trim())).filter(Boolean)), used = [...counts.keys()], items: Item[] = used.map(real => {
    const kind = kinds.get(real)!, strict = isStrict(kind) || kind === '籍贯' || self.has(real), loose = LOOSE.includes(kind), c = choice.get(real)
    return { real, kind, strict, loose, count: counts.get(real)!, choice: c, problem: '' }
  })
  const reals = items.filter(i => i.choice?.action !== 'keep').map(i => i.real)
  for (const i of items) {
    const c = i.choice, v = c?.alias.trim() ?? ''
    if (!c || c.action === 'replace' && !v) { i.choice = undefined; continue }
    if (c.action === 'keep' && i.strict) { i.choice = undefined; continue }
    if (c.action === 'keep') { const inner = reals.find(r => r !== i.real && r.length > 1 && clash(i.real, r)); if (inner) i.problem = '里面含有要隐去的“' + inner + '”，不能原样保留' }
    if (c.action !== 'replace') continue
    const inside = reals.find(r => r.length > 1 && clash(v, r))
    if (inside) i.problem = inside === i.real ? '替代内容里还有原来的词' : '替代内容里有“' + inside + '”'
    else if (SECRET.test(v)) i.problem = '替代内容像是密钥'
    else if (!i.loose) {
      if (v.length < 2) i.problem = '至少两个字，不然收到回答后换不回来'
      else if (items.some(o => o !== i && !o.loose && o.choice?.action === 'replace' && o.choice.alias.trim() === v)) i.problem = '和另一处的替代内容重复，换不回来'
      else if (clash(all, v)) i.problem = '原文里本来就有这个词，换一个'
    }
  }
  // 同类不止一个时编号，XXX公司1、XXX公司2，才分得清谁是谁
  const masks = new Map<string, string>()
  for (const i of items) if (i.choice?.action === 'mask') { const m = maskOf(i.kind, i.real), same = items.filter(o => o.choice?.action === 'mask' && maskOf(o.kind, o.real) === m); masks.set(i.real, m + (m !== 'XXX' && same.length > 1 ? same.indexOf(i) + 1 : '')) }
  const left = items.filter(i => !i.choice || i.problem).length, byReal = new Map(items.map(i => [i.real, i])), back = new Map<string, string>()
  const parts: Part[] = []
  let p = 0
  for (const s of cut) {
    if (s.at > p) parts.push({ text: all.slice(p, s.at), state: 'plain' })
    p = s.at + s.real.length
    if (own.has(s)) continue
    const i = byReal.get(s.real)!, c = i.choice
    if (!c || i.problem) parts.push({ text: s.real, state: 'todo', real: s.real })
    else if (c.action === 'keep') parts.push({ text: all.slice(s.at, p), state: 'keep', real: s.real })
    else { const v = c.action === 'drop' ? '' : c.action === 'mask' ? masks.get(s.real)! : c.alias.trim(); parts.push({ text: v, state: 'done', real: s.real }); if (v && v !== 'XXX' && !i.loose && !(c.action === 'mask' && clash(all, v))) back.set(v, s.real) }
  }
  if (p < all.length) parts.push({ text: all.slice(p), state: 'plain' })
  const aliases = [...back.keys()]
  // 最后再查一遍：去掉替代内容后，剩下的文字里不能还有任何一个要隐去的原词
  const rest = parts.filter(x => x.state === 'plain').map(x => x.text).join('\u0000')
  const leak = !left && reals.some(r => r.length > 1 && !/^[\x20-\x7e]+$/.test(r) && clash(rest, r))
  if (leak) throw Error('还有没处理干净的内容，已停止发送。请检查原文后重试')
  const re = aliases.length ? new RegExp([...aliases].sort((a, b) => b.length - a.length).map(esc).join('|'), 'g') : null
  return {
    items: items.sort((a, b) => Number(!!a.choice && !a.problem) - Number(!!b.choice && !b.problem)), left, parts, aliases,
    text: left ? null : parts.map(x => x.text).join(''),
    hidden: parts.filter(x => x.state === 'done').length,
    restore: s => re ? s.replace(re, m => back.get(m)!) : s,
    // 回答里出现了替代词的一大截、却不是完整的词，说明 AI 改写过，这处换不回来，要提醒核对
    altered: raw => { const t = re ? raw.replace(re, '\u0000') : raw; return aliases.filter(a => !a.startsWith('XXX')).filter(a => { const n = Math.max(2, Math.ceil(a.length * .6)); if (a.length < 4) return false; for (let k = 0; k + n <= a.length; k++) { const bit = a.slice(k, k + n); if (!all.includes(bit) && t.includes(bit)) return true } return false }) },
  }
}

/* —— 隐私版简历 —— */
const fields: [keyof Body, string][] = [['name', '姓名'], ['role', '求职意向'], ['phone', '电话'], ['email', '邮箱'], ['city', '所在城市'], ['more', '其他个人信息'], ['school', '毕业院校'], ['company', '任职公司'], ['summary', '自我评价'], ['education', '教育背景'], ['work', '工作经历'], ['projects', '项目经历'], ['skills', '专业技能'], ['awards', '证书与成果']]
export const unmark = (s: string) => s.replace(/[\ue100-\ue1ff]/g, '')
const mark = (i: number) => String.fromCharCode(0xe100 + i)
/** 整份简历连成一段，每栏开头留一个看不见的记号，处理完还能拆回去。 */
export const wholeText = (b: Body) => fields.map(([k, n], i) => '【' + n + '】' + mark(i) + '\n' + b[k].replace(/[\ue100-\ue1ff]/g, '').trim()).join('\n')
/** 按使用者的决定生成隐私版。还有没决定的，body 就是 null，拿不到半成品。 */
export function veil(b: Body, policy: Policy, others: Body[] = []): { left: number; items: Item[]; body: Body | null } {
  const r = review({ job: '', mine: wholeText(b) }, policy, [b, ...others])
  if (r.text === null) return { left: r.left, items: r.items, body: null }
  const out = { ...b }, text = r.text
  fields.forEach(([k, n], i) => { const head = '【' + n + '】' + mark(i) + '\n', from = text.indexOf(head), to = i + 1 < fields.length ? text.indexOf('\n【' + fields[i + 1][1] + '】' + mark(i + 1)) : text.length; if (from < 0 || to < from) throw Error('隐私版生成失败，请检查简历里的特殊符号'); out[k] = text.slice(from + head.length, to).trim() })
  return { left: 0, items: r.items, body: out }
}
