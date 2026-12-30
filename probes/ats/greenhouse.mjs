export function plan(t){return ['https://boards-api.greenhouse.io/v1/boards/'+t.id+'/jobs',{}]}
export function fields(x){return [x.jobs,x.meta?.total,j=>[j.id,j.title,j.absolute_url]]}
