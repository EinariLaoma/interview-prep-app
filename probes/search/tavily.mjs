export const key='TAVILY_API_KEY'
export function plan(query,k){
 return ['https://api.tavily.com/search',{method:'POST',headers:{Authorization:'Bearer '+k,'Content-Type':'application/json'},body:JSON.stringify({query,max_results:10,search_depth:'basic',include_answer:false,include_raw_content:false,include_usage:true})}]
}
export const items=x=>x.results
