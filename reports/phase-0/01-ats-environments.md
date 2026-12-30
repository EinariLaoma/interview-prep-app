# 01　企业官方招聘接口 · 环境对照

2026-12-30　|　**部分实测，未通过双环境验收**　|　[零期总表](README.md)

[GitHub Actions 第 52692791384 次运行](https://github.com/EinariLaoma/interview-prep-app/actions/runs/52692791384/job/163073313499) 在 06:13:19 至 06:13:26 UTC 直接执行。使用 [冻结版本](https://github.com/EinariLaoma/interview-prep-app/tree/63c3ff278a14922fd0238453926ebad29faa2805/probes) 的 13 家[公开清单](../../probes/targets.public.json)。无用户查询、简历或 API Key。每个准入目标一次列表请求，8 秒超时，不跟随跳转，不重试。证据见 [Actions 逐条观测](actions.json)。工作流运行成功只说明探针执行完成。

| 环境 | 样本 | 实发 | HTTP 200 JSON | 可用 / 计划 | 可用 / 实发 | 完整 / 计划 | 403 / 429 / 超时 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| GitHub 托管 Ubuntu | 13 | 7 | 7 | 3/13，23.1% | 3/7，42.9% | 2/13，15.4% | 0 / 0 / 0 |
| Cloudflare 线上免费 Worker | 13 | 未发起 | 未实测 | 未实测 | 未实测 | 未实测 | 未实测 |

成功口径要求来源与样本一致，各记录有可区分的 ID、非空标题和同租户原站链接，或明确的零岗证据。完整另要求总数可核且与返回量相符。未逐个点开岗位。7 个实际请求按最近秩计算总耗时中位数 1,144 ms，P95 和最大值均 1,964 ms。首字节栏为 fetch 收到响应头的近似值。小样本不作普遍性能结论。

| 公司与入口 | 来源 | HTTP | 响应头 / 总耗时 ms | 响应字节 | 返回 / 声明总数 | 唯一 ID / 有效链接 | 判定 |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| [宇树科技](https://unitree.zhiye.com/) | beisen | 200 | 1202 / 1203 | 127 | 0 / 88 | 0 / 0 | 字段不足 |
| [优必选科技](https://ubtrobot.zhiye.com/) | beisen | 200 | 1142 / 1144 | 38353 | 15 / 115 | 15 / 0 | 字段不足 |
| [中国外运](https://sinotrans.zhiye.com/) | beisen | 200 | 1734 / 1964 | 288483 | 100 / 543 | 100 / 0 | 字段不足 |
| [贝特瑞集团](https://btrchina.zhiye.com/) | beisen | 200 | 1212 / 1212 | 127 | 0 / 40 | 0 / 0 | 字段不足 |
| [宁德时代](https://app.mokahr.com/social-recruitment/catlhr/96144) | moka | 未发起 | — | — | — | — | 未准入 |
| [药明生物](https://app.mokahr.com/campus-recruitment/wuxibiologics/99961) | moka | 未发起 | — | — | — | — | 未准入 |
| [龙旗集团](https://app.mokahr.com/campus-recruitment/longcheer/166561) | moka | 未发起 | — | — | — | — | 未准入 |
| [高毅资产](https://gyasset.hotjob.cn/wt/gyasset/web/index) | dayi | 未发起 | — | — | — | — | 未准入 |
| [迪芬尼](https://sc.hotjob.cn/wt/tymphany/web/index/aboutUs?columnId=100001) | dayi | 未发起 | — | — | — | — | 未准入 |
| [大连银行](https://www.hotjob.cn/wt/DLbank/web/index) | dayi | 未发起 | — | — | — | — | 未准入 |
| [Agoda](https://job-boards.greenhouse.io/agoda) | greenhouse | 200 | 41 / 46 | 223967 | 286 / 286 | 286 / 286 | 完整 |
| [Canonical](https://job-boards.greenhouse.io/canonical) | greenhouse | 200 | 41 / 47 | 593093 | 319 / 319 | 319 / 319 | 完整 |
| [文远知行](https://jobs.lever.co/weride/) | lever | 200 | 306 / 308 | 32366 | 4 / 未提供 | 4 / 4 | 部分 |

## 解释与限制

- **北森 0/4 可用**。我的首次请求把 PageIndex 设为 1，PageSize 设为 100。优必选声明 115、返回 15，宇树声明 88、返回 0，贝特瑞声明 40、返回 0，符合以 0 起页时误取第二页的现象。没有证据据此宣称这些公司零岗位。中国外运返回 100、声明 543。优必选与中国外运共 115 行包含 ID 和标题，当前映射未验证通过任何详情 URL。本次未试第二页或第二个请求，无法确认分页起点。四家都不参与增减。
- **Greenhouse 2/2 完整**。Agoda 与 Canonical 的清单合计 605 行，均有标题、唯一 ID 与匹配原站地址，声明总数相符。这里统计全球公开列表行，不代表中国岗位数量，也不意味着下一次一定完整。[接口说明](https://developers.greenhouse.io/job-board.html)
- **Lever 1/1 可用，0/1 可证明完整**。文远知行 4 行都有三项字段，未获得独立总数。可用作实时线索，暂不做消失判断。[接口说明](https://github.com/lever/postings-api)
- **Moka 与大易各 3 家未准入**。冻结前核对公开入口。[Moka 对外文档](https://www.mokahr.com/docs/api/)所列需授权的 API 不能替代可匿名访问的列表。三个 Moka 入口在本地核对时均未取得可验证页面响应。大易高毅和迪芬尼入口显示企业信息，大连银行候选入口返回 405。未确认这六家符合条件的公开 JSON 列表，不猜测 URL、签名或调用付费接口。名单对应项保留，未计算为实发失败。
- **Worker 环境未取得**。已获部署许可，但未找到可用的 Cloudflare 账号绑定、Wrangler 会话或部署令牌。未部署、无待撤下实例，无法报告线上 CPU、网络或成功率。准备了固定名单的受限入口及本机接收脚本，未验证部署或实际帧传输，不能用 Actions 替代。

## 建议

先核对北森首屏页码与原站链接构造。经另行授权的新观测可用 PageIndex 0 对照，保留本表作为失败记录。完成 Worker 同版对照时应保持原参数，将修正版本另建样本，不混算。优先对 Greenhouse 做二次观察。授权不明的站点仅保留主动跳转，名单扩充留到确认后。
