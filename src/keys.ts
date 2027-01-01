import { P, type Data } from './storage.ts'
// 密钥只存在本机浏览器，不进备份、不进仓库。只连 DeepSeek 和 Tavily 两个地址，页面的安全策略（index.html 的 CSP）也只放行它们。
type Services = Data['settings']['services']
export const AI = { base: 'https://api.deepseek.com', model: 'deepseek-flash', name: 'DeepSeek' }
const chatKey = P + 'credential_chat_' + AI.base, searchKey = P + 'credential_search_https://api.tavily.com/search'
export const modelOf = (s: Services) => s.model || AI.model
export function getSecret() { try { return sessionStorage.getItem(chatKey) || localStorage.getItem(chatKey) || '' } catch { return '' } }
/** 顺带清掉旧版为其他服务地址保存的密钥，那些地址已经不再支持。 */
export function putSecret(value: string) {
  for (const t of [sessionStorage, localStorage]) for (const k of Object.keys(t)) if (k.startsWith(P + 'credential_chat_')) t.removeItem(k)
  if (value) localStorage.setItem(chatKey, value)
}
export function dropOldSecrets() {
  try { for (const t of [sessionStorage, localStorage]) for (const k of Object.keys(t)) if (k.startsWith(P + 'credential_chat_') && k !== chatKey) t.removeItem(k) } catch { /* 浏览器不允许访问存储，忽略 */ }
}
export const searchSecret = () => { try { return sessionStorage.getItem(searchKey) || localStorage.getItem(searchKey) || '' } catch { return '' } }
export function setSearchSecret(key: string) {
  if (key && !/^tvly-[\w-]{12,}$/.test(key)) throw Error('Tavily 密钥以 tvly- 开头，请检查是否复制完整')
  for (const s of [sessionStorage, localStorage]) s.removeItem(searchKey)
  if (key) localStorage.setItem(searchKey, key)
}
