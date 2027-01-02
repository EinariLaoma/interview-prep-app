# 职途

给国内求职者用的手机应用，应届和三年、五年、十年以上的社招都适用：每天从企业招聘官网更新岗位，按目标和简历排序，管投递进度，练面试。

- **今日**：新上且适合的岗位、接下来的面试、关注企业的动态
- **职位**：直接来自企业官网的在招岗位，能看职责、要求、薪资等详情，匹配度逐项有依据；薪资、待遇、口碑可以手动点调研
- **投递**：从收藏到 Offer，面试时间可存进手机日历，Offer 逐项对比，也能和现在这份工作比
- **准备**：按岗位出题的模拟面试、AI 点评、多版本简历；八套简历模板，导出 PDF 和 Word
- **我的**：目标、AI 密钥、隐私、备份

每份简历可以做一份隐私版：姓名、电话、邮箱、学校、籍贯、公司等一键换成 XXX，或者由使用者自己填虚构的内容。AI 只读隐私版，有一项没处理就不能发送，发送前能看到全文。

没有服务器，也没有账号。简历、投递记录和密钥只存在使用者自己的设备上，不会上传到本仓库；导出简历也在设备上完成。

方案、进度和数据口径见 [docs/PLAN.md](docs/PLAN.md)。零到三期的历史报告在 [reports/](reports/)，其中的脚本保留在对应的历史分支。

## 首次发布

1. 仓库 Settings → Pages → Source 选 **GitHub Actions**。
2. Actions 页运行一次“每日采集与发布”。之后每天自动运行两次，推送到 main 也会触发。
3. 用手机打开发布地址，添加到主屏幕。

## 本地开发（Node.js 24）

```sh
npm ci
node scripts/demo-feed.ts   # 生成合成岗位，仅供看界面，不会提交
npm run dev
npm test                    # 采集、匹配、存储、脱敏、AI、日历
npm run build
CHROME_PATH=/路径/chrome node scripts/check-ui.mjs   # 端到端检查，不访问外网
```

真实采集：`npm run collect -- --only calbjs --out tmp/feed`

## 致谢

北森接口的字段用法参考了 [Hiring Radar](https://github.com/simonlin1212/Hiring-Radar) 和 [recruit-pipeline](https://github.com/QwZ1101/recruit-pipeline)（均为 MIT 许可），部分企业入口线索来自公开的校招汇总。代码为独立实现。

简历模板使用 Noto Sans SC 和 Noto Serif SC 的裁剪版，许可见 [public/fonts/OFL.txt](public/fonts/OFL.txt)（SIL OFL 1.1）。
