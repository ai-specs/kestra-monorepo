# 首次使用路线

本文面向第一次接触项目的使用者，说明阅读顺序、可尝试的功能和成功预期。
它不是已执行的体验报告，也不保证每项操作已在你的环境通过。发现文档或产品问题时，
保留实际页面、操作和结果，不为符合说明而修改产品或放宽权限。

## 本次使用目标：完整系统

从[根仓快速开始](../README.md#快速开始)部署宿主、RBAC 和 AMIS Apps，
在同一个实例完成下方全部扩展功能的体验。先安装两个jar、开启两个开关，再创建首账号。
模式 A/B 是配置区别，不要求新用户先用模式 A，再重新安装模式 B。

### 可选部署配置

| 想体验什么 | 起点 | 首次启动前需要什么 |
| --- | --- | --- |
| 登录、原生 Flow 与执行 | [模式 A](../README.md#模式-a不使用-rbac当前默认) | 配置密码和 client secret；不装 RBAC jar |
| 以上能力及用户、scope、资源授权 | [模式 B](../README.md#模式-b使用-rbac自动首装) | 先安装锁定的 RBAC jar，再开启 RBAC，最后创建首账号 |
| Flow 承载的页面、API、可视化编辑 | [AMIS 部署](amis-apps-deployment.md) | 安装锁定 AMIS jar；可选同时启用 RBAC |

默认 Compose 是本机 `http://localhost:8080` 的单实例示例，数据库不对外暴露端口。
使用 `localhost` 与使用 `127.0.0.1` 可能形成不同 cookie/issuer 来源，体验中保持文档约定的地址。
不要为避开已有服务而只修改端口映射：公开 URL、issuer、回调等也必须一致。

一次只运行一套体验组合和一个 PostgreSQL。完整路线使用模式 B + AMIS；
若还要对照模式 A 的全新首装，先安排独立安装与资源窗口，不在已安装模式 B 数据库上
仅切换开关后把结果称为模式 A 首装。不要删除用户数据或安装凭据来重开首装。
一般使用者不需要从头体验每种组合。

## 阅读与启动顺序

1. 阅读[根仓快速开始](../README.md#快速开始)，准备 Git、Docker、Compose、GHCR 访问和新 `.env`。
2. 按[AMIS 部署的模式 B](amis-apps-deployment.md)下载并核验两个 jar、开启两个功能，再首次启动。
   jar 放在 `deployment/libs`，不是任务插件目录 `deployment/plugins`。
3. `docker compose config --quiet` 检查配置，启动后用 `docker compose ps` 检查服务。
   浏览器进入 `/ui/`，创建首账号，完成生产登录；没有默认账号或密码。
4. 首装成功后刷新页面，再退出和重新登录。预期不重复进入首装，也不丢失已保存数据。
5. 模式 B 先复核访问控制页面的初始权限，再做下面的功能尝试。AMIS 入口权限需明确授予。

若 README 要求未说明的工具、找不到页面入口、给出的链接失效或保存步骤不清楚，
这些都是应记录的使用问题；不要默认是自己的操作失误。

## 登录后先做什么

### 原生 Flow 与执行

在原生 Flows 页面创建一个 `company` 或其子空间下的简单 Flow。使用当前宿主已提供
的任务类型；本镜像关闭插件自动安装，不要先选需要额外任务插件的示例。
保存明确变更，离开后重新打开确认内容仍在，再创建执行并观察终态、日志和输出。
保存成功、执行创建、执行成功、日志可读是不同结果，分别记录。

### RBAC 管理

从访问控制页面查看 `main` 应用组、scope、`kestra-ui` 的应用运行时权限和用户授予。
理解三个对象：permission 描述能力，scope 关联能力，用户授予决定账号可用的 scope。
详细字段和表达式归[RBAC 使用说明](https://github.com/ai-specs/kestra-plugin-rbac#readme)。

可以新增测试账号、按页面要求处理首次密码，再给它授予限定范围，例如仅 `company.sub.*`。
使用退出入口换号验证：该范围内能否查看、修改；范围外是否被拒绝；列表是否只含获准数据。
“账号创建成功”不等于权限验证通过；不要依靠管理员身份替代测试账号的实际操作。
首账号默认也不能在非 company 子树写入 Flow/KV；这类403可能是正常授权结果。
命名空间表达式、资源和动作须明确声明，不通过配置管理员旁路或修改数据库绕过。

### AMIS 页面与 API

按[部署指南](amis-apps-deployment.md)和锁定版本的公开示例，保存 `company.p1/p1-async`
Flow 及 `/p1/controls.json` namespace file，再打开
`http://localhost:8080/company.p1/p1-async/pages/home`。
选择 Scenario 为 `save`，填写 Name、Category 并提交，预期出现 `Saved: <Name>`，
并能在原生执行页面确认对应执行。更复杂的等待、失败、多页面/API场景按插件示例逐项尝试。
不要把预期失败场景的错误提示当作应用整体故障，也不要只凭提示成功就认定执行与数据正确。

模式 B 的页面/API入口另需 `EXTENSION_ROUTE / EXECUTE`，ID 为 `amis-apps`，
并限定命名空间范围；它不代替 Flow READ/EXECUTE、EXECUTION CREATE/READ/ACCESS_OUTPUTS。
在既有 `kestra-ui` 应用的权限中维护，不新增另一套“AMIS 应用”或专属应用管理 tab。
相关 Flow 任务读取依赖仍按原生执行链检查。首账号不会自动获得 AMIS 入口能力。

### AMIS 编辑器

已保存上述页面后打开 `http://localhost:8080/company.p1/p1-async/editor`。
编辑器要求同一入口能力、Flow READ 及对应 namespace file 管理权限，和执行页面的权限不同。
在当前命名空间中选择已有 JSON，修改可见标题或字段，预览、保存、刷新读回，
再打开运行页面确认变化。父级文件只读，预览不等同于已保存，保存不会修改 Flow 声明。
只读账号应能查看但不能保存；拒绝保存时核对原文件未变。具体字段边界以
[编辑器契约](https://github.com/ai-specs/kestra-plugin-amis-apps/blob/main/docs/runtime-contract.md#p3-编辑器契约)为准。

### 其他能力

OIDC 外部应用和 MCP 客户端接入按[宿主协议指南](https://github.com/ai-specs/kestra-overlay/blob/main/docs/host-deployment.md)。
这些能力需要独立客户端配置、scope 与授权，不是登录 UI 后自动完成的功能。
无法取得合适客户端或前置配置时，记录未体验原因，不计为通过或产品失败。

## 出现问题时

| 现象 | 先核对什么 |
| --- | --- |
| 镜像拉取403 | GHCR登录与包读取权限；Git仓可读不保证包可读 |
| 端口占用或跳转到错误地址 | 已有实例、Compose端口、公开URL和issuer是否一致 |
| 首装提示缺少RBAC组件 | jar名称、挂载位置与摘要；补放jar后需重启JVM |
| 登录后403 | 当前账号的有效scope、入口能力、资源范围及动作，不直接关闭RBAC |
| AMIS页面404 | 精确namespace/Flow/page ID、声明和功能开关，保留实际URL |
| 页面提交失败或保存后不一致 | 截取当前页面和错误，记录请求结果、原生执行和实际文件读回 |

查看 `docker compose logs --tail=100 kestra` 辅助定位，分享前移除凭据、cookie、token及敏感业务内容。
禁止用 `docker compose down -v` 作为通用排错步骤。

## 保留现场与用户报告

供他人二次验证时，保持最后一套实例、数据卷、已验证jar及配置运行状态，不清空数据。
测试浏览器页面可以保留；账号密码、client secret和数据库密码只留在被忽略的私密文件，
报告提供私密凭据的本机位置，不填写明文。没有共享凭据时，不宣称他人可直接复验。

报告写明实际入口、仓库提交、版本锁、镜像digest、jar摘要、Compose项目名、容器状态、
最后保留的模式、测试账号权限角色、示例路径，以及如何重新打开页面。
区分以下结果：已实际完成且保存读回、符合权限的预期拒绝、有效缺陷、文档不清、未体验。
每个问题记录操作序列、预期、实际、截图/脱敏证据和影响，不用HTTP200代替浏览器交互结论。
不要在用户二次验证前擅自修复或覆盖问题现场；需要改变现场时先保留证据并说明变化。
