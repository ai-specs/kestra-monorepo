# 插件 jar 发布与消费

两个插件均独立编译薄 jar，通过自身 CI 后发布按完整提交定位的 GitHub Release。
Actions artifact 保存 CI 证据和发布中间输入，受保留期限约束，不再作为新正式组合的长期下载入口。
部署时将已核验 jar 挂载到同一个正式 overlay 容器，不为插件构建运行服务镜像。
宿主仍由 GHCR 分发；插件不编译宿主，也不读取其他仓的开发目录。

## 发布与选择

| 项目 | 成功检查 | 成功后发布 | 报告包内 jar |
| --- | --- | --- | --- |
| RBAC | `build.yml` 的完整成功 push/main run | `publish.yml`，tag 为 `commit-<40位SHA>` | `build/libs/kestra-rbac-authorizer.jar` |
| AMIS Apps | `foundation.yml` 的完整成功 push/main run | `publish.yml`，tag 为 `commit-<40位SHA>` | `kestra-amis-apps.jar` |

统一分发渠道与验证规则，不强制不同业务拥有相同内部目录。
两仓均在源 CI 成功后独立发布，只读取本仓已测试 artifact，不再次编译。
每个 Release 精确包含插件 jar、`plugin-bundle.zip`、`plugin-release.json` 和 `SHA256SUMS`。
ZIP 是经过摘要核验的 Actions artifact 原始字节，保留完整报告；AMIS 继续包含源码快照和示例。
先创建 draft、上传和复核全部资产，再发布；不得覆盖已发布资产或移动 tag。
幂等复查已有相同提交、宿主与 jar 的 Release 时保留原始报告及 manifest，冲突必须失败。
实际不可变状态由 GitHub 返回，未启用仓库不可变发布设置时不得宣称资产不可修改。
当前无语义版本发布分支，Latest 标记与轻量 `dev` tag 指向最新成功发布的提交。
`dev` 是渠道引用，不复制 Release 或资产；按提交先后防止旧 CI 晚完成后倒退，并在同仓串行更新。
未来正式版本可以另定 Latest 规则，dev 继续跟随最新成功开发发布。生产版本锁不消费浮动渠道。
发布回执 `plugin-release-<commit>` 绑定成功 source CI、publisher、Release 和资产标识。
报告、示例、源码 snapshot 和 provenance 仍是正式产物的一部分，不能仅下载 jar 就宣布验收通过。

首次选择必须核对完整提交、成功 workflow 的路径、事件、分支、来源仓、source/publisher run ID
及发布回执。之后按固定 Release ID、asset ID、完整提交 tag、资产名称和 digest 下载，
核对实际 tag 指向、已发布状态及 manifest。下载实际 ZIP 并复算 SHA-256，与资产 digest 一致后，
安全解压到新目录，再核对 jar hash、编译宿主 digest/executable hash 和全部必需具名报告。
ZIP 不接受路径穿越、绝对路径、反斜杠、重复路径、符号链接或其他特殊文件，且设置解压大小上限。
重复路径检查同时考虑大小写和 Unicode 规范化别名，避免不同文件系统上的静默覆盖。
只读下载对明确的 EOF 等短暂网络错误最多尝试三次；认证、授权、摘要错误不自动重试。
独立 jar 资产必须与 ZIP 内 jar 字节一致，`SHA256SUMS` 必须绑定 jar、ZIP 和 manifest。
manifest 保留真实源 CI jobs/steps 快照及来源身份，长期下载不依赖仍可获取 Actions artifact 或 run API。
GitHub metadata 与摘要的校验不等于签名验证，也不宣称完整供应链证明。

根仓 `scripts/select-application-project-release.py` 选择 RBAC 正式输入；
`scripts/select-plugin-release.py` 负责两个插件新 Release 的初次选择，核对成功 CI 和回执。
`scripts/select-amis-apps-release.py` 仅保留历史 Actions 选择入口。
`deployment/amis-apps-release.json` 是组合版本锁；`amisRelease` 和 `rbacRelease` 分别记录
Release ID、tag、源 CI 与发布 run ID，以及四项资产的 ID、名称、digest。
不得使用浮动 latest 或仅以 tag／文件名定位版本。
`scripts/prepare-amis-apps-acceptance.mjs` 下载并检查正式输入，再编译根仓自己的测试探针；
准备成功不代表生产 Compose 验收通过。

## 权限与保留期限

本地使用已有 `gh auth login` 身份。CI 使用 `github.token` 读取公开仓 Release；
当前两个插件仓的实际可见性必须在变更时重新核对。若仓库改为私有，
跨仓 `actions: read` 不会自动赋予读取权，必须另行配置最小只读授权并实际验证。
不得把 `packages: read` 当作 Actions artifact 访问权，或把 token 写入命令日志、回执和报告。
宿主私有 GHCR 访问仍按宿主包授权处理，与插件 artifact 的访问权限分开。

Release 资产没有 Actions artifact 的90天自动到期限制，但仓库或资产仍可能被删除。
Actions payload 和回执仅是限期 CI 证据，过期不阻止按已核验的 Release 版本锁重新下载。
部署方必须保留已验证正式 jar、报告及 provenance。已安装实例重启不需要重新下载；
新安装或可恢复部署应保留正式输入备份。Release 缺失或摘要不符必须明确失败，不能静默改用另一个提交。

## 历史兼容与迁移

历史 AMIS OCI 包保留，不删除包或已验证 jar。根仓对明确包含 `amisArtifactImage` 的历史
选择继续执行原 digest、registry provenance 和完整报告检查；明确的 `amisArtifact` 历史选择
继续核对 Actions 元数据与 ZIP。新正式选择同时使用两个插件的 Releases。
历史兼容不允许在 Release 或 Actions 下载失败、过期或摘要不符时自动回退其他渠道。
不同选择字段互斥，不能在一个版本锁混用渠道。

迁移按插件正式 CI 和发布成功、实际下载审计、根仓选择更新、真实组合验收的顺序执行。
发布脚本改动不改变权限模型、UI 或运行时行为；最终仍须取得对应根仓提交的适用 CI 证据。
