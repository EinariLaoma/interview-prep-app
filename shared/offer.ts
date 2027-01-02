import {z} from 'zod'
const number=(max:number)=>z.number().min(0).max(max).optional()
const cash=z.number().int().min(0).max(1e11).optional()
export const offerSchema=z.object({
 id:z.string().min(1),jobId:z.string().min(1),applicationId:z.string().optional(),
 kind:z.enum(['estimate','confirmed']),currency:z.enum(['CNY','USD','HKD','EUR']),label:z.string().trim().min(1).max(100),
 monthlySalaryMinor:cash,guaranteedMonths:number(36),extraAnnualBonusMinor:cash,annualSubsidyMinor:cash,
 fundBaseMinor:cash,socialBaseMinor:cash,employerFundRate:number(1),fundMonths:number(12),daysPerYear:number(366),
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

/** 居民个人综合所得年度税率表：[上限, 税率, 速算扣除数]，单位元。个人所得税法附表一。 */
const brackets=[[36000,.03,0],[144000,.1,2520],[300000,.2,16920],[420000,.25,31920],[660000,.3,52920],[960000,.35,85920],[Infinity,.45,181920]] as const
const yearTax=(x:number)=>{if(x<=0)return 0;const b=brackets.find(b=>x<=b[0])!;return x*b[1]-b[2]}
/** 年终奖单独计税：按奖金除以 12 找档，用月度速算扣除数（年度的十二分之一）。执行到 2027 年底。 */
const bonusTax=(x:number)=>{if(x<=0)return 0;const b=brackets.find(b=>x<=b[0])!;return x*b[1]-b[2]/12}
/** 个人社保合计：养老 8% + 医疗 2% + 失业 0.5%，多数城市如此，少数城市略有出入。 */
export const socialRate=.105
/**
 * 税后到手估算，单位分。没算专项附加扣除（房租、赡养老人等），所以实际多半会比这个高一点。
 * 公积金按填写的基数算，没填就按月薪；社保基数没填就跟公积金基数一样。
 * 个人公积金比例按与单位相同，最多 12%；缴几个月按填写的算，没填就跟发薪月数一样。
 */
export function takeHome(o:Offer){
 const m=o.monthlySalaryMinor
 if(o.currency!=='CNY'||!m||o.guaranteedMonths===0)return null
 const pay=m/100,base=(o.fundBaseMinor??m)/100,social=(o.socialBaseMinor??o.fundBaseMinor??m)/100*socialRate,fund=base*Math.min(.12,o.employerFundRate??0),sub=(o.annualSubsidyMinor??0)/100
 const months=Math.min(12,o.guaranteedMonths??12),bonus=Math.max(0,(o.guaranteedMonths??12)-12)*pay+(o.extraAnnualBonusMinor??0)/100
 const funds=fund*Math.min(12,o.fundMonths??months),income=(pay-social)*months-funds+sub-60000
 const apart=yearTax(income)+bonusTax(bonus),together=yearTax(income+bonus),tax=Math.min(apart,together)
 const year=(pay-social)*months-funds+sub+bonus-tax,c=(n:number)=>Math.round(n*100)
 const month=((pay-social)*months-funds+sub-yearTax(income))/months
 return {month:c(month),year:c(year),social:c(social),fund:c(fund),tax:c(tax),bonus:c(year-month*months)}
}
const units={CNY:['元','万'],USD:['美元','万美元'],HKD:['港元','万港元'],EUR:['欧元','万欧元']} as const
/** 金额一律带币种。单位是分。 */
export const money=(n:number|null,c:Offer['currency']='CNY')=>n===null||!Number.isFinite(n)?'没填全':n>=1000000?(n/1000000).toFixed(1).replace(/\.0$/,'')+' '+units[c][1]:(n/100).toLocaleString('zh-CN',{maximumFractionDigits:0})+' '+units[c][0]
/** 和现在这份工作比，涨了百分之几。两边都要有同样口径的数字、同一币种。 */
export function raise(o:Offer,present?:Offer){
 if(!present||present.currency!==o.currency)return null
 const a=calculate(o),b=calculate(present),pair=a.total!=null&&b.total!=null?[a.total,b.total]:a.cash!=null&&b.cash!=null?[a.cash,b.cash]:null
 return pair&&pair[1]>0?{rate:pair[0]/pair[1]-1,full:a.total!=null&&b.total!=null}:null
}
