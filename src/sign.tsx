import { Check } from 'lucide-react'
import { Row, Section, Sheet, useApp } from './ui'
// 依据《劳动合同法》（2012 年修正）和《社会保险法》。条款号写在每条后面，方便对照原文。
const items: [string, string, string, string][] = [
  ['who', '签约单位就是面试的那家', '合同上的公司名对不上，或写着派遣、劳务、外包的，先问清谁发工资、谁缴社保。', ''],
  ['terms', '岗位、城市、月薪都写进了合同', '口头答应的奖金、补贴、住宿也写进去，写不进去的当作没有。', '劳动合同法第十七条'],
  ['trial', '试用期没有超长', '合同不满一年，最多一个月；一年以上不满三年，最多两个月；三年以上，最多六个月。同一家只能约定一次。', '劳动合同法第十九条'],
  ['trialpay', '试用期工资不低于约定工资的八成', '也不能低于当地最低工资。', '劳动合同法第二十条'],
  ['social', '试用期也缴社保', '单位应当在入职三十天内办理，“转正后再缴”不对。', '社会保险法第五十八条'],
  ['deposit', '没有收押金，没有扣证件', '身份证、毕业证可以看原件和复印，不能被扣下。', '劳动合同法第九条'],
  ['fine', '违约金只有两种情况', '公司出钱做了专项培训并约定服务期，或约定了竞业限制。其他名目的违约金不能约定。', '劳动合同法第二十二条至第二十五条'],
  ['paper', '一个月内签书面合同', '超过一个月没签，可以要求每月两倍工资。自己要留一份原件。', '劳动合同法第十条、第八十二条'],
  ['three', '应届生看清三方协议', '违约金数额和解约办法要写明。三方协议不是劳动合同，报到后还要再签合同。', ''],
]
const runs = [['入职前要交钱', '培训费、服装费、保证金，不管叫什么都别交'], ['介绍你去贷款培训', '先培训后上岗、学费可以分期，多半是培训贷'], ['要银行卡密码或验证码', '发工资只需要卡号'], ['面试地点和公司地址对不上', '先在企查查核对公司名称和地址'], ['工资比同行高很多，又什么都不问', '先查清楚再去，尤其是要去外地或境外的']]
/** 签约前核对：勾选进度存在本机。 */
export function SignSheet({ close }: { close: () => void }) {
  const { data, edit } = useApp(), on = data.personal.checks, n = items.filter(i => on.includes(i[0])).length
  const flip = (k: string) => edit(d => { const c = d.personal.checks; d.personal.checks = c.includes(k) ? c.filter(x => x !== k) : [...c, k] }, '')
  return <Sheet title="签约前核对" close={close} tall extra={n ? <button className="icon-btn glass" aria-label="全部取消勾选" onClick={() => edit(d => { d.personal.checks = [] }, '已重新开始')}><span className="num" style={{ fontSize: '.8125rem', fontWeight: 700 }}>{n}/{items.length}</span></button> : undefined}>
    <p className="muted">拿到合同后逐条对照，对上一条勾一条。有对不上的，先问清楚再签。</p>
    <section className="list checks">{items.map(([k, t, s, law]) => <button key={k} className="row" role="checkbox" aria-checked={on.includes(k)} onClick={() => flip(k)}><i className="tick"><Check size={15} strokeWidth={3} /></i><span className="t"><b>{t}</b><small>{s}{law && <em>{law}</em>}</small></span></button>)}</section>
    <Section title="遇到这些，直接走"><section className="list flat">{runs.map(([a, b]) => <Row key={a} title={a} sub={b} />)}</section></Section>
    <p className="note">工资、社保、合同方面的纠纷，可以打人社热线 12333 咨询。这里是常见条款的提醒，不是法律意见，具体以合同和当地规定为准。</p></Sheet>
}
