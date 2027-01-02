import { useMemo, useRef, useState } from 'react'
import { ALargeSmall, BookType, CloudUpload, Database, Download, EyeOff, Info, KeyRound, Moon, RefreshCw, Search, ShieldCheck, Smartphone, Sparkles, Target, Trash2, Upload, UserRound } from 'lucide-react'
import { flagNames } from '../shared/jd'
import { kindsOf } from '../shared/match'
import { degrees } from '../shared/text'
import { Chips, Done, Field, Page, Row, Section, Segment, Select, Sheet, TagField, ago, go, localDate, splitWords, useApp } from './ui'
import { refresh, resumeForAi, useFeed } from './feed'
import { AI, getSecret, modelOf, putSecret, searchSecret, setSearchSecret } from './keys'
import { prepare } from './ai'
import { GuardList, GuardText, useGuard } from './guard'
import { P, clearKeys, combine, decode, reset, type Data } from './storage'
import { build, built, version } from './pwa/update'

const roleIdeas = ['产品经理', '销售', '运营', '算法工程师', '财务', '人力资源', '项目经理', '工艺工程师', '设备工程师', '质量工程师', '采购', '法务', '软件测试', '嵌入式', '电气工程师', '数据分析', '设计师', '审计']
const yearChoices: [string, string][] = [['-1', '还没填'], ['0', '应届或不到 1 年'], ...Array.from({ length: 19 }, (_, i) => [String(i + 1), i + 1 + ' 年'] as [string, string]), ['20', '20 年以上']]
export const yearsName = (n: number) => n < 0 ? '' : yearChoices.find(x => +x[0] === Math.min(20, n))![1]
export function GoalSheet({ close }: { close: () => void }) {
  const { data, edit } = useApp(), { feed } = useFeed(), [g, set] = useState(data.personal.preferences), up = (x: Partial<typeof g>) => set({ ...g, ...x })
  return <Sheet title="求职目标" close={close} tall foot={<Done act={() => edit(d => { d.personal.preferences = { ...d.personal.preferences, ...g, activeResumeId: d.personal.preferences.activeResumeId } }, '目标已保存，岗位重新排过序了')}>保存</Done>}>
    <TagField name="想做什么岗位" value={g.roles} on={roles => up({ roles })} placeholder="输入岗位，按回车" suggest={roleIdeas} />
    <TagField name="想去哪些城市" value={g.cities} on={cities => up({ cities })} placeholder="输入城市，按回车" suggest={(feed?.cities.map(c => c[0]).filter(c => !['全国', '海外'].includes(c)) ?? ['深圳', '上海', '苏州', '常州', '杭州', '合肥', '武汉', '成都']).slice(0, 14)} />
    <section className="card stack tight"><div className="two"><Select name="工作几年了" value={String(Math.min(20, g.years))} on={v => up({ years: +v })} options={yearChoices} /><Field name="期望月薪（元）" type="number" value={g.pay ? String(g.pay) : ''} placeholder="可不填" on={v => up({ pay: Math.min(10_000_000, Math.max(0, Math.round(Number(v)) || 0)) })} /></div><p className="note">经验差两年以上的岗位不会推荐，差一年的会提醒。期望月薪只和官网写明薪资的岗位比。</p></section>
    <section className="sect"><div className="field"><span>找哪一类（可以多选）</span></div><Chips label="招聘类型" options={['社招', '校招', '实习']} value={kindsOf(g.kind)} on={v => up({ kind: v.join('、') })} /><p className="note">{kindsOf(g.kind).length ? '只推荐选中的类型，和没写明类型的岗位。' : '不选就只看社招。应届生记得选上校招，社招不用选。'}</p></section>
    <section className="sect"><div className="field"><span>想避开什么（不选就是都能接受）</span></div><Chips label="避开" options={flagNames.slice(0, 3)} value={g.avoid} on={avoid => up({ avoid })} /><p className="note">从官网的职责和要求里识别。单休、大小周官网基本不写，面试时一定要问。</p></section>
    <section className="sect"><div className="field"><span>最高学历</span></div><Chips label="学历" options={degrees.slice(1)} value={g.degree ? [g.degree] : []} on={v => up({ degree: v.at(-1) ?? '' })} /></section>
    <section className="sect"><div className="field"><span>只看这些行业（不选就是都看）</span></div><Chips label="行业" options={feed?.industries.map(x => x[0]) ?? []} value={g.industries} on={industries => up({ industries })} />{!!feed?.segments.length && <><p className="note">新能源细分，选了就只在细分里找：</p><Chips label="新能源细分" options={feed.segments.map(x => x[0])} value={g.industries} on={industries => up({ industries })} /></>}</section>
    <p className="note">目标只存在这台设备上，匹配度也在本机计算。</p></Sheet>
}
export function Me() {
  const { data, edit, toast, update, path } = useApp(), s = data.settings, p = data.personal, { feed, meta, busy } = useFeed(), panel = path[1] ?? '', close = () => { if (location.hash.startsWith('#/me/')) go('me') }, open = (x: string) => go('me/' + x)
  const body = p.revisions[p.resumes[p.preferences.activeResumeId]?.headRevisionId]?.body, exported = Number(localStorage.getItem(P + 'lastExport')), days = exported ? Math.floor((Date.now() - exported) / 86400000) : null
  const [clearing, wipe] = useState(false)
  return <Page title="我的">
    <button className="card" style={{ display: 'flex', gap: 16, alignItems: 'center' }} onClick={() => open('goal')}><span className="avatar lg" style={{ '--a': '#8fb8ff', '--b': '#3a5fd9', borderRadius: '50%' } as React.CSSProperties}>{body?.name ? body.name.slice(0, 1) : <UserRound size={30} />}</span><span style={{ flex: 1, minWidth: 0 }}><h2 className="clamp1">{body?.name || '你好'}</h2><span className="muted clamp2">{[p.preferences.roles, p.preferences.cities, p.preferences.kind, yearsName(p.preferences.years), p.preferences.degree].filter(Boolean).join(' · ') || '还没有设置求职目标'}</span></span><span className="pill">编辑</span></button>
    <div className="cols"><div>
      <section className="list"><Row icon={<Target />} title="求职目标" value={p.preferences.roles ? splitWords(p.preferences.roles).length + ' 个方向' : '去设置'} act={() => open('goal')} /><Row icon={<Sparkles />} color="#7b5cf0" title="AI 助手" value={getSecret() ? '已接通' : '未设置'} act={() => open('ai')} /><Row icon={<Search />} color="#1287ad" title="全网搜索" value={searchSecret() ? '已接通' : '可不设'} act={() => open('search')} /><Row icon={<ShieldCheck />} color="#1fa862" title="隐私保护" value={s.privacy.terms.length ? s.privacy.terms.length + ' 个词' : undefined} act={() => open('privacy')} /></section>
      <section className="list"><Row icon={<Moon />} color="#4a5a7c" title="外观" value={{ light: '浅色', dark: '深色', system: '跟随系统' }[s.appearance.theme]} act={() => open('look')} /><Row icon={<BookType />} color="#dd8408" title="岗位同义词" value={p.synonyms.length ? p.synonyms.length + ' 组' : undefined} act={() => open('words')} />{p.skips.length + p.skipCompanies.length > 0 && <Row icon={<EyeOff />} color="#838ca0" title="不想看的" value={p.skips.length + p.skipCompanies.length + ' 个'} act={() => open('skips')} />}</section></div><div>
      <section className="list"><Row icon={<Database />} color="#1f5fe0" title="备份与恢复" value={days === null ? '还没备份' : ago(days)} act={() => open('backup')} /><Row icon={<Smartphone />} color="#0f8f68" title="放到手机桌面" act={() => open('install')} /></section>
      <section className="list"><Row icon={<RefreshCw className={busy ? 'spin' : ''} />} color="#e2542f" title="岗位数据" sub={meta ? new Date(meta.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' 更新，' + meta.ok + ' 家企业正常' : '还没有数据'} act={() => { void refresh(); toast('正在检查岗位更新') }}><span className="pill">刷新</span></Row><Row icon={<Info />} color="#838ca0" title="关于职途" value={'v' + version} act={() => open('about')} /></section></div></div>
    {panel === 'goal' && <GoalSheet close={close} />}{panel === 'ai' && <AiSetup close={close} />}{panel === 'search' && <SearchSetup close={close} />}{panel === 'privacy' && <Privacy close={close} />}{panel === 'words' && <Words close={close} />}{panel === 'backup' && <Backup close={close} />}{panel === 'skips' && <Skips close={close} />}
    {panel === 'look' && <Sheet title="外观" close={close}><Segment label="主题" value={s.appearance.theme} on={t => edit(d => { d.settings.appearance.theme = t }, '')} options={[['light', '浅色'], ['dark', '深色'], ['system', '跟随系统']]} /><section className="card stack tight"><h3 style={{ display: 'flex', justifyContent: 'space-between' }}><span>文字大小</span><span className="num muted">{s.appearance.fontScale}%</span></h3><div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><ALargeSmall size={18} /><input type="range" aria-label="文字大小" min="85" max="135" step="5" value={s.appearance.fontScale} onChange={e => edit(d => { d.settings.appearance.fontScale = +e.target.value }, '')} /><ALargeSmall size={28} /></div><p className="muted">岗位名称会按这个大小显示。</p></section></Sheet>}
    {panel === 'install' && <Sheet title="放到手机桌面" close={close}><section className="list flat">{[['iPhone', '用 Safari 打开，点底部的分享按钮，选“添加到主屏幕”'], ['安卓和华为', '用自带浏览器或 Chrome 打开，在菜单里选“添加到桌面”或“安装应用”'], ['以后都从桌面图标打开', '浏览器里和桌面图标里的资料是分开存的。换入口前先在“备份与恢复”里导出一份']].map(([a, b]) => <Row key={a} title={a} sub={b} />)}</section></Sheet>}
    {panel === 'about' && <Sheet title="关于职途" close={close}><div className="hero"><img src="./icon-192.png" width="84" height="84" alt="" style={{ borderRadius: 20 }} /><h1>职途</h1><p className="muted">v{version} · {localDate(built)} · {build.slice(-8)}</p></div><section className="list flat"><Row title="岗位从哪来" sub={'每天自动读取 ' + (feed?.companies.length ?? 0) + ' 家企业招聘官网的公开列表，只保存标题、城市、日期、要求和链接。以官网为准。'} /><Row title="资料存在哪" sub="简历、投递记录、笔记和密钥都只在这台设备的浏览器里，没有服务器，也没有账号。" /><Row title="检查应用更新" sub={update.status} act={() => void update.check(true)} /><Row title="源代码" sub="GitHub 公开仓库" href="https://github.com/EinariLaoma/interview-prep-app" /></section><button className="btn danger wide" onClick={() => wipe(true)}><Trash2 size={18} />清空这台设备上的资料</button></Sheet>}
    {clearing && <Sheet title="清空资料" close={() => wipe(false)} foot={<button className="btn danger" onClick={async () => { try { await reset(); location.hash = '/today'; location.reload() } catch { toast('没有清空成功，请关掉其他页面再试', true) } }}>确认清空，不能恢复</button>}><p>会删除这台设备上的简历、投递记录、面试笔记、Offer 和密钥。没有备份的话，任何人都找不回来。</p><button className="btn soft wide" onClick={() => { wipe(false); open('backup') }}>先去备份</button></Sheet>}
  </Page>
}
function AiSetup({ close }: { close: () => void }) {
  const { data, edit, toast } = useApp(), s = data.settings.services, had = getSecret(), [key, K] = useState(''), [model, M] = useState(s.model), [busy, work] = useState(false), [ok, say] = useState('')
  function save() {
    if (!key.trim() && !had) { toast('请粘贴密钥', true); return false }
    if (!edit(d => { d.settings.services = { ...s, baseUrl: '', model: model.trim(), scope: 'device' } }, 'AI 助手已保存')) return false
    if (key.trim()) putSecret(key.trim())
    return true
  }
  async function test() {
    if (key.trim() || model.trim() !== s.model) return say('先保存，再测试')
    work(true); say('')
    try { await prepare(data, '只回答两个字：收到', { job: '测试连接', mine: '' }).send(() => { }, AbortSignal.timeout(30000)); say('连接正常') } catch (e) { say((e as Error).message) } finally { work(false) }
  }
  return <Sheet title="AI 助手" close={close} tall foot={<Done act={save}>保存</Done>}><section className="card stack"><Field name="DeepSeek 密钥" type="password" value={key} on={K} placeholder={had ? '已保存，留空表示不改' : 'sk-'} hint="在 platform.deepseek.com 注册、充值后创建。一次点评通常不到一分钱。" /></section>
    <details><summary className="more" style={{ width: 'max-content' }}>换一个模型</summary><section className="card stack" style={{ marginTop: 12 }}><Field name="模型名" value={model} on={M} placeholder={AI.model} hint="只能用 DeepSeek 提供的模型，留空就是默认的。" /></section></details>
    {had && <div className="actions"><button className="btn soft" disabled={busy} onClick={() => void test()}>{busy ? '正在测试' : '测试连接'}</button><button className="btn danger" onClick={() => { putSecret(''); toast('密钥已删除'); close() }}>删除密钥</button></div>}{ok && <p role="status">{ok}</p>}
    <p className="note">会用在四个地方：对照岗位改简历、写打招呼和自我介绍、按岗位出面试题、点评你的回答。每次都先处理个人信息、看过全文，你点了发送才会发出。应用只能连接 DeepSeek 和 Tavily，连不到别处。{had && '当前模型：' + modelOf(s) + '。'}</p></Sheet>
}
function SearchSetup({ close }: { close: () => void }) {
  const { toast } = useApp(), [key, K] = useState('')
  return <Sheet title="全网搜索" close={close} foot={<Done act={() => { try { setSearchSecret(key.trim()); toast('已保存') } catch (e) { toast((e as Error).message, true); return false } }} disabled={!key.trim()}>保存</Done>}><Field name="Tavily 密钥" type="password" value={key} on={K} placeholder={searchSecret() ? '已保存，粘贴新的可替换' : 'tvly-'} hint="在 tavily.com 注册后获取，有免费额度。用来搜没接入的企业，不填也可以。" />{searchSecret() && <button className="btn danger wide" onClick={() => { setSearchSecret(''); toast('已删除'); close() }}>删除密钥</button>}</Sheet>
}
function Privacy({ close }: { close: () => void }) {
  const { data } = useApp(), resume = resumeForAi(data.personal), input = useMemo(() => ({ job: '', mine: resume }), [resume]), g = useGuard(input), [real, R] = useState(''), [alias, A] = useState('')
  const rest = g.terms.filter(t => !g.r?.items.some(i => i.real === t.real))
  const add = (action: 'replace' | 'drop') => { g.put(real.trim(), '自己加的', { action, alias: action === 'drop' ? '' : alias.trim() }); R(''); A('') }
  return <Sheet title="隐私保护" close={close} tall><p className="muted">简历和记录只存在这台设备上。用 AI 功能时，下面这些信息会先换成 XXX、换成你填的虚构内容，或者删掉；有一项没处理，就不能发送。</p>
    {resume ? <><GuardList g={g} /><GuardText g={g} /></> : <section className="card"><p className="muted">放一份简历进来后，这里会列出需要处理的个人信息，可以提前填好。</p></section>}
    <Section title="再加一个要隐去的词"><section className="card stack"><div className="two"><Field name="原词" value={real} on={R} placeholder="例如 公司简称" /><Field name="换成" value={alias} on={A} placeholder="你来填" /></div><div className="actions"><button className="btn small soft" disabled={real.trim().length < 2} onClick={() => add('drop')}>删掉它</button><button className="btn small fill" disabled={real.trim().length < 2 || !alias.trim()} onClick={() => add('replace')}>换成这个</button></div></section>{rest.length > 0 && <section className="list flat">{rest.map(t => <Row key={t.real} title={t.real} sub={t.action === 'drop' ? '发送时删掉' : t.action === 'mask' ? '换成 XXX' : t.action === 'keep' ? '不是隐私，照发' : t.alias ? '换成 ' + t.alias : '还没填换成什么'} act={() => g.put(t.real, t.kind, null)}><span className="pill">移除</span></Row>)}</section>}</Section></Sheet>
}
function Skips({ close }: { close: () => void }) {
  const { data, edit } = useApp(), p = data.personal, { feed } = useFeed()
  return <Sheet title="不想看的" close={close} tall><p className="muted">这些不会出现在职位列表和推荐里。点“恢复”就能重新看到。</p>
    {p.skipCompanies.length > 0 && <Section title="企业"><section className="list flat">{p.skipCompanies.map(c => <Row key={c.id} title={c.name} act={() => edit(d => { d.personal.skipCompanies = d.personal.skipCompanies.filter(x => x.id !== c.id) }, '已恢复')}><span className="pill">恢复</span></Row>)}</section></Section>}
    {p.skips.length > 0 && <Section title="岗位"><section className="list flat">{[...p.skips].reverse().slice(0, 100).map(k => { const j = feed?.byId.get(k); return <Row key={k} title={j?.title ?? '已经下线的岗位'} sub={j?.company.n} act={() => edit(d => { d.personal.skips = d.personal.skips.filter(x => x !== k) }, '已恢复')}><span className="pill">恢复</span></Row> })}</section></Section>}
    {!p.skips.length && !p.skipCompanies.length && <p className="muted">现在没有隐藏任何岗位或企业。</p>}</Sheet>
}
function Words({ close }: { close: () => void }) {
  const { data, edit } = useApp(), [v, set] = useState(''), words = splitWords(v)
  return <Sheet title="岗位同义词" close={close}><p className="muted">同一种岗位各家叫法不同。写成一组后，搜其中一个就能找到全部。</p><Field name="一组同义词" area value={v} on={set} placeholder="例如 工艺工程师、制程工程师、PE" /><button className="btn fill wide" disabled={words.length < 2 || words.length > 12} onClick={() => { if (edit(d => { d.personal.synonyms.unshift(words) }, '已添加')) set('') }}>添加这一组</button>{data.personal.synonyms.length > 0 && <section className="list flat">{data.personal.synonyms.map((g, i) => <Row key={i} title={g.join('、')} act={() => edit(d => { d.personal.synonyms.splice(i, 1) }, '已移除')}><span className="pill">移除</span></Row>)}</section>}</Sheet>
}
function Backup({ close }: { close: () => void }) {
  const { data, edit, toast } = useApp(), file = useRef<HTMLInputElement>(null), [incoming, set] = useState<Data | null>(null)
  async function save() {
    const at = new Date().toISOString(), payload = JSON.stringify({ schemaVersion: 3, appVersion: version, exportedAt: at, data }), name = '职途备份-' + at.slice(0, 10) + '.json', f = new File([payload], name, { type: 'application/json' })
    if (/(?:sk-|tvly-|AIza)[\w-]{12,}/.test(payload)) return toast('内容里像是有密钥，请先删掉再备份', true)
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }) } catch (e) { if ((e as Error).name === 'AbortError') return } }
    else { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 8000) }
    localStorage.setItem(P + 'lastExport', String(Date.now())); toast('备份已导出，请确认文件存好了')
  }
  function restore(mode: 'merge' | 'replace') {
    if (!incoming) return
    try { const next = mode === 'merge' ? combine(data, incoming) : structuredClone(incoming); if (edit(d => { delete d.demo; Object.assign(d, next) }, '已恢复')) { if (mode === 'replace') clearKeys(); set(null); close() } } catch { toast('没有恢复成功，原来的资料没有变', true) }
  }
  const n = (x: object) => Object.keys(x).length
  return <Sheet title="备份与恢复" close={close}><p className="muted">资料只存在这台设备的浏览器里。换手机、清理浏览器或换入口之前，先导出一份。</p><section className="list"><Row icon={<Download />} title="导出备份" sub="可以存到“文件”或发给自己。含简历原文，别发给别人" act={() => void save()} /><Row icon={<Upload />} color="#1fa862" title="从备份恢复" sub="旧版体验站导出的备份也能用" act={() => file.current?.click()} /></section><input type="file" accept=".json,application/json" className="vh" tabIndex={-1} aria-hidden ref={file} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { if (f.size > 1e7) throw Error(); set(decode(await f.text())) } catch { toast('这个文件不是职途的备份，或者已经损坏', true) } }} />
    <p className="note" style={{ display: 'flex', gap: 8 }}><KeyRound size={16} />密钥不会进备份，换设备后要重新填。</p>
    {incoming && <Sheet title="恢复这份备份" close={() => set(null)}><section className="list flat"><Row title="岗位" value={n(incoming.personal.jobs)} /><Row title="投递记录" value={n(incoming.personal.applications)} /><Row title="简历" value={n(incoming.personal.resumes)} /></section><button className="btn fill wide" onClick={() => restore('merge')}><CloudUpload size={19} />和现在的资料合并</button><button className="btn danger wide" onClick={() => { if (confirm('现在的资料会被这份备份完全替换，继续吗？')) restore('replace') }}>用备份替换现在的资料</button></Sheet>}</Sheet>
}
