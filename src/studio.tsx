import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, CloudOff, FileText, LoaderCircle, ShieldAlert } from 'lucide-react'
import { gunzipSync } from 'fflate'
import { colors, compose, noChoice, templates, workedOf, type Choice } from './layout'
import { A4, openFace, type Face } from './pdf'
import { veil } from './privacy'
import { openPdf } from './resume'
import { P, type Body } from './storage'
import { Segment, Sheet, shareFile, useApp } from './ui'

/* 字体只在第一次排版时下载，之后留在本机。常用字一个文件就够，遇到生僻字再取另一个。 */
const loaded = new Map<string, Promise<Face>>(), ready = new Map<string, Face>()
async function fetchFace(k: string) {
  const path = './fonts/' + k + '.bin', c = 'caches' in window ? await caches.open(P + 'fonts').catch(() => null) : null
  let r = await c?.match(path)
  if (!r) { r = await fetch(path, { signal: AbortSignal.timeout(90000) }); if (!r.ok) throw Error('字体没下载下来'); await c?.put(path, r.clone()).catch(() => { }) }
  const b = new Uint8Array(await r.arrayBuffer()), f = openFace(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b)
  ready.set(k, f)
  return f
}
const face = (k: string) => { if (!loaded.has(k)) loaded.set(k, fetchFace(k).catch(e => { loaded.delete(k); throw e })); return loaded.get(k)! }
/** 排一版并生成 PDF。缺字时补取生僻字文件再排一次。 */
export async function typeset(b: Body, worked: boolean, o: Choice, title: string) {
  const kind = templates.find(t => t.id === o.t)?.serif ? 'serif' : 'sans', keys = ['400-a', '700-a', '400-b', '700-b'].map(s => kind + '-' + s)
  await Promise.all([face(keys[0]), face(keys[1])])
  let r = compose(b, worked, o, keys.map(k => ready.get(k)!))
  if (r.pdf.missing.size && !(ready.has(keys[2]) && ready.has(keys[3]))) { await Promise.all([face(keys[2]), face(keys[3])]); r = compose(b, worked, o, keys.map(k => ready.get(k)!)) }
  return { bytes: r.pdf.build(title), pages: r.n, missing: [...r.pdf.missing] }
}
async function paint(bytes: Uint8Array, box: HTMLElement, width: number, label: string, all: boolean, stop: () => boolean) {
  const task = await openPdf(bytes.slice())
  try {
    const doc = await task.promise, list: HTMLCanvasElement[] = []
    for (let i = 1; i <= (all ? doc.numPages : 1); i++) {
      if (stop()) return
      const page = await doc.getPage(i), c = document.createElement('canvas'), v = page.getViewport({ scale: width * Math.min(3, devicePixelRatio || 1) / A4.w })
      c.width = Math.round(v.width); c.height = Math.round(v.height)
      if (all) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', label + '第 ' + i + ' 页') }
      await page.render({ canvas: c, viewport: v }).promise
      list.push(c)
    }
    if (!stop()) box.replaceChildren(...list)
  } finally { await task.destroy() }
}
/** 缩略图用使用者自己的内容排出来，看到的就是最后的样子。一张接一张画，不抢正文的先。 */
let line = Promise.resolve()
function Thumb({ b, worked, t, on, pick }: { b: Body; worked: boolean; t: typeof templates[number]; on: boolean; pick: () => void }) {
  const box = useRef<HTMLSpanElement>(null), btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let off = false
    const stop = () => off
    line = line.then(async () => { if (off) return; const r = await typeset(b, worked, { ...noChoice, t: t.id }, ''); if (!off && box.current) await paint(r.bytes, box.current, 92, t.name, false, stop) }).catch(() => { })
    return () => { off = true }
  }, [b, worked, t])
  useEffect(() => { if (on) btn.current?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [])
  return <button ref={btn} className={'look' + (on ? ' on' : '')} aria-pressed={on} onClick={pick}><span className="paper" ref={box} aria-hidden><i /></span><b>{t.name}</b></button>
}
export default function Studio({ id: key, body, veiled: start = false, close, guard }: { id: string; body: Body; veiled?: boolean; close: () => void; guard: () => void }) {
  const { data, edit, toast } = useApp(), p = data.personal, worked = workedOf(p.preferences.years, body), saved = p.resumes[key]?.look, [o, set] = useState<Choice>({ ...noChoice, ...saved }), [veiled, V] = useState(start), box = useRef<HTMLDivElement>(null)
  const safe = useMemo(() => { try { return veil(body, data.settings.privacy, Object.values(p.revisions).map(r => r.body)) } catch { return { left: 1, items: [], body: null } } }, [body, data.settings.privacy, p.revisions])
  const shown = veiled ? safe.body : body, [made, M] = useState<{ bytes: Uint8Array; pages: number; missing: string[] } | null>(null), [error, fail] = useState(''), [again, A] = useState(0), t = templates.find(x => x.id === o.t) ?? templates[0]
  const name = (ext: string) => veiled ? '简历-隐私版.' + ext : ([body.name.trim(), body.role.trim().split(/[、,，/]/)[0], '简历'].filter(Boolean).join('-').replace(/[^\p{L}\p{N} ._-]/gu, '') || '简历') + '.' + ext
  useEffect(() => {
    let off = false
    if (!shown) { M(null); return }
    fail('')
    typeset(shown, worked, o, veiled ? '简历' : name('').slice(0, -1)).then(async r => { if (off) return; M(r); if (box.current) await paint(r.bytes, box.current, Math.min(560, box.current.clientWidth), t.name, true, () => off) }).catch(e => { if (!off) fail(/字体|fetch|network|load/i.test((e as Error).message + (e as Error).name) ? '字体没下载下来，检查网络后再试' : '排版没成功：' + (e as Error).message) })
    return () => { off = true }
  }, [shown, o, worked, again, veiled])
  const up = (x: Partial<Choice>) => { const next = { ...o, ...x }; set(next); if (p.resumes[key]) edit(d => { d.personal.resumes[key].look = next }, '') }
  async function pdf() { if (made && await shareFile(new File([made.bytes as BlobPart], name('pdf'), { type: 'application/pdf' }))) toast('已导出 ' + made.pages + ' 页 PDF') }
  async function word() { if (!shown) return; const { resumeDocx } = await import('./docx'); if (await shareFile(new File([resumeDocx(shown, worked, { color: o.color || t.color, serif: !!t.serif, center: o.t === 'song', more: o.more || o.t === 'grid' }) as BlobPart], name('docx'), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))) toast('已导出，投之前打开检查一遍排版') }
  return <Sheet title="选模板导出" close={close} tall foot={<><button className="btn soft" disabled={!shown} onClick={() => void word()}>导出 Word</button><button className="btn fill" disabled={!shown || !made || !!error} onClick={() => void pdf()}>导出 PDF</button></>}>
    <div className="looks" role="group" aria-label="模板">{templates.map(x => <Thumb key={x.id} b={shown ?? body} worked={worked} t={x} on={x.id === t.id} pick={() => up({ t: x.id, color: '' })} />)}</div>
    <section className="card stack tight"><div className="hid"><h3>{t.name}</h3><span className="note">{t.hint}</span></div>
      <div className="inks" role="group" aria-label="颜色">{colors.map(([n, c]) => <button key={c} className="ink" aria-label={n} aria-pressed={(o.color || t.color) === c} style={{ '--c': c } as React.CSSProperties} onClick={() => up({ color: c })}><Check size={18} /></button>)}</div>
      <Segment label="字号" value={String(o.size)} on={v => up({ size: +v })} options={[['-1', '紧凑'], ['0', '标准'], ['1', '舒展']]} />
      <Segment label="内容" value={veiled ? 'veil' : 'real'} on={v => V(v === 'veil')} options={[['real', '真实信息'], ['veil', '隐私版']]} />
      {body.more.trim() && o.t !== 'grid' && <button className="chip" style={{ justifySelf: 'start' }} aria-pressed={o.more} onClick={() => up({ more: !o.more })}>{o.more && <Check />}写上籍贯、出生年月等</button>}
      <p className="note">{veiled ? '隐私版适合发给别人帮忙看，不能拿去投递。' : '投递用真实信息。文件在这台设备上生成，不经过任何服务器。'}</p></section>
    {!shown ? <section className="card empty"><div className="art glass"><ShieldAlert size={32} /></div><h2>隐私版还没做好</h2><p>还有 {safe.left} 项个人信息没处理。</p><button className="btn fill" onClick={guard}>去处理</button></section>
      : error ? <section className="card empty"><div className="art glass"><CloudOff size={32} /></div><h2>{error}</h2><button className="btn fill" onClick={() => { M(null); A(n => n + 1) }}>再试一次</button></section>
        : <><div className="sheetview" ref={box} />{!made && <p className="muted" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><LoaderCircle className="spin" size={20} />正在排版，第一次要下载约 1.5 MB 字体</p>}</>}
    {made && !error && shown && <p className="note" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><FileText size={16} />共 {made.pages} 页{made.pages > 1 && !worked ? '，应届简历最好收在一页，可以试试“紧凑”或“精炼”模板' : made.pages > 2 ? '，超过两页很少有人看完，建议精简' : ''}{made.missing.length > 0 && '。“' + made.missing.join('') + '”字体里没有，请换个写法'}</p>}
  </Sheet>
}
