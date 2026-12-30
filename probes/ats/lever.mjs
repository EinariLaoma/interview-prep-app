export function plan(t){return ['https://api.lever.co/v0/postings/'+t.id+'?mode=json',{}]}
// 不用一页的长度猜测全量。
export function fields(x){return [x,null,j=>[j.id,j.text,j.hostedUrl]]}
