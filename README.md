# 职途 Career Atelier · 三期验收版

[四份报告与结论](reports/phase-0/README.md) · [iPhone 16 Pro Max 与桌面点按清单](reports/phase-0/tap-list.md)

[三期验收报告](reports/phase-3/README.md) · [二期验收报告](reports/phase-2/README.md) · [一期基线](reports/phase-1/README.md)

这是独立验收分支。GitHub 保存代码，体验版本通过独立私有站点分发。未发布到 Pages。手动监测需逐次确认，无后台采集。

## 手动监测与简历

在“岗位 → 监测看板”选组，点“管理”可按企业、行业、城市、标题另存组。建议先看“电池企业全岗”覆盖国内外 13 家，或用“锂离子电池制造”和“固态电池”按方向筛选。固态组同时命中部分原文技能词和 Solid Power 电芯、材料、电解质工种，仍需阅读招聘原文确认产品方向。动手改成自定义组后只按自选标题词、城市和企业条件处理。

每次公开请求清单相同，最多 500 家，一家一个列表。Greenhouse 请求包含岗位描述以便在设备提取技能，可能消耗较多流量。建议在 Wi-Fi 下保持前台，离开看板会中止。仅当前组生成历史，调整条件后重新建基线。浏览器跨域、网络错误、列表缺页和待核实记录不会作为消失或新增依据。名录内北森企业可能需要自行配置获准的代理。原站入口仍可手动查看。

“简历 → 新建简历或编辑简历”支持本机读取 PDF、DOCX、TXT、Markdown。填入草稿后请校对，未识别的段落归入工作经历。监测匹配仅比较可比新增岗位，在详情中确认收藏可携带匹配用的修订引用，投递前仍可改选。

个人备份含组条件，不含分析库。独立导出的分析文件供查看，样本本身可能暴露偏好。清空分析会删除全部组的观测与实时检索缓存，个人收藏、投递和简历保留。

## 从岗位页开始

- **锂电与固态电池**提供 20 个企业入口。选择卷绕、叠片、固态电解质等方向，先不限城市，以免漏掉未公布地点的岗位。点“带入检索”可在 11 家直招来源中核对，也可以点按单个企业前往原站。
- **企业直招**无需付费搜索密钥。默认最多查询 200 家。北森可能受浏览器跨域限制，未配置 Worker 时建议从原站或快速搜开始。核验结果、企业线索、地点待核实和搜索线索分别展示。
- **快速搜**在“我的 → 中文岗位搜索”输入自己的 Tavily 密钥。默认本次会话，切勿放入代码或分享链接。可编辑三组查询、同义词、限定域名组和 3 至 5 次的调用上限。提交前查看将发送的内容，先确认可用免费额度。单次 Basic 按 1 点估计，以服务商对账为准。失败不自动重试。自定义检索词不得含私人资料。
- **深入搜**并行执行快速搜与企业列表核对。只有原站、编号和时间证据符合条件才升级，指定城市时还要求企业地点匹配。搜索摘要不能替代企业地点。商业平台只显示索引摘要与手动链接，须用户自行剪藏。
- **投递与 Offer**先收藏岗位或手工剪藏，再选择投递所用的简历修订。已投递版本不会随之后编辑变化。可记录跟进、面试日程和笔记，归档后重新投递。添加两份以上同币种方案并勾选即可比较。没有的项目填 0，不确定的项目留空。

## 运行与复核

推荐 Node.js 24。用 npm ci 复现锁文件。构建生成 dist，每次都会生成新的构建标识。

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm test
npm run build
npm run check:privacy
node scripts/validate-directory.mjs
node scripts/verify-phase2.mjs
node scripts/verify-pages.mjs
npm run preview -- --base=/interview-prep-app/
```

默认调用 Windows 标准安装路径的 Chrome，其他系统可用 CHROME_PATH 指定。浏览器脚本用临时配置和合成数据，在 tmp 中生成第二份测试构建与截图，并刷新三期 browser.json。它会拦截模拟搜索和取消测试的外部请求。企业与搜索服务的真实调用不随构建或测试运行，复核已有结果无须联网重跑。validate-directory 检查一期冻结名录，verify-phase2 检查二期真实观测。真实配对比较需要可读取一期提交的 Git 历史。

## 使用与数据边界

1. 从今日页设目标，或在岗位页填写岗位和城市。点筛选缩小范围，检查目标和预算后再确认。优先用企业名录选单家公司。内置名录面向全球，默认每次最多 200 家。浏览器直连会向服务披露网络地址和所查企业。返回结果仅在本机过滤。未获取可靠原链的岗位单列为线索。
2. 在企业名录的本机档案中可粘贴 JSON 数组，每条含 name，可附 official 和 industry。未知站点不会自动联网。招聘平台入口需手动打开，打不开查询页时复制词条后到原站粘贴。
3. 资料按浏览器和来源隔离。主数据存在 localStorage，最近一次成功检索最多缓存 1,000 条，24 小时后停止展示。备份含原文和敏感词，排除凭据和检索缓存。导入前检查来源，覆盖会清除服务凭据和检索缓存。换设备、切换主屏幕应用或清除浏览器数据前请先导出并确认文件存在。
4. “我的 → 模型与代理”默认只存本次会话，分别选择是否记住密钥。只向本人信任的 HTTPS 端点发送，测试也须核对正文后确认。浏览器存储没有系统钥匙串保护。共享设备请勿持久记忆。不要把密钥写进代码、聊天、URL、构建变量或备份。预览域名与未来正式站点不共享浏览器存储。二期备份版本为 3，可读取一期备份，避免将新备份交给旧版本覆盖。

## 代理与发布边界

可选的 worker/index.ts 只接受名录内北森租户。配置参考 worker/wrangler.toml.example，在独立免费环境设置准确的前端 ORIGIN、RATE 限流绑定，并通过平台 Secret 设置 TOKEN。该 Worker 只转发单次固定请求，不接收任意网址或转发用户的认证头，未做云端验收。不可将 Worker 源文件或配置放到 dist。

最终验收后仅发布 dist 内容到 GitHub Pages 的 /interview-prep-app/。保留相对资源路径、Hash 路由、manifest、sw.js 与 version.json。从 0.2.1 起，客户端启动、回前台及前台每分钟检查更新，也可在“我的”手动检查。空闲时自动切换，打开编辑面板、检索或保留检索结果时延后。已安装的 0.2.0 仍需点一次“现在更新”。后续交付继续更新同一体验站地址，客户端不在关闭期间执行定时任务。正式发布后在 Safari 打开部署地址，通过分享菜单添加到主屏幕，以同一图标启动。每次更新应重新跑上面的离线验收和真机清单。

## 零期历史探针复核

以下命令用于历史记录。verify-followup 只比对首次免密调用，带密钥补测见[正式补测](reports/phase-0/03-search-recall.md)。

```sh
node scripts/check-privacy.mjs
node probes/check-targets.mjs
node probes/compare-ats.mjs
node probes/verify-followup.mjs
node probes/deeplinks/build-matrix.mjs
node probes/deeplinks/record-results.mjs
node probes/verify-report.mjs
```

有 Chrome 时另运行 node probes/deeplinks/viewport.mjs，非默认安装位置设置 CHROME_BIN。手工点按可打开 reports/phase-0/checklist.html，保存为本地 JSON，传给 record-results.mjs 的第一个参数。禁止提交该文件。

## 真实调用边界

- GitHub Actions 仅专用分支、目标清单变化、指定一次性标记和首次尝试可以执行。首轮与北森专项补测分别执行一次，补测另绑定原父提交和专项标记。禁止直接重跑。北森默认起点已由 1 修订为 0，见 01 报告。Moka 与大易入口仅执行准入判定。
- 临时 Worker 仅提供未上线的候选实现。确认账号为免费环境后，在隔离目录复制 wrangler.toml.example，配置独立限流绑定、ALLOWED_ORIGIN、短期 EXPIRES_AT（毫秒）与 PROBE_TOKEN Secret。无需生产 DNS。仅允许固定样本与经批准的测试机。运行端匹配 WORKER_URL、ALLOWED_ORIGIN、PROBE_TOKEN，并显式设置 PHASE0_RUN 为 ats 才能运行 run-worker.mjs。确认结束后立即撤下临时实例与绑定。生产前如需自定义域名，应在本人控制的 Cloudflare 域名区域绑定 Worker，核实 HTTPS、允许来源及真实网络连通性。
- 知乎凭据仅用 Worker 的 ZHIHU_SECRET，并核对剩余免费次数后才可设置 FREE_QUERY 为 1。PHASE0_RUN 为 zhihu 时，zhihu-search.mjs 仅用一个固定公开查询，zhihu-comments.mjs 复用同一响应。未配置时不发起请求。
- 搜索使用本机 PHASE0_PROVIDER 选定 tavily、exa 或 brave，密钥变量分别为 TAVILY_API_KEY、EXA_API_KEY、BRAVE_API_KEY。先确认免费可用且关闭超额付费，才可设置 CONFIRMED_FREE_QUERIES 为 5，运行 node probes/score-search.mjs。单次命令最多五个查询，不自动重试或切换服务。Tavily 免密首条检索遇限流，未产生召回指标。Brave 预检失败，不建议直接接入浏览器。额度、绑卡条件、实测范围见 [03 报告](reports/phase-0/03-search-recall.md)。
- 以上授权变量均不得写入仓库。检索次数限制按单次执行计算，未获授权不得反复调用。
