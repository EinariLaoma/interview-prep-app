import { writeFileSync } from 'node:fs'
const UA = 'ZhituJobFeed/1.0 (+https://github.com/EinariLaoma/interview-prep-app)'
const out = []
async function t(name, url, init = {}) { try { const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...init.headers }, signal: AbortSignal.timeout(15000) }); const b = await r.text(); out.push({ name, s: r.status, u: r.url, ct: r.headers.get('content-type'), n: b.length, b: b.slice(0, name.startsWith('js') ? 400 : 3500) }); return b } catch (e) { out.push({ name, e: String(e.cause?.code ?? e) }) ; return '' } }
await t('robots', 'https://wecruit.hotjob.cn/robots.txt')
const id = 'SU630487ca0dcad45aa7768a79'
const h = await t('page', 'https://wecruit.hotjob.cn/' + id + '/pb/social.html')
const srcs = [...h.matchAll(/src=["']?([^"'\s>]+\.js[^"'\s>]*)/g)].map(m => new URL(m[1], 'https://wecruit.hotjob.cn/' + id + '/pb/social.html').href)
out.push({ srcs })
for (const s of srcs.slice(0, 12)) { const b = await t('js ' + s, s); out.push({ js: s, api: [...new Set(b.match(/[\w/.]*(?:listPosition|positionInfo|getPosition|PositionList|postDetail|listPost)[\w/.?=&]*/g) ?? [])].slice(0, 20), ctx: (b.match(/.{300}listPosition.{500}/) ?? [''])[0] }) }
const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) })
for (const type of ['1', '2']) await t('list ' + type, `https://wecruit.hotjob.cn/wecruit/positionInfo/listPosition/${id}?iSaJAx=isAjax&request_locale=zh_CN`, form({ isFrompb: 'true', recruitType: type, pageSize: '3', currentPage: '1' }))
writeFileSync('probe-out.json', JSON.stringify(out, null, 1))
