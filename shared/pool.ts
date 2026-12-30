import extra from '../data/monitor.json' with {type:'json'}
import {companies} from './directory.ts'
export const pool=[...companies,...extra].sort((a,b)=>Number(b.industry==='新能源')-Number(a.industry==='新能源'))
