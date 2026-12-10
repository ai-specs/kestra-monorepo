# 文档目录

先按任务选择入口。普通部署不需要阅读历史需求、补丁调查或 CI 矩阵。
当前组合由根仓 Git submodule、`.env.example` 和 `deployment/amis-apps-release.json` 固定，
不能从历史验收记录挑选旧镜像或 jar。

## 安装与使用

三类读者入口：[完整部署与使用](../README.md#快速开始)、[修改现有扩展](extension-development.md)、
[接入新扩展](new-extension-integration.md)。下面的目录供选定路线后按需查阅。

| 任务 | 入口 |
| --- | --- |
| 第一次启动、创建账号、选择是否启用 RBAC | [根仓 README](../README.md) |
| 按用户顺序体验功能并保留现场 | [首次使用路线](first-use-journey.md) |
| 安装 AMIS 页面、API 与编辑器 | [AMIS Apps 部署](amis-apps-deployment.md) |
| 了解两个扩展的用途与职责 | [扩展清单](extensions.md) |
| 下载正式插件、理解 Release 文件、更新 JVM | [插件发布与消费](plugin-artifact-delivery.md) |
| 学习授权、scope、权限表达式和管理接口 | [RBAC README](../kestra-plugin-rbac/README.md) |
| 编写页面与 API Flow、使用编辑器 | [AMIS README](../kestra-plugin-amis-apps/README.md) |
| 接入 OIDC、MCP 或开发新宿主扩展 | [overlay README](../kestra-overlay/README.md) |

## 维护与验收

| 任务 | 入口 |
| --- | --- |
| 运行生产组合验收、理解 CI 分层和隔离要求 | [维护者组合验收](compose-acceptance.md) |
| 升级与一致恢复已有安装 | [升级验收](upstream-upgrade-acceptance.md) |
| 观察 CI 时长，判断何时需要调查或治理 | [CI 用时观察](ci-duration-observation.md) |
| 确定主控职责、发布顺序和证据标准 | [AGENTS.md](../AGENTS.md) |

## 需求基线与持续契约

下列文件保留裁决及回归条件，不能因实现完成而删除。实施状态不由文件名中的“目标”或
历史“待实施”段落决定；修改前核对当前源码、公开契约和正式组合。

| 文档 | 定位 |
| --- | --- |
| [AMIS Apps 需求](amis-apps-requirements.md) | 已实现 P0–P4 的需求基线；后续变更仍需遵守 |
| [访问控制 UI 需求](access-control-ui-requirements.md) | 已实施需求与裁决来源，不是新会话自动重做的任务书 |
| [应用组目标模型](application-group-target-model.md) | 需求模型摘要；最新业务契约归插件仓 |
| [缺陷评审裁决与处置](defect-review-rulings-2026-12.md) | 2026-12-10 评审的维护者裁决、来源归属、处置进度和只记录的上游问题 |
| [RBAC UI 契约](rbac-ui-contract.md) | 跨仓边界及需求演进记录；当前公开机制归宿主、业务归插件 |
| [首装体验](rbac-onboarding-experience.md) | 首装与授权范围的组合回归条件，包含历史手动流程对照 |

## 历史归档

以下是按指定版本记录的调查、方案、缺陷和验收。为保护既有引用，文件保留原路径，
以状态标记和本目录完成归档；不需要搬动才能算归档。历史命令可能有破坏性，不能直接用于用户部署。

| 文档 | 保留理由 |
| --- | --- |
| [应用组术语优化](application-project-ui-terminology-optimization.md) | 已实施的术语与交互裁决过程 |
| [前端健壮性调查](frontend-robustness-issues.md) | 原缺陷、主控归因及历史迭代证据 |
| [首装一致性问题](rbac-first-account-consistency-issues.md)及[原对照报告](rbac-first-account-consistency-report.md) | 修复前表现、纠正后的授权口径与历史交付 |
| [流式授权修复任务书](stream-authorization-bugfix-plan.md) | 分阶段修复和回归边界；历史候选段不代表当前未交付 |
| [Playground 调查](playground-run-task-stuck-disabled.md) | 区分旧版本缺陷与 v2.0.13 实际行为结论 |
| [升级评审记录](upstream-upgrade-review-log.md) | 评审证据，不是待执行任务或当前部署锁 |
| [RBAC 历史验收](rbac-acceptance.md) | 指定版本的检查范围与限制 |
| [实施差异历史](../implementation-gap-report.md)、[旧验收汇编](../deprecated.md) | 历史进度和证据追溯，不作为新用户入口 |

新增文档先确定读者、职责和生命周期。使用说明归 README 或专题指南；稳定契约归所属项目；
一次性调查写明状态和替代入口。完成实施后更新顶部状态及本目录，不复制大段当前版本和测试数字。
