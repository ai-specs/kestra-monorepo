# 缺陷评审裁决与处置记录（2026-12-10）

> 本文记录 2026-12-10 一次静态评审的维护者裁决、来源归属和处置进度。
> 原评审只读代码。处置后的发布与验证证据见第 8 节；独立仓发布不等于根仓组合验收通过。
> 上游引入的问题只记录，等待上游修复，不提前处理。

## 1. 维护者裁决

| 编号 | 裁决 | 维护者给出的理由 |
| --- | --- | --- |
| R1 | 上游 AI 不在改造范围。改造前不得对上游 AI 做任何扩展或补丁。改造后也不得对 AI 循环做 RBAC 改造；RBAC 只作用于大模型的工具调用环节，并指向 RBAC 对上游常规对象的扩展 | 中国国内不支持上游 AI 限定的模式，上游 AI 相关功能必然要改造 |
| R2 | 默认部署监听部署机器的全部网络接口、首装窗口“先到先得管理员”不算问题，不调整 | 部署机器默认没有对外 IP，外部访问经网关等设备转发 |
| R3 | 转发 Flow HTML 页面无法使用独立源或独立子域，必须用其他方案解决 | 未给出 |
| R4 | 登录限速和用户名时序枚举暂不考虑 | 不考虑此类攻击 |
| R5 | 上游引入的风险和问题只记录，被动等待上游修复，不提前处理 | 提前处理对外来和上游升级不利 |
| R6 | 其余问题无意见 | 与 R1–R4 单独说明的问题类似者，采用相同方式 |

裁决后维护者另行选择：H2 采用方案 A（只放行带 nonce 的脚本）；0399 与 0400 现在移除 AI 循环部分；
其余已确认的问题三个仓都开始。

R1 的全文、边界、移除范围和连带范围见
[overlay 的 AI 范围裁决](../kestra-overlay/docs/ai-scope-and-tool-authorization.md)。

## 2. 来源归属与处置进度

结论：原评审的各项都由本组三个仓引入，没有由上游直接引入的项。
“上游缺少某能力”是这些补丁和插件存在的原因，不是下表问题的引入方。
实施过程中新观察到的问题不在这张表里，见第 3 节的 U3 和第 6 节。

独立仓发布状态和根仓验证范围以第 8 节为准。

| 编号 | 问题 | 引入方 | 处置 |
| --- | --- | --- | --- |
| H1 | AI 输出通道对每个输出事件重新评估授权，队列满即失败 | overlay 补丁 0399 | 已按 R1 移除。移除后撤权不再中断进行中的模型回复，在下一次入口请求或工具调用时生效 |
| H2 | 转发页面与主应用同源，CSRF token 写入作者文档，CSP 缺少 `form-action` | kestra-plugin-amis-apps 的页面转发设计 | 已按方案 A 实施。见第 4 节 |
| H3 | 默认监听全部网络接口，首装窗口先到先得 | 部署配置 | 按 R2 不处理 |
| I1 | 授权拒绝与基础设施故障返回同一结果，没有日志 | overlay 补丁 0399 | 部分实施：工具调用环节的授权拒绝写审计日志。拒绝与评估不可用的返回结果没有区分 |
| I2 | AMIS 同步接口的全局并发槽可被慢请求体占满，异步接口没有提交限流 | kestra-plugin-amis-apps | 已实施。SYNC 许可改在请求体读取之后、创建 execution 之前获取；ASYNC 按账号每分钟上限，默认 300，可配置 |
| I3 | 授权评估不复用：AMIS 轮询和列表结果逐条授权重复评估 | overlay 补丁 0330、0399 与插件轮询 | 未实施 |
| I4 | 编辑器保存时持有数据库连接和 advisory lock 期间做文件存储读写 | kestra-plugin-amis-apps | 部分实施：同一实例的保存先在本进程排队，等待期间不持有数据库连接。存储读写仍在 advisory lock 的事务内，跨实例互斥仍靠 PostgreSQL。进程内队列按锁键哈希分为 64 条，不同文档可能互相等待，已写入插件契约文档 |
| I5 | 授权主体在四处手工构造，字段不一致 | 插件三处，overlay 补丁 0399 一处 | 已实施：插件用一个工厂构造主体，编辑器不再丢弃角色。overlay 0399 的一处本来与宿主一致 |
| I6 | 登录限速未找到证据，存在用户名时序枚举 | overlay 自有 OIDC 补丁 | 按 R4 不考虑 |
| I7 | 验收用假模型传输服务绑定全部网卡且无认证 | 根仓验收脚本 | 已实施：传输服务要求每次运行随机生成的密钥，控制接口和模型接口都校验；Linux 之外的系统绑定回环地址。离线测试通过；使用正式镜像的根仓 CI 已完成真实 Compose AI 验收，见第 8 节 |
| I8 | 静态资产每次请求重新校验，且禁止缓存 | kestra-plugin-amis-apps | 部分实施：完整性校验改为每个资产在进程内一次，之后从内存提供；每次请求仍经过授权门。浏览器缓存没有放开，资产响应继续 `no-store`，见第 5 节 |
| D1 | 撤权延迟没有契约数字 | overlay 补丁 0399 | 按 R1 处理，随 H1 |
| D2 | 授权与 AI 链路没有指标、追踪和拒绝审计 | overlay 补丁与两个插件 | 部分实施：只有 I1 所述的拒绝日志。没有指标和追踪 |
| D3 | 补丁堆叠、反射测试、工具名白名单默认拒绝且无记录 | overlay | 未实施；AI 部分随 R1 |
| D4 | AI 验收只验证授权管道，不验证模型行为 | 根仓验收脚本 | 未实施；随 AI 验收阶段处置 |
| D5 | 运行时限在三处硬编码，同步超时不在契约中 | kestra-plugin-amis-apps | 未实施 |
| D6 | 验收代码规模大且有重复 | 根仓验收脚本 | 未实施 |
| L1 | `deployment/plugins` 以读写方式挂载 | 部署配置 | 已实施：改为只读挂载。用根仓 Compose 文件实际启动验证通过，见第 5 节 |
| L2 | 数据库密码经 Compose 插值进入容器环境 | 部署配置 | 未实施，原因见第 5 节 |
| L3 | 旧凭据备份留在工作目录 | 本地工作目录 | 未处理。删除凭据备份需要维护者明确授权 |
| L4 | 残留文件和历史 jar | 本地工作目录 | 未处理。需要维护者确认清理范围 |
| L5 | 诊断日志按关键词整行脱敏 | 根仓验收脚本 | 已实施：含关键词的行仍整行脱敏；不含关键词的 URL 凭据、JWT、`key=` 查询值和 GitHub 令牌改为就地遮蔽。AI 验收脚本改用共享的脱敏函数 |
| L6 | 旧策略引擎的 `METADATA` 语义与应用组引擎不同 | kestra-plugin-rbac | 未实施 |

### I2 的实施要点

- 被 429 拒绝的请求不创建 execution，也不读取请求体。ASYNC 上限由每个插件实例分别计数，默认值
  300/分钟/账号是主控定的。SYNC 提交只受并发许可约束。
- 根仓 Compose 没有暴露 `kestra.amis-apps.max-async-submissions-per-minute`。根仓验收断言容器内
  `amis-apps` 配置块的精确形状，新增配置项要和插件正式发布一起处理。

## 3. 上游引入、只记录的问题

按 R5，本节各项只记录。等待上游修复，不在本组补丁、插件或验收中提前处理。

### U1 命名空间文件接口可以作为同源脚本加载

- 现象：固定 BASE `v2.0.13` 的 `NamespaceFileController` 用
  `@Get(uri = "{namespace}/files", produces = MediaType.APPLICATION_OCTET_STREAM)` 返回
  文件内容。控制器内没有设置 `X-Content-Type-Options: nosniff`。在 overlay 补丁中检索
  `nosniff`，没有找到为该路由补加此头的代码。
- 影响：同源页面可以用 `<script src>` 加载该接口返回的文件内容。前提是查看者对该命名空间文件有读权限。
  因此 H2 不能只依赖 `script-src 'self'`。
- 核对命令（在 BASE 为该提交的上游树执行）：

```bash
git show 61da533e0754fcdd6c69cc2ae598dc9e72a0ccfe:webserver/src/main/java/io/kestra/webserver/controllers/api/NamespaceFileController.java
```

- 浏览器实测（2026-12-10，本地 Chromium 159.0.8154.6）：用本地 HTTP 服务按同一响应形状提供脚本
  （`application/octet-stream`，无 `nosniff`），页面策略为 `script-src 'self'` 时该脚本被执行；
  页面策略为 `script-src 'nonce-…' 'strict-dynamic'` 时被浏览器拦截并报告 CSP 违规。
  实验没有经过真实宿主的路由，宿主路由上的实际表现未验证。
- 与 H2 的关系：H2 的方案 A 在不依赖本项修复的前提下成立。

### U2 上游 AI 工具默认不携带授权

见 [overlay 的 AI 范围裁决](../kestra-overlay/docs/ai-scope-and-tool-authorization.md) 第 5 节。

### U3 单机模式下 Web 服务先于执行器就绪，启动期提交的确认可能不送达

实施过程中观察到，2026-12-10 记录。

- 现象（插件仓 P1 生产隔离栈，已发布宿主镜像 `sha256:053dc7a3…`）：`server standalone` 先启动 Web 服务，
  后启动执行器。四次运行里，首个 API 提交都比执行器启动早到约 1 至 5 秒。其中三次执行器启动后
  立即处理并返回 202（请求耗时 1.5 至 2.7 秒）。另一次早到约 5 秒，执行已创建并成功完成，宿主没有
  返回响应；页面在运行时的请求超时后显示 `Request timed out` 和“提交结果未知”。
- 机制（读取 BASE `v2.0.13` 源码）：`WebhookService.startExecution` 经 `AsyncOperationWaiter` 等待
  执行器处理后的确认事件，最多等 `kestra.async-operations.wait-timeout`（默认 30 秒）。那一次运行里
  确认事件为什么没有送回请求，没有定位到。P1 隔离栈关闭了 RBAC 和类型化授权，宿主的授权门是直通，
  提交路径上只有这一处等待。
- 影响：宿主启动窗口内到达的提交可能超时，execution 仍然执行。页面按“结果未知、不自动重试”处理。
- 归属：启动顺序和确认机制在上游代码里（`cli/.../StandAloneCommand.java`、
  `core/.../services/AsyncOperationWaiter.java`、`queue-jdbc/.../JdbcBroadcastSubscriber.java`）。
  按 R5 只记录，不在本组补丁中处理。
- 关联：插件的测试脚本只等待 `/ping`，本地运行里第一个用例每次都落在这个窗口里，见第 6 节。

## 4. H2 的同源约束与采用的方案

约束（R3）：无法使用独立源或独立子域，必须用其他方案解决。

| 方向 | 做法 | 状态 |
| --- | --- | --- |
| A：只放行带 nonce 的脚本 | 响应的 CSP 只允许带一次性随机值（nonce）的脚本；nonce 只由服务端加到运行时脚本；`form-action 'none'` 和 `base-uri 'none'` | 维护者选择。已实施 |
| B：固定外壳加隔离框架 | 页面地址返回固定外壳；作者 HTML 放在 `sandbox="allow-scripts"` 的框架中；数据经外壳的受限消息通道访问 | 未采用 |
| C：信任模型对齐 | 把页面 HTML 定为与 Flow 源码同级的可信内容，作者权限与 Flow 作者权限对齐并写入文档 | 未采用。它不是技术隔离 |

方案 A 的实施（kestra-plugin-amis-apps）：

- 页面响应的策略是 `default-src 'self'; script-src 'nonce-…' 'strict-dynamic'; …; base-uri 'none';
  form-action 'none'; frame-ancestors 'self'`。404 页面使用同一策略。
- nonce 只加到规范的运行时脚本元素：空的 `<script type="module" src="./assets/runtime.js"></script>`。
  策略文本和规范元素由 `contracts/forwarded-page-policy.json` 固定。
- 新增的限制：页面不得依赖 `<base>`，不得用原生 `<form>` 提交。这两项是主控为方案 A 加的，
  不在维护者选择的原文里；如不需要，可以把对应指令放宽为 `'self'`。
- 本地验证：
  - Java 单元测试核对 nonce 的位置、规范元素的识别和策略文本。
  - 合成页浏览器对照：旧策略下文件路由形状的脚本和任意同源脚本被执行，表单发往其他源；新策略下
    运行时、动态分块和 Worker 正常执行，其余脚本、事件处理器、`javascript:` 链接、表单和 `<base>`
    被拦截。
  - 真实运行时对照：用插件真实构建产物在 Chromium 中比较新旧策略。两种策略下页面渲染、条件显隐、
    模板表达式、提交、字体、CSV 和 Excel 导出的动态分块都正常，CSP 违规消息和页面错误为零。
  - P1 transport 的转发页面用例改为按生产响应形状下发策略，21 项全部通过；把策略换回旧文本时，
    该用例按预期失败。
  - P1 生产隔离栈 16 项、P2 生产隔离栈 18 项通过，使用真实宿主、真实登录和真实转发页面。
- 限制：策略控制脚本的执行，不控制页面外观，也不限制 AMIS schema 的表达式能力。
  只在 Chromium 中验证；其他浏览器未验证。

## 5. 未实施项的说明

- I8 的浏览器缓存：插件运行时契约写明“hash 资产可以 private cache”，但根仓组合验收
  （`scripts/amis-apps-native-cases.mjs`）要求资产响应的 `Cache-Control` 只能是 `no-store`，其测试把
  `private`、`no-cache` 列为必须拒绝的值。两处不一致。放开缓存需要同时修改根仓验收门，属于跨仓的
  安全响应头变更，由维护者裁决。裁决前资产响应保持 `no-store`；插件契约文档已改为与实际行为一致，
  并保留这条不一致记录。浏览器缓存的实现曾经完成并通过两轮本地运行，发现与根仓验收冲突后已从工作树
  撤回；撤回文件的副本留在插件仓 `.work/review-fixes-20261210/withdrawn-i8-browser-caching/`
  （被 Git 忽略，可能被清理）。
- L2：根仓验收工具通过“插值后的配置里有 `password: <数据库密码>`”来核对数据源密码与 PostgreSQL
  密码一致（`scripts/amis-apps-compose.mjs`），多份验收 fixture 也按这个形状编写。把密码改成运行时
  占位符，需要一起重做这项核对和这些 fixture。本项价值低、影响面大，暂不实施。
- L1 的验证（2026-12-10）：用根仓 `docker-compose.yml` 加一个只改端口和空 `libs` 目录的 override 启动
  固定镜像 `sha256:053dc7a3…`。`/ping` 返回 200，日志没有错误，`PluginScanner` 完成扫描；在容器内
  向 `/app/plugins` 写入返回 `Read-only file system`。当时 `deployment/plugins` 只有一个 `.gitkeep`，
  没有验证装载真实任务插件 jar 的情况。
- I7 的模型接口校验依据（2026-12-10）：正式宿主 jar 内的 `dev.langchain4j.model.googleai.GeminiService`
  使用 `x-goog-api-key` 请求头携带 API key。传输服务按这个请求头核对每次运行的密钥。
  Kestra 发出的真实请求是否通过校验，仍要在真实部署的 AI 验收中确认。
- I7 的连通检查（2026-12-10，macOS Docker Desktop）：绑定 `127.0.0.1` 的服务可以被容器经
  `host.docker.internal` 访问。Linux 上仍绑定全部网卡并依赖密钥；Linux 的连通性是按 Docker 的
  `host-gateway` 机制推断的，没有实测。
- L3、L4：涉及删除工作目录中的文件，其中包含凭据备份，需要维护者明确授权和清理范围。

## 6. 评审后新观察到的问题

本节各项不在原评审里，是实施和验证过程中观察到的。

### N1 插件生产隔离栈的测试脚本只等待 `/ping`

- 归属：kestra-plugin-amis-apps 的 `scripts/run-p{1,2,3}-production.mjs` 和对应的浏览器脚本。由本组引入。
- 现象：`/ping` 在 Web 服务可访问时就返回 200，此时执行器还没有启动（见 U3）。2026-12-10 的四次
  本地 P1 运行里，第一个用例的提交都比执行器启动早到。第三轮因此失败 1 项
  （`controls persist typed inputs`，16 项中其余 15 项通过），第四轮 16 项全部通过。失败证据保存在
  插件仓 `.work/review-fixes-20261210/run3-p1-failure/`（被 Git 忽略）。
- 影响：插件 CI 的生产隔离栈可能间歇失败。按 U3 的机制，失败不在本次改动的代码路径上。
- 处置：插件提交 `90cc00f` 让三套生产脚本在 `/ping` 之后等待 `Kestra is ready!`，覆盖 P3 重启和第二实例；P3 用例还在读取稳定后再断言败者草稿。正式源 CI 通过，见第 8 节。U3 的上游行为未改。

## 7. 评审与处置的限制

- 没有逐行阅读 OIDC 补丁 0100–0390 的其余部分、两个插件的发布脚本和前端组件。
- 上游 AI 编排器的提示词、历史压缩和确认绑定不在本组仓库内，没有评审。
- U1 只在本地模拟响应上做了浏览器实验，没有对真实宿主路由做浏览器实测。
- U3 里那一次运行的确认事件为什么没有送回请求，没有定位到，也没有做复现实验。
- 0400 补丁未改，等待维护者确认。L3/L4 涉及凭据备份，未清理。
- 根仓新增断言分别检查正在等待的模型继续回复、新入口拒绝、工具调用拒绝，以及已保存执行、队列和存储没有变化。正式组合证据不能由离线测试代替。

## 8. 交付与验证记录（2026-12-10）

| 所属仓 | 产物与证据 |
| --- | --- |
| kestra-overlay | `31b4a788e315ae9e95d9cfd0c1a8f7b2c05a9f56`，[CI 48484703872](https://github.com/ai-specs/kestra-overlay/actions/runs/48484703872) 五个作业通过并推广。镜像与 executable 指纹见运行提交 `2f02d35` 当时的选择文件。 |
| kestra-plugin-amis-apps | `c70bbf866a5a1873b7b848ba16198a06de19a663`，[源 CI 48495475456](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/48495475456) 与[发布 CI 48498672808](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/48498672808) 通过；正式 Release ID `476324643`；已下载并核对四个资产。Java 449 项、UI 单元 278 项，P1/P2/P3 生产隔离 16/18/14 项均通过，无跳过。 |
| kestra-plugin-rbac | `135c4a725b5ea9856da02ebd67c1ee8485156efd` 已推送；独立克隆构建及 Chromium 984 项通过，[源 CI 48499825123](https://github.com/ai-specs/kestra-plugin-rbac/actions/runs/48499825123) 与[发布 CI 48502552716](https://github.com/ai-specs/kestra-plugin-rbac/actions/runs/48502552716) 通过；正式 Release ID `476349329`；已下载并核对四个资产。Java 337、PostgreSQL 115、生命周期 30、Chromium 984 项通过，无跳过。 |
| 根仓 | 运行提交 `2f02d3573f17f9db388ee3ff80ba3bd58f854aa4` 的[组合 CI 48505722394](https://github.com/ai-specs/kestra-monorepo/actions/runs/48505722394) 三个作业通过。已下载并核对正式报告、镜像 digest、宿主 executable 与两个 jar 的 SHA-256；结果与部署选择一致。 |

- `compose`：22 个阶段通过，包含 56 项 REST、147 项必需集成检查和 88 项生产 UI 检查；无失败、跳过或未运行的必需项。真实 AI 用例使用受控模型传输：撤权后原回复继续，新聊天返回 `403`，`read_execution` 被拒绝，线程恢复空闲；执行、队列和存储均未变化。
- `amis-p0`：P0–P4 分别通过 44、24、24、19、14 项，无失败、跳过或未运行项。
- `upgrade`：模式 A、B 的升级与一致恢复各通过 19 个阶段，未保留测试资源。
- 本地完整重跑在浏览器访问外部 feed 时报告 `ERR_NETWORK_IO_SUSPENDED`，未计为通过。上述组合结论取自同一运行提交的成功 CI 报告。

其他本地证据：overlay 结构检查 15 项通过；AMIS 本地第八轮使用正式宿主镜像，27 步全部通过，包括 Java 449 项、P1 生产隔离栈 16 项、P2 18 项及 P3 14 项。六组回归红例保存在插件仓被 Git 忽略的 `.work/review-fixes-20261210/red/`。本地隔离栈和独立 CI 不是根仓 Compose 验收。


## 9. 复评归属与处置顺序（2026-12-10）

复评以运行提交 `2f02d35` 对应的部署选择为基线。本节编号加 `R2-` 前缀，仅用于区分本节与前文编号，不改变既有维护者裁决。第 8 节保留为该版本的历史交付证据。

### 上游问题：只记录

| 复评编号 | 固定 BASE `v2.0.13` 的证据 | 状态 |
| --- | --- | --- |
| R2-H2 | `AiAgentController.get` 读取保存的消息；`AgentOrchestrator` 与 `ChatMessageAdaptor.project` 把近期工具结果重新加入模型输入。新工具授权不覆盖此前保存的副本。 | 已确认源码行为；未证实生产泄露。取决于历史保留和发送政策。被动等待上游版本，不修改 overlay、插件或根仓行为。 |
| R2-D2 | `MetricChatModelListener.onResponse` 检查 `outputTokenCount` 后递增输入 token 计数。 | 已确认字段不一致；未核实生产供应商是否返回缺字段。被动等待上游版本，不做本地绕行。 |

原 U1–U3 继续按 R5 处理。上游升级进入本仓时再核对这些行为，不为单项记录触发上游升级。

### 本组修复与验证

按下列顺序推进。每项单独验证、提交和推送；跨仓依赖仍按宿主发布、插件发布、根仓组合验收的顺序处理。源码提交不等于正式发布或组合验收。

| 顺序 | 复评编号 | 负责仓 | 验收目标 |
| --- | --- | --- | --- |
| 1 | R2-H1 | RBAC，必要时与 overlay 协同 | 普通评估不与安全写事务争用同一把独占锁；保持同一快照、撤权与写侧保护。 |
| 2 | R2-I1 | AMIS Apps | 编辑器按精确 `LIST`/`READ` 交集和 Flow 声明生成树；只从可见文件推导目录。 |
| 3 | R2-I2 | AMIS Apps | SYNC 接近时限时仍可确认或恢复先前提交；不自动重复写。 |
| 4 | R2-I3 | AMIS Apps | 旧恢复记录不能阻断 schema 和无关 API；不自动重新提交。 |
| 5 | R2-I4 | AMIS Apps | 回收空闲限流桶；不让活跃账号提前获得配额。 |
| 6 | R2-I5 | 根仓 | Compose 两个服务得到同一数据库口令；回归覆盖 YAML 特殊字符。 |
| 7 | R2-D1 | 根仓 | 明确区分授权门和模型质量门；用合成、具名样本建立可复查的质量基线，不改上游 AI 循环。 |
| 8 | R2-L1 | AMIS Apps | 合并编辑器契约中的重复限制说明，不改变行为。 |

### R2-H1 交付进度

- 原正式组合红例：安全写事务持有锁时，普通可信身份和策略读取均未在规定时间内完成；原公开账号/client 查询也拒绝只读 `REPEATABLE_READ`。
- overlay `361a2d6` 的 CI `48548433303` 通过并推广。下载报告中的 PostgreSQL 新增 3 项、SDK 949 项、原生 Flow 执行与详情 21/37 项通过。
- RBAC `297d825` 源 CI `48560436124`、发布 CI `48563985362` 通过；核对正式 Release 及 337 项单元、115 项策略 PostgreSQL、32 项生命周期 PostgreSQL、984 项浏览器报告。普通读取不等待持锁写事务，撤权提交后的新读拒绝，写事务保护不变。
- AMIS `b963800` 仅切换兼容编译输入；源 CI `48560646604`、发布 CI `48564435656` 通过，已核对正式 Release。根仓选择使用这两个 Release 和同一正式镜像；组合尚在验证。
