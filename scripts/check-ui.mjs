// 端到端界面检查：npm run build 之后运行。用临时浏览器和合成数据，不访问外网。
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
const base = '/interview-prep-app/', port = 4189, url = 'http://127.0.0.1:' + port + base
const server = await preview({ configFile: false, base, build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port, strictPort: true } })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' })
const bad = [], outside = []
const watch = p => { p.on('pageerror', e => bad.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|INTERNET_DISCONNECTED/.test(m.text()) && bad.push(m.text())); p.on('request', r => { if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):/.test(r.url())) outside.push(r.url()) }); p.on('dialog', d => d.accept()); p.setDefaultTimeout(8000) }
const step = async (name, fn) => { await fn(); console.log('通过', name) }
try {
  for (const [w, h, scale] of [[360, 740, 100], [390, 844, 100], [402, 874, 135], [440, 956, 100], [956, 440, 100], [768, 1024, 100], [1024, 768, 100], [1440, 900, 100], [1920, 1080, 100]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, serviceWorkers: 'block', locale: 'zh-CN' }), p = await c.newPage(); watch(p)
    for (const theme of ['light', 'dark']) {
      await p.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      for (const r of ['today', 'jobs', 'track', 'prep', 'prep/resume', 'me', 'me/goal', 'me/ai', 'me/search', 'me/privacy', 'me/words', 'me/look', 'me/backup', 'me/install', 'me/about']) {
        await p.goto(url + '#/' + r); await p.waitForTimeout(120)
        await p.evaluate(s => { document.documentElement.style.fontSize = s + '%' }, scale)
        const g = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme, cut: [...document.querySelectorAll('.btn,.chip,.pill,.tag,.trio b,.facts b')].filter(x => x.scrollWidth > x.clientWidth + 2).map(x => x.innerText), small: [...document.querySelectorAll('button,a')].filter(x => x.offsetWidth && !x.closest('[inert]')).filter(x => { const a = getComputedStyle(x, '::after'), e = a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -2 * parseFloat(a.top || 0)) : 0; return x.offsetHeight + e < 43 }).map(x => x.innerText || x.ariaLabel) }))
        assert(g.over <= 0 && !g.cut.length && !g.small.length && g.theme === theme, JSON.stringify({ w, h, r, ...g }))
      }
    }
    await c.close()
  }
  console.log('通过 9 种尺寸 × 深浅主题 × 15 个页面：无横向溢出、无截断、触控区不小于 43px')

  const ctx = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', acceptDownloads: true, reducedMotion: 'reduce' })
  const p = await ctx.newPage(); watch(p)
  const go = async r => { await p.goto(url + '#/' + r); await p.waitForTimeout(200) }, btn = n => p.getByRole('button', { name: n, exact: true }), close = async () => { await btn('关闭').last().click(); await p.waitForTimeout(80) }
  const data = () => p.evaluate(() => { const P = 'career_atelier_v1_', root = JSON.parse(localStorage[P + 'root']), o = {}; for (const [k, g] of Object.entries(root.refs)) o[k] = JSON.parse(localStorage[P + k + '_' + g]).data; return o })
  await go('today'); await p.evaluate(async () => { await navigator.serviceWorker.ready }); await p.reload(); await p.waitForTimeout(500)
  await step('设置目标，岗位按匹配度排序', async () => {
    await go('me/goal'); await p.getByLabel('想做什么岗位').fill('工艺工程师、'); await p.getByLabel('想去哪些城市').fill('常州、'); await btn('社招').click(); await btn('保存').click()
    await go('jobs'); await p.getByText('按匹配度').waitFor()
    const v = await p.locator('.job .ring').evaluateAll(a => a.map(x => +x.innerText)); assert(v.length >= 40 && v.every((x, i) => !i || v[i - 1] >= x - 15) && v[0] >= 60)
  })
  await step('搜索与筛选', async () => {
    await p.getByLabel('搜索职位').fill('卷绕'); await p.waitForTimeout(300)
    assert((await p.locator('.job h3, .job .t b').allInnerTexts()).length > 0)
    await p.getByLabel('清空').click(); await btn('校招').click(); await p.waitForTimeout(300)
    assert((await p.locator('.job').first().innerText()).includes('校招')); await btn('校招').click()
  })
  let title
  await step('收藏、记录投递、安排面试', async () => {
    await p.locator('.job').first().click(); title = await p.locator('.sheet .hero h1').innerText()
    const link = await p.getByRole('link', { name: /去官网投递/ }).getAttribute('href'); assert.match(link, /^https:\/\/([a-z0-9-]+\.zhiye\.com\/(social|campus|intern)\/detail\?jobAdId=[0-9a-f-]{36}|careers\.tencent\.com\/)/)
    await btn('收藏').click(); await p.getByText('记录投递').click(); await p.getByRole('radio', { name: '一面' }).click(); await p.getByLabel('时间', { exact: true }).fill('2030-01-06T14:00'); await btn('保存').click(); await p.waitForTimeout(100); await close()
    const d = await data(), a = Object.values(d.personal_applications)[0]; assert.equal(a.stage, 'first'); assert.equal(Object.values(d.personal_agenda)[0].startAt, '2030-01-06T06:00:00.000Z')
    await go('track'); await p.getByText(title).first().waitFor(); await p.getByLabel('加入手机日历').waitFor()
  })
  await step('新建简历并练习面试，答案保存', async () => {
    await go('prep/resume'); await p.getByRole('button', { name: '新建或导入' }).click()
    await p.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('姓名：小林\n工作经历\n负责涂布，做过 DOE\n专业技能\nFMEA、SPC') }); await p.waitForTimeout(200)
    assert.equal(await p.getByLabel('姓名').inputValue(), '小林'); await btn('保存').click(); await p.getByText('主简历').first().waitFor()
    await go('prep'); await p.getByRole('button', { name: '开始练习' }).click(); await p.locator('.sheet .row').first().click(); await p.getByLabel('你的回答').fill('我负责涂布工序三年'); await p.getByRole('button', { name: '下一题' }).click(); await close()
    assert.equal(Object.values((await data()).personal_practice)[0].items[0].answer, '我负责涂布工序三年')
  })
  await step('没有密钥时，AI 功能引导去设置而不是报错', async () => { await go('jobs'); await p.locator('.job').first().click(); await p.getByText('AI 看看简历怎么改').click(); await p.getByText('先接上 AI 助手').waitFor(); await close(); await close() })
  await step('AI 改简历：没处理完发不出去，点词可加，发出的与看到的一致，回答换回真名', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const sent = [], b = n => q.getByRole('button', { name: n, exact: true }), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    let answer = '匹配点\n周明远在江城电池制造厂做过涂布'
    await c.route('https://api.deepseek.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent.push(r.request().postDataJSON()); return r.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: 'data: ' + JSON.stringify({ choices: [{ delta: { content: answer } }] }) + '\n\ndata: [DONE]\n\n' }) })
    await q.goto(url + '#/me/ai'); await q.getByLabel('DeepSeek 密钥').fill('k-' + 'x'.repeat(20)); await b('保存').click(); await q.waitForTimeout(100)
    await q.goto(url + '#/prep/resume'); await q.getByRole('button', { name: '新建或导入' }).click(); await q.getByLabel('工作或实习经历').fill('王小样\n男 | 共青团员\n2024.07-2024.09 国轩高科 工艺实习生\n负责涂布，绰号大鹏鸟，推动鲲鹏线爬坡'); await b('保存').click(); await q.waitForTimeout(100)
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByText('AI 看看简历怎么改').click()
    const foot = q.locator('.sheet').last().locator('.foot .btn')
    assert.equal(await foot.innerText(), '还有 4 项没处理'); assert(await foot.isDisabled())
    await q.getByLabel('把 王小样 换成').fill('周明远'); await q.getByLabel('把 国轩高科 换成').fill('国轩高科二厂'); assert(await q.getByText('替代内容里还有原来的词').isVisible()); await q.getByLabel('把 国轩高科 换成').fill('江城电池制造厂')
    await q.locator('.decide', { hasText: '性别' }).getByText('删掉').click(); await q.locator('.decide', { hasText: '政治面貌' }).getByText('不是隐私，照发').click()
    assert.equal(await foot.innerText(), '发送给 DeepSeek')
    // 点全文里的词，往后多选，直接删掉
    const spot = await q.evaluate(() => { for (const el of document.querySelectorAll('.outgoing span')) { const t = el.firstChild, at = t?.data.indexOf('鲲鹏') ?? -1; if (at < 0) continue; const r = document.createRange(); r.setStart(t, at); r.setEnd(t, at + 1); r.startContainer.parentElement.scrollIntoView({ block: 'center' }); const box = r.getBoundingClientRect(); return [box.x + 3, box.y + box.height / 2] } })
    await q.mouse.click(...spot); const word = q.locator('.sheet').last().locator('.quote'); await word.waitFor()
    for (let k = 0; k < 6 && !(await word.innerText()).startsWith('鲲鹏线'); k++) await q.getByText('往后多选').click()
    assert((await word.innerText()).startsWith('鲲鹏线')); await q.locator('.sheet').last().locator('.foot').getByText('删掉').click(); await q.waitForTimeout(450)
    assert.equal(sent.length, 0)
    const shown = await q.locator('.outgoing').evaluate(e => e.textContent); await foot.click(); await q.getByText('王小样在国轩高科做过涂布').waitFor()
    assert.equal(sent.length, 1); assert.equal(sent[0].messages[1].content, shown); assert(!/王小样|国轩|鲲鹏线/.test(JSON.stringify(sent[0]))); assert(shown.includes('周明远') && shown.includes('共青团员'))
    await b('关闭').last().click(); await q.waitForTimeout(450)
    // 填过的会记住；AI 改写替代词时要提醒
    answer = '匹配点\n你在江城电池制造公司做过涂布'; await q.getByText('AI 看看简历怎么改').click(); assert.equal(await foot.innerText(), '发送给 DeepSeek'); await foot.click(); await q.getByText('有替代词没能换回来').waitFor(); await b('关闭').last().click(); await q.waitForTimeout(450); await b('关闭').last().click()
    // 出题也走同一流程
    answer = '[{"q":"讲讲你在江城电池制造厂的涂布经历","topic":"简历","tip":"说清楚做了什么"}]'; await q.goto(url + '#/prep'); await q.getByRole('button', { name: '开始练习' }).click(); await q.locator('.sheet .chip').first().click(); await q.getByText('按方向开始').click(); await q.getByText('让 AI 按岗位出题').click(); await q.locator('.outgoing').waitFor(); assert.equal(sent.length, 2); await foot.click(); await q.getByText('讲讲你在国轩高科的涂布经历').waitFor(); assert.equal(sent.length, 3)
    // 页面安全策略：连不到名单之外的地址
    assert.equal(await q.evaluate(() => fetch('https://example.com/').then(() => 'ok', () => 'blocked')), 'blocked')
    for (let k = bad.length; k--;) if (/Content Security Policy|example\.com/.test(bad[k])) bad.splice(k, 1); for (let k = outside.length; k--;) if (/^https:\/\/api\.deepseek\.com\//.test(outside[k])) outside.splice(k, 1)
    await c.close()
  })
  await step('手动添加岗位', async () => { await go('track'); await p.getByLabel('手动添加岗位').click(); await p.getByLabel('企业').fill('宁德时代'); await p.getByLabel('岗位名称').fill('卷绕工程师'); await btn('添加').click(); await p.getByText('宁德时代').first().waitFor() })
  await step('导出备份、清空、恢复后一致', async () => {
    await go('me/backup'); const before = await data(); const [d] = await Promise.all([p.waitForEvent('download'), p.getByText('导出备份').click()]), file = await d.path()
    assert(!/credential/.test(readFileSync(file, 'utf8')))
    await go('me/about'); await p.getByText('清空这台设备上的资料').click(); await p.getByText('确认清空，不能恢复').click(); await p.waitForTimeout(600); assert.equal(await p.evaluate(() => localStorage.career_atelier_v1_root), undefined)
    await go('me/backup'); await p.locator('input[type=file]').setInputFiles(file); await p.getByText('用备份替换现在的资料').click(); await p.waitForTimeout(200); assert.deepEqual(await data(), before)
  })
  await step('断网也能打开，岗位用上次的', async () => { await go('jobs'); await p.locator('.job').first().waitFor(); await ctx.setOffline(true); await p.reload(); await p.locator('.job').first().waitFor(); await ctx.setOffline(false) })
  await step('弹层下拉关闭、标签栏拖动切换', async () => {
    await go('me/look'); const b = await p.locator('.bar').boundingBox(); await p.mouse.move(220, b.y + 12); await p.mouse.down(); await p.mouse.move(220, b.y + 220, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200); assert.equal(await p.locator('.sheet').count(), 0)
    const t = await p.locator('.tabbar').boundingBox(); await p.mouse.move(t.x + t.width - 40, t.y + 30); await p.mouse.down(); await p.mouse.move(t.x + 40, t.y + 30, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => location.hash), '#/today')
  })
  await step('旧版地址仍能打开', async () => { for (const [a, b] of [['resumes', '准备'], ['practice', '准备'], ['settings', '我的'], ['jobs/pipeline', '投递'], ['jobs/monitor', '职位']]) { await go(a); assert.equal(await p.locator('h1').first().innerText(), b) } })
  assert.deepEqual(bad, []); assert.deepEqual(outside, []); console.log('全部通过，没有页面报错，没有访问外网')
} finally { await browser.close(); await server.close() }
process.exit(0)
