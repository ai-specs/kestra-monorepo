# Kestra monorepo

本仓组织 [Kestra](https://kestra.io) 部署及独立扩展项目，提供统一的 Docker Compose 配置。
本仓是可复用的部署与组合验收层，不限定于某一个扩展功能集。扩展的业务模型、
API、页面、配置和维护流程由对应 `kestra-plugin-*` 独立仓的 README 定义。

| 项目 | 职责 |
|---|---|
| [kestra-overlay](https://github.com/ai-specs/kestra-overlay) | Kestra OSS 增强镜像、内置 OIDC 与 MCP、外部扩展承载 |
| [kestra-plugin-rbac](https://github.com/ai-specs/kestra-plugin-rbac) | 外部细粒度授权 jar、应用组管理、应用声明元数据与 Kestra 实际策略 |
| [kestra-plugin-amis-apps](https://github.com/ai-specs/kestra-plugin-amis-apps) | 独立 Flow 承载的 AMIS 页面、API 与可视化编辑器 |

上表是当前已接入项目清单，不是扩展能力的封闭清单。RBAC 是当前第一个已验证的
扩展功能集，不是开发或部署其他扩展的前置依赖。

| 目标 | 阅读入口 |
|---|---|
| 不启用 RBAC，先部署宿主 | 下方快速开始与模式 A |
| 使用当前 RBAC 组合 | “选择是否启用 RBAC”及插件 README |
| 以 Flow 提供页面、API 与编辑器 | [AMIS Apps 部署](docs/amis-apps-deployment.md) |
| 从零体验宿主与扩展，并保留可复验现场 | [首次使用路线](docs/first-use-journey.md) |
| 接入新的扩展功能集 | “接入其他扩展功能集”及 overlay README 的通用扩展接入指南 |
| 升级共同使用的宿主 | “已有安装升级与恢复验收” |

当前扩展清单与状态见 [扩展功能集清单](docs/extensions.md)。清单只记录接入状态、
仓库和正式产物入口；业务规则不复制到本 README。

---

## 快速开始

以下默认启动模式 A，不启用扩展。需要 RBAC 时，先按[模式 B](#模式-b使用-rbac自动首装)
安装 jar 并设置开关，再首次启动；需要页面与 API 时参阅[AMIS Apps 部署](docs/amis-apps-deployment.md)。

前置条件：Git、Docker Engine 或 Docker Desktop、Docker Compose 2.24.4+，以及仓库和
宿主私有 GHCR 镜像的读取权限。本机端口8080需空闲。只运行宿主不需要 JDK、Gradle 或 Node.js；
使用自动产物核验和维护者测试时，才按对应文档安装工具。

### 1. 克隆仓库

```bash
# macOS / Linux
git clone --recurse-submodules git@github.com:ai-specs/kestra-monorepo.git
cd kestra-monorepo
```

```powershell
# Windows PowerShell
git clone --recurse-submodules git@github.com:ai-specs/kestra-monorepo.git
cd kestra-monorepo
```

> 已有工作树缺少 submodule 时，运行 `git submodule update --init --recursive`。

子模块锁定的是已验收运行版本，不自动跟随各独立仓 `main`。独立仓较新的文档整理
不会自动更新这里的 jar、镜像或子模块。当前部署按本仓指南和版本锁执行；
查看最新排版与导航可打开独立仓的 GitHub README，但其新增能力仍须与锁定产物核对。
不要为获取新文档运行 `git submodule update --remote`，它会改变源码选择。

### 2. 配置环境变量

```bash
# macOS / Linux
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

编辑 `.env`，至少修改：

| 变量 | 说明 |
|---|---|
| `POSTGRES_PASSWORD` | 数据库密码，自行生成 |
| `KESTRA_OIDC_UI_CLIENT_SECRET` | OIDC UI client secret，自行生成 |
| `KESTRA_IMAGE` | overlay 镜像 digest（.env.example 已填入当前已验证的正式版本） |
| `KESTRA_OIDC_BOOTSTRAP_USERNAME` / `PASSWORD` / `EMAIL` | 可选；不填则首次启动后在 UI 手动创建账号 |

> 镜像来自私有 GHCR 包，拉取前需 `docker login ghcr.io -u <你的GitHub用户名>`，凭据需有 `read:packages` 权限。

### 关于 KESTRA_IMAGE

`KESTRA_IMAGE` 使用镜像 digest（`@sha256:...`）而非 tag，确保每次部署可复现。

`.env.example` 中固定的是本仓选定的正式宿主 digest，不自动跟随
宿主最新发布。更新前必须核对所有已启用扩展的公开契约、正式编译输入及组合结果：

```bash
# 查看宿主正式检查记录；不自动改变当前部署版本
gh run list -R ai-specs/kestra-overlay --workflow overlay.yml --status success --limit 5
```

> ⚠️ 不要随意改用 `latest` tag 或未验证的候选 digest。digest 与插件 jar 的兼容性由 CI 验证保障。

### 3. 启动服务

```bash
docker compose config --quiet
docker compose pull
docker compose up -d
docker compose ps
```

如启动失败，先执行 `docker compose logs --tail=100 kestra` 和 `docker compose logs --tail=100 postgres`
定位配置或连接错误；不要清空数据卷来重试。示例仅用于本机 `localhost:8080`，对外部署还需
按[宿主 OIDC 部署契约](kestra-overlay/docs/r-oidc-server.md)统一配置 issuer、公开 URL、回调与 HTTPS。

### 4. 访问

打开 <http://localhost:8080/ui/>，按首装页面创建账号，再经登录页进入仪表盘。
如果数据库已经安装过，会直接进入登录流程，不会再次创建管理员。
模式 A 保留登录认证，但不提供 RBAC 的细粒度授权。

停止服务用 `docker compose stop`；更新配置后用 `docker compose up -d`。
**不要运行 `docker compose down -v` 清理日常部署**，它会删除数据库和存储卷。

---

## 目录结构

```
kestra-monorepo/
├── docker-compose.yml      # 编排：postgres + kestra
├── .env.example            # 环境变量模板
├── deployment/
│   ├── plugins/            # 任务插件（Kestra 自动加载）
│   └── libs/              # 应用 classpath 扩展（如 rbac jar）
├── kestra-overlay/        # submodule：宿主镜像
├── kestra-plugin-rbac/    # submodule：RBAC 插件
├── kestra-plugin-amis-apps/ # submodule：AMIS 页面与 API 插件
├── docs/                   # 需求与契约文档
└── scripts/                # 验收与辅助脚本
```

---

## 数据持久化

| 容器 | 持久卷 | 内容 |
|---|---|---|
| postgres | `postgres-data` | 数据库文件 |
| kestra | `kestra-data` | 内部存储（storage/queue） |

任务插件文件放在 `deployment/plugins/`，已登记的 classpath 扩展放在 `deployment/libs/`。
仅替换 jar 后需 `docker compose restart kestra` 重启 JVM；配置变更使用
`docker compose up -d` 更新容器配置。

## 接入其他扩展功能集

1. 将独立 `kestra-plugin-*` 仓作为本仓 submodule，并在
   [扩展清单](docs/extensions.md)登记状态和文档入口。业务及公开配置由扩展仓定义；
   接入通道、classpath 登记与 SPI/SDK 要求以宿主
   [扩展接入指南](https://github.com/ai-specs/kestra-overlay/blob/main/README.md#通用扩展接入指南)为准。
2. 取得与所选正式宿主兼容、已通过独立 CI 的扩展产物，核对 provenance 和 hash；
   按扩展说明为 Compose 增加挂载、配置或服务，同步非秘密环境变量说明。
   当前 Compose 只预置已接入组合，不提供任意 jar 自动发现或自动安装。
3. 为新组合增加生产流程验收，验证装载、真实登录、保存读回、允许/拒绝与副作用，
   以及适用的停用、缺组件、撤权和迁移；验证与其他已启用扩展同时运行的行为。
   本仓负责组合，宿主和扩展各自负责公共机制及业务/UI 的独立验收。

现有 Release 选择器支持清单中的两个插件，`select-application-project-release.py`
及应用组验收脚本专用于 RBAC；新扩展必须提供自己的正式产物核验与集成用例，
不能将 RBAC 矩阵通过写成新扩展已验收。

---

## AMIS Apps：正式产物部署

AMIS Apps 让一个 Flow 承载 JSON 页面、页面 API 和执行逻辑，包含可视化编辑器。
它可单独使用，也可与 RBAC 组合。按[AMIS Apps 部署指南](docs/amis-apps-deployment.md)
安装已发布 jar、设置开关并验证页面；业务声明与示例归[AMIS 插件 README](kestra-plugin-amis-apps/README.md)。


---

## 选择是否启用 RBAC

本仓支持两种部署模式，通过 `.env` 中的 `KESTRA_RBAC_ENABLED` 切换。
模式 A/B 只描述当前组合是否启用 RBAC，不是对所有未来扩展的分类。
两种模式使用相同的 `kestra-overlay` 镜像和宿主补丁。模式 A 不要求装载
`kestra-plugin-rbac` 插件 jar；模式 B 装载该 jar 并开启 RBAC。
模式 A 不是未应用 overlay 补丁的上游镜像。宿主修复必须兼容两种模式。

### 模式 A：不使用 RBAC（当前默认）

`.env` 中 `KESTRA_RBAC_ENABLED=false`（默认值）。

启动后流程：
1. `docker compose up -d`
2. 访问 `/oidc/setup` 创建管理员账号
3. 访问 `/oidc/login` 登录
4. 进入 `/ui/main/dashboards` 正常使用

无需任何额外操作。Kestra 标准 OIDC 认证可用，但不提供细粒度资源授权。

### 模式 B：使用 RBAC（自动首装）

Compose 默认关闭上游匿名用量与 UI 事件上报，使用
`kestra.anonymous-usage-report.enabled: false` 和
`kestra.ui-anonymous-usage-report.enabled: false`。这两个配置不影响 RBAC 授权或生产登录。

本仓当前选定插件提交 `f47fac8`，成功源 CI `46821997337`、发布 CI `46824973049`，正式 jar SHA-256：
`dc4fd08151603b38675dc3d45c3797c2227c39d0b482edbaac3e33957da5f101`。
先安装并登录 GitHub CLI（`gh auth login`），账号须能读取插件仓 Release。
下方 macOS/Linux 命令还需要 Node.js 24 读取版本锁；Windows PowerShell 使用其 JSON 命令。
当前选择的完整 tag 由版本锁读取，不使用 latest。四项资产用途见 Release 发布文字。

```bash
# macOS / Linux；在本仓根目录执行
mkdir -p .work deployment/libs
test ! -e .work/rbac-release
RBAC_RELEASE_TAG=$(node -p "require('./deployment/amis-apps-release.json').rbacRelease.tagName")
gh release download "$RBAC_RELEASE_TAG" -R ai-specs/kestra-plugin-rbac --dir .work/rbac-release
cd .work/rbac-release
# macOS；Linux 使用 sha256sum -c SHA256SUMS
shasum -a 256 -c SHA256SUMS
cd ../..
cp .work/rbac-release/kestra-rbac-authorizer.jar deployment/libs/kestra-rbac-authorizer.jar
# macOS
shasum -a 256 deployment/libs/kestra-rbac-authorizer.jar
# Linux
sha256sum deployment/libs/kestra-rbac-authorizer.jar
```

```powershell
# Windows PowerShell；在本仓根目录执行
New-Item -ItemType Directory -Force .work, deployment/libs | Out-Null
if (Test-Path .work/rbac-release) { throw 'Use a new download directory' }
$RbacSelection = Get-Content deployment/amis-apps-release.json -Raw | ConvertFrom-Json
gh release download $RbacSelection.rbacRelease.tagName -R ai-specs/kestra-plugin-rbac --dir .work/rbac-release
if ($LASTEXITCODE -ne 0) { throw 'Release download failed' }
Get-Content .work/rbac-release/SHA256SUMS | ForEach-Object {
  $ExpectedHash, $AssetName = $_ -split '  ', 2
  $ActualHash = (Get-FileHash (Join-Path .work/rbac-release $AssetName) -Algorithm SHA256).Hash.ToLower()
  if ($ActualHash -ne $ExpectedHash) { throw "Checksum mismatch: $AssetName" }
}
Copy-Item .work/rbac-release/kestra-rbac-authorizer.jar deployment/libs/kestra-rbac-authorizer.jar
(Get-FileHash deployment/libs/kestra-rbac-authorizer.jar -Algorithm SHA256).Hash.ToLower()
```

将命令输出与上方 SHA-256 比较；不匹配时不要启动。下载目录已存在文件时，先确认它们
是否属于同一正式 Release，不覆盖其他版本。已有部署替换 jar 前保留旧正式文件和数据备份。
自动化部署和完整证据校验使用[维护者选择器与验收入口](docs/compose-acceptance.md)，固定 ID 和资产摘要；
手动 checksum 不能代替成功 CI、来源与根仓组合验收。

使用本仓选定的正式 overlay 镜像与兼容插件 jar。空数据库首次部署只需：

1. 按上方版本锁从正式 Release 下载插件 jar，放到本仓
   `deployment/libs/kestra-rbac-authorizer.jar`。
   按下方已核对的 SHA-256 验证文件；不编译宿主或插件。
2. 在 `.env` 中设置 `KESTRA_RBAC_ENABLED=true`。默认 UI scopes 保持原值，宿主自动补充应用组选择 scope。
3. 运行 `docker compose up -d`，打开 `http://localhost:8080/ui/`。
4. 在首装页阅读“已启用细粒度访问控制”提示，填写账号并创建。账号、应用组、初始权限及首账号授予在一个事务中完成，不需要 JSON 或 Java CLI。
5. 使用新账号登录，进入 dashboard；从导航进入访问控制管理，复核初始 `main` 应用组及 `admin` scope。

首次可用后，按[首次使用路线](docs/first-use-journey.md#登录后先做什么)体验
Flow 保存与执行、权限管理、AMIS 页面和编辑器；该路线也说明正常拒绝与缺陷如何区分。

RBAC 首装授权、权限表达式、账号生命周期和管理页面行为由插件仓维护；本仓只保留部署步骤与组合验收入口。详见 [插件 README](kestra-plugin-rbac/README.md) 和 [RBAC 首次安装体验](docs/rbac-onboarding-experience.md)。

缺 jar 时，首装页显示明确的下载与放置位置并阻止创建半成品账号。补放 jar 后运行
`docker compose restart kestra`，原页面会自动等待恢复并重新获取表单；不会存储密码或自动重放创建请求。
正常在启动前已放好 jar 的首装全程无需重启。

已经完成安装的数据库不会再次开放首装或自动补授管理员。不得删除安装凭据或清空用户来重复首装；已有部署按插件公开维护流程处理，先保护原数据。

> 本节 RBAC 正式宿主 `4c5ba4d` 的 CI `46373108361` 五个 job 成功；当前部署选择须与插件 provenance 一并核对。
> 插件 `f47fac8` 消费该正式宿主输入，源CI与发布CI成功，实际Release资产须与版本锁核对；
> 后端337、PostgreSQL115（含声明升级9）、生命周期30、页面984均通过，部署前核对 jar 哈希。
> 根仓 CI 独立验证正式组合的生产流程、授权范围与副作用；不能用独立仓 CI 代替。
> AI 入口需要显式租户 READ/EXECUTE；普通资源的全域读取不隐含执行、输出或租户级功能授权。

权限模型和表达式规则不在部署 README 重复维护，统一以插件 README 的“权限表达式规则”为准。

---

## 验收测试

维护者运行真实组合验收的前置、命令、测试范围及升级恢复入口，统一见
[维护者组合验收](docs/compose-acceptance.md)。部署用户不需要运行这些测试才能使用系统。


---

## 文档导航

| 文档 | 内容 |
|---|---|
| [docs/ci-duration-observation.md](docs/ci-duration-observation.md) | CI 用时基线、持续观察与治理触发条件 |
| [docs/plugin-artifact-delivery.md](docs/plugin-artifact-delivery.md) | 插件 jar 的长期 Release 分发、校验与历史兼容 |
| [docs/application-group-target-model.md](docs/application-group-target-model.md) | 应用组概念模型 |
| [docs/rbac-ui-contract.md](docs/rbac-ui-contract.md) | RBAC UI 授权契约 |
| [docs/access-control-ui-requirements.md](docs/access-control-ui-requirements.md) | 访问控制管理 UI 需求规格 |
| [docs/rbac-onboarding-experience.md](docs/rbac-onboarding-experience.md) | RBAC 首次安装使用流程与验收条件 |
| [docs/amis-apps-requirements.md](docs/amis-apps-requirements.md) | AMIS Apps 扩展功能集需求基线 |
| [docs/upstream-upgrade-acceptance.md](docs/upstream-upgrade-acceptance.md) | 上游升级、正式输入与模式 A/B 一致恢复验收 |
| [docs/README.md](docs/README.md) | 按读者任务分类的文档目录及历史归档 |
| [docs/compose-acceptance.md](docs/compose-acceptance.md) | 维护者生产组合验收命令与边界 |

### 已有安装升级与恢复验收

升级前备份数据库、存储、安装凭据和配置，不把更换旧镜像当作完整回滚。
操作与验证边界见[升级与恢复验收](docs/upstream-upgrade-acceptance.md)；
宿主上游升级规则归 [overlay 升级指南](kestra-overlay/docs/upstream-upgrade-agent.md)。
