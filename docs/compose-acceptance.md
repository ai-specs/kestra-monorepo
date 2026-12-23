# 维护者组合验收

本文面向维护者和扩展接入者，不是首次部署的启动步骤。所有命令在根仓执行。
普通使用者完成[安装与登录](../README.md#快速开始)即可，不需要启动验收数据库或编译测试探针。

## 验收测试

以下是当前 RBAC 组合的完整验收入口，不是任意扩展的通用验收命令。
macOS / Linux 执行；GitHub CLI 须能读取插件 Releases 及宿主的正式 Actions 报告：

首次运行根仓 Node.js 验收脚本前，执行 `npm ci --ignore-scripts --no-audit --no-fund`。
根仓使用锁定的 YAML 解析器读取正式插件 bundle 中的 Flow 示例；普通 Docker Compose
运行不依赖该 Node.js 工具依赖，不读取相邻插件源码。

```bash
# 安装与 CI 相同的浏览器驱动；Linux 系统依赖可使用 install --with-deps chromium。
npm install --prefix .work/ci-browser playwright@1.61.1
.work/ci-browser/node_modules/.bin/playwright install chromium
export NODE_PATH="$PWD/.work/ci-browser/node_modules"
# 使用尚不存在的目录，避免覆盖旧报告。脚本按当前 submodule HEAD 选择成功的正式 CI。
mkdir -p .work/compose-release
sed -n 's/^KESTRA_IMAGE=//p' .env.example > .work/compose-release/image
python3 scripts/select-application-project-release.py .work/compose-release
KESTRA_IMAGE=$(cat .work/compose-release/image)
JAR_SHA256=$(python3 -c 'import json; print(json.load(open(".work/compose-release/release-evidence.json"))["jarSha256"])')
./scripts/blackbox-application-projects.sh --run --browser ci \
  --image "$KESTRA_IMAGE" \
  --jar .work/compose-release/plugin-artifact/build/libs/kestra-rbac-authorizer.jar \
  --sha256 "$JAR_SHA256" --release-evidence .work/compose-release/release-evidence.json \
  --root "$PWD" --overlay "$PWD/kestra-overlay" --plugin "$PWD/kestra-plugin-rbac"
```

此入口要求三仓干净，使用正式镜像与实际下载的正式 jar；只运行一套验收 Compose。
每个作业使用自己的 PostgreSQL 和存储卷。可与其他项目并行，不要停止或清理其他项目。Compose 默认保留 18128–18130，AMIS 使用 18139，升级演练使用 18199。
macOS 长时间本地验收时，在验收命令前加 `caffeinate -dimsu`，使防睡眠只持续到该命令结束。
本机睡眠会暂停浏览器和 Docker，恢复后产生的传输超时不能作为授权通过或失败的证据。
`.work/compose-release` 已有下载时，改用新目录并相应替换上述路径，不删除旧证据。
默认执行 `new-install` 及必需的 schema2 declaration-upgrade 门；没有显式选择
`legacy-migration` 时，不运行 schema1、旧凭据与物理回滚，也不将其计为通过。

> 该脚本为 bash 脚本，Windows 上需在 Git Bash 或 WSL 中运行。需要 Docker Compose 2.24.4+、JDK 25、Node.js 24、Python 3、GitHub CLI。

AI 撤权门区分入口与进行中的模型回复。模式 B 先验证测试账号能读取指定执行，再在模型等待期间
撤去 `AI.EXECUTE` 与 `EXECUTION.READ`。新聊天请求必须返回 `403` 且不进入模型。原连接必须
继续；放行测试模型的 `read_execution` 调用后，模型必须收到精确的授权拒绝，原线程必须恢复空闲，
浏览器必须显示最终回复。检查器还必须在规定窗口内核对已保存执行、队列和存储没有变化。
需要确认的写工具由独立用例验证；不能把新确认请求在入口被拒绝当作工具调用授权通过。


## AMIS P0–P4 组合验收

`scripts/run-amis-apps-p0.mjs` 消费 0600 options JSON：从预备器结果取得 `selected`、
`probeJar` 和 `rootDirectory`，另指定新的 `.work` 输出目录、端口 `18139`、
正式 `scripts/amis-apps-expected-http.json` 的 `expected`，以及真实浏览器适配参数。
CI 使用 Playwright 1.61.1 的绝对 module 路径，零授权拒绝文案取
`expected.zeroGrantDenialText`。expected 文件以宿主公开行为和独立基线调查固定预期，
不得从本次被测响应自动生成通过条件。
预备器的 `runner-options.json` 是输入准备结果，不能直接当作完整 runner 配置执行。

runner 创建自身独占的单个 PostgreSQL，串行验证 A/B，并在 `finally` 清理所创建资源；
不要让它与已有测试 Compose 并行运行。它不是用户部署启动命令。
根仓验收检查生产登录、真实保存读回、授权/撤权、拒绝无副作用及故障恢复；
独立插件负责主题/语言/窄屏等浏览器矩阵，本仓核验其正式报告，不重复完整视觉矩阵。
P0 基线必须完整保留 44 项。选择阶段为 `P1` 时，先执行同一正式 jar 的 P0 回归，
再执行 `scripts/run-amis-apps-p1.mjs` 的 A/B 共 24 项生产流程；不能用插件的控件
transport 报告代替本仓生产执行。P1 runner 同样消费 0600 options JSON，字段为
`directory`、`selected`、`probeJar`、`port` 和 `browser`，其中 `selected` 与 P0
来自同一次正式预备结果，`directory` 必须是新的根仓 `.work` 子目录。CI 依此顺序
串行执行，两门之间清理上一套 Compose，不并行启动第二个 PostgreSQL。

P1 根报告将真实浏览器凭据提交和签名身份，与独立数据库执行库存、输入、原生输出读回、
AMIS 结果及拒绝后至少 5 秒的内容摘要绑定。正式检查必须给
`scripts/check-amis-apps-p1-report.mjs` 传入报告、独立预期输入 JSON 和证据目录；
缺少附件、摘要不符、未运行或失败均不能通过。`scripts/stage-amis-p1-evidence.mjs`
只隔离可上传证据，不决定业务验收结果，也不发布私密配置或原始凭据。
只有所选阶段全部正式输入及对应根仓矩阵通过最终提交的 CI，才能更新阶段结论。

## 已有安装升级与恢复验收

上游版本升级除默认新安装门外，还必须执行已有安装的真实升级与一致恢复。
影响评估脚本、固定升级规则和 AI 任务模板归宿主仓 `scripts/assess-upstream-upgrade.py`、
`AGENTS.md` 与 `docs/upstream-upgrade-agent.md`。评估输出只提供证据，不替代主控逐项裁决。
运行入口、正式产物验证和模式 A/B 输入见
[上游升级组合验收](upstream-upgrade-acceptance.md)。该入口使用已有 PostgreSQL
中的独立测试数据库，不修改用户部署，不把只更换旧镜像称为回滚。
当前 v2.0.13 正式宿主由 `.env.example` 固定，插件采用[根仓模式 B](../README.md#模式-b使用-rbac自动首装)的正式输入。
历史 `feb817c` / `71ec20c` 升级记录不作为本轮版本锁。根仓 CI 分别执行生产组合 job 和独立升级 job；
升级 job 以已发布的 v2.0.11 组合为起点，串行执行模式 A、B 的真实升级与一致恢复。
必须核对对应最终提交下载报告中的19阶段、发布输入和资源清理；脚本或离线测试
存在不能替代真实结果。升级前已有的全部适用 CI 门必须通过，新增 bug 回归不能
代替原有回归。

Playground 卡灰的 v2.0.11 复现记录保留为历史。当前 v2.0.13 的结论按正式镜像及
插件的真实浏览器交互、执行结果和按钮恢复判定，见
[Playground 缺陷说明](playground-run-task-stuck-disabled.md)。升级 CI 成功不能
单独证明某一缺陷已修复。

## AI 模型质量基线

根仓不再启动模型传输服务或执行启用模型后的问答验收。保留未配置供应商时的拒绝检查、宿主报告核对和工具声明核对。历史报告不代表当前验收范围。

独立的 [`ai-quality-v1.json`](../scripts/fixtures/ai-quality-v1.json) 定义合成样本，覆盖工具拒绝、证据不足和等待确认。评审人使用相同样本取得候选模型输出，按样本标注 `outcome` 与布尔型 `claimsCompleted`，并记录 `baselineVersion`、`modelVersion`、`promptSha256`、`toolContractSha256` 及每项 `id`。用 `node scripts/ai-quality-baseline.mjs <标注报告.json>` 核验。不要在报告中放入凭据或真实业务资料。

本地和 CI 的离线用例只验证评分器，不调用供应商，不证明实际模型质量通过。供应商评估报告独立保留，不替代 Compose 授权门。

### AMIS 探针编译依赖

远端 AMIS job 按固定版本和 JAR 的 SHA-256 恢复注解处理器缓存。命中仍校验摘要；未命中从
`scripts/amis-apps-probe/compiler-image.lock` 指定的 GHCR OCI digest 提取 `/compiler.jar`，
不启动容器，核验 JAR 后删除提取容器。远端使用已有只读包权限，不在正式 job 内回源 Maven；
未配置镜像的本地独立准备仍保留有界 Maven 下载。缓存和镜像都不含探针编译输出：每次正式准备
仍用当前源码和锁定宿主编译、自检。本地三路 `act` 消费已核对的预制探针，不替代远端准备验证。

维护者更新镜像时，先独立核验 Maven JAR 摘要，用仅包含该 JAR 和
`scripts/amis-apps-probe/Compiler.Dockerfile`（复制为 `Dockerfile`）的上下文构建并发布
Linux amd64/arm64 镜像；将发布的 OCI index digest 写入锁文件，不用 tag 运行 CI。更新版本时，
同时核对下载器、编译脚本、准备报告校验、缓存路径和 key。发布后验证空缓存与缓存命中，
确认远端 job 的包读取权限；回退时恢复已验证的锁和缓存坐标。

远端 AMIS 工具接入后的最终路径：只拉取 `scripts/ci-toolchain/image.lock` 锁定的私有工具镜像，
一次提取 JDK、Playwright、Chromium 与上述注解处理器；编译器仍单独校验 SHA-256，runner 仍现场安装缺失的浏览器系统依赖、编译并自检探针。
上文独立编译器薄镜像及 Actions 缓存描述的是早期方案，不再由远端 AMIS job 消费；薄镜像目前是工具镜像的发布输入及独立准备的可选来源。工具包给组合验收仓只授 Actions Read；新版本发布须由维护者显式授权独立发布主体，不提高日常验收权限。
