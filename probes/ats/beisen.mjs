// 门户编号来自企业公开页面，限一页，不尝试翻页。
export function plan(t,pageIndex=0){
 return [t.proof+'api/Jobad/GetJobAdPageList',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({PortalId:t.portalId,PageIndex:pageIndex,PageSize:100})}]
}
export function fields(x){
 const d=x.Data??x.data??x
 const rows=Array.isArray(d)?d:(d.List??d.list??d.JobAdList??d.JobAds??d.Items??d.Rows)
 return [rows,d.Count??d.TotalCount??d.total??x.Count,
   j=>[j.JobAdId??j.JobAdID??j.Id??j.id,j.JobAdName??j.JobName??j.Name??j.Title,j.JobAdUrl??j.Url??j.DetailUrl]]
}
