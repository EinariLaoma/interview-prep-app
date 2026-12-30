export const key='EXA_API_KEY'
export function plan(query,k){
 return ['https://api.exa.ai/search',{method:'POST',headers:{'x-api-key':k,'Content-Type':'application/json'},body:JSON.stringify({query,numResults:10,type:'fast',contents:{text:false}})}]
}
export const items=x=>x.results
