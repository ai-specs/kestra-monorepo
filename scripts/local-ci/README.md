# 本地组合验收

在主仓根目录运行。act 的 host executor 会在本机执行提交中的代码，只用于已审查、可信的提交。需要 Node 24、JDK 25、Python 3.11+、act、Docker Compose、已登录且有读取权限的 gh 和镜像仓库。先 `npm ci`，初始化锁定子模块。安装 `npm install --prefix .work/amis-ci-browser playwright@1.61.1`，再运行 `.work/amis-ci-browser/node_modules/.bin/playwright install chromium`。

按正式工作流的准备步骤生成输入（目录须未被占用）：

```sh
node -e 'const p=require("node:path");require("node:fs").writeFileSync(".work/local-prepare.json",JSON.stringify({directory:p.resolve(".work/local-ci-inputs"),selectionFile:p.resolve("deployment/amis-apps-release.json")}),{flag:"wx"})'
node scripts/prepare-amis-apps-acceptance.mjs .work/local-prepare.json
```

也可用 LOCAL_INPUTS 指向本仓已有的准备目录，LOCAL_ARCHIVES 指向可选的 Actions 压缩包缓存。发布锁、准备程序或探针变化时重新准备。工作流摘要变化时先审查适配，不可只刷新摘要。

`npm run ci:local` 按两条泳道调度：AMIS 链（p0 → p1–p4）串行，host 链（upgrade → compose-main → compose-security → merge）按队列顺序，worker 数由 LOCAL_JOBS 决定（默认 3）。本机实测（2026-12-31）：worker=3 时 p3、upgrade、compose-main 同机重叠，三者同时失败——AMIS 编辑器就绪超时、Compose onboarding 重启计数 2≠0、gh 超时——`ci:local:resume` 串行补跑后全部通过。本机跑完整验收用 `LOCAL_JOBS=1`；compose 两个分片在本地 host 泳道串行（约 82 分钟），远端并行（run 52926387391：compose 链 38 分钟）。Compose 使用 18128–18130（含辅助实例），AMIS 使用 18139，Upgrade 使用 18199。各作业只操作自己的数据库、网络、容器和卷。外部容器不必停止；端口被占用时不要清理其他项目。可设 LOCAL_COMPOSE_PORT 指定另外三个连续端口的起点。资源不足可设 LOCAL_JOBS=2 或 1。各作业独立克隆和日志；远端专属检出鉴权、上传不计分，环境安装及产物获取使用本机工具和校验过的输入。保留正式验收命令。`npm run ci:local:status` 查看各项时间和路径。异常中断后先确认无遗留进程，再移除`.work/local-ci/active` 空目录。

`npm run ci:local:amis`、`:upgrade`、`:compose` 只复查对应作业。`npm run ci:local:resume` 重新验报告，补跑未通过项。仅在授权推送时运行 `npm run ci:local:push`，检查本地报告和远端前序作业后推送 main；它不拦截直接 git push。正式结果按主仓接续规则核对。

开跑前三个子模块必须处于锁的 gitlink（`source-inputs` 断言候选提交干净）：先 `git submodule status` 记下原检出，`git submodule update --init` 后再跑，跑完恢复。prepare 期间 `git fetch --depth 1 origin <SHA>` 会被 osxkeychain 凭证助手挂住，用 `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0=` 只对本次进程禁用（远端为 SSH，推送不受影响）。GitHub 资产 CDN 慢时（实测 40 KB/s）prepare 会在 `formal-amis-release` 长时间无输出，先测 `release-assets.githubusercontent.com` 吞吐再判断是挂起还是慢。

`ci:local:push` 要求本地全部作业报告通过，且远端 main 头部有已完成并通过的验收 run。纯文档提交在远端没有 run，脚本会拒绝：人工核对前一个绿 run 到待推提交的 diff 只含文档和锁，再 `git push origin main`。

本机已知现象（2026-12-31）：`ui-native-filter-permissions-and` 在本地 3/3 同签名失败（AND 行字段下拉打开后自行关闭，Playwright 点击 "Permission key" 30 秒超时），同一 jar 在远端 run 52926387391 通过。已核实并排除：失败窗口内零后端请求（页面加载后 0.5 秒内全部 API 返回）、新旧 jar 的 `ui-extensions/rbac/*` 字节相同、harness／act 镜像／Playwright／用例顺序／数据集相同、无其他负载、VM 内存与时钟正常。本地失败而证据排除产物时以远端 run 为准，交付记录写明排除项；该现象的本机根因尚未定位。用 `python3 scripts/local-ci/iterations.py --help` 查看相邻成功间隔统计方法。

AMIS 正式本地入口仍为 `npm run ci:local:amis`（全量入口 `npm run ci:local` 同样生效）。AMIS 使用 Linux act 容器，按 Docker 服务端架构选择 amd64/arm64，从和远端相同的 digest 提取工具；Compose、upgrade 保持 host executor。仅对已审查的干净提交运行：AMIS 容器由 act 接入 Docker socket，以便管理验收专用 Compose，不应用于不可信 PR。它使用 host 网络保留原有 loopback URL，并将验证后的输入以只读、同绝对路径挂载。Docker Desktop 平台需保证 Linux 作业的 loopback 能访问同引擎发布的验收端口。`ci:local:amis:linux-smoke` 是非正式的短验证，不计作 AMIS P0–P4 通过。

## AMIS 工具镜像生命周期

- `npm run ci:tools:check [-- <image@digest>]` 只读检查 OCI index 两个平台及其提取的 npm 输入、编译器和工具文件。不改消费锁、不启动 CI；需要 Docker Buildx、Node 24 和私有包读取权限。两端 npm 安装都使用 `--ignore-scripts`，命令脚本改动无需重发。
- `npm run ci:tools:publish` 只从与远端一致的干净 `main` 派发专用发布 workflow。需要可派发 workflow 的 `gh` 和临时 GHCR Actions 写权限；两平台原生构建和 Chromium 冒烟后才发布 index。记录 run、核对发布 SHA 和索引摘要，完成后恢复 Actions Read。命令不推送、不切锁、不触发业务验收。
- `npm run ci:tools:pin -- <image@digest>` 在核对发布成功及摘要后显式运行；双平台检查通过才替换本地 `image.lock`。review 锁改动并以同 SHA 做两端短验。`pin` 不自动提交、推送或触发测试；短验不算正式通过。

P3 定向诊断：在干净且受信任的 `main` 运行 `LOCAL_INPUTS=<已验证准备目录> npm run ci:local:amis:p3-short -- refresh`（或 `conflict`、`cancel`）。远端用 `amis-p3-short.yml` 手动派发 `main`，指定相同 `profile` 与 `expected_sha`。两端执行同一业务用例；本地使用校验过的准备输入，远端按锁重新准备。诊断执行成功不代表正式 P3 报告完成；保留对应证据目录，不用子集替代完整门。

`P3_PLATFORM=linux/amd64` 显式对齐远端架构（本机需已有相应 runner 镜像；默认仍按 Docker 架构选择）。`full` 在两端运行完整 P3 正式报告校验，但不执行 P0–P2、P4，也不替代完整交付门。远端预算上限 35 分钟，覆盖产物准备及 19 项原有用例并保留证据；出现明确失败时不重跑其他阶段。

## 默认迭代顺序

1. 在 `main` 上先选最小受影响阶段；本地 act 与远端使用同 SHA、同 profile、同用例及断言。
2. 本地失败只跑该段诊断；需要判断环境差异时远端也只跑同段，不先跑无关前序。
3. 记录双端证据：提交、用例、架构、工具/产物摘要、结论、报告及 run ID；失败/取消/未运行不算通过。
4. 各段通过后，在最终 SHA 上完成本地三路和远端完整 CI；核对正式报告、真实输入及清理证据才交付。

P3 已有定向 profile，P2/P4 已有完整独立阶段及远端专用入口；本节不意味着 P0/P1、Compose、Upgrade
已经全部拆成任意可选的双端短验。尚无安全入口的阶段，应先保留真实前置条件再实现拆分，
不能通过省略阶段或修改预期计数来模拟通过。完整门与诊断的状态必须分别记录。

## P4 独立阶段（完整 14 项）

```sh
LOCAL_INPUTS=<已验证准备目录> npm run ci:local:amis:p4-stage -- full
# 本地通过后：在 main 派发相同 SHA
 gh workflow run amis-p4-stage.yml --ref main -f profile=full -f expected_sha="$(git rev-parse HEAD)"
```

P4 不读取 P0–P3 的运行结果；它验证正式发布选择、插件/宿主/探针摘要，独立创建 A/B 环境，
执行原有 14 项生产断言和完整 P4 报告校验。远端重新准备并现场编译探针，本地复用已核验准备输入，
两者的准备成本分别记录。两端均使用同一 `run-amis-p4-stage.mjs`，没有 `caseIds` 子集或放宽预期。
本地与 P3 共用 act 包装器；`AMIS_STAGE_PLATFORM=linux/amd64` 可显式对齐远端，默认仍自动检测。
`P3_PLATFORM` 仅为旧 P3 调用保留兼容，不建议在 P4 使用。

预算：本地阶段预计约 10–15 分钟，远端包括准备最多 20 分钟；必须完成 14 项及清理才能记为
“独立 P4 通过”，不能在中间某项通过后提前取消。失败保留 `.work/p4-stage-act.*/` 及日志；
远端上传经过已有 staging 校验的报告，准备失败另留 preparation 报告。runner 自身负责已登记
Compose 环境的 finally 清理，验证后盘点资源；不删除诊断目录或其他作业资源。
这个入口不替代 P0–P4 顺序回归或正式三路，不隐式发布产物或触发完整 CI。

## P2 独立阶段（完整 24 项）

```sh
LOCAL_INPUTS=<已验证准备目录> npm run ci:local:amis:p2-stage -- full
# 本地通过后，同 SHA 远端对齐
 gh workflow run amis-p2-stage.yml --ref main -f profile=full -f expected_sha="$(git rev-parse HEAD)"
```

与原正式 P2 共用 24 项 A/B 生产用例、发布输入校验和原报告校验器，不接受子集或 synthetic transport。
本阶段自建环境、种子及重启所需状态，不读取 P0/P1 运行报告；业务产物和探针仍须来自已核验输入。
两端共用 `run-amis-p2-stage.mjs`，本地由共享 act 包装器自动选架构；独立目录和端口 18149
意味着不要同时运行另一个占用该端口的 P2/P3/P4 阶段。远端单独 runner，包只读、main 手动派发，
20 分钟上限包括正式输入准备。只运行 P2，不触发完整 CI；成功须包含 24 项通过和清理，
故障后保留原证据目录及远端 staging 报告，不把失败、超时或未运行标记为通过。

## Compose 副作用快照等价短验

`PROJECT_EFFECTS_DOCKER_TEST=1 node --test scripts/tests/project-side-effects-batched.test.mjs`
在真实、无端口发布的临时 PostgreSQL 中，对照冻结的原两查询与合并单查询的每个来源哈希，
覆盖空表、业务/执行/待处理/队列变更、嵌套 JSON、命名空间边界、存储文件变更、表缺失和外部 owner 拒绝。
安全快照还对照原六表查询与合并查询，逐表验证变更和缺表失败；保留会话字段排除规则、原来源哈希和报告结构。
安全、业务、队列现在共享一次 SQL 语句快照，存储检查原样独立执行。不改变拒绝观察窗口或采样间隔。
测试输出五次安全快照的取证耗时，仅供诊断，不用作整轮提速或通过阈值。
同步与异步路径都必须一致；不需要启动 Kestra，不代表 Compose 组合验收已通过。
远端用 `compose-snapshot-short.yml` 在 main 手动指定同 SHA，上限 5 分钟；测试正常退出时定向清理自身容器与匿名卷。

## 浏览器错误归因短验

`node --test scripts/tests/auth-*console.test.mjs scripts/tests/browser-diagnostic-sources-offline.test.mjs`
回放保留的真实浏览器事件，并运行缺请求、缺成功响应、缺导航、错误文档/堆栈等拒绝反例。
远端 `browser-diagnostics-short.yml` 在 main 指定同 SHA 执行同一命令，最多5分钟。
这是归因算法回归，不代表真实浏览器或 Compose 完整验收通过；不得改写原失败报告为通过。

`npm run ci:local:browser-auth-short` 在干净 main 的独立源码快照中用 act host executor
（与本地Compose一致）运行归因反例和真实Chromium/CDP取消响应短验。自动使用本机已准备的
Playwright/Chromium；远端同一测试使用锁定工具镜像，不下载业务产物、不创建生产部署。
真实浏览器测试服务明确为合成 loopback transport，仅控制200响应正文未完成时的文档导航。
必须取得唯一原请求、原200响应、实际取消及新文档；记录实际双日志数量，不制造浏览器未输出的事件。
远端 `browser-diagnostics-short.yml` 的 chromium-unload 作业同时执行，保存原事件和服务/浏览器清理记录。
这不是生产账号/授权/页面断言，也不能代替真实Compose UI门；通常秒级执行，远端工具准备计入5分钟上限。

## 生产扩展页认证导航定向诊断

`LOCAL_INPUTS=<已验证目录> npm run ci:local:compose:ui-auth-short`
在干净 main 的独立源码检出内用 act host executor 运行。复用正式 public-release 输入，但仍执行原发布校验、
摘要核验、隔离Compose启动、目录审批apply、启用RBAC及生产账号身份检查；随后生产浏览器登录kestra-ui应用页，
导航深链/规范筛选页并核对加载完成、事件归因和退出。不会运行自动首装场景、账号生命周期、完整REST/MCP或完整UI矩阵。
这些未执行项目不计通过；报告nonFinal=true/completed=false，正式完整workflow保持不变。
远端 `compose-ui-auth-short.yml` 在 main 指定同SHA；同一runner、同一业务断言，15分钟硬上限。
本地为Compose既有宿主浏览器；远端用锁定多架构工具镜像。只有发布输入、实际浏览器检查和归属清理均通过才记短验通过。
保留`.work/compose-ui-auth-act.*/`及远端上传的原报告/事件；失败也保存，不上传私有目录计划或账号密码。

撤权诊断：`LOCAL_INPUTS=<已验证目录> npm run ci:local:compose:subject-revoke-short`，远端同workflow选择
`profile=subject-revoke`，20分钟预算（不得再加无关完整矩阵）。保留正式发布/部署、必要账号和真实Flow准备，
仅执行原`rest-subject-revoke`完整场景、SSE/旧cookie/新身份拒绝、5秒副作用观察与恢复。
SUCCESS之后使用已有的5秒稳定、30秒上限业务静默前置条件，再开始原样拒绝观察，不忽略队列漂移。
诊断片段独立completed；安全完整报告仍completed=false，其余未运行明确保留，不拼成正式通过。

Compose运行时`report.json`为紧凑JSON（保留终止换行），解析后的字段、每次持久化检查点与600权限不变；
每次仍先写同目录临时文件、再原子rename，失败必须向调用方抛出，不合并或延迟失败记录。
需要人工格式化时可另行输出查看副本，不覆盖原证据文件或更改其摘要。

发布校验全部完成后，Compose会递归冻结`report.sources`并缓存其完整JSON编码；后续写入该证据会直接失败，
动态测试结果不缓存。每个检查点仍包含全部sources字段，不使用外部引用或省略证据。
`report-persistence-metrics.json`独立记录检查点数、累计序列化/写盘毫秒、字节数和缓存使用次数，
不含账号、token或原始证据内容，不参与通过判定。专项上传保留该计时文件，供定位累计取证开销。

完整Compose报告的`integrationTimings`记录原串行边界REST、安全及恢复、迁移及恢复、MCP准备/执行、
辅助部署清理、聚合、UI准备和生产UI的墙钟。`returned`只表示函数返回，绝不等于业务通过；失败保留`threw`但不存错误内容。
计时不新增检查点、不改依赖顺序，最终边界时间由原外层stage的持久化保存；与嵌套case时间不可相加。
