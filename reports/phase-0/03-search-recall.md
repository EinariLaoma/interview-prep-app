# 03　搜索服务 · 跨域、免费额度与中文召回

2026-12-30　|　**完成跨域预检，中文召回未实测**　|　[零期总表](README.md)

## 实测条件

在 Windows 使用 curl 分别发出一次 OPTIONS，使用项目 Pages 对应的 Origin，未附身份凭据或查询词。没有提交 POST 或检索 GET，没有调用搜索、网页提取或 AI 服务。以下只代表该网络和时刻的预检响应。浏览器实际搜索还需验证正式响应头与账号权限。

| 服务及 UTC 时间 | 预检地址 | 方法和请求头 | 响应 | 判断 |
| --- | --- | --- | --- | --- |
| Tavily 06:14:02 | api.tavily.com/search | POST，authorization、content-type | 200，允许任意来源，允许 POST 及两项请求头 | 无 Cookie 的预检条件符合 |
| Exa 06:14:03 | api.exa.ai/search | POST，content-type、x-api-key | 204，回显项目来源，允许 POST 及两项请求头 | 预检条件符合 |
| Brave 06:14:06 | api.search.brave.com/res/v1/web/search | GET，x-subscription-token | 405，无允许跨域响应头 | 该请求形式未通过，不判断服务整体不可用 |

## 额度、绑卡和实际召回

| 服务 | 官网公开说明，查阅于本次测试日 | 本人账号实际可用额度 / 消耗差 | 中文岗位命中 / 召回率 |
| --- | --- | --- | --- |
| Tavily | [定价](https://www.tavily.com/pricing)列出每月 1,000 credits，无需绑卡。[Basic 计量](https://docs.tavily.com/documentation/api-credits)为每次 1 credit | 未验证 / 未查询 | 未实测 / 不计算 |
| Exa | [定价](https://exa.ai/pricing)列出 Starter 每月 10 美元信用额度，可能要求卡片验证 | 未验证 / 未查询 | 未实测 / 不计算 |
| Brave | [套餐说明](https://brave.com/search/api/)列出每月最高 20 美元免费调用，本次未确认账号绑卡要求 | 未验证 / 未查询 | 未实测 / 不计算 |

## 限制与建议

本机未取得授权密钥与可核实的免费余量。已发 3 次非计费接口预检，实际检索请求为 0。**0 次请求不代表 0 条命中**。没有使用其他搜索引擎的结果补入指标。

建议在免费额度得到确认后先用 Tavily Basic 实测。已备好 [受限的 5 个查询](../../probes/score-search.mjs)，分别为 zhiye.com 站内卷绕与常州、嵌入式与深圳、产品经理与杭州，以及同义 OR 和跨站 OR。报告前 10 条域名命中、唯一链接、岗位相关性、耗时和实际费用。独立已知岗位集缺失时只报命中，不计算召回率。
