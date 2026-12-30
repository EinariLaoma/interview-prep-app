// 复用同一次授权响应，只取类型统计。
export function checkComments(items){
 const lists=items.map(x=>x.CommentInfoList).filter(Array.isArray)
 return {有精选数组:lists.length,含文本的评论数:lists.flat().filter(x=>typeof x.Content==='string').length}
}
