export const key='BRAVE_API_KEY'
export function plan(query,k){
 return ['https://api.search.brave.com/res/v1/web/search?count=10&q='+encodeURIComponent(query),{headers:{'X-Subscription-Token':k}}]
}
export const items=x=>x.web?.results
