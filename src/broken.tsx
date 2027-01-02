import { useRef, useState } from 'react'
import { Download, RotateCw, Upload } from 'lucide-react'
import { decode, rawDump, rebuild } from './storage'
import { Row, shareFile } from './ui'

/** 本机资料读不出来时的出路：重试、先把原始记录留一份、再用备份重建。 */
export function Broken() {
  const file = useRef<HTMLInputElement>(null), [msg, say] = useState('')
  async function load(f: File) {
    try { const d = decode(await f.text()); if (!confirm('用这份备份重建资料？读不出来的旧记录会原样留着，不会删。')) return; rebuild(d); location.hash = '/today'; location.reload() } catch { say('这个文件不是职途的备份，或者已经损坏。原来的记录没有变。') }
  }
  return <main className="page"><header className="head"><div><h1>资料读不出来</h1><p>可能是浏览器清理过数据，或者没有保存权限。原有记录没有被改动。</p></div></header>
    <section className="list"><Row icon={<RotateCw />} title="再试一次" sub="多半是临时的，先试这个" act={() => location.reload()} /><Row icon={<Download />} color="#dd8408" title="导出原始记录" sub="先留一份底，以后也许能修复。含简历原文，别发给别人" act={() => void shareFile(new File([rawDump()], '职途原始记录.json', { type: 'application/json' })).then(ok => { if (ok) say('已导出，请确认文件存好了。') })} /><Row icon={<Upload />} color="#1fa862" title="用备份重建" sub="选一份以前导出的备份" act={() => file.current?.click()} /></section>
    <input type="file" accept=".json,application/json" className="vh" tabIndex={-1} aria-hidden ref={file} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} />{msg && <section className="card"><p role="status">{msg}</p></section>}</main>
}
