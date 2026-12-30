import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// 候选模板独立存储。没有可靠参数时用首页和复制词条，不宣称到达结果页。
const rows=[
 ['BOSS直聘','www.zhipin.com/web/geek/job?city=101280600&query=@','m.zhipin.com/'],
 ['猎聘','www.liepin.com/zhaopin/?key=@','m.liepin.com/'],
 ['智联','sou.zhaopin.com/?kw=@','m.zhaopin.com/'],
 ['51job','we.51job.com/pc/search?keyword=@','m.51job.com/'],
 ['国聘','www.iguopin.com/','www.iguopin.com/'],
 ['中国公共招聘网','job.mohrss.gov.cn/','job.mohrss.gov.cn/'],
 ['国家大学生就业服务平台','www.ncss.cn/','www.ncss.cn/'],
 ['小红书','www.xiaohongshu.com/search_result?keyword=@','www.xiaohongshu.com/search_result?keyword=@'],
 ['抖音','www.douyin.com/search/@','www.douyin.com/search/@'],
 ['B 站','search.bilibili.com/all?keyword=@','m.bilibili.com/search?keyword=@'],
 ['微博','s.weibo.com/weibo?q=@','m.weibo.cn/search?containerid=100103type%3D1%26q%3D@'],
 ['脉脉','maimai.cn/','maimai.cn/'],
 ['看准','www.kanzhun.com/','www.kanzhun.com/'],
 ['OfferShow','www.offershow.cn/','www.offershow.cn/'],
 ['知乎','www.zhihu.com/search?type=content&q=@','www.zhihu.com/search?type=content&q=@'],
 ['Reddit','www.reddit.com/search/?q=@','www.reddit.com/search/?q=@'],
 ['X','x.com/search?q=@','x.com/search?q=@'],
 ['微信公众号（搜狗微信）','weixin.sogou.com/weixin?type=2&query=@','weixin.sogou.com/weixin?type=2&query=@'],
 ['巨潮资讯','www.cninfo.com.cn/','www.cninfo.com.cn/'],
 ['企查查','www.qcc.com/web/search?key=@','www.qcc.com/'],
 ['天眼查','www.tianyancha.com/search?key=@','m.tianyancha.com/'],
 ['高校就业（清华）','career.tsinghua.edu.cn/','career.tsinghua.edu.cn/'],
 ['宣讲会（北大就业）','scc.pku.edu.cn/','scc.pku.edu.cn/'],
 ['企业招聘（宇树）','unitree.zhiye.com/social/jobs','unitree.zhiye.com/social/jobs']
]
const pairs=[]
for(const [name,pc,phone] of rows){
 for(const [device,t] of [['桌面',pc],['iPhone',phone]]){
  for(const word of ['深圳 嵌入式','深圳 C++ / 固件 & 测试#1']){
   const u=new URL('https://'+t.replace('@',encodeURIComponent(word)))
   assert(!u.username&&!u.password&&!u.hash&&u.protocol==='https:')
   if(t.includes('@'))assert(decodeURIComponent(u.href).includes(word))
   if(word==='深圳 嵌入式')pairs.push({name,device,url:u.href,mode:t.includes('@')?'候选查询':'入口 + 复制',word})
  }
 }
}
const root='reports/phase-0/'
writeFileSync(root+'matrix.json',JSON.stringify(pairs,null,2)+'\n')
console.log('模板',pairs.length,'候选查询',pairs.filter(x=>x.mode==='候选查询').length,'离线断言组',pairs.length*2)
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>职途 · 双端点按记录</title>
<style>body{font:16px/1.6 system-ui;background:#f7f6f2;color:#202823;max-width:900px;margin:24px auto;padding:0 16px}article{padding:14px 20px;background:white;border-radius:18px;margin:12px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}b{flex:1;min-width:155px}button,select,input{color:inherit;font:inherit;border:0;border-radius:12px;padding:10px;background:#e0ebe7;margin:3px}button{background:#3b6e6c;color:white}small{display:block;font-weight:400}section{position:sticky;top:0;background:#f7f6f2;padding:6px 0}*{box-sizing:border-box}body{margin:0 auto;padding:calc(16px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px))}section{top:env(safe-area-inset-top,0px);display:flex;align-items:center;flex-wrap:wrap}button,select,input{min-height:46px;max-width:calc(100% - 6px)}@media(max-width:540px){article{display:grid;grid-template-columns:1fr 1fr;padding:14px}article b,article select{grid-column:1/-1}article b{min-width:0}section span{font-size:14px}h1{font-size:25px}}@media(prefers-color-scheme:dark){body,section{background:#0f1012;color:#f1f3f1}article{background:#1a1c20}input,select{background:#283b36}button{color:#112c29;background:#99d3c6}}</style>
<h1>职途 · 零期点按记录</h1><p>iPhone 16 Pro Max 请选 iPhone 并记录 Safari 版本。<br>测试词　深圳 嵌入式　／　每端 24 项</p><p>选择设备后手动打开，返回本页记录结果。仅导出测试状态，请勿填写个人信息。关闭页面前请先保存记录。复制失败时可长按上方文字。</p>
<section><select id="device"><option>桌面</option><option>iPhone</option></select><button id="save">保存记录</button><span id="count"></span></section><input id="env" placeholder="系统 / 浏览器版本"><select id="installed"><option>App 安装情况未核实</option><option>已安装</option><option>未安装</option><option>不适用</option></select><main></main>
<script>
const pairs=${JSON.stringify(pairs)}
const choices=['未实测','结果页且保留词条','结果页丢词','仅首页','登录限制','唤起 App','不可达']
const el=id=>document.getElementById(id)
function count(){el('count').textContent=' 已记录 '+pairs.filter(p=>p.result).length+' / 48'}
function show(){
const main=document.querySelector('main');main.replaceChildren()
for(const p of pairs.filter(x=>x.device===el('device').value)){
 const a=document.createElement('article')
 a.innerHTML='<b>'+p.name+'<small>'+p.mode+'</small></b><button>复制</button><button>打开</button><select>'+choices.map(v=>'<option>'+v+'</option>').join('')+'</select>'
 a.children[1].onclick=async()=>{try{await navigator.clipboard.writeText(p.word);p.copy='成功'}catch{p.copy='需手动'}a.children[1].textContent=p.copy}
 a.children[2].onclick=()=>{p.opened=new Date().toISOString();window.open(p.url,'_blank','noopener,noreferrer')}
 const s=a.children[3];s.value=p.result||choices[0]
 s.onchange=()=>{p.result=s.selectedIndex?s.value:null;p.env=el('env').value;p.app=el('installed').value;p.at=new Date().toISOString();count()}
 main.append(a)
}
count()}
if(/iPhone/.test(navigator.userAgent))el('device').value='iPhone';el('device').onchange=show
el('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(pairs)],{type:'application/json'}));a.download='deeplinks.local.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
show()
</script></html>`
writeFileSync(root+'checklist.html',html+'\n')
