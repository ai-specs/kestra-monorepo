# 参与开发或修改现有扩展

本文供开发者及获得用户授权、代表用户迭代的 AI agent 使用。
只想部署完整系统时返回[根仓快速开始](../README.md#快速开始)。
开发前读取根仓及目标独立仓的 AGENTS.md、README，核对 Git 状态，保护已有修改。

## 受用户授权的 agent 从哪里开始

用户授权确定本次目标和可执行范围；具体实施继续遵守所属仓现有规则。
本指南只提供阅读顺序，不另建平行的协作、验收或发布标准。

| 要确认的事项 | 现有规则入口 |
| --- | --- |
| 主控职责、接收目标、跨仓归因与最小契约提案 | [根仓 AGENTS §1–2](../AGENTS.md) |
| 子 agent 分工、独占文件、监控与主控裁决 | [根仓 AGENTS §4–5](../AGENTS.md) |
| 本地检查、真实浏览器、CI分层、拒绝无副作用和最终证据 | [根仓 AGENTS §6](../AGENTS.md) |
| 提交发布、临时资源、文档时效及历史记录 | [根仓 AGENTS §7](../AGENTS.md) |
| 续接任务和全新会话交接 | [根仓 AGENTS §9](../AGENTS.md) |
| 宿主需求接收、patch边界、升级和发布 | [overlay AGENTS](https://github.com/ai-specs/kestra-overlay/blob/main/AGENTS.md) |
| RBAC业务、UI与独立构建边界 | [RBAC AGENTS](https://github.com/ai-specs/kestra-plugin-rbac/blob/main/AGENTS.md) |
| AMIS业务、安全、独立构建和阶段交付 | [AMIS AGENTS](https://github.com/ai-specs/kestra-plugin-amis-apps/blob/main/AGENTS.md) |

进入目标仓后读取该工作树实际适用的规则；上表远端链接用于导航，不覆盖当前工作树规则。
先把用户目标对应到可观察行为、负责仓、输入契约与验收条件，再划分实施范围。
历史任务书和旧绿色CI仅是调查线索，不能自动继承其结论。
缺陷先复现、独立归因，再在所属仓修复；主控必须亲自审查子 agent 的 diff、测试、CI和产物。
已获授权的明确工作持续推进，真正无法自主解决的阻塞必须有具体证据，不能用计划或口头完成代替交付。

## 按修改目标进入所属项目

| 修改目标 | 所属项目及入口 |
| --- | --- |
| 应用组、scope、用户授权、管理API/UI、策略存储 | [RBAC开发入口](https://github.com/ai-specs/kestra-plugin-rbac#readme) |
| Flow承载页面/API、schema解析、AMIS运行时和编辑器 | [AMIS开发入口](https://github.com/ai-specs/kestra-plugin-amis-apps#readme) |
| 宿主公开SPI/SDK、认证、通用激活点、上游适配 | [overlay开发入口](https://github.com/ai-specs/kestra-overlay#readme) |
| Compose、正式输入选择、跨仓生产流程验收 | 根仓[组合验收](compose-acceptance.md)及[发布消费规则](plugin-artifact-delivery.md) |

各独立仓只消费已发布宿主输入，不读取相邻源码或未发布jar构建。
插件业务缺陷在插件修复；宿主公开机制确实不足时，先按overlay接收规则提交最小契约提案。
源码通过、独立CI通过、正式发布和组合验收分别记录，不互相替代。

## 版本与文档

根仓子模块指向已选择的源码输入，不自动跟随独立仓main。开发使用独占分支或工作树，
不要为了获取新文档直接更新部署组合。最新文档可从独立仓main浏览，能力仍按实际产物核对。
文档改动不要求发布相同jar或切换根仓Release锁。业务或公开契约变更按宿主先发布、插件再消费、
根仓最后验证的顺序交付。具体提交纪律及检查以各仓AGENTS.md为准。

## 交付前

运行所属仓要求的相关本地检查，修复失败后再提交推送并跟踪对应提交CI。
实际下载正式产物及报告，核对jar摘要、宿主输入、必需具名矩阵和失败/跳过。
根仓更新兼容组合后执行生产流程、授权与副作用验收。
同步使用指南及契约，历史方案标明被替代状态，不能把旧绿色记录当作本次通过。
上游升级另从[宿主升级规则](https://github.com/ai-specs/kestra-overlay/blob/main/docs/upstream-upgrade-agent.md)开始。
