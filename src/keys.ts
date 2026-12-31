import { P, type Data } from './storage.ts'
// 密钥只存在本机浏览器，按服务地址隔离，不进备份、不进仓库。
type Services = Data['settings']['services']
export const AI = { base: 'https://api.deepseek.com', model: 'deepseek-flash', name: 'DeepSeek' }
const searchKey = P + 'credential_search_https://api.tavily.com/search'
export const searchSecret = () => sessionStorage.getItem(searchKey) || localStorage.getItem(searchKey) || ''
export function setSearchSecret(key: string) {
  if (key && !/^tvly-[\w-]{12,}$/.test(key)) throw Error('Tavily 密钥以 tvly- 开头，请检查是否复制完整')
  for (const s of [sessionStorage, localStorage]) s.removeItem(searchKey)
  if (key) localStorage.setItem(searchKey, key)
}
export function safeBase(base: string) {
  let url: URL
  try { url = new URL(base) } catch { throw Error('服务地址格式不对') }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw Error('服务地址需要以 https:// 开头，且不带参数')
  return url.href.replace(/\/+$/, '')
}
export const endpointOf = (s: Services) => ({ base: safeBase(s.baseUrl || AI.base), model: s.model || AI.model })
const slot = (s: Services) => P + 'credential_chat_' + endpointOf(s).base
export function getSecret(s: Services) { try { return sessionStorage.getItem(slot(s)) || localStorage.getItem(slot(s)) || '' } catch { return '' } }
export function putSecret(s: Services, value: string) {
  for (const t of [sessionStorage, localStorage]) for (const k of Object.keys(t)) if (k.startsWith(P + 'credential_chat_')) t.removeItem(k)
  if (value) localStorage.setItem(slot(s), value)
}
