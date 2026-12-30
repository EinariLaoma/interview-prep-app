import {readFileSync,readdirSync} from 'node:fs'
const root='reports/phase-0/'
for(const prefix of ['01-','02-','03-','04-']){
 const name=readdirSync(root).find(n=>n.startsWith(prefix)&&n.endsWith('.md'))
 if(!name)throw Error('缺少报告 '+prefix)
 const body=readFileSync(root+name,'utf8')
 for(const marker of ['2026-12-30','实测','限制','建议'])if(!body.includes(marker))throw Error(name+' 缺少 '+marker)
}
console.log('四份报告已核对章节。未实测项不计通过。')
