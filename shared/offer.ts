import {z} from 'zod'
const number=(max:number)=>z.number().min(0).max(max).optional()
const cash=z.number().int().min(0).max(1e11).optional()
export const offerSchema=z.object({
 id:z.string().min(1),jobId:z.string().min(1),applicationId:z.string().optional(),
 kind:z.enum(['estimate','confirmed']),currency:z.enum(['CNY','USD','HKD','EUR']),label:z.string().trim().min(1).max(100),
 monthlySalaryMinor:cash,guaranteedMonths:number(36),extraAnnualBonusMinor:cash,annualSubsidyMinor:cash,
 fundBaseMinor:cash,employerFundRate:number(1),fundMonths:number(12),daysPerYear:number(366),
 workHoursPerDay:number(24),roundTripMinutes:number(1440),expiresOn:z.string().date().optional(),notes:z.string().max(5000)
})
export type Offer=z.infer<typeof offerSchema>
export const axisNames=['税前现金年包','单位年公积金','现金时薪','日工时','往返通勤']
export function calculate(o:Offer){
 const {monthlySalaryMinor:m,guaranteedMonths:g,extraAnnualBonusMinor:b,annualSubsidyMinor:s,fundBaseMinor:f,employerFundRate:r,fundMonths:n,daysPerYear:d,workHoursPerDay:h,roundTripMinutes:t}=o
 const cash=m!=null&&g!=null&&b!=null&&s!=null?Math.round(m*g+b+s):null
 const fund=f!=null&&r!=null&&n!=null?Math.round(f*r*n):null
 const total=cash!=null&&fund!=null?cash+fund:null
 const hourly=cash!=null&&d&&h&&t!=null?Math.round(cash/(d*(h+t/60))):null
 return {cash,fund,total,hourly,axes:[cash,fund,hourly,h??null,t??null]}
}
export function compare(list:Offer[]){
 if(new Set(list.map(o=>o.currency)).size>1)throw Error('仅比较同币种')
 const rows=list.map(calculate)
 return rows.map(({axes})=>axes.map((v,i)=>{
  const valid=rows.map(r=>r.axes[i]).filter((x):x is number=>x!==null)
  if(v==null||valid.length<2)return null
  const min=Math.min(...valid),max=Math.max(...valid)
  if(max===min)return 50
  return Math.round(100*(i<3?v-min:max-v)/(max-min))
 }))
}
