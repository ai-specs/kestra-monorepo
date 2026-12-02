# 插件 jar 发布与消费

两个插件均独立编译薄 jar，通过自身 CI 后上传 GitHub Actions artifact。
部署时将已核验 jar 挂载到同一个正式 overlay 容器，不为插件构建运行服务镜像。
宿主仍由 GHCR 分发；插件不编译宿主，也不读取其他仓的开发目录。

## 发布与选择

| 项目 | 成功检查 | 正式 artifact | 下载后的 jar |
| --- | --- | --- | --- |
| RBAC | `build.yml` 的完整成功 push/main run | `kestra-rbac-authorizer`，同一检查 run 上传 | `build/libs/kestra-rbac-authorizer.jar` |
| AMIS Apps | `foundation.yml` 的完整成功 push/main run，随后 `publish.yml` 成功 | `kestra-amis-apps`，发布 run 上传 | `kestra-amis-apps.jar` |

统一分发渠道与验证规则，不强制不同业务拥有相同内部目录或 job 拆分。
RBAC 已有单个检查 workflow，无需为形式统一增加发布 job 或重新编译。
AMIS 的后置发布保留：只从已完成的成功源 CI 下载被测字节，复核后打包完整报告和源码快照，
不再次编译。发布回执 `amis-publication-<commit>` 绑定 source CI、publisher、jar hash 和 payload artifact。
报告、示例、源码 snapshot 和 provenance 仍是正式产物的一部分，不能仅下载 jar 就宣布验收通过。

消费者必须核对完整提交、成功 workflow 的路径、事件、分支、来源仓、run ID、artifact ID、
名称及未过期状态。下载实际 ZIP 并复算 SHA-256，与 GitHub artifact metadata 的 digest 一致后，
安全解压到新目录，再核对 jar hash、编译宿主 digest/executable hash 和全部必需具名报告。
ZIP 不接受路径穿越、绝对路径、反斜杠、重复路径、符号链接或其他特殊文件，且设置解压大小上限。
重复路径检查同时考虑大小写和 Unicode 规范化别名，避免不同文件系统上的静默覆盖。
只读下载对明确的 EOF 等短暂网络错误最多尝试三次；认证、授权、摘要错误不自动重试。
GitHub metadata 与 ZIP 摘要的校验不等于签名验证，也不宣称完整供应链证明。

根仓 `scripts/select-application-project-release.py` 选择 RBAC 正式输入；
`scripts/select-amis-apps-release.py` 选择 AMIS 正式发布回执。
`deployment/amis-apps-release.json` 是 AMIS 组合的版本锁；其中 `amisArtifact` 使用
`{id, name, digest, runId}`，不使用浮动的 latest 或仅以 artifact 名称定位版本。
`scripts/prepare-amis-apps-acceptance.mjs` 下载并检查正式输入，再编译根仓自己的测试探针；
准备成功不代表生产 Compose 验收通过。

## 权限与保留期限

本地使用已有 `gh auth login` 身份。CI 使用 `github.token` 读取公开仓 artifact；
当前两个插件仓的实际可见性必须在变更时重新核对。若仓库改为私有，
跨仓 `actions: read` 不会自动赋予读取权，必须另行配置最小只读授权并实际验证。
不得把 `packages: read` 当作 Actions artifact 访问权，或把 token 写入命令日志、回执和报告。
宿主私有 GHCR 访问仍按宿主包授权处理，与插件 artifact 的访问权限分开。

Actions artifact 受保留期限及仓库策略约束，不是永久发行存储。AMIS payload 和回执设置
90 天保留期；RBAC 沿用其 workflow 与仓库的实际保留策略，消费前核对 `expired`。
部署方必须保留已验证正式 jar、报告及 provenance。已安装实例重启不需要重新下载；
新安装或可恢复部署需要事先保存正式输入。过期时必须明确失败，不能静默改用另一个提交。
需要长期发行渠道时，另行设计两个插件共同使用的归档策略，不再为单个插件增加专用 OCI 分发。

## 历史兼容与迁移

历史 AMIS OCI 包保留，不删除包或已验证 jar。根仓对明确包含 `amisArtifactImage` 的历史
选择继续执行原 digest、registry provenance 和完整报告检查；新正式选择使用 Actions artifact。
历史兼容不允许在 Actions 下载失败、过期或摘要不符时自动回退 OCI。
两种选择互斥，不能在一个版本锁混用两个渠道。

迁移按插件正式 CI 和发布成功、实际下载审计、根仓选择更新、真实组合验收的顺序执行。
发布脚本改动不改变权限模型、UI 或运行时行为；最终仍须取得对应根仓提交的适用 CI 证据。
