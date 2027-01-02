// 临时普查：企业官网上写的招聘入口在哪、用的哪种系统。只读公开页面，如实标明身份，403/429 就停。
import { readFileSync, writeFileSync } from 'node:fs'
const UA = 'ZhituJobFeed/1.0 (+https://github.com/EinariLaoma/interview-prep-app)', wait = ms => new Promise(r => setTimeout(r, ms))
async function get(url, ms = 12000) { try { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(ms) }); const b = Buffer.from(await r.arrayBuffer()); let t = b.toString('utf8'); if (/charset=["']?gb/i.test(t.slice(0, 2000))) t = new TextDecoder('gbk').decode(b); return { s: r.status, u: r.url, t } } catch (e) { return { s: 0, u: url, t: '', e: String(e.cause?.code ?? e.name) } } }
const title = t => (t.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
const ATS = /https?:\/\/[^"'\s<>\\)]*(?:zhiye\.com|mokahr\.com|jobs\.feishu\.cn|hotjob\.cn|dayee\.com|beisen\.com|zhaopin\.com|51job\.com|liepin\.com|jobs\.f\.mioffice|hcmcloud|italent|successfactors|myworkdayjobs|workday)[^"'\s<>\\)]*/gi
function links(t, base) { const o = new Map(); for (const m of t.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) { const x = m[2].replace(/<[^>]*>/g, '').trim(); if (/招聘|招贤|人才|加入|职业|诚聘|Career|Join/i.test(x) || /recruit|career|job|join|zhaopin|hr\b|talent/i.test(m[1])) try { o.set(new URL(m[1], base).href, x.slice(0, 20)) } catch {} } return [...o].filter(([u]) => /^http/.test(u)) }
const rows = readFileSync(new URL('./list.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map(l => l.split('|')), out = []
async function one([name, seg, site, slugs]) {
  const r = { name, seg, site, ats: [], own: [], beisen: [] }
  if (site) {
    let h = await get('https://' + site + '/'); if (!h.s || h.s >= 400) { const g = await get('http://' + site + '/'); if (g.s === 200) h = g }
    r.home = [h.s, h.u, title(h.t), h.e]
    const ats = new Set(h.t.match(ATS) ?? []), ls = links(h.t, h.u)
    r.own = ls.slice(0, 8)
    for (const [u] of ls.filter(([u]) => !ATS.test(u) || (ATS.lastIndex = 0)).slice(0, 3)) { await wait(400); const p = await get(u); for (const x of p.t.match(ATS) ?? []) ats.add(x); for (const [v, x] of links(p.t, p.u)) if (/社会招聘|社招|校园招聘|校招|招聘官网|投递/.test(x)) r.own.push([v, x]) }
    r.ats = [...ats].slice(0, 12); r.own = r.own.slice(0, 14)
  }
  out.push(r)
}
let next = 0
await Promise.all(Array.from({ length: 12 }, async () => { while (next < rows.length) await one(rows[next++]) }))
// 北森子域：同一家服务商，慢慢来
const hosts = []; for (const r of out) { const s = new Set((rows.find(x => x[0] === r.name)[3] ?? '').split(' ').filter(Boolean)); for (const u of r.ats) { const m = u.match(/\/\/([\w-]+)\.zhiye\.com/); if (m && m[1] !== 'www') s.add(m[1]) } for (const h of s) hosts.push([r, h]) }
let k = 0, stop = false
await Promise.all(Array.from({ length: 3 }, async () => { while (k < hosts.length && !stop) { const [r, h] = hosts[k++], p = await get('https://' + h + '.zhiye.com/', 15000); if (p.s === 403 || p.s === 429) { console.log('停', h, p.s); stop = true } const id = p.t.match(/"PortalId"\s*:\s*"([a-f0-9-]{36})"/i)?.[1]; if (p.s === 200 && new URL(p.u).host === h + '.zhiye.com') r.beisen.push([h, title(p.t), id ?? '', p.t.length]); await wait(400) } }))
writeFileSync('probe-out.json', JSON.stringify(out, null, 1)); console.log(out.length, '家，北森命中', out.filter(r => r.beisen.length).length)
