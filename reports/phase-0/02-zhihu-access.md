# 02　知乎开放平台 · 个人资格与字段

2026-12-30　|　**已核对官方说明，未完成授权实测**　|　[零期总表](README.md)

## 可核对的公开资料

[知乎搜索 API 及常见问题](https://developer.zhihu.com/docs?key=zhihu_search) 说明开放平台面向所有用户，可在个人中心创建 Access Secret。账号的实名、审核、具体应用授权及缓存转载范围没有得到本次账号验证。不能据此推断可以采集整站内容。

[服务计费说明](https://developer.zhihu.com/docs?key=billing_price) 列出知乎搜索超出免费额度后每千次 20 元，免费额度属于限时优惠，按账号共享。具体余量要在个人中心核对。同账号余额可能自动用于超额请求。本次禁止触发付费，未发请求。

| 检查项 | 官方文档字段或约束 | 真实响应 |
| --- | --- | --- |
| 请求方式 | GET /api/v1/content/zhihu_search，凭据与秒级时间戳在请求头，Query、Count 入查询参数 | 未取得 |
| 结果层级 | Data.Items，含 Title、Url、ContentText、ContentID | 未取得 |
| 时间与热度 | CreateTime、EditTime、VoteUpCount、CommentCount | 未取得 |
| 精选评论 | 可选 CommentInfoList 数组，元素含 Content。评论数量不等于精选数量。 | 未取得 |
| 隐私字段 | 不提取作者姓名、头像、用户签名或评论正文到报告 | 无原始受访者数据 |

## 限制与建议

未配置授权 Worker、知乎 Secret 或已核实的免费余量。请求次数 0，不能报告返回率、实际精选评论数量或确认账号访问级别。建议暂用知乎搜索深链。脚本计划用一次合规的公开“宇树科技 面试”请求，在本机内存中只统计字段存在数和精选数组结构，不再为评论发第二次请求。没有链接与可核实日期的评论不形成独立口碑结论。
