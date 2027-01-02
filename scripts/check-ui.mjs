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
      for (const r of ['today', 'jobs', 'track', 'prep', 'prep/resume', 'me', 'me/goal', 'me/ai', 'me/search', 'me/privacy', 'me/words', 'me/look', 'me/backup', 'me/install', 'me/about', 'me/skips']) {
        await p.goto(url + '#/' + r); await p.waitForTimeout(120)
        await p.evaluate(s => { document.documentElement.style.fontSize = s + '%' }, scale)
        const g = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme, cut: [...document.querySelectorAll('.btn,.chip,.pill,.tag,.voyage .go,.facts b')].filter(x => x.scrollWidth > x.clientWidth + 2).map(x => x.innerText), small: [...document.querySelectorAll('button,a')].filter(x => x.offsetWidth && !x.closest('[inert]')).filter(x => { const a = getComputedStyle(x, '::after'), e = a.content !== 'none' && a.position === 'absolute' ? Math.max(0, -2 * parseFloat(a.top || 0)) : 0; return x.offsetHeight + e < 43 }).map(x => x.innerText || x.ariaLabel) }))
        assert(g.over <= 0 && !g.cut.length && !g.small.length && g.theme === theme, JSON.stringify({ w, h, r, ...g }))
      }
    }
    await c.close()
  }
  console.log('通过 9 种尺寸 × 深浅主题 × 16 个页面：无横向溢出、无截断、触控区不小于 43px')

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
    await q.locator('.decide', { hasText: '性别' }).getByText('删掉', { exact: true }).click(); await q.locator('.decide', { hasText: '政治面貌' }).getByText('不是隐私，照发').click()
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
    answer = '匹配点\n你在江城电池制造公司做过涂布'; await q.getByText('AI 看看简历怎么改').click(); await q.getByText('王小样在国轩高科做过涂布').waitFor(); await foot.click(); assert.equal(await foot.innerText(), '发送给 DeepSeek'); await foot.click(); await q.getByText('有替代词没能换回来').waitFor(); await b('关闭').last().click(); await q.waitForTimeout(450); await b('关闭').last().click()
    // 出题也走同一流程
    answer = '[{"q":"讲讲你在江城电池制造厂的涂布经历","topic":"简历","tip":"说清楚做了什么"}]'; await q.goto(url + '#/prep'); await q.getByRole('button', { name: '开始练习' }).click(); await q.locator('.sheet .chip').first().click(); await q.getByText('按方向开始').click(); await q.getByText('让 AI 按岗位出题').click(); await q.locator('.outgoing').waitFor(); assert.equal(sent.length, 2); await foot.click(); await q.getByText('讲讲你在国轩高科的涂布经历').waitFor(); assert.equal(sent.length, 3)
    // 页面安全策略：连不到名单之外的地址
    assert.equal(await q.evaluate(() => fetch('https://example.com/').then(() => 'ok', () => 'blocked')), 'blocked')
    for (let k = bad.length; k--;) if (/Content Security Policy|example\.com/.test(bad[k])) bad.splice(k, 1); for (let k = outside.length; k--;) if (/^https:\/\/api\.deepseek\.com\//.test(outside[k])) outside.splice(k, 1)
    await c.close()
  })
  await step('没选校招就不出现校招；选了才出现，可多选', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), tags = () => q.locator('.job .tags').allInnerTexts().then(a => a.join(' '))
    await q.goto(url + '#/jobs'); await q.locator('.job').first().waitFor(); await q.getByLabel('搜索职位').fill('工程师'); await q.waitForTimeout(300); assert(/校招/.test(await tags()))
    await q.goto(url + '#/me/goal'); await q.getByLabel('想做什么岗位').fill('工艺工程师'); await b('保存').click(); await q.waitForTimeout(450)
    await q.goto(url + '#/jobs'); await q.getByText('没选校招和实习，收起').waitFor(); assert(!/校招|实习/.test(await tags()))
    await q.getByText('一起看').click(); await q.waitForTimeout(200); await q.getByText('只看符合目标的').click()
    await q.goto(url + '#/today'); await q.waitForTimeout(300); assert(!/校招|实习/.test((await q.locator('.pick').allInnerTexts()).join(' ')))
    await q.goto(url + '#/me/goal'); await b('校招').click(); await b('实习').click(); await b('保存').click(); await q.waitForTimeout(450); await q.goto(url + '#/jobs'); await q.getByText('只看校招、实习').waitFor(); assert(!/社招/.test(await tags())); await c.close()
  })
  await step('岗位详情有要求和职责；企业调研手动触发，结论带来源，对不上的去掉', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, asked = [], sent = []
    let name = ''
    await c.route('https://api.tavily.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); const x = r.request().postDataJSON(); asked.push(x); const k = asked.length; return r.fulfill({ headers: cors, json: { results: x.include_domains ? [{ title: '工艺工程师', content: '工艺工程师 岗位', raw_content: '工作地点：常州\n薪资 10K-15K/月\n岗位职责：\n负责涂布\n任职要求：\n本科，3年以上工作经验', url: 'https://' + x.include_domains[0] + '/job/1' }, { title: '2027届校招 工艺工程师', content: '校园招聘', url: 'https://' + x.include_domains[0] + '/job/2' }] : [{ title: name + '怎么样', content: '工艺岗月薪 8000-12000 元，有人说加班多', url: 'https://src.example/' + k }, { title: '别家', content: '月薪 99999 元', url: 'https://other.example/' + k }] } }) })
    await c.route('https://api.deepseek.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); sent.push(r.request().postDataJSON()); return r.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: 'data: ' + JSON.stringify({ choices: [{ delta: { content: JSON.stringify({ sum: '加班偏多', pay: [{ t: '工艺岗月薪 8000-12000 元', s: [1] }, { t: '月薪 99999 元', s: [1] }], bad: [{ t: '有人说加班多', s: [2] }] }) } }] }) + '\n\ndata: [DONE]\n\n' }) })
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByText('任职要求', { exact: true }).waitFor(); await q.getByText('岗位职责', { exact: true }).waitFor(); await q.getByText('部门', { exact: true }).waitFor()
    name = await q.locator('.sheet .bar h2').innerText(); await q.getByText('调研这家企业').click(); await q.getByText('去填写搜索密钥').waitFor(); assert.equal(asked.length, 0)
    await q.goto(url + '#/me/search'); await q.getByLabel('Tavily 密钥').fill('tvly-' + 'x'.repeat(20)); await b('保存').click(); await q.waitForTimeout(450); await q.goto(url + '#/me/ai'); await q.getByLabel('DeepSeek 密钥').fill('k-' + 'x'.repeat(20)); await b('保存').click(); await q.waitForTimeout(450)
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByText('调研这家企业').click(); await q.waitForTimeout(200); assert.equal(asked.length, 0)
    await b('开始调研').click(); await q.getByText('工艺岗月薪 8000-12000 元').first().waitFor(); assert.equal(asked.length, 5); assert.equal(sent.length, 1); assert(!/99999/.test(sent[0].messages[1].content)); assert.equal(await q.getByText('月薪 99999 元').count(), 0); await q.getByText('有 1 条和来源对不上').waitFor(); assert.equal(await q.locator('.refs a').first().getAttribute('href'), 'https://src.example/1')
    await b('关闭').last().click(); await q.waitForTimeout(450); await q.getByText('已调研过，点开查看').waitFor(); await b('关闭').last().click(); await q.waitForTimeout(450)
    // 全网搜索结果：能看到城市、薪资、要求；没选校招的收起
    await q.goto(url + '#/me/goal'); await q.getByLabel('想做什么岗位').fill('工艺工程师'); await b('保存').click(); await q.waitForTimeout(450); await q.goto(url + '#/jobs'); await q.getByLabel('更多找岗位的方式').click(); await q.getByText('用搜索引擎补充没接入的企业').click(); await b('搜索').click(); await q.locator('.row.hit').first().waitFor(); await q.waitForTimeout(300)
    const hit = await q.locator('.row.hit').first().innerText(); assert(/常州/.test(hit) && /10–15K\/月/.test(hit) && /本科/.test(hit) && /3 年起/.test(hit), hit); await q.getByText('收起 3 条').waitFor()
    await q.locator('.row.hit').first().click(); await q.getByText('任职要求', { exact: true }).waitFor(); await q.getByText('加到我的岗位').click(); assert.equal(await q.getByLabel('城市').last().inputValue(), '常州')
    for (let k = outside.length; k--;) if (/^https:\/\/api\.(deepseek|tavily)\.com\//.test(outside[k])) outside.splice(k, 1)
    await c.close()
  })
  await step('排除岗位和企业、避开倒班、订阅搜索、看过标记', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), total = async () => +(await q.locator('h2.num').first().innerText()).replace(/\D/g, '')
    await q.goto(url + '#/jobs'); await q.locator('.job').first().waitFor(); const n0 = await total(), t0 = await q.locator('.job').first().innerText()
    await q.locator('.job').first().click(); await q.getByText('不合适，以后不看').click(); await q.getByText('只隐藏这个岗位').click(); await q.waitForTimeout(300); assert.equal(await total(), n0 - 1); assert.notEqual(await q.locator('.job').first().innerText(), t0)
    await q.locator('.job').first().click(); await q.waitForTimeout(200); const firm = await q.locator('.sheet .bar h2').innerText(); await q.getByText('不合适，以后不看').click(); await q.getByText('不看 ' + firm + ' 的所有岗位').click(); await q.waitForTimeout(300); assert(await total() < n0 - 2)
    await q.locator('.job').first().click(); await b('关闭').last().click(); await q.waitForTimeout(200); assert.equal(await q.locator('.job.old').count(), 1)
    await q.goto(url + '#/me/skips'); await q.locator('.sheet .row').first().click(); await q.locator('.sheet .row').first().click(); await q.getByText('现在没有隐藏任何岗位或企业').waitFor(); await b('关闭').last().click(); await q.waitForTimeout(100)
    await q.goto(url + '#/jobs'); await q.waitForTimeout(200); assert.equal(await total(), n0); assert((await q.locator('.tag.amber').count()) > 0)
    await q.goto(url + '#/me/goal'); await b('倒班').click(); await b('外包派遣').click(); await b('保存').click(); await q.waitForTimeout(150); await q.goto(url + '#/jobs'); await q.getByText('避开倒班、外包派遣').waitFor(); assert(!(await q.locator('.tag.amber').allInnerTexts()).some(x => /倒班|外包/.test(x)))
    await q.getByLabel('搜索职位').fill('工艺'); await q.waitForTimeout(300); await q.getByRole('button', { name: '订阅' }).click(); await q.getByRole('button', { name: '已订阅' }).waitFor()
    await q.goto(url + '#/today'); await q.getByText('订阅的搜索').waitFor(); await q.locator('.row', { hasText: '工艺' }).first().click(); await q.waitForTimeout(200); assert.equal(await q.getByLabel('搜索职位').inputValue(), '工艺'); await q.getByRole('button', { name: '已订阅' }).click(); await q.goto(url + '#/today'); await q.waitForTimeout(200); assert.equal(await q.getByText('订阅的搜索').count(), 0); await c.close()
  })
  await step('路线图、今日待办、跟进话术、打招呼保存、到手工资、签约核对、导出 Word', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, clip = () => q.evaluate(() => navigator.clipboard.readText()), shut = async () => { await b('关闭').last().click(); await q.waitForTimeout(120) }
    await q.addInitScript(() => { navigator.canShare = () => false; navigator.share = undefined })
    let asked = 0
    await c.route('https://api.deepseek.com/**', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); asked++; return r.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: 'data: ' + JSON.stringify({ choices: [{ delta: { content: '打招呼\n您好，我做过涂布\n邮件\n主题：应聘\n自我介绍\n大家好' } }] }) + '\n\ndata: [DONE]\n\n' }) })
    await q.goto(url + '#/me/ai'); await q.getByLabel('DeepSeek 密钥').fill('k-' + 'x'.repeat(20)); await b('保存').click(); await q.waitForTimeout(120)
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); const firm = await q.locator('.sheet .bar h2').innerText()
    await q.getByText('发给家人朋友看看').click(); await q.waitForTimeout(150); assert((await clip()).startsWith(firm) && /https:/.test(await clip()))
    await q.getByText('写打招呼和自我介绍').click(); await b('发送给 DeepSeek').click(); await q.getByText('您好，我做过涂布').waitFor(); await b('复制').first().click(); await q.waitForTimeout(100); assert.equal(await clip(), '您好，我做过涂布'); await shut()
    await q.getByText('已经写好，点开复制').click(); await q.getByText('您好，我做过涂布').waitFor(); assert.equal(asked, 1); await shut()
    await q.getByText('记录投递').click(); await b('保存').click(); await q.waitForTimeout(150); await shut()
    // 把投递时间往前拨九天，首页应当提醒跟进
    await q.evaluate(() => { const P = 'career_atelier_v1_', root = JSON.parse(localStorage[P + 'root']), at = new Date(Date.now() - 9 * 864e5).toISOString(); for (const [k, g] of Object.entries(root.refs)) { const key = P + k + '_' + g, v = JSON.parse(localStorage[key]); if (k === 'personal_applications') { for (const a of Object.values(v.data)) { a.submittedAt = at; a.history.forEach(h => { h.at = at }) } localStorage[key] = JSON.stringify(v) } } })
    await q.goto(url + '#/today'); await q.reload(); await q.getByText('问问' + firm + '的进度').click(); await b('复制').click(); await q.waitForTimeout(100); assert((await clip()).includes('您好')); await b('我问过了').click(); await q.waitForTimeout(200); assert.equal(await q.getByText('问问' + firm + '的进度').count(), 0)
    assert.equal(await q.locator('.stop.on').count(), 1); await q.locator('.stop', { hasText: '已投' }).click(); await q.getByRole('button', { name: '更新进度' }).click(); await q.getByRole('radio', { name: 'Offer' }).click(); await b('保存').click(); await q.waitForTimeout(150); await q.getByRole('button', { name: /^全部/ }).click()
    await b('薪资').click(); await q.getByLabel('税前月薪').fill('10000'); await q.getByLabel('一年发几个月').fill('12'); await q.getByLabel('单位公积金比例').fill('8'); await q.getByText('8,045 元').waitFor(); await b('保存').click(); await q.waitForTimeout(150)
    await q.getByText('签约前核对').click(); await q.getByRole('checkbox').first().click(); await q.getByText('1/15').waitFor(); await shut()
    await q.goto(url + '#/prep/resume'); await q.getByRole('button', { name: '新建或导入' }).click(); await q.getByLabel('姓名').fill('示例'); await q.getByLabel('工作或实习经历').fill('负责涂布'); await b('保存').click(); await q.waitForTimeout(150); await b('选模板导出').click(); await q.locator('.sheetview canvas').first().waitFor({ timeout: 20000 }); const dl = q.waitForEvent('download'); await b('导出 Word').click(); assert.equal((await dl).suggestedFilename(), '示例-简历.docx')
    for (let k = outside.length; k--;) if (/^https:\/\/api\.deepseek\.com\//.test(outside[k])) outside.splice(k, 1); await c.close()
  })
  await step('简历：导入不外传，一键 XXX 或自己填，八套模板预览导出，隐私版里没有真实信息', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), net = [], tel = '138' + '00001111'
    q.on('request', r => { if (r.method() !== 'GET' || r.postData() || /张小样|%E5%BC%A0/.test(r.url()) || !r.url().startsWith('http://127.0.0.1') && !/^(data|blob):/.test(r.url())) net.push(r.url()) }); await q.addInitScript(() => { navigator.canShare = () => false })
    const read = async d => { const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(readFileSync(await (await d).path())), verbosity: 0 }).promise; let s = ''; for (let i = 1; i <= doc.numPages; i++) s += (await (await doc.getPage(i)).getTextContent()).items.map(v => v.str).join(''); return s.replace(/(?<=[A-Za-z]) (?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff]) (?=[A-Za-z])/g, '') }
    await q.goto(url + '#/prep/resume'); await q.getByRole('button', { name: '新建或导入' }).click(); await q.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('张小样\n性别：男 籍贯：江苏盐城 电话：' + tel + '\n邮箱：ab' + '@cd.cn\n求职意向：工艺工程师\n教育背景\n2016.09-2020.06 江南示范大学 材料 本科\n工作经历\n2020.07-至今 国轩高科 工艺工程师\n• 负责涂布，良率提升 3%\n专业技能\nDOE、SPC') }); await q.waitForTimeout(250)
    assert.equal(await q.getByLabel('其他个人信息').inputValue(), '性别：男\n籍贯：江苏盐城'); await b('保存').click(); await q.waitForTimeout(200)
    await q.getByText('项个人信息没隐去').click(); const foot = q.locator('.sheet').last().locator('.foot .btn'); assert(await foot.isDisabled()); assert.equal(await q.locator('.decide', { hasText: '张小样' }).getByText('照发').count(), 0)
    await q.getByLabel('把 张小样 换成').fill('林远山'); await b('剩下的都换成 XXX').click(); await q.waitForTimeout(100); const shown = await q.locator('.outgoing').evaluate(e => e.textContent); assert(shown.includes('林远山') && shown.includes('XXX大学') && shown.includes('XXX公司')); assert(!new RegExp('张小样|盐城|国轩|江南|' + tel).test(shown)); await foot.click()
    await q.locator('.sheetview canvas').first().waitFor({ timeout: 20000 }); let dl = q.waitForEvent('download'); await b('导出 PDF').click(); assert.equal((await dl).suggestedFilename(), '简历-隐私版.pdf'); let s = await read(dl); assert(s.includes('林远山') && s.includes('XXX大学') && !new RegExp('张小样|盐城|国轩|江南|' + tel + '|cd\\.cn').test(s), s)
    await q.getByRole('tab', { name: '真实信息' }).click(); assert.equal(await q.locator('.look').count(), 8); await q.waitForFunction(() => document.querySelectorAll('.look canvas').length === 8, null, { timeout: 30000 })
    for (const n of ['左轴', '宋韵', '深栏', '横幅', '刊印', '精炼', '表格', '素简']) { await q.locator('.look', { hasText: n }).click(); await q.waitForTimeout(350); assert(await q.locator('.sheetview canvas').evaluate(x => { const d = x.getContext('2d').getImageData(0, 0, x.width, x.height).data; let k = 0; for (let i = 0; i < d.length; i += 40) if (d[i] < 128) k++; return x.width > 300 && k > 40 }), n) }
    await b('松绿').click(); await q.getByRole('tab', { name: '紧凑' }).click(); await q.waitForTimeout(300); dl = q.waitForEvent('download'); await b('导出 PDF').click(); assert.equal((await dl).suggestedFilename(), '张小样-工艺工程师-简历.pdf'); s = await read(dl); assert(s.includes('张小样') && s.includes('国轩高科') && !s.includes('盐城')); await q.getByText('写上籍贯、出生年月等').click(); await q.waitForTimeout(400); dl = q.waitForEvent('download'); await b('导出 PDF').click(); assert((await read(dl)).includes('盐城'))
    await b('关闭').last().click(); await q.waitForTimeout(150); await q.reload(); await q.getByText('隐私版已就绪').waitFor(); await b('选模板导出').click(); assert.equal(await b('松绿').getAttribute('aria-pressed'), 'true'); assert.deepEqual(net, []); await c.close()
  })
  await step('按企业看：新能源细分、只能去官网看的企业；筛选细分', async () => {
    await go('jobs'); await p.getByLabel('更多找岗位的方式').click(); await p.getByText('按企业看').click(); await btn('固态电池').last().click(); await p.getByText('去官网看', { exact: true }).waitFor(); const a = await p.locator('.sheet').last().locator('.row').allInnerTexts(); assert(a.length > 10 && a.every(x => x.includes('固态电池')), a.find(x => !x.includes('固态电池'))); assert((await p.locator('.sheet a.row').evaluateAll(x => x.map(y => y.href))).every(u => /^https?:/.test(u))); await close()
    await p.getByRole('button', { name: /^筛选/ }).click(); await btn('储能').click(); await p.getByText(/^看 \d+ 个岗位$/).click(); await p.waitForTimeout(200); assert(await p.locator('.job').count() > 0); await p.getByRole('button', { name: /^筛选/ }).click(); await btn('重置').click(); await close()
  })
  await step('两个标签页：另一页看岗位、收藏，这一页没保存的简历还在，照样能存', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), a = await c.newPage(), q = await c.newPage(); watch(a); watch(q)
    let loads = 0
    await a.goto(url + '#/prep/resume'); a.on('load', () => loads++); await a.getByRole('button', { name: '新建或导入' }).click(); await a.getByLabel('姓名').fill('林小样'); await a.getByLabel('工作或实习经历').fill('设备维护')
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByRole('button', { name: '收藏', exact: true }).click(); await a.waitForTimeout(300)
    assert.equal(loads, 0); assert.equal(await a.getByLabel('工作或实习经历').inputValue(), '设备维护'); await a.getByRole('button', { name: '保存', exact: true }).click(); await a.getByText('主简历').first().waitFor()
    // 后台标签页也同步到了，再从那边收藏不会把简历冲掉
    await q.getByRole('button', { name: '收藏', exact: true }).click(); await q.waitForTimeout(200); await a.reload(); await a.getByText('主简历').first().waitFor(); await c.close()
  })
  await step('没保存的简历：误点关闭、刷新都不丢；能丢弃；能删除简历', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), work = q.getByLabel('工作或实习经历')
    await q.goto(url + '#/prep/resume'); await q.getByRole('button', { name: '新建或导入' }).click(); await work.fill('写了半小时'); await b('关闭').last().click(); await q.getByText('有一份没保存的新简历').click(); assert.equal(await work.inputValue(), '写了半小时')
    await work.fill('又写了一段'); await q.reload(); await q.getByText('有一份没保存的新简历').click(); await q.getByText('接着上次没保存的内容').waitFor(); assert.equal(await work.inputValue(), '又写了一段')
    await q.getByText('不要了，重新填').click(); assert.equal(await work.inputValue(), ''); await work.fill('负责涂布'); await b('保存').click(); await q.waitForTimeout(150); assert.equal(await q.getByText('没保存').count(), 0)
    await q.getByLabel('删除 主简历').click(); await q.getByText('先放一份简历进来').waitFor(); await c.close()
  })
  await step('面试改期只留一场，能另加、能取消；记了结果就不再提醒；结束后不催 Offer', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), day = (t, n = 1) => new Date(Date.now() + n * 864e5 + 8 * 36e5).toISOString().slice(0, 10) + 'T' + t, time = q.getByLabel('时间', { exact: true }), read = () => q.evaluate(() => { const P = 'career_atelier_v1_', root = JSON.parse(localStorage[P + 'root']); return Object.values(JSON.parse(localStorage[P + 'personal_agenda_' + root.refs.personal_agenda]).data).map(a => a.status).sort().join() }), open = async () => { await q.goto(url + '#/track'); await q.getByRole('button', { name: '更新进度' }).click() }, save = async () => { await b('保存').click(); await q.waitForTimeout(150) }
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByText('记录投递').click(); await q.getByRole('radio', { name: '一面' }).click(); await time.fill(day('10:00')); await save()
    await open(); assert.equal(await time.inputValue(), day('10:00')); await time.fill(day('15:00')); await save(); assert.equal(await read(), 'open')
    await q.goto(url + '#/today'); await q.waitForTimeout(150); assert.equal(await q.locator('.row', { hasText: '准备一面' }).count(), 1); assert(/15:00/.test(await q.locator('.row', { hasText: '准备一面' }).innerText()))
    await open(); await b('另加一场').click(); await time.fill(day('16:00', 3)); await save(); assert.equal(await read(), 'open,open')
    await open(); await q.getByText('取消这一场').click(); await save(); assert.equal(await read(), 'cancelled,open')
    await q.evaluate(() => { const P = 'career_atelier_v1_', root = JSON.parse(localStorage[P + 'root']), k = P + 'personal_agenda_' + root.refs.personal_agenda, v = JSON.parse(localStorage[k]); for (const a of Object.values(v.data)) a.startAt = new Date(Date.now() - 864e5).toISOString(); localStorage[k] = JSON.stringify(v) })
    await q.goto(url + '#/today'); await q.reload(); await q.getByText('记一下一面的结果').click(); await q.getByRole('radio', { name: 'Offer' }).click(); await save(); assert.equal(await q.getByText('记一下一面的结果').count(), 0); assert.equal(await read(), 'cancelled,done')
    await q.goto(url + '#/track'); await b('薪资').click(); await q.getByLabel('税前月薪').fill('10000'); await q.getByLabel('一年发几个月').fill('0'); assert(!/NaN/.test(await q.locator('.sheet').innerText())); await b('保存').click(); await q.getByText('至少填 1').waitFor()
    await q.getByLabel('一年发几个月').fill('12'); await q.getByLabel('另外的年终奖').fill('0'); await q.getByLabel('一年补贴合计').fill('0'); await q.getByLabel('答复截止日').fill(day('').slice(0, 10)); await save(); await q.goto(url + '#/today'); await q.getByText(/答复.*的 Offer/).waitFor()
    // 和现在这份工作比
    await q.goto(url + '#/track'); await q.getByText('加上现在这份工作').click(); await q.getByLabel('税前月薪').fill('8000'); await q.getByLabel('一年发几个月').fill('12'); await q.getByLabel('另外的年终奖').fill('0'); await q.getByLabel('一年补贴合计').fill('0'); await save(); await q.getByText(/比现在多 25%/).waitFor()
    await open(); await q.getByText('没通过或不去了').click(); await save(); await q.goto(url + '#/today'); await q.waitForTimeout(150); assert.equal(await q.getByText(/答复.*的 Offer/).count(), 0); await c.close()
  })
  await step('工作年限：不够的不推荐并标原因，首页数字和点进去一致', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true }), goal = async (y, role) => { await q.goto(url + '#/me/goal'); if (role) await q.getByLabel('想做什么岗位').fill(role); await q.getByLabel('工作几年了').selectOption(y); await b('保存').click(); await q.waitForTimeout(200) }, n = async () => +(await q.locator('h2.num').first().innerText()).replace(/\D/g, '')
    const counts = []
    for (const y of ['-1', '0', '3', '10']) {
      await goal(y, y === '-1' && '工程师、'); await q.goto(url + '#/today'); await q.locator('.voyage strong').waitFor(); await q.waitForTimeout(200); assert.equal(await q.getByText('填上工作年限').count(), +(y === '-1'))
      const home = +(await q.locator('.voyage strong').innerText()).replace(/\D/g, ''); await q.locator('.voyage .go').click(); await q.waitForTimeout(250); if (home) assert.equal(await n(), home); assert.equal(await q.locator('.job .tag.red').count(), 0)
      await b('新上').click(); await q.waitForTimeout(250); counts.push(await n())
    }
    assert(counts[1] < counts[2] && counts[2] <= counts[3], counts.join())
    await goal('0'); await q.goto(url + '#/jobs'); await b('适合我的').waitFor(); if (await b('适合我的').getAttribute('aria-pressed') === 'true') await b('适合我的').click(); await q.waitForTimeout(250); await b('按匹配度').click(); await q.waitForTimeout(250); await q.locator('.job', { hasText: '经验差' }).first().click(); await q.getByRole('heading', { name: /经验差/ }).waitFor(); await c.close()
  })
  await step('手动添加的岗位能改，投递记录不变；描述里认出年限和学历', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    const b = n => q.getByRole('button', { name: n, exact: true })
    await q.goto(url + '#/track'); await q.getByLabel('手动添加岗位').click(); await q.getByLabel('企业').fill('错别字公司'); await q.getByLabel('岗位名称').fill('财务经理'); await q.getByLabel('职位描述').fill('岗位要求：本科及以上，8年以上财务工作经验'); await b('添加').click(); await q.waitForTimeout(150)
    await b('我投了').click(); await b('保存').click(); await q.waitForTimeout(150); await q.getByText('财务经理').first().click(); await q.getByText('8 年起').waitFor(); await q.getByText('修改岗位信息').click(); await q.getByLabel('企业').fill('示例集团'); await q.getByLabel('薪资').fill('25-35K'); await b('保存').click(); await q.waitForTimeout(200)
    await q.getByText('示例集团').first().waitFor(); assert.equal(await q.getByText('错别字公司').count(), 0); await q.getByText('投了 1 个').waitFor(); await q.getByText('财务经理').first().click(); await q.getByText('25–35K/月').waitFor(); await c.close()
  })
  await step('资料损坏：能导出原始记录，能用备份重建', async () => {
    const c = await browser.newContext({ viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: 'zh-CN', serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce' }), q = await c.newPage(); watch(q)
    await q.addInitScript(() => { navigator.canShare = () => false })
    await q.goto(url + '#/jobs'); await q.locator('.job').first().click(); await q.getByRole('button', { name: '收藏', exact: true }).click(); await q.waitForTimeout(150); await q.goto(url + '#/me/backup'); const [d] = await Promise.all([q.waitForEvent('download'), q.getByText('导出备份').click()]), file = await d.path()
    await q.evaluate(() => { const P = 'career_atelier_v1_', root = JSON.parse(localStorage[P + 'root']); localStorage.removeItem(P + 'personal_drafts_' + root.refs.personal_drafts) }); await q.reload(); await q.getByText('资料读不出来').waitFor()
    const [raw] = await Promise.all([q.waitForEvent('download'), q.getByText('导出原始记录').click()]); assert(readFileSync(await raw.path(), 'utf8').includes('personal_jobs_')); await q.locator('input[type=file]').setInputFiles(file); await q.locator('.voyage').waitFor(); await q.goto(url + '#/track'); assert.equal(await q.locator('article').count(), 1); await c.close()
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
