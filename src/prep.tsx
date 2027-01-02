import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, EyeOff, FileText, Lightbulb, LoaderCircle, Mic, NotebookPen, Plus, ShieldAlert, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react'
import { families, skillsOf } from '../shared/text'
import { AiText, Chips, Done, Empty, Field, Page, Row, Section, Segment, Sheet, go, localDate, useApp } from './ui'
import { parseQuestions, prompts } from './ai'
import { AiSheet } from './assist'
import { banks, pickQuestions } from './questions'
import { extract, parse } from './resume'
import { resumeForAi, useFeed } from './feed'
import { fromPosting, jobText, type View } from './job'
import { emptyBody, id, now, removeResume, type Body, type Person } from './storage'
import { Again, drop, peek, useKept } from './kept'
import { GuardList, GuardText, useGuard } from './guard'
import { veil, wholeText } from './privacy'

const Studio = lazy(() => import('./studio'))

export function startPractice(p: Person, v: Pick<View, 'id' | 'title' | 'company' | 'family' | 'kind' | 'tags'> | null, family = '', kind = '') {
  const k = id()
  p.practice[k] = { id: k, jobId: v?.id, title: v ? v.company + ' · ' + v.title : (family || '通用') + '面试', createdAt: now(), items: pickQuestions(v?.family ?? family, v?.kind ?? kind, v?.tags ?? [], p.preferences.years) }
  return k
}
export function Prep() {
  const { path } = useApp(), tab = path[1] === 'resume' ? 'resume' : 'talk'
  return <Page title="准备" sub="练好怎么说，写好凭什么"><Segment label="准备内容" value={tab} on={v => go(v === 'resume' ? 'prep/resume' : 'prep')} options={[['talk', '面试练习'], ['resume', '我的简历']]} />{tab === 'talk' ? <Talk /> : <Resumes />}</Page>
}
function Talk() {
  const { data, edit } = useApp(), p = data.personal, { feed } = useFeed(), [open, set] = useState(''), [choose, pick] = useState(false), [family, F] = useState<string[]>([]), [whole, all] = useState(false)
  const saved = Object.values(p.jobs).reverse().map(j => fromPosting(j, feed)), past = Object.values(p.practice).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), kind = p.preferences.kind
  const begin = (v: View | null, f = '') => { let k = ''; if (edit(d => { k = startPractice(d.personal, v, f, kind) }, '')) { pick(false); set(k) } }
  const answered = past.reduce((n, x) => n + x.items.filter(i => i.answer.trim()).length, 0)
  return <><section className="stage-card stack"><div><small>{answered ? '已经练过 ' + answered + ' 道题' : '面试前，先对着手机说一遍'}</small><h2>模拟一场面试</h2></div><div className="wave" aria-hidden>{[18, 34, 26, 58, 40, 76, 52, 94, 66, 44, 82, 100, 60, 36, 72, 48, 88, 56, 30, 64, 42, 24, 50, 32, 16].map((v, i) => <i key={i} style={{ '--v': v } as React.CSSProperties} />)}</div><p>一场六到十道题，按岗位方向、技能要求和你的工作年限来出。可以口述，不用打字。</p><button className="btn" onClick={() => pick(true)}><Mic size={20} />开始练习</button></section>
    {past.length > 0 && <Section title="练习记录" more={past.length > 12 ? whole ? '收起' : '全部 ' + past.length + ' 场' : undefined} act={() => all(!whole)}><section className="list">{past.slice(0, whole ? 999 : 12).map(x => <Row key={x.id} icon={<Mic />} color="#7b5cf0" title={x.title} sub={localDate(x.createdAt)} value={x.items.filter(i => i.answer.trim()).length + ' / ' + x.items.length} act={() => set(x.id)} />)}</section></Section>}
    <Section title="面试前一天"><section className="list flat">{[['把职位描述读三遍', '圈出出现两次以上的词，每个词准备一个例子'], ['准备三个故事', '一个成果、一个难题、一个失败，能套进大多数问题'], ['算好薪资底线', '月薪、发几个月、公积金基数，三个数要心里有数'], ['查清楚这家公司', '在职位页的“招聘平台和口碑”里看评价和公司背景']].map(([a, b]) => <Row key={a} title={a} sub={b} />)}</section></Section>
    {choose && <Sheet title="练哪个岗位" close={() => pick(false)} tall foot={<button className="btn fill" disabled={!family.length} onClick={() => begin(null, family[0])}>按方向开始</button>}>{saved.length > 0 && <Section title="我收藏的岗位"><section className="list">{saved.slice(0, 20).map(v => <Row key={v.id} icon={<Mic />} color="#7b5cf0" title={v.title} sub={v.company} act={() => begin(v)} />)}</section></Section>}<Section title="或者只选方向"><Chips label="方向" options={families.filter(f => banks[f])} value={family} on={v => F(v.slice(-1))} /></Section></Sheet>}
    {open && <PracticeSheet id={open} close={() => set('')} />}</>
}
export function PracticeSheet({ id: key, close }: { id: string; close: () => void }) {
  const { data, edit, toast } = useApp(), s = data.personal.practice[key], [i, set] = useState(() => Math.max(0, s?.items.findIndex(x => !x.answer.trim()) ?? 0)), [text, write] = useState(s?.items[i]?.answer ?? ''), [tip, show] = useState(false), [ai, ask] = useState<'' | 'review' | 'questions'>(''), [sec, tick] = useState(0)
  useEffect(() => { tick(0); const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t) }, [i])
  if (!s) return null
  const x = s.items[i], job = s.jobId ? data.personal.jobs[s.jobId] : undefined, view = job && fromPosting(job, null)
  const store = (feedback?: string) => { if (text !== x.answer || feedback != null) return edit(d => { const t = d.personal.practice[key].items[i]; t.answer = text; if (feedback != null) t.feedback = feedback }, ''); return true }
  const move = (n: number) => { if (!store()) return; const next = i + n; if (next >= s.items.length) { toast('这一场练完了'); return close() } set(next); write(s.items[next].answer); show(false) }
  const context = (more = '') => ({ job: view ? jobText(view) : '【目标方向】' + s.title, mine: more + '\n\n【我的简历】\n' + (resumeForAi(data.personal) || '（还没有填写简历）') })
  function replace(reply: string) {
    const q = parseQuestions(reply)
    if (edit(d => { d.personal.practice[key].items = q.map(v => ({ ...v, answer: '', feedback: '' })) }, '已换成针对这个岗位的题')) { set(0); write(''); show(false); ask('') }
  }
  const fresh = s.items.every(v => !v.answer.trim()) && !text.trim()
  return <Sheet title={'第 ' + (i + 1) + ' 题，共 ' + s.items.length + ' 题'} close={() => { store(); close() }} tall foot={<>{i > 0 && <button className="btn soft" style={{ flex: '0 0 56px', padding: 0 }} aria-label="上一题" onClick={() => move(-1)}><ChevronLeft /></button>}<button className="btn fill" onClick={() => move(1)}>{i + 1 === s.items.length ? '练完了' : '下一题'}{i + 1 < s.items.length && <ChevronRight size={19} />}</button></>}>
    <div className="stepper" aria-hidden>{s.items.map((_, k) => <i key={k} className={k <= i ? 'on' : ''} />)}</div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span className="tag violet">{x.topic}</span><span className="note num" style={{ display: 'flex', gap: 5, alignItems: 'center', color: sec > 120 ? 'var(--amber)' : undefined }}><Clock size={15} />{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span></div>
    <p className="quote">{x.q}</p>
    {tip ? <section className="card stack tight"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Lightbulb size={19} color="var(--amber)" />怎么答</h3><p className="muted">{x.tip}</p></section> : <button className="more" style={{ gap: 6 }} onClick={() => show(true)}><Lightbulb size={17} />没思路，看提示</button>}
    <Field name="你的回答" area rows={7} value={text} on={write} placeholder="点一下键盘上的麦克风，直接说出来。一到两分钟为宜。" />
    <div className="actions"><button className="btn small soft" disabled={text.trim().length < 10} onClick={() => { if (text.length > 5000) return toast('回答超过 5,000 字了，先精简到一两分钟能说完', true); if (store()) ask('review') }}><Sparkles size={17} />AI 点评</button>{fresh && <button className="btn small soft" onClick={() => ask('questions')}><Sparkles size={17} />让 AI 按岗位出题</button>}</div>
    {x.feedback && !ai && <AiText text={x.feedback} />}
    {ai === 'review' && <AiSheet title="AI 点评" system={prompts.feedback} make={() => context('\n\n【面试题】\n' + x.q + '\n\n【我的回答】\n' + text)} done={t => store(t)} close={() => ask('')} />}
    {ai === 'questions' && <AiSheet title="按岗位出题" system={prompts.questions} make={() => context()} done={replace} render={() => <p className="muted" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LoaderCircle className="spin" size={20} />正在出题</p>} close={() => ask('')} />}
  </Sheet>
}

/* —— 简历 —— */
const labels: Record<keyof Body, string> = { name: '姓名', phone: '电话', email: '邮箱', city: '所在城市', role: '求职意向', school: '毕业院校', education: '教育背景', company: '最近任职公司', work: '工作或实习经历', projects: '项目经历', skills: '专业技能', awards: '证书与成果', summary: '自我评价', more: '其他个人信息' }
const long = ['education', 'work', 'projects', 'skills', 'awards', 'summary'] as const
export const resumeRate = (b?: Body) => b ? Math.round((['name', 'role', 'education', 'work', 'projects', 'skills'] as const).filter(k => b[k].trim()).length / 6 * 100) : 0
function Resumes() {
  const { data, edit, toast } = useApp(), p = data.personal, active = p.preferences.activeResumeId, [draft, set] = useState<{ key: string; label: string; body: Body } | null>(null), [history, H] = useState(''), [, again] = useState(0), [studio, S] = useState<{ id: string; veiled?: boolean } | null>(null), [hide, V] = useState('')
  const open = (key = '', rev = '') => { const r = p.resumes[key], v = p.revisions[rev || r?.headRevisionId]; set({ key, label: r?.label ?? (active ? '新简历' : '主简历'), body: v?.body ?? emptyBody() }) }
  const list = Object.values(p.resumes)
  // 每份简历还差几项没隐去。只在本机算
  const waits = useMemo(() => new Map(Object.values(p.resumes).map(r => { try { return [r.id, veil(p.revisions[r.headRevisionId].body, data.settings.privacy, Object.values(p.revisions).map(v => v.body)).left] as const } catch { return [r.id, 1] as const } })), [p.resumes, p.revisions, data.settings.privacy])
  function remove(k: string) {
    const used = Object.values(p.applications).filter(a => a.submittedRevisionId && p.revisions[a.submittedRevisionId]?.resumeId === k).length
    if (!confirm('删除“' + p.resumes[k].label + '”和它的全部历史版本？不能恢复。' + (used ? '有 ' + used + ' 条投递用过它，投递记录会保留，只是看不到当时投的是哪一版。' : ''))) return
    drop('resume_' + k); edit(d => { removeResume(d.personal, k) }, '简历已删除')
  }
  // 上次没保存就关掉或被系统回收的内容
  const left = [...list.map(r => r.id), ''].filter(k => peek('resume_' + k))
  return <>{left.length > 0 && <section className="list">{left.map(k => <Row key={k} icon={<NotebookPen />} color="#dd8408" title={k ? '“' + p.resumes[k].label + '”有没保存的修改' : '有一份没保存的新简历'} sub="点开接着写" act={() => open(k)} />)}</section>}
    {!list.length ? <Empty icon={<FileText size={34} />} title="先放一份简历进来" action={<button className="btn fill" onClick={() => open()}><Plus size={20} />新建或导入</button>}>支持 PDF、Word 和文本。只在这台设备上解析和保存，不会上传到 GitHub 或任何服务器。</Empty> : <Section title="我的简历" more="新建" act={() => open()}>{list.map(r => {
    const v = p.revisions[r.headRevisionId], skills = skillsOf([v.body.skills, v.body.work, v.body.projects].join('\n')), rate = resumeRate(v.body)
    return <article className="card stack tight" key={r.id}><div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><span className="ring num" style={{ '--v': rate, '--s': '52px' } as React.CSSProperties}>{rate}</span><div style={{ flex: 1, minWidth: 0 }}><h3 className="clamp1">{r.label}</h3><p className="note">{[v.body.role, localDate(v.createdAt) + ' 保存'].filter(Boolean).join(' · ')}</p></div>{active === r.id ? <span className="tag green">主简历</span> : <button className="pill" onClick={() => edit(d => { d.personal.preferences.activeResumeId = r.id }, '已设为主简历')}>设为主简历</button>}</div>
      {skills.length > 0 ? <div className="tags">{skills.slice(0, 14).map(s => <span className="tag" key={s}>{s}</span>)}</div> : <p className="note">还没识别到技能词，把会的工具、方法、标准写进“专业技能”。</p>}
      <button className={'guardline' + (waits.get(r.id) ? '' : ' ok')} onClick={() => V(r.id)}>{waits.get(r.id) ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}<span><b>{waits.get(r.id) ? '还有 ' + waits.get(r.id) + ' 项个人信息没隐去' : '隐私版已就绪'}</b><small>{waits.get(r.id) ? '处理完，AI 才能读这份简历' : 'AI 只读隐私版，读不到真实信息'}</small></span><ChevronRight size={18} /></button>
      <div className="actions"><button className="btn small soft" onClick={() => open(r.id)}>编辑</button><button className="btn small fill" onClick={() => S({ id: r.id })}>选模板导出</button></div>
      <div className="actions quiet"><button className="more" onClick={() => H(r.id)}>历史版本</button><button className="more" aria-label={'删除 ' + r.label} onClick={() => remove(r.id)}><Trash2 size={16} />删除</button></div></article>
  })}<p className="note" style={{ display: 'flex', gap: 7 }}><EyeOff size={16} style={{ marginTop: 2 }} />简历只存在这台设备的浏览器里。GitHub 仓库只有程序代码和公开岗位，没有任何人的资料；换手机前记得到“我的”里备份。</p></Section>}
    {history && <Sheet title="历史版本" close={() => H('')}><p className="note">选一版查看，保存后会成为新的当前版本，旧版不会丢。</p><section className="list flat">{Object.values(p.revisions).filter(v => v.resumeId === history).reverse().map((v, i) => <Row key={v.id} title={localDate(v.createdAt)} sub={v.body.role || v.body.name} value={i ? undefined : '当前'} act={() => { H(''); open(history, v.id) }} />)}</section></Sheet>}
    {studio && p.resumes[studio.id] && <Suspense fallback={null}><Studio key={studio.id + !!studio.veiled} id={studio.id} body={p.revisions[p.resumes[studio.id].headRevisionId].body} veiled={studio.veiled} close={() => S(null)} guard={() => V(studio.id)} /></Suspense>}
    {hide && p.resumes[hide] && <VeilSheet body={p.revisions[p.resumes[hide].headRevisionId].body} close={() => V('')} look={studio ? undefined : () => S({ id: hide, veiled: true })} />}
    {draft && <ResumeSheet draft={draft} close={() => { set(null); setTimeout(() => again(n => n + 1), 30) }} />}</>
}
/** 把一份简历做成隐私版：一键换成 XXX，或逐项填虚构内容。AI 和发给别人看的，用的都是这一版。 */
function VeilSheet({ body, close, look }: { body: Body; close: () => void; look?: () => void }) {
  const input = useMemo(() => ({ job: '', mine: wholeText(body) }), [body]), g = useGuard(input, true), left = g.r?.left ?? 1
  return <Sheet title="隐私版" close={() => { g.flush(); close() }} tall foot={look ? <Done disabled={left > 0} act={() => { g.flush(); look() }}>{left ? '还有 ' + left + ' 项没处理' : '看排版，或导出隐私版'}</Done> : <Done disabled={left > 0} act={() => g.flush()}>{left ? '还有 ' + left + ' 项没处理' : '好了'}</Done>}>
    <section className="card stack tight"><h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}><ShieldCheck size={20} color="var(--green)" />原件不变，另做一份隐去个人信息的</h3><p className="note">姓名、电话、邮箱、学校、籍贯、公司这些，可以一键换成 XXX，也可以自己填虚构的内容。AI 只会读到这一版，原来的内容留在这台设备上。</p></section>
    <GuardList g={g} /><GuardText g={g} title="隐私版全文" /></Sheet>
}
function ResumeSheet({ draft, close }: { draft: { key: string; label: string; body: Body }; close: () => void }) {
  const { edit, toast } = useApp(), k = useKept('resume_' + draft.key, { label: draft.label, body: draft.body }), { label, body: b } = k.value, L = (label: string) => k.set({ label, body: b }), B = (body: Body) => k.set({ label, body }), [busy, work] = useState(false), skills = useMemo(() => skillsOf([b.skills, b.work, b.projects].join('\n')), [b])
  async function load(f: File) {
    work(true)
    try { const s = (await extract(f)).trim(); if (!s) throw Error('没读到文字，可能是扫描件，请手动填写'); if (s.length > 55000) throw Error('文件太长，请分段填写'); B(parse(s)); toast('已填好，请逐项核对。原文件没有保存，也没有上传') } catch (e) { const m = (e as Error).message; toast(/[\u4e00-\u9fa5]/.test(m) ? m : '读取失败，文件可能损坏或有密码', true) } finally { work(false) }
  }
  function save() {
    if (!Object.values(b).some(s => s.trim())) { toast('还没有填内容', true); return false }
    const ok = edit(d => { const p = d.personal, k = draft.key || id(), v = id(); p.revisions[v] = { id: v, resumeId: k, createdAt: now(), body: b }; p.resumes[k] = { id: k, label: label.trim() || '简历', headRevisionId: v }; p.preferences.activeResumeId ||= k }, '简历已保存')
    if (ok) k.clear()
    return ok
  }
  const F = (k: keyof Body, area = false) => <Field key={k} name={labels[k]} area={area} rows={5} value={b[k]} on={s => B({ ...b, [k]: s })} />
  return <Sheet title={draft.key ? '编辑简历' : '新建简历'} close={close} tall foot={<Done act={save}>保存</Done>}>
    <Again k={k} />
    <label className="btn soft wide" aria-busy={busy}>{busy ? <LoaderCircle className="spin" size={20} /> : <Upload size={20} />}{busy ? '正在读取' : '从文件导入（PDF、Word、文本）'}<input type="file" className="vh" disabled={busy} accept=".pdf,.docx,.txt,.md" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} /></label>
    <section className="card stack"><Field name="这份简历叫什么" value={label} on={L} /><div className="two">{F('name')}{F('role')}</div><div className="two">{F('phone')}{F('city')}</div>{F('email')}<div className="two">{F('school')}{F('company')}</div><Field name="其他个人信息" area rows={3} value={b.more} on={s => B({ ...b, more: s })} placeholder={'籍贯：江苏常州\n出生年月：1998.05\n政治面貌：共青团员'} hint="一行一条。不给 AI，也默认不写进导出的简历，投国企时可以在导出页打开。" /></section>
    <section className="card stack">{long.map(k => F(k, true))}{skills.length > 0 && <div><p className="note" style={{ marginBottom: 8 }}>识别到的技能，会用来算匹配度：</p><div className="tags">{skills.map(s => <span className="tag green" key={s}>{s}</span>)}</div></div>}</section></Sheet>
}
