import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
// 字体是压缩过的二进制，可能碰巧命中规则，只放行和登记过的内容完全一致的文件。
const fonts=JSON.parse(readFileSync('scripts/fonts.json','utf8'))
// 只报告文件路径，禁止打印命中的片段。
let failed=false
function check(dir){
 for(const f of readdirSync(dir,{withFileTypes:true})){
  const p=join(dir,f.name)
  if(dir==='.'&&['.git','output','private','review','node_modules','tmp'].includes(f.name)) continue
  // 岗位编号是随机十六进制，会误中手机号规则；采集器已在写入前去除标题里的联系方式。
  if(f.isDirectory()&&f.name==='feed'&&['public','dist'].includes(dir)) continue
  if(f.isSymbolicLink()||/^(\.env|\.dev\.vars|\.wrangler|personal$|private$|backups$|resume$)|\.(pdf|har|docx|key|pem|log|backup\.json|local\.json)$/i.test(f.name)) {
   console.error('禁止提交',p);failed=true;continue
  }
  if(f.isDirectory()){check(p);continue}
  const body=readFileSync(p,'utf8')
  if(/(?:sk-|tvly-|AIza|gh[pousr]_|github_pat_)[\w-]{12,}|(?<!\d)1[3-9]\d{9}(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(body)){
   // PDF.js 6.5.438 内置编码数据误中正则，仅接受与核对过的上游 worker 完全一致的字节。
   const vendor=dir===join('dist','assets')&&/^pdf\.worker\.min-[\w-]+\.mjs$/.test(f.name)
   if(vendor&&createHash('sha256').update(readFileSync(p)).digest('hex')==='b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31')continue
   if(/fonts$/.test(dir)&&fonts[f.name]===createHash('sha256').update(readFileSync(p)).digest('hex'))continue
   console.error('疑似敏感内容',p);failed=true
  }
 }
}
check('.')
if(failed)process.exit(1)
console.log('公开文件静态扫描通过')
