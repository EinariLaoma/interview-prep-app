import { Check } from 'lucide-react'
import { useState } from 'react'
import { Chips, Row, Section, Sheet, useApp } from './ui'
import { signItems } from './contract'
const runs = [['入职前要交钱', '培训费、服装费、保证金，不管叫什么都别交'], ['介绍你去贷款培训', '先培训后上岗、学费可以分期，多半是培训贷'], ['要银行卡密码或验证码', '发工资只需要卡号'], ['面试地点和公司地址对不上', '先在企查查核对公司名称和地址'], ['工资比同行高很多，又什么都不问', '先查清楚再去，尤其是要去外地或境外的']]
/** 签约前核对：勾选进度按岗位分开存在本机，两份合同互不影响。 */
export function SignSheet({ jobId, close }: { jobId?: string; close: () => void }) {
  const { data, edit } = useApp(), p = data.personal
  // 走到 Offer 的岗位，每个一份清单；旧版只有一份不分岗位的进度，只剩一个 Offer 时算在它头上
  const jobs = Object.values(p.applications).filter(a => a.stage === 'offer').map(a => p.jobs[a.jobId]), list = jobId && !jobs.some(j => j.id === jobId) ? [p.jobs[jobId], ...jobs] : jobs
  const [at, to] = useState(jobId ?? list[0]?.id ?? ''), key = (k: string) => at ? at + '|' + k : k, solo = list.length < 2, on = (k: string) => p.checks.includes(key(k)) || solo && p.checks.includes(k)
  const all = signItems(p.preferences.years), n = all.filter(i => on(i[0])).length, label = (j: typeof list[number]) => list.filter(x => x.company === j.company).length > 1 ? j.company + ' ' + j.title : j.company
  const clear = (c: string[], ks: string[]) => c.filter(x => !ks.some(k => x === key(k) || solo && x === k))
  const flip = (k: string) => edit(d => { const c = d.personal.checks; d.personal.checks = on(k) ? clear(c, [k]) : [...c, key(k)] }, '')
  return <Sheet title="签约前核对" close={close} tall extra={n ? <button className="icon-btn glass" aria-label="全部取消勾选" onClick={() => edit(d => { d.personal.checks = clear(d.personal.checks, all.map(i => i[0])) }, '已重新开始')}><span className="num" style={{ fontSize: '.8125rem', fontWeight: 700 }}>{n}/{all.length}</span></button> : undefined}>
    {list.length > 1 && <Chips label="核对哪一家" options={list.map(label)} value={list.filter(j => j.id === at).map(label)} on={v => { const j = list.find(j => label(j) === v.at(-1)); if (j) to(j.id) }} />}
    <p className="muted">{list.length ? '正在核对' + (p.jobs[at] ? '“' + p.jobs[at].company + '”' : '') + '。' : ''}拿到合同后逐条对照，对上一条勾一条。有对不上的，先问清楚再签。</p>
    <section className="list checks">{all.map(([k, t, s, law]) => <button key={k} className="row" role="checkbox" aria-checked={on(k)} onClick={() => flip(k)}><i className="tick"><Check size={15} strokeWidth={3} /></i><span className="t"><b>{t}</b><small>{s}{law && <em>{law}</em>}</small></span></button>)}</section>
    <Section title="遇到这些，直接走"><section className="list flat">{runs.map(([a, b]) => <Row key={a} title={a} sub={b} />)}</section></Section>
    <p className="note">工资、社保、合同方面的纠纷，可以打人社热线 12333 咨询。这里是常见条款的提醒，不是法律意见，具体以合同和当地规定为准。</p></Sheet>
}
