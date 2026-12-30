import baseline from '../data/company_directory.json' with {type:'json'}
import domestic from '../data/domestic.json' with {type:'json'}
// 同一集团的国轩高科和美国招聘板仅保留国内入口，避免重复预算。
export const companies=[...domestic,...baseline.filter(c=>c.id!=='gotion')]
export const routes=[...baseline,...domestic].filter(c=>c.ats==='beisen')
