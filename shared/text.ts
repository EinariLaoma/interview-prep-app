// 岗位文本的统一口径。采集器（Node）与应用（浏览器）共用同一份，避免两边算法不一致。
export const clean = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u3400-\u9fff+#]/g, '')

export const day = 86400000
/** 以北京时间划分的“第几天”，所有日期只存这个整数。 */
export const dayOf = (ms: number) => Math.floor((ms + 8 * 3600000) / day)
export const dayToDate = (d: number) => new Date(d * day - 8 * 3600000 + 12 * 3600000)

const CITIES = ('北京 上海 天津 重庆 广州 深圳 珠海 佛山 东莞 惠州 中山 江门 肇庆 汕头 湛江 茂名 韶关 清远 阳江 河源 梅州 ' +
  '杭州 宁波 温州 嘉兴 湖州 绍兴 金华 台州 衢州 丽水 舟山 南京 苏州 无锡 常州 南通 扬州 镇江 泰州 盐城 淮安 徐州 连云港 宿迁 昆山 溧阳 张家港 常熟 太仓 江阴 ' +
  '合肥 芜湖 滁州 马鞍山 安庆 蚌埠 阜阳 六安 宣城 铜陵 淮南 福州 厦门 泉州 宁德 漳州 莆田 龙岩 南平 三明 ' +
  '武汉 襄阳 宜昌 荆门 荆州 黄石 孝感 鄂州 十堰 咸宁 长沙 株洲 湘潭 衡阳 岳阳 常德 娄底 益阳 郴州 南昌 赣州 宜春 九江 上饶 吉安 新余 萍乡 抚州 ' +
  '郑州 洛阳 信阳 新乡 许昌 焦作 南阳 开封 济南 青岛 烟台 潍坊 威海 淄博 临沂 济宁 枣庄 泰安 德州 滨州 东营 日照 聊城 菏泽 ' +
  '石家庄 保定 廊坊 唐山 邯郸 沧州 秦皇岛 雄安 太原 大同 长治 晋城 呼和浩特 包头 鄂尔多斯 沈阳 大连 鞍山 长春 吉林 哈尔滨 大庆 ' +
  '成都 绵阳 宜宾 眉山 自贡 遂宁 德阳 乐山 泸州 南充 达州 贵阳 遵义 昆明 曲靖 玉溪 西安 咸阳 宝鸡 汉中 榆林 兰州 金昌 银川 西宁 乌鲁木齐 拉萨 ' +
  '南宁 柳州 桂林 北海 钦州 海口 三亚 香港 澳门 台北').split(' ')
const LONGEST = [...CITIES].sort((a, b) => b.length - a.length)
export const cityNames = CITIES

/** “江苏省·常州市·金坛区” → 常州；“广东省·广州市” → 广州；“马来西亚·吉打” → 马来西亚。 */
export function cityOf(raw: string): string {
  const s = raw.trim()
  if (!s) return ''
  if (/^(全国|不限)/.test(s)) return '全国'
  if (/^(国外|海外|境外)/.test(s)) return '海外'
  if (/^其他/.test(s)) return ''
  const known = LONGEST.find(c => s.includes(c + '市')) ?? LONGEST.find(c => s.split(/[·\-/\s,，、]/).some(p => p === c)) ?? LONGEST.find(c => s.includes(c) && !s.includes(c + '省'))
  if (known) return known
  const parts = s.split(/[·\-/\s]+/).filter(Boolean)
  const p = parts.find(x => /市$|自治州$|地区$|盟$/.test(x)) ?? parts[0]
  return p.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|共和国$|联邦$|(市|省|地区)$/, '').slice(0, 12)
}
export function cityFromTitle(title: string): string {
  const inner = [...title.matchAll(/[（(【[]([^）)】\]]{2,20})[）)】\]]/g)].map(m => m[1]).join(' ') + ' ' + (title.match(/^([^-—_]{2,6})[-—_]/)?.[1] ?? '')
  return LONGEST.find(c => inner.includes(c)) ?? ''
}

export const degrees = ['不限', '大专', '本科', '硕士', '博士']
/** 0 表示未写明。同一岗位写了多个学历时取最宽的一档，“硕士优先”不算门槛。 */
export function degreeOf(field: string, text = ''): number {
  const level = (w: string) => /博士/.test(w) ? 4 : /硕士|研究生/.test(w) ? 3 : /本科|学士/.test(w) ? 2 : /大专|专科/.test(w) ? 1 : 0
  if (level(field)) return level(field)
  const hits = [...text.matchAll(/(博士|硕士|研究生|本科|学士|大专|专科)(研究生)?(学历|学位)?(及|或)?(以上)?([^，。；\n]{0,4})/g)]
    .filter(m => !/优先|加分/.test(m[6])).map(m => ({ n: level(m[1]), floor: !!m[5] }))
  const floor = hits.filter(h => h.floor)
  const list = floor.length ? floor : hits
  return list.length ? Math.min(...list.map(h => h.n)) : 0
}
/** 最低年限。-1 表示未写明，0 表示应届可投。 */
export function yearsOf(field: string, text = ''): number {
  const f = field.match(/(\d{1,2})/)
  if (f) return +f[1]
  if (/不限|应届/.test(field)) return 0
  const zh = '零一二三四五六七八九十'
  const f2 = field.match(/([一二三四五六七八九十])年/)
  if (f2) return zh.indexOf(f2[1])
  const list = [...text.matchAll(/(\d{1,2}|[一二两三四五六七八九十])\s*(?:[-~—至到]\s*\d{1,2}\s*)?年(?:及)?(?:以上|以内)?[^，。；;\n]{0,14}(?:经验|经历|工作|从业)/g)]
    .map(m => /\d/.test(m[1]) ? +m[1] : m[1] === '两' ? 2 : zh.indexOf(m[1])).filter(n => n > 0 && n <= 20)
  if (list.length) return Math.min(...list)
  return /应届/.test(text) ? 0 : -1
}

// 每个技能一行：标准名=别名。覆盖制造、电子、软件、材料、供应链、职能等国内常见岗位。
const SKILLS = `卷绕=卷绕机|绕线
叠片
涂布
辊压
模切
激光切割=激光焊接|激光加工
注液
化成分容=化成|分容
极片
隔膜
电解液
固态电解质=固态电池|全固态|半固态
正极材料=磷酸铁锂|三元材料|正极
负极材料=硅碳|负极
电化学
电芯设计=电芯开发|电芯
Pack=电池包|模组
BMS=电池管理系统
储能
热管理
热仿真
合浆=匀浆|浆料
工艺开发=工艺设计|工艺改善|工艺优化
焊接
注塑
冲压
压铸
CNC=数控
SMT
精益生产=精益|IE工业工程
六西格玛=6sigma|sixsigma|六西格码|6西格玛
FMEA=PFMEA|DFMEA
SPC
APQP
PPAP
8D
DOE=试验设计|实验设计
MSA
质量体系=ISO9001|IATF16949|质量管理体系
失效分析
可靠性
MES
ERP
SAP
PLM
PLC=西门子|三菱|倍福
机器视觉=视觉检测|Halcon|OpenCV
伺服=运动控制
电气设计=EPLAN|电气工程
机械设计=结构设计|机构设计
SolidWorks
CATIA
AutoCAD=CAD
UG=NX
ANSYS=有限元|CAE
Creo=ProE
GD&T=形位公差
嵌入式=单片机|MCU|固件
STM32
RTOS=FreeRTOS
Linux
驱动开发=BSP
硬件设计=原理图|PCB
Altium=AltiumDesigner
FPGA=Verilog
射频=RF
电源设计=开关电源|DCDC|数字电源
EMC=EMI
芯片设计=数字IC|模拟IC
半导体工艺=光刻|刻蚀|薄膜沉积
封装测试=封测
C++
C语言
Java=SpringBoot|Spring
Python
Go语言=Golang
JavaScript=TypeScript
React
Vue
Android
iOS=Swift
SQL=MySQL|Oracle|PostgreSQL
Redis
Kafka
Docker=Kubernetes|K8s
微服务
机器学习
深度学习=PyTorch|TensorFlow
大模型=LLM|AIGC|RAG
NLP=自然语言处理
计算机视觉=图像算法
SLAM
ROS
自动驾驶=智能驾驶
MATLAB=Simulink
AUTOSAR
CAN总线=CANoe|CAN通信
软件测试=测试用例|自动化测试
数据分析
数据仓库=数仓|ETL
Tableau=PowerBI
Excel
PPT=PowerPoint
产品经理=产品规划|需求分析
Axure=原型设计
Figma=Sketch
UI设计=UE设计|交互设计
Photoshop=PS
项目管理=PMP
供应链=供应链管理
采购
物流=仓储
计划排产=生产计划|PMC
外贸=跨境电商
英语=CET-6|CET-4|英语六级|英语四级
日语
市场营销=品牌推广|市场推广
新媒体=内容运营
用户运营=活动运营
大客户=KA
招投标=投标
财务分析=财务报表
会计=CPA
审计
税务
风控=风险管理
人力资源=HRBP
招聘
法务=合同审核
材料表征=SEM|XRD|XPS
高分子
金属材料
陶瓷
化工工艺=化工
安全生产=EHS|注册安全工程师
环保=环境工程
暖通=HVAC
土木=结构工程
造价=工程造价
临床=GCP
药物分析=HPLC
生物工程=细胞培养
团队管理=带团队|团队建设
客户开发=客户拓展|渠道拓展
商务谈判
渠道管理
CRM
直播
短视频=抖音
广告投放=SEO|信息流投放
社群运营=私域
文案
视频剪辑=剪辑|Premiere|After Effects
三维制作=Blender|Maya|3ds Max|C4D
原画
Unity=Unreal
Illustrator
翻译
韩语
德语
薪酬绩效=薪酬
员工关系=劳动关系
组织发展
公文写作
知识产权
法律职业资格=司法考试
诉讼
会计职称=初级会计|中级会计|高级会计
财务软件=用友|金蝶
成本核算
预算管理=全面预算
资金管理
财务建模=估值
尽职调查=尽调
信贷=对公业务
理财
证券从业=基金从业
CFA
反洗钱
核保
理赔=查勘
建造师=一级建造师|二级建造师
监理
BIM=Revit
广联达
执业医师=医师资格
护士资格=护士执业
执业药师
GMP
GSP
PCR
C#=\.NET
Qt
Spark=Flink|Hadoop
数据治理
网络安全=渗透测试
电工证
叉车
继电保护
无人机`
const escape = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
const skillTable = SKILLS.split('\n').map(line => {
  const [name, rest = ''] = line.split('=')
  const words = [name, ...rest.split('|')].filter(Boolean)
  const src = words.map(w => /^[\x20-\x7e]+$/.test(w) ? '(?<![A-Za-z0-9])' + escape(w).replace(/ /g, '\\s*') + '(?![A-Za-z0-9])' : escape(w)).join('|')
  return [name, new RegExp(src, 'i')] as const
})
export const skillNames = skillTable.map(x => x[0])
export const skillsOf = (text: string) => skillTable.filter(([, re]) => re.test(text)).map(([name]) => name)

export const families = ['工艺制造', '设备自动化', '质量测试', '材料化学', '机械结构', '电子硬件', '软件开发', '算法数据', '产品项目', '供应链', '市场销售', '设计内容', '金融财务', '职能支持', '医药生物', '工程建设', '研发工程', '其他'] as const
export type Family = typeof families[number]
const familyRules: [Family, RegExp][] = [
  ['医药生物', /医师|医生|护士|护理|药师|药物|制剂|临床|医学|医院|病理|细胞|基因|注册专员|质谱|生物(信息|分析|学)|药理|毒理/i],
  ['质量测试', /质量|品质|品控|检验|检测|测试|可靠性|失效|体系工程|\bQ[AC]\b|\bQE\b|\bSQE\b|计量|量测|认证/i],
  ['算法数据', /算法|机器学习|深度学习|大模型|数据(分析|挖掘|科学|开发|工程|治理)|人工智能|\bAGI\b|\bLLM\b|AI\s*(工程|应用|研究|训练|Agent)|Agent\s*(开发|工程)|感知|SLAM|\bNLP\b|Model|Researcher|Data Scien|Research Intern/i],
  ['产品项目', /产品(经理|规划|运营|专员|管理|总监|策划)|项目(经理|管理|专员|助理|总监)|\bPMO?\b|解决方案|咨询|实施(顾问|工程师)|交付(经理|工程师|顾问)|战略/i],
  ['市场销售', /销售|市场|营销|商务|客户|售前|售后|渠道|区域.*经理|\bBD\b|运营|外贸|电商|品牌|公关|直播|投标|客服|导购|店长|零售|招商|业务(员|岗|经理|代表)|Sales|Marketing/i],
  ['软件开发', /软件|前端|后端(?!设计)|后台|客户端|全栈|Java|C\+\+|Python|Golang|\bMES\b|\bIT\b|运维|网络安全|信息安全|信息化|信息技术|(系统|技术|软件)架构|数据库|云计算|云原生|开发实习|游戏.*开发|Coding|DevOps/i],
  ['电子硬件', /硬件|嵌入式|单片机|固件|电子|电路|射频|芯片|\bICs?\b|FPGA|\bDFT\b|\bCPU\b|\bIP\b设计|版图|模拟|数字(电源|前端|后端|验证|IC|设计)|\bBMS\b|\bBSP\b|驱动|光学|光通信|光电|机光|器件|\bEMC\b|电源|封装|物理设计/i],
  ['设备自动化', /设备|自动化|电气|机电|\bPLC\b|视觉|机器人|维修|维保|工装|动力(工程|设备|运行)|仪表/i],
  ['材料化学', /材料|化学|化工|电解|正极|负极|隔膜|高分子|电化学|浆料|分析(工程师|员)|实验(员|室|技术)|涂料/i],
  ['工艺制造', /工艺|制程|生产|制造|车间|班组|精益|\bIE\b|工业工程|电芯|电极|涂布|卷绕|叠片|装配|操作(工|员|岗)|技工|技能|普工|产线|厂长|技术员|整合|良率|刻蚀|光刻|薄膜|巡检|生管/i],
  ['机械结构', /机械|结构|模具|热(管理|设计|仿真)|冷却|仿真|\bCAE\b|车身|底盘|整车|内外?饰|外饰|流体|约束系统|密封|智驾|座舱|壳体|空气动力/i],
  ['供应链', /采购|供应链|物流|仓储|仓库|计划(员|岗|专员|工程师)|关务|报关|供应商|调度|运输|\bPMC\b|船代|货代|配载|单证|履约|港航|理货/i],
  ['金融财务', /财务|会计|审计|税务|资金|出纳|投资|证券|基金|风控|风险|信贷|精算|理财|财富|银行|支行|网点|柜员|投行|交易|融资|保险|核保|理赔|查勘|定损|人保|农险|承保/i],
  ['设计内容', /设计师|\bU[IXE]\b|交互|视觉设计|平面|美术|动画|文案|编辑|策划|新媒体|内容|视频|摄影|翻译|灯光|教研|赛事/i],
  ['工程建设', /土建|土木|造价|成本|暖通|给排水|施工|建筑|监理|安全(工程|员|管理|部|岗)|环保|\bEHS\b|\bHSE\b|厂务|场站|电力|风电|光伏|核(电|工程|安全)|燃气|测量|地质|勘察|铁路|桥梁|工程(管理|部|技术岗)/i],
  ['职能支持', /人力|人事|\bHR(BP)?\b|人才|招聘|行政|法务|合规|党|工会|秘书|文员|文件|培训|档案|综合|内控|纪检|管培|储备|企业文化|公共事务|管理岗|车辆管理|助理$/i],
  ['研发工程', /工程师|研发|开发|技术|科研|博士后|科学家|Engineer|Scientist/i],
]
export function familyOf(title: string): Family {
  return familyRules.find(([, re]) => re.test(title))?.[0] ?? '其他'
}
