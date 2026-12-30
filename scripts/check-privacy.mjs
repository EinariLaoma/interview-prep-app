import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
// 只报告文件路径，禁止打印命中的片段。
let failed=false
function check(dir){
 for(const f of readdirSync(dir,{withFileTypes:true})){
  const p=join(dir,f.name)
  if(dir==='.'&&['.git','output','private','review','node_modules','tmp'].includes(f.name)) continue
  if(f.isSymbolicLink()||/^(\.env|\.dev\.vars|\.wrangler|personal$|private$|backups$|resume$)|\.(pdf|har|docx|key|pem|log|backup\.json|local\.json)$/i.test(f.name)) {
   console.error('禁止提交',p);failed=true;continue
  }
  if(f.isDirectory()){check(p);continue}
  const body=readFileSync(p,'utf8')
  if(/(?:sk-|tvly-|AIza|gh[pousr]_|github_pat_)[\w-]{12,}|(?<!\d)1[3-9]\d{9}(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(body)){
   console.error('疑似敏感内容',p);failed=true
  }
 }
}
check('.')
if(failed)process.exit(1)
console.log('公开文件静态扫描通过')
