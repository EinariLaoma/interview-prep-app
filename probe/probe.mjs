const sites=[['calbjs','35823a61-8749-4b1c-bbc7-6dcf31cd8cbc'],['svolt','3590cd97-f20e-41df-91fb-aafbc151a6c5'],['hopewind','0d9bbdc8-234b-40a4-8cba-6121f4eb439e'],['picc',''],['cxmt','']]
const base=['Category','Kind','LocId','PostDate','Degree','YearsOfWorking','Salary'],more=[...base,'HeadCount','Org','DetailAddress','ClassificationOne','ClassificationTwo','Station','EndDate','Duty','Require']
const wait=ms=>new Promise(r=>setTimeout(r,ms))
import {readFileSync} from 'node:fs'
const all=JSON.parse(readFileSync('data/companies.json','utf8')).filter(c=>c.portalId).slice(0,200)
const pick=all.filter((_,i)=>i%7===0).slice(0,12)
for(const c of pick){for(const [n,D] of [['base',base],['more',more]]){try{const b='https://'+c.id+'.zhiye.com'
const r=await fetch(b+'/api/Jobad/GetJobAdPageList',{method:'POST',headers:{'Content-Type':'application/json',Origin:b,Referer:b+'/social/jobs','User-Agent':'ZhituJobFeed/1.0 (+https://github.com/EinariLaoma/interview-prep-app)'},body:JSON.stringify({PageIndex:0,PageSize:50,KeyWords:'',SpecialType:0,LocId:[],PortalId:c.portalId,DisplayFields:D}),signal:AbortSignal.timeout(20000)})
const d=await r.json(),L=Array.isArray(d.Data)?d.Data:d.Data?.List??[]
const fill={};for(const x of L)for(const [k,v] of Object.entries(x))if(v!=null&&v!==''&&!(Array.isArray(v)&&!v.length))fill[k]=(fill[k]??0)+1
console.log('##',c.name,n,r.status,L.length,JSON.stringify(fill));if(n==='more'&&L[0]){const x=L.find(y=>y.Duty)??L[0];console.log('   样例',JSON.stringify({Salary:[...new Set(L.map(y=>y.Salary))].slice(0,6),Head:[...new Set(L.map(y=>y.HeadCount))].slice(0,6),Org:x.Org,Addr:x.DetailAddress,C1:x.ClassificationOne,Loc:x.LocNames,Duty:String(x.Duty).slice(0,260),Require:String(x.Require).slice(0,260),avg:Math.round(L.reduce((s,y)=>s+String(y.Duty??'').length+String(y.Require??'').length,0)/L.length)}))}
}catch(e){console.log('##',c.name,n,'ERR',e.message)}await wait(500)}}
