# 职途 Career Atelier · 仅零期验证

[四份报告与结论](reports/phase-0/README.md) · [iPhone 16 Pro Max 与桌面点按清单](reports/phase-0/tap-list.md)

本分支只做接口可行性验证。无业务 UI，不部署 Pages。入口清单只在用户点击后打开第三方网站。报告中企业列表行数不代表国内岗位数。

## 本地复核

建议使用 Node.js 24，无第三方 npm 包。顺序运行以下离线命令。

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
