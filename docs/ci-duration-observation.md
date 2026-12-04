# CI 用时观察与治理

本记录用于持续比较 CI 用时，识别持续增长，并在证据充分时安排治理。测试范围增加可以增加合理成本，
但 CI 总时长不得随迭代无限增长。本文件不是当前部署版本锁或验收通过证明。

## 观察方法

- 每次交付核对最终 CI 时，与同仓库、同 workflow、相同触发方式的上一次完整成功运行比较。
  失败和取消运行单独用于诊断；某个 job 成功不等于整个 workflow 成功。
- 分开记录排队时间、job 执行时间和 workflow 总时间。并行任务不相加；识别决定结束时间的
  最慢任务及依赖链，避免把新增并行任务的用时误判为总时长增加原因。
- 核对测试范围、正式输入、runner、缓存和网络变化。范围变化时，区分新增检查成本和
  原有相同检查的变化，不能仅凭总分钟数认定产品性能回退。
- 从 GitHub API 取得 run、job 和 step 时间。过长步骤进一步使用阶段与具名用例报告分析。
  进度计数仅能提供近似边界，不替代精确用例计时。
- 记录原始日志、报告和输入版本入口。分别写明事实、推断和未确定原因；没有资源数据时，
  不得断言 CPU、磁盘或 Docker 是根因。

根仓负责集成 CI；宿主和插件的内部构建、单元及视觉矩阵由所属仓观察和治理。
明显变化时追加记录，没有明显变化无需每次提交文档，也不为观察目的重复触发 CI。

## 使用 GitHub CLI 取证

统一使用已认证的 `gh` 查询，不用浏览器页面抓取或直接 HTTP 请求替代，避免私有仓、
日志和 artifact 的授权差异。先运行 `gh auth status`；需要登录时使用 `gh auth login`。
不得输出 `gh auth token`、将 token 写入命令参数，或把凭据保存到观察文档。
以下命令显式指定仓库，不依赖当前目录的默认仓库。

```bash
# 查看近期完整成功的根仓运行；失败和取消的运行另行查看，不混入成功基线。
gh run list --repo ai-specs/kestra-monorepo \
  --workflow compose-acceptance.yml --status success --limit 10 \
  --json databaseId,headSha,createdAt,startedAt,updatedAt,conclusion

# 查询指定运行的整体、任务及步骤时间。替换 run ID 后用于后续样本。
gh run view 46744438410 --repo ai-specs/kestra-monorepo \
  --json databaseId,headSha,status,conclusion,createdAt,startedAt,updatedAt,jobs

# 只显示各 job 的时间和用时（秒）；用于已完成运行。
gh run view 46744438410 --repo ai-specs/kestra-monorepo --json jobs \
  --jq '.jobs[] | {name, conclusion, startedAt, completedAt, seconds: ((.completedAt | fromdateiso8601) - (.startedAt | fromdateiso8601))}'

# 查看失败步骤原始日志；成功运行的阶段分析使用 --log。
gh run view 46796550702 --repo ai-specs/kestra-plugin-amis-apps --log-failed

# 进一步读取指定 job 的日志；job ID 来自上方 jobs 中的 databaseId。
gh run view 46744438410 --repo ai-specs/kestra-monorepo \
  --job 142990108583 --log

# 查询 artifact 元数据，核对 ID、名称、大小、摘要、过期状态及所属提交。
gh api --paginate repos/ai-specs/kestra-monorepo/actions/runs/46744438410/artifacts \
  --jq '.artifacts[] | {id, name, size_in_bytes, digest, expired, workflow_run}'

# 下载到尚不存在的目录；命令示例不自动执行，不覆盖旧证据。
gh run download 46744438410 --repo ai-specs/kestra-monorepo \
  --dir .work/ci-duration-46744438410
```

`gh api` 使用 GitHub CLI 的认证，不等同于未认证 HTTP 请求。
查询独立仓时替换 `--repo` 或 `repos/<owner>/<repo>`，先用 `gh workflow list --repo <owner>/<repo>`
确认实际 workflow 名称，不猜测文件名。不同 CLI 版本的 JSON 字段以 `gh run view --help`
和当前命令提示为准；本记录使用 `startedAt`，不是 `startedTime`。

等待正在运行的 CI 时，使用 `gh run watch <run-id> --repo <owner>/<repo> --interval 900 --compact --exit-status`。
按维护者要求以15分钟为默认轮询间隔；明确收到失败或完成信息时可以立即核对。
观察超时或网络错误不代表 CI 已停止，必须核对同一个 run，不得因此推送或重复触发 workflow。
本机 zsh 已定义 `proxy_on` 时，可以在网络故障后启用代理重试同一查询；不记录代理凭据。

## 观察、调查与治理时机

单次变慢不能区分运行环境波动和持续成本增长。必须依次区分记录异常、确认趋势和实施治理；
不得仅凭首次增长或超过某个时长立即修改 CI。以下数值是初始观察参考，不是自动失败门，
也不授权缩减验收范围。

1. **记录异常**：单次总时长增加至少 15 分钟、增加至少 20%，或根仓完整运行超过两小时，
   利用已有日志记录阶段差异和原因不确定性。这些标记本身不触发提速改造或新增采样任务。
2. **确认趋势**：利用后续正常开发所需的 CI 继续观察，不专门触发运行。
   连续三次相近范围的完整成功运行，均比选定基线慢至少 15%，可以开展深入调查，
   但不自动要求修改实现。先核对输入、环境与范围变化；后续恢复基线时记录为未确认持续变慢。
3. **实施治理**：多次运行持续偏慢，且证据已定位可改进成本时，形成所属仓的治理任务。
   若已发生频繁超时、交付阻塞或明确成本压力，可以提前调查并作有针对性的处理，
   必须说明实际影响、证据和处理范围，不能把单次波动当作根因。

job 剩余超时预算不足实际成功用时的 20% 时，标记风险并继续观察；单凭预算不足不直接开展改造。
深入调查确需新增计时或有界资源采样时，再按明确问题最小化增加，优先随下一次必要 CI 采集。
不得仅为试探重复运行完整 CI，也不能只提高超时来掩盖持续增长。

观察基线必须明确到 run ID，不能每次把较慢的一次自动设为新基线而掩盖持续增长。
完成治理或测试范围有明确变化后可以重选基线，必须记录理由。
维护者可以调整上述条件，调整时保留历史记录。

确认需要治理后，依据阶段和用例耗时优化重复启动、下载、数据库与存储快照、测试准备及串行等待。
保留真实授权、撤权、异常、安全和拒绝写无副作用检查。
有语义要求的观察窗口不得直接缩短；缓存必须核对输入，不能复用旧结果冒充本次执行。
CI 分层调整必须明确负责仓和正式报告入口，不能让既有门失去负责仓。

## 首次观察：2026-12-01

Workflow：`Monorepo Compose acceptance`。

| 运行 | 提交 | 结论 | 总用时 |
| --- | --- | --- | --- |
| [46528727539](https://github.com/ai-specs/kestra-monorepo/actions/runs/46528727539) | `c423f62e6c5fcf422293e3dee4e235b2976dbc63` | success；观察基线 | 1小时46分05秒 |
| [46744438410](https://github.com/ai-specs/kestra-monorepo/actions/runs/46744438410) | `f9d46bf1ea4abd81359a7fbddb7ac3e4e5343ff2` | success | 2小时16分19秒 |

总用时按 `createdAt` 至 `updatedAt` 计算，包含 GitHub 收尾更新时间。
本次增加 30分14秒，约 28.5%，达到异常记录标记，但只有一次增长，尚未确认持续变慢，不启动治理。
`46694160261` 整个 workflow 为 cancelled，不作为完整成功基线。

| 任务 | 基线 | 本次 | 变化 |
| --- | --- | --- | --- |
| compose | 1小时46分00秒 | 2小时16分15秒 | +30分15秒 |
| amis-p0（本次包含 P0–P4） | 1小时11分26秒 | 1小时21分50秒 | +10分24秒 |
| upgrade | 5分43秒 | 5分43秒 | 无变化 |

两次 job 均在 run 创建后约 3～4 秒启动。三个任务并行，Compose 决定总结束时间。
新增 P4 步骤耗时 11分21秒，但 AMIS 比 Compose 提前约 54 分钟结束，
因此不是本次总时长增加的主因。

Compose 主验收步骤从 1小时43分29秒增至 2小时14分15秒。
本次插件下载仅 3 秒、浏览器安装 25 秒，上传报告也不是主要增长来源。

| 按相同进度计数划分的近似区间 | 基线 | 本次 | 变化 |
| --- | --- | --- | --- |
| 开始至 `stagesPassed=19` | 16分02秒 | 20分14秒 | +4分12秒 |
| 上述位置至 REST56 完成 | 2分16秒 | 2分42秒 | +26秒 |
| REST56 至 `checksPassed=41` | 41分24秒 | 49分43秒 | +8分19秒 |
| 上述位置至 UI6 完成 | 12分49秒 | 18分02秒 | +5分13秒 |
| UI6 至 UI88 完成 | 25分58秒 | 37分24秒 | +11分26秒 |
| 后续 AI 验收及主步骤收尾 | 约4分58秒 | 约6分08秒 | 约+1分10秒 |

区间可能跨越多个检查，不是单个用例的精确耗时。两次最终 REST56、UI88 计数相同；
增长分布在多个原有区间，并非单次卡住约30分钟。
核心 REST、MCP 和安全观察模块在两提交间无改动，但正式 RBAC 输入有更新，
不能仅凭数量相同排除产品性能变化。独立插件视觉报告从960增至984项，由根仓下载核验，未重新运行。

两次均使用 GitHub 托管 `ubuntu-24.04`，实际 runner 不同。
目前确认原有 Compose 多个区间普遍变慢；runner 性能、容器和观察成本是调查方向，
尚无足够资源数据归因，不能宣称已证明基础设施问题或产品性能回退。

证据：上述 GitHub run 的 job、step 和原始进度日志；本地最终报告位于
`.work/amis-p4-controller-ci-46744438410/compose/.work/ci/application-projects/report.json`。
本地证据受清理规则管理，远端记录受保留期限限制；实施治理前须核对仍可获取的输入。

当前状态为**记录异常、继续观察，不启动 CI 提速改造**。利用后续正常开发所需的成功运行
确认趋势，不专门触发 CI，不立即增加采样。若之后满足深入调查条件，根仓负责进一步区分
产品请求、浏览器操作和副作用观察成本，再决定是否治理。本记录不声称已经提速。

## 后续记录格式

追加时记录：日期、仓库和 workflow、本次与基线 run ID、提交、结论、总用时、排队时间、
各 job 用时、最慢步骤、范围和正式输入变化、增长区间、证据、原因可信度、负责仓及下一步。
治理后用相近范围的成功运行验证收益，并核对必需验收门仍完整执行。

## 发布渠道统一期间的观察样本

本轮统一两个插件的 jar 发布与消费流程时，利用实际必需 CI 继续观察，不为计时另行触发运行。
不同仓库和 workflow 分别比较；AMIS 源检查、后置发布和根仓组合不能直接比较总分钟数。

| 仓库 / workflow | 运行 | 提交 | 结果与已观察用时 | 用途 |
| --- | --- | --- | --- | --- |
| AMIS / AMIS independent checks | [46388903465](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46388903465) | `42450c42392252733b7f768a6cdc37849c115e45` | success；总用时14分56秒 | 本轮源检查的历史成功比较基线 |
| AMIS / AMIS independent checks | [46796550702](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46796550702) | `f26d69a88ed66406c822d6349b51ae7a32bb3194` | failure；job 4分47秒，止于 P1 控件浏览器门 | 失败诊断样本，不作完整成功时长比较 |
| AMIS / AMIS independent checks | [46798766812](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46798766812) | `642b3985b7c1ee7f1300e0cfcc0210494d44a3b0` | success；总用时15分43秒，job 15分40秒 | 比源检查基线增加47秒，约5.2%；继续观察 |
| AMIS / Publish verified AMIS artifact | [46800741346](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46800741346) | `642b3985b7c1ee7f1300e0cfcc0210494d44a3b0` | success；总用时21秒 | Actions分发的首次成功发布样本，不与源检查或根仓组合时长混比 |
| 根仓 / Monorepo Compose acceptance | [46803636258](https://github.com/ai-specs/kestra-monorepo/actions/runs/46803636258) | `21374ef57f956f9c6eac649d0523c8d6f58138ae` | success；总用时1小时52分57秒，Compose 1小时52分52秒，AMIS 1小时28分21秒，升级6分04秒 | 相比上次2小时16分19秒缩短23分22秒；未实施提速改造 |
| 根仓 / Monorepo Compose acceptance | [46832369222](https://github.com/ai-specs/kestra-monorepo/actions/runs/46832369222) | `34a3a4d00491d6400389249f4e7b1461dd1e7466` | success；总用时1小时47分15秒，Compose 1小时47分12秒，AMIS 1小时25分59秒，升级5分24秒 | Release消费最终交付；全部8份artifact实际下载，完整门通过，未实施提速改造 |
| RBAC / build | [46817539939](https://github.com/ai-specs/kestra-plugin-rbac/actions/runs/46817539939) | `b8fa8a56c461e8f3ecb09cd67e33e8434c6855cf` | success；总用时19分32秒 | Release阶段源检查样本，保留既有矩阵 |
| RBAC / Publish verified RBAC Release | [46819945163](https://github.com/ai-specs/kestra-plugin-rbac/actions/runs/46819945163) | `b8fa8a56c461e8f3ecb09cd67e33e8434c6855cf` | success；总用时27秒 | 独立后置发布，不重新编译 |
| AMIS / AMIS independent checks | [46817545718](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46817545718) | `5c7ec20607ea1ec840c180d5c43c67f30008e273` | success；总用时15分24秒 | 比14分56秒基线增加28秒，未确认持续变慢 |
| AMIS / Publish verified AMIS artifact | [46819447157](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/46819447157) | `5c7ec20607ea1ec840c180d5c43c67f30008e273` | success；总用时53秒 | 产物转存Release并验证四项资产，不重新编译 |

该失败运行的 P1 控件门为19通过、1失败，后续生产门未运行，不能把提前结束理解为提速。
中文桌面用例中 Tags 输入显示已改，但 POST 仍含旧值；已确认测试没有等待嵌套输入的父表单模型提交。
修复仅在测试 schema 增加父模型值的可见观察点，真实移焦后等待它显示新值再保存，保留原 typed POST 断言。
实际 jar SHA-256 与上次正式产物相同，不据此把测试故障描述为产品回退，也不据此跳过修复后的完整 CI。
失败日志、实际下载报告和 trace 保存在 `.work/plugin-artifact-unification/`。
修复后的完整源检查与独立发布均成功，既有矩阵继续执行。
根仓最终运行的原始用时随正式交付审计保留，后续按本文件命令取用；明显变化时追加分析。
本轮样本不证明持续变慢，不启动治理。
根仓本次时长恢复到接近初始成功基线：比1小时46分05秒增加6分52秒，约6.5%，且已增加P4范围。
这说明此前单次增长没有形成已确认的持续趋势；不能反向声称已证明 runner 是唯一原因。

## 编辑器矩阵扩展后的预算样本：2026-12-03

AMIS 独立检查 [47119840685](https://github.com/ai-specs/kestra-plugin-amis-apps/actions/runs/47119840685)
对应 `4e6762f450e6703bce9f112438089662f318e127`，结果失败。workflow 从13:49:49至
14:05:44 UTC，约15分55秒；单个 job 约15分51秒。本次失败不能作为完整成功基线。

原始失败步骤为编辑器 T15 的120秒总预算。实际下载的 diagnostic artifact 包含完整16行，
每行均已执行编辑固定浅色、原生代码背景、预览主题与组件颜色、标题对比度、返回编辑、
焦点及刷新偏好检查，16行均无矩阵错误。超时发生在收集最后的证据时。相同本地检查
约49秒，说明本轮 runner 的执行成本明显不同，但没有资源监控证据，不能确定具体硬件原因。

本次处理仅将该固定矩阵的总预算调整为240秒，保留单项操作上限、16行顺序、全部业务与
可读性断言，不设置重试或删除用例。后续完整成功运行继续作为样本观察；当前不据此启动
CI 总时长治理。证据可用下列命令重取：

```bash
gh run view 47119840685 --repo ai-specs/kestra-plugin-amis-apps --log-failed
gh run download 47119840685 --repo ai-specs/kestra-plugin-amis-apps \
  --name amis-p3-diagnostic-4e6762f450e6703bce9f112438089662f318e127 \
  --dir .work/ci-47119840685-diagnostic
```

AMIS 独立检查 `47135767230` 对应 `48ef9157925befc1bf50c9555458328fb2a92eed`，
于15:12:39至15:34:42 UTC运行约22分03秒，结果失败。P3生产门在父级只读文件请求返回后，
尚未等待只读源码面板装载便查找可编辑页面的代码按钮，导致15秒定位超时。
修复要求先等待只读源码面板可见，再执行键盘拒绝修改、禁用保存及存储副作用检查；
没有增加超时、重试或减少断言。本轮不作为成功耗时基线，也不据此启动总时长治理。
可通过 `gh run view 47135767230 -R ai-specs/kestra-plugin-amis-apps --log-failed`
及该运行的 `amis-p3-production-diagnostic-48ef9157925befc1bf50c9555458328fb2a92eed`
artifact 核对失败证据。

后续 `1a7f08e` 的源 CI `47242852685` 第二次尝试成功，job于01:27:03至
01:47:31 UTC运行约20分28秒。新增原生编辑器与文件权限矩阵后的首个完整成功样本
单独保留，不与旧范围直接判定持续变慢。随后发布运行 `47246462962` 因恢复白名单
缺少已上传的体验诊断路径失败；该问题属于产物发布流程，不属于测试执行耗时增长。
修复按 workflow 明确上传路径接收诊断，保留未知路径拒绝，发布前用实际下载 artifact
在独立检出目录验证恢复，不通过重试掩盖原因。

修复提交 `040abd1` 的源 CI `47246949077` 成功，job于01:51:05至02:11:01 UTC
运行约19分56秒，发布 CI `47249591859` 于02:11:07至02:11:46 UTC成功。
完整成功样本与上一轮20分28秒接近；当前没有持续增长证据，不启动时长治理。
