# 扩展功能集实施差异报告

## AMIS Apps 分阶段集成门

需求入口为 `docs/amis-apps-requirements.md`。P0–P4 必须依次交付；独立模型、组件或
宿主机制检查不能代替任一阶段的生产组合。下表记录归属与必须取得的证据，不作为部署版本锁。
AMIS 业务字段与 HTTP 细节归插件 `docs/runtime-contract.md`；本仓只维护正式组合与流程门。

当前 P0–P2 已通过插件独立发布与根仓组合验收。根仓 `03f6faf` 的成功 CI
`46306063278` 已实际下载审计；精确范围见本文 P2 最终交付核验。
P3 已通过最终提交 CI 和报告下载审计，P4 完整接入尚未交付。当前正式组合以
`deployment/amis-apps-release.json` 为唯一版本锁。阶段交付必须对应根仓最终提交的
完整成功 CI，并实际下载核对报告、附件、正式产物和资源清理；下面的独立发布、本地结果
与历史检查均不能单独替代这一门。独立仓的视觉/组件报告由根仓核验，不计为根仓执行。

以下 2026-11-29 P2 审查为历史失败调查；其“未通过”“尚在运行”描述仅对应当时，
最终状态由本文 P2 最终交付核验替代。历史失败证据保持原样。

本轮 P2 交付审查（2026-11-29）：根仓此前本地组合已执行但未通过，不能再写为“尚未执行”。
P16 独立生产测试以快速 `save` 建立恢复前置，结果已完成时仍等待恢复按钮，属于测试时序错误；
现改为真实 `slow`、确认 pending、显式取消等待、退出后 401、重新登录恢复原 execution，
不注入恢复记录、不增加 POST。插件本地生产 18/18 与根仓独立语义、collector、原始响应
核对通过，但本批次仍使用修正前正式宿主，不能证明最终组合。

主控同时发现此前 `4fa5b2c` 放宽 refresh epoch 绑定，违反既有撤权契约。
宿主 `8661ba4` 已恢复严格绑定，新增协议 scope 子集负例核对拒绝、token 行不增加与旧凭据
未被消费。完整本地 730 项记录零失败/错误，2 项镜像专用跳过不计通过；UI160、偏好31、
OIDC 镜像35通过。其自动 CI `46217101758` 尚在运行，未作为正式消费输入。
根仓恢复撤权后旧 refresh `400 invalid_grant` 的验收语义，并核对旧 access 拒绝、
无新 token 行与重新登录当前零 scope。重启恢复检查按下方 2026-11-29 裁决验证声明与已确认 ID 的查询恢复，不新增执行引擎跨 JVM 在途任务恢复要求。错误分类必须绑定真实动作、原请求及新文档原 ID 恢复。根仓离线2664项通过。
最终插件发布、模式 A/B 组合、根仓最终提交 CI 及下载报告仍是未通过门，P2 不宣称交付。

重启验收范围裁决（2026-11-29）：需求 §10 P2 的“重启重建”针对声明来源与派生缓存；插件
运行时契约定义的是已确认 execution ID 的 GET 恢复，没有要求执行引擎跨 JVM 继续在途任务。
根仓 `3917d55` 强制重启前 execution 尚未结束，超出了这一范围；不因此修改宿主执行引擎、
授权、CSRF 或输出权限。正式插件 P18 先等待两项执行成功再重启，其重启后页面内 GET
不能替代根仓真实点击恢复并检查可见业务结果。

失败证据保留在 `.work/amis-p2-final-combination`：报告为10通过、1失败、13未运行。
失败执行 `4Hp8a6Csgj06Y5x5oJC1Aj`、`1cTcH5uLtsaP8znaaIjCYY` 重启前均 RUNNING；
同一容器的 JVM 标识由 `1:26556` 变为 `1:49389`。刷新后声明 revision11、双页面/API
及两个原 ID 均保留，双 API 结果 GET 持续202；浏览器15秒轮询到期，测试60秒等待失败。
目标 service 日志记录两项 Sleep 已开始，worker 注销时仍有两项在途任务；该记录不能
证明永久不可恢复，也不能证明权限拒绝或 AMIS 丢失恢复 ID。原失败不得改记通过。

根仓重启用例现要求：确认双 ID pending；逐 API 真实点击 Cancel request 并保留恢复记录；
通过原生端点按这两个 ID 在30秒内核对 SUCCESS 和固定类型化输出，保留完成 receipt；
核对同 owner、容器、镜像与新 JVM；刷新保留原记录；真实点击 Resume result query，
只 GET 两个原 ID 并显示各自业务结果，总 POST 仍为两项。其余23项矩阵和安全断言保留。
删除不再适用的重启 EMPTY_RESPONSE 例外，未知错误仍失败。取消 ERR_ABORTED 只在真实
取消动作时间、原文档/请求、原 ID 与新文档成功恢复完整匹配时分类。离线相关测试 `node --test scripts/tests/amis-apps*.test.mjs` 为1385/1385通过，零失败、
跳过或未运行，日志保留在 `.work/amis-p2-controller-20261129/restart-related-tests.log`。
尚未重新执行24项生产组合，不构成 P2 交付通过。

正式输入复用裁决：逐文件比对 `1765441..8661ba4` 后，差异仅为宿主测试、数量门和说明，
生产补丁不变。P2 部署继续固定已发布 `1765441`，AMIS `1997c8b` 恢复同一正式输入，
RBAC `3dc9999` 的正式编译 provenance 因此仍匹配，不制造只变 digest 的 RBAC 发布。
AMIS 精确提交本地生产18/18、独立克隆编译测试387/387、负向构建14项及根仓独立
collector/原始响应复验通过。`8661ba4` 的 CI 与报告审计仍独立完成，不计为已选部署输入。


P0 历史交付为根仓 `6030704` / CI `45865697765`。主控下载核对当时全部三个任务：
REST56、必需集成53、UI88、AMIS44、升级 A/B 各19阶段，均零失败/跳过/未运行。
插件 UI960和宿主认证 UI156来自独立仓报告，不计为根仓执行。下载核验只将
`sources.overlay.path` 映射到本机同提交仓库，原报告与业务证据不变。该历史结果不证明
当前组合或新增阶段；后文过程记录不改变当前正式选择。

P1 独立正式输入为 AMIS `5b99d74`，成功 CI `45903588735`、发布
`45904392272`。主控已从 registry 下载并核对 Java378、UI 单元211、原浏览器35/偏好2、
控件 transport20、生产 execution16，以及原具名基线、源码起止摘要、示例和 provenance。
完整 digest 与 jar SHA-256 由正式选择文件维护，不在本报告复制第二份版本锁。

P1 根仓使用同一正式 jar 保留 P0 44 项，另有模式 A/B 24 项生产流程。本地 Ego 和与 CI
相同的 Playwright 驱动均已完成24项、零失败/跳过/未运行。两份本地报告记录 HEAD
`13636a4`，测试工作树包含当时尚未提交的驱动诊断修复，实际源摘要随证据保存；不能据此
宣称该提交或当前提交 CI 已通过。接收端重算正式包 source.tar 摘要，核对具名 Flow/API/调用者、输入输出、执行增量、恢复
查询和拒绝后至少5秒的数据库、队列与存储内容摘要。浏览器每例重新提交生产凭据，在
内存验签实际 UI 身份；凭据、cookie、CSRF 与原始令牌不得进入报告。最终报告必须同时
核对既有 Compose、升级 A/B 与新增 AMIS 任务，不能把单项成功作为整阶段结论。

保留的历史失败与有效修正规则：

- 早期 `0f49bb0` 自动发布将 artifact 直接解压到已有源码，发生路径覆盖；后续改为独立
  下载、源码逐字节比较与生成产物白名单恢复。正式发布已通过，旧候选不作为当前输入。
- 早期 `d0c50a7` 示例在模式 A 通过，模式 B 同账号页面/schema 获准但 POST403；P0 greeting
  对照为202。实际原因是复杂 Flow output 模板被既定 SafeFlowDependencies 拒绝。
  修复归 AMIS 示例和回归测试：在普通 Return 任务生成结果，Flow JSON output 只做安全引用。
  新示例已随 `5b99d74` 正式发布，数字/布尔/数组保持类型；没有放宽 RBAC、额外授予资源或
  直接放行管理员。具体写法归插件公开契约维护。
- 根仓首次 P1 CI 因离开页面时旧 schema GET 取消而失败。诊断分类现在只接受具备原文档、
  精确请求、真实离开和新文档成功加载/恢复证据的取消；未知错误仍失败，POST 不受豁免。
  原失败报告保留。准备阶段故障另保存有界脱敏诊断；不能从后续成功反推旧故障原因。

| 需求 | 目标行为与差异 | 所属仓、公开输入 | 必须执行的门 | 发布与验收边界 |
|---|---|---|---|---|
| §3、§5.2、G1 | 原生 URL 优先；入口拒绝前不查 Flow/schema；独立文档保留登录返回路径 | overlay 的通用 HTTP 扩展入口与类型化能力门 | 宿主 native/static/oauth/alias、认证、CSRF、缺失/重复 provider 拒绝；根仓真实允许/拒绝与零 lookup 正控制 | 先正式宿主，再独立扩展；宿主最小程序不冒充 AMIS 生产行为 |
| §4、G2 | 既有 kestra-ui scope 中显式维护 EXTENSION_ROUTE/EXECUTE；不新增应用成员或 tab，不默认补授首装用户 | RBAC 的已有权限表、范围表达式与公开授权 SPI | 单/多 scope、精确/子树/补集、错 ID、入口与 Flow 权限分离、撤权/refresh、真实保存读回 | RBAC 独立 H2/PostgreSQL/自身浏览器门及成功 CI；根仓验证生产身份与持久化 |
| P0、G3/G4 | 一个 Flow 提供页面、API、schema 与真实 execution；默认 ASYNC，SYNC 有界；父级 schema 无额外运行文件授予 | AMIS 独立 jar 消费正式宿主；不读取邻仓源码或候选产物 | 独立克隆 README、模型/运行时/薄 jar、实际 AMIS 浏览器、完整资产；根仓 A/B 44 个具名生产用例 | 355 项等本地统计只表示对应版本独立检查；必须下载最终成功 CI 的原始报告和正式 jar |
| P0 安全与资源 | CSRF、首门拒绝零查询、拒绝写无副作用、输出来源绑定、慢速 body 超时、SYNC 许可释放 | 根仓仅提供明确标识的只读计数探针；生产策略仍由正式 RBAC/宿主执行 | 允许操作正控制、异常/缺组件、数据库/队列/存储及延迟观察；探针完整性失败不能假报零 | 测试探针不是业务扩展，也不能改变正式 image/jar 字节或直接放行身份 |
| P1 | 真实常用 AMIS 控件与页面交互 | AMIS 固定运行时和独立控件示例 | 保留 P0 全部门，增加需求指定控件、中文/英文、主题、窄屏、焦点与真实 API 结果 | 不以组件存在或内存 transport 代替真实 execution |
| P2 | 同 Flow 多页面、多 API、声明更新/禁用/删除与结果来源隔离 | AMIS 声明与公开执行/输出机制 | 保留既有门，验证 API A/B、跨 Flow、错误执行 ID、输出延迟与传播上限 | 不建立路由事实库，不用缺失输出伪装成功 |
| P3 | 独立可视化编辑、预览、保存与刷新读回 | AMIS 编辑器；文件管理权限与运行读取分离 | 当前/父级目标、只读/写入、并发覆盖、CSRF、失败前后文件字节不变 | 宿主公开机制不足时先形成最小提案；不得因 Flow 执行许可获得文件管理权 |
| P4 | 正式生产组合、缺席/关闭、升级及发布硬化 | 本仓固定正式产物并消费各独立仓报告 | 全部适用门、最终提交 CI、实际下载报告、image digest/jar SHA/provenance 一致、资源清理 | 只有本阶段与前置阶段全部通过，扩展清单才标为已接入 |

宿主执行状态传播的实际缺口已由 REQ-0413 修复并正式发布：提交 `4ca66e9`、成功 CI
`45696257524`。主控实际下载 12 份 artifact，核对 147 份 XML 共 715 项、零失败/错误、
2 项既有镜像专用 assumption；另有 4 份镜像 XML 各 1 项且零跳过。UI160、SDK949、
几何64、偏好31及两种首装的 22 份 JSON 均单独核对。来源证明保留 completeness=false
限制，不把上游基础镜像 revision 当作 overlay 提交。该结果不表示 AMIS jar 或根仓组合通过。

独立产物选择必须核验完成的源 CI，再核对实际发布包，不以“正在上传 artifact”视为成功。
AMIS 的发布 workflow 从已 completed/success 的独立检查下载原始 jar/报告，不重新编译；
根仓只审计该正式输入并启动组合，不反向触发任何独立仓构建。

模式 A 已在正式输入上通过真实登录返回 AMIS 路径、Ego 表单提交、唯一 SUCCESS execution
读回、父级 schema 切换与刷新。模式 B 已用普通可编辑权限创建真实测试账号并核对签名
scope，发现无文件授予的运行读取被 metadata ACL 隐藏为 404；管理员同路径 200、普通
Flow 读取 200、原生文件读取 403。该失败阻止 P0 交付，不能增加文件 grant 绕过。
最小宿主接收为 REQ-0414 FlowNamespaceFileReaderV1；它重新验证 Flow READ/EXECUTE，
只返回当前/父级单文件的有界字节，不开放管理读写。

REQ-0414 已由宿主提交 `8f7b7b8` 正式发布，最终 CI `45737090391` 五个 job 成功。
主控实际下载并重新执行 12 个原报告检查器；153 份 XML 共 734 条运行记录，零失败/错误，
2 条原镜像专用 assumption 另由 4 份镜像专项 XML 零跳过执行。重复方法与不同镜像场景
分别计数，不称为 734 个独立方法。REQ-0414 的 14 项、保留的 namespace scope 3 项、
UI160、SDK949、几何64与两种首装门均已核对。正式镜像 digest 为
`sha256:db5de12809f8c32e9b8d19db94c086810fb21b186c093cb6a488fdf49cee1adf`。
主控拉取并提取 arm64 executable，其 SHA-256 为
`7f71aad6bfa74dad0b63f9fd20e6afecc3c784832df766b572b2360e089c9a3b`；公开读取类型各一份。
来源审计仍保留 completeness=false 限制。此前 `339d684` 的绿色 CI 缺少最终 scope XML，
仅作历史证据；本次使用修复报告保留后的最终提交。

AMIS `318acf3` 已接入上述正式 API，并修正真实组合发现的非法 JSON schema 错误分类；
只有已读内容验证错误返回400，宿主文件读取、授权和依赖错误保留原语义。独立克隆按
README 验证 Java375、14 项负向构建门、浏览器35与偏好2通过；源 CI `45746309565`
和自动发布 `45746732370` 成功，主控实际下载正式 OCI 并核验完整原报告与 jar。
RBAC `2b1c02c` 消费同一正式镜像，CI `45744222200` 成功；主控实际下载并重跑原门，
Java337、PostgreSQL115（含 schema2 升级9）、生命周期30及 UI960 均零失败/跳过。
根仓正式选择归 `deployment/amis-apps-release.json`，不在其他文档再维护同一套 hash。
真实模式B已验证普通scope读取父级schema200、原生父级文件管理API403、非法schema400，
七项权限片段及真实Ego表单执行通过；故障矩阵明确区分缺扩展的A404/B403、失去RBAC
投影后的旧身份401和provider异常503。此后本地正式输入组合已完成44/44，零失败、
跳过和未运行，并核对251份证据、源码绑定及测试资源清理；这些结果仍不能替代最终
根仓提交的全部CI，P0未交付，不开始P1。

根仓 `99ae242` 的 CI `45770770674` 中，AMIS 44项及升级任务成功，既有 RBAC
组合任务失败。实际报告确认两项宿主依赖503缺少原生ProblemDetail的`instance`和
`traceId`，之后UI准备又复用授权版本变更前的零授权会话，得到401而非必须的403。
前者归宿主REQ-0415：复用既有ProblemFactory，不降低六字段断言；后者归根仓测试
准备：最后一次授权变更后实际退出、提交凭据、验证签名身份与空scope，再要求业务403。
REST/security片段最终失败时在持久化和恢复之后停止后续阶段，未执行项仍保留not_run，
不以提前停止把失败转绿。主控与独立只读审核均核对当前代码；31项定向回归通过，
其中8项用真实客户端和本机模拟HTTP协议链检查cookie清除、重新提交凭据及RS256验签。
这些模拟协议测试不计为生产认证或组合通过。

REQ-0415完整本地脚本第二轮退出0：150份XML共736条运行记录，734通过、零失败/
错误，2项原镜像专用假设跳过不计通过；UI160与偏好Chromium31通过。新HTTP六项
精确检查及12个交付输入hash已由主控复核。候选镜像原classpath、OIDC35、MCP四份
XML各1项零跳过、form/env整门及dependency503各7项通过；SDK949、几何64通过，
444个冻结dist文件结束hash全等。宿主已提交推送`1765441`，自动CI`45795525445`
五个任务成功并完成推广，主控实际下载12份artifact并重跑13个原报告检查器。
正式镜像已拉取并提取executable；保留provenance completeness=false限制。
AMIS最终提交`6800544`的CI`45807945363`及发布`45808709969`成功；实际下载
审计Java375、14负例、UI189、浏览器35与偏好2。首次新输入CI的墙钟轮询单测超时
已用虚拟时钟修复，仅调整测试，不改变生产截止与取消语义，失败报告保留。
RBAC`3dc9999`的CI`45807161173`成功，下载报告的五个原检查器由主控重跑通过，
Java337、PG115（含upgrade9）、生命周期30、UI960零失败/错误/跳过。
当前正式选择统一归`deployment/amis-apps-release.json`；新正式输入的根仓本地组合
44/44通过，零失败/跳过/未运行，250份证据逐项hash通过，测试资源清理且原部署恢复。
根仓辅助回归1608 Node与9 Python通过。最终根仓提交CI尚未取得，P0仍未交付。
不得沿用历史成功记录宣称最终提交CI通过。

根仓`313d7a4`的CI`45814315844`升级任务成功，compose和AMIS任务失败，不能作为
P0交付。compose失败于Flow详情观察器的瞬时DOM取样；完整原诊断缺失败DOM/栈，
因此只修稳定同代取样及失败证据，不宣称已证明产品缺陷。随后本地完整生产流程的
首装、namespace59、REST56、安全及MCP通过；UI暴露授权目录变更后观察器仍读取旧
document内存，以及旧epoch会话应为401而非403的错误预期。修复按真实commit→SPA
route链绑定一次写入和loading样本，保留保存读回；撤权用例分别验证旧身份401、
退出后重新凭据登录的只读身份403和无副作用，不能自动重发写操作或全局忽略错误。
诊断分类必须对应精确请求、来源文档、具名变更及真实恢复链，缺证据仍失败。

AMIS的CI队列变化只有新增事件类型/数量，不能证明属于被拒绝请求或旧正控制。
新增只读execution来源关联，保留全部queue hash及原5秒观察窗口，未知变化仍失败。
独立B九变体和新增诊断后的本地完整44/44均通过，250份证据逐项hash一致；这没有
复现那次CI队列变化，也不等于其根因已经解决。UI恢复正使用保留的本次隔离环境
执行真实浏览器复测。最终target05真实UI88/88通过，shared85具名行全通过，
两个撤权用例均保留旧身份401与新身份403的完整子阶段和无副作用证据；主控复跑
1755项Node及9项Python辅助测试通过。本次保留测试资源已按owner清理、原部署恢复。
这些是分层本地证据，不拼接成一次完整compose通过；当前尚未取得修复后最终根仓CI，
P0仍未交付，P1不开始。

根仓`b33b650`的CI`45857097254`中，模式A升级恢复通过，模式B在只读GitHub
输入查询失败，未创建资源，17阶段未运行；原包装隐藏端点与子进程错误，因此不能
仅凭30秒耗时断言网络根因。新增安全错误类别、公开run端点、尝试次数及退出码，
只对明确临时网络错误最多三次只读重试，权限/认证/限流/未知错误不重试。
本地四个正式run端点复查成功不代替模式B升级执行。

同次AMIS失败精确为overlap拒绝POST期间三条既有`trigger_event`消费删除，业务库
及存储hash未变，已知正控制事件和execution库存未新增。正式宿主将该类型作为
VNode dispatch，消费事务删除offset；24小时broadcast清理保留不能阻止dispatch消费。
根观察器因此增加前置排空门：执行终态、execution_queued及全部正式dispatch类型
均空后才进入原稳定观察。未知类型失败关闭，原全queue hash和五秒拒绝窗口不变。
辅助完整1776项及Python9项通过；新门的真实完整44/44通过，250份证据hash通过，
测试资源清理且原部署恢复。尚未取得包含本轮修复的最终提交CI。

历史独立 AMIS `7d96fc7` 的检查 CI `45708620275` 和独立发布 `45709423471` 成功，
正式 jar 已从 registry 下载并核对 SHA、源 CI、source snapshot、355 Java、189 UI 单测、
35 运行时浏览器与 2 偏好浏览器、13 语言 key 契约和 14 个构建负例。该 jar 含本次真实
发现的父级 metadata ACL 缺口，不作为 P0 成功版本。后续须消费包含 REQ-0414 的新正式
宿主并重新编译、发布和执行组合；不得因旧 jar 的 CI 成功跳过此修复。

RBAC 新能力提交的首次 CI 因检查器仍要求旧 26 项而失败；没有删除新增断言。修复将
28 项和新增入口 suite 精确接入默认本地 `check`，并增加实际 XML 的五个变异拒绝门。
最终 `2fc03f2` / CI `45718862832` 成功，主控实际下载核对337/115/30/9/960与jar/UI一致性。
其中9项 declaration-upgrade 是115项PostgreSQL门内具名子集，不另加进总数。
后续宿主输入变化仍必须重新验证对应正式组合，不能把独立成功当作根仓生产通过。

## 2026-11-25 上游 v2.0.13 升级与机制复用

本轮由全新子 agent 使用既有升级提示词及检测脚本完成宿主适配，主控审查机制、
边界、正式输入与组合回归。官方目标 peeled SHA 为
`61da533e0754fcdd6c69cc2ae598dc9e72a0ccfe`；63补丁干净重放、444源码文件逐字节
一致。首次评估为6 applied/1 failed/56 blocked，实际适配3个补丁；后继阻塞不当作
56个独立冲突。文档与评估摘要已补齐环境实测、共享PG既有入口、完整原有CI回归、
具名风险门、最终产物绑定和文档收敛要求，实践见 `docs/upstream-upgrade-review-log.md`。

正式宿主 `feb817c` / CI `45568995024` 五job成功，镜像
`sha256:91d6726df4d13535af22b16937e7e6ee21a5f5a4058534d31d3dfd64b6981c7e`；
11份artifact已下载。插件 `71ec20c` / CI `45576881132` 成功，artifact15005603055
已下载，332/115/30/9/960门通过；jar SHA仍为
`455e2b91d865add5b110d0fbfc6a74a617675e2a03e8e05a775d7c53290018d7`，
编译输入provenance绑定新正式镜像，不能仅以jar字节未变推断新版本兼容。

根仓保留原有矩阵，新增7项宿主安全报告下载审计及9项正反例，离线共909项通过。
原生列表/详情输入锁从最终重放源码独立复算并与正式CI核对。Playground模式A/B
真实首装登录与未保存流程运行、按钮恢复、同文档第二流程运行均通过；v2.0.11
卡灰仅作历史。最终交付仍要求本轮最终根仓CI报告中的完整生产组合及A/B升级恢复，
不得使用下方旧版本验收代替。当前证据位于 `.work/upgrade-2.0.13-controller/`。

## 2026-11-24 上游 v2.0.11 历史升级与可复用交付门

当时收尾选择：宿主 `6eae01a` / CI `45534389284` 五个 job 成功，正式镜像
`sha256:4dfc014b6ae64584e52af6ba310a4feda679bc4c3f9c10185d4919c541036193`。
11份 artifact 已实际下载审计，SDK949、几何64、原生列表21/详情37及原后端与认证门
通过；63补丁与前次源码完全一致，本次修正文档与manifest发布状态。插件 `7e93e7d`
已从该正式镜像独立提取编译输入，本地332/115/30/9/960通过；CI45540384982成功，
artifact14990226794实际下载审计通过，相同矩阵和jar SHA均核对。根仓最终组合仍须
核对最终提交。下方指定版本的成功记录仅作历史，不代替当前收尾门。

最终正式输入的本地模式A/B升级与一致恢复各19阶段通过、零失败/未运行/保留资源。
根仓900项回归、升级工具14项及部署配置检查通过。严格发布选择器已核对两个精确
gitlink的push/main成功CI和插件编译镜像一致；后续根仓CI须消费相同正式组合。

升级规则现要求文档收敛、精确gitlink发布资格、报告独立下载、输入锁源码交叉检查、
原有矩阵不减、生产行为复测及owner资源清理。当前合并的上游v2.0.11尚未修复Playground
卡灰，本次overlay未回移修复；正式模式A/B真实浏览器均复现。作为已知上游限制记录，
不计为升级修复成果。修复经#22875在v2.0.11发布后回移并进入v2.0.12，后者尚未完成
本项目浏览器验收，详见 `docs/playground-run-task-stuck-disabled.md`。


最终已验收记录（2026-11-25）：根仓681ab00/CI45477269982两个job成功，实际下载复核
生产组合22阶段、REST56、检查147、UI88，零失败/跳过/未运行；模式A/B升级各19阶段
零保留资源。正式宿主1d50c01/45407070627与插件feb8230/45420684400均已下载审计。
独立升级job隔离在自己的runner；每个runner仅一个PG，job内A/B串行。下方计划和中间失败
为历史过程，不能推翻此指定提交记录，也不自动证明后续改动通过。

本次同时交付上游升级与可复用的影响评估、升级规则和 AI 任务模板。升级调查的旧输入为
v2.0.5/172dd0f3，当前 `patches/BASE` 已固定目标 v2.0.11/dde805a2；目标 annotated tag
须剥离到 commit 核对。升级前正式三仓基线为 root 0db468e、overlay 434955d、plugin
998fb39。本节区分独立发布、真实升级与根仓最终组合检查，不能用任一局部通过代替全部交付。

| 需求 | 已确认差异/风险 | 所属仓与正式输入 | 必须验证与发布门 | 当前状态 |
| --- | --- | --- | --- | --- |
| 可复用升级评估 | 完整 Git diff 为522文件，API compare仅300文件；不能据此漏报 | overlay BASE/manifest/patch、本地上游Git对象 | 真实Git正反例、完整diff、目标commit绑定、后继阻塞分类、AI未裁决项 | 工具、14项真实Git回归与AI模板已随正式宿主发布 |
| 补丁移植 | 63补丁触达444文件，与上游交叠43；历史跳过失败后的28失败含连锁，不能视为独立冲突 | overlay 公开机制与现有补丁 | 顺序重推导、全量replay、字节一致、定向/完整localCI | 63补丁重放和444文件字节一致，宿主CI通过 |
| MCP会话 | 上游新增server隔离、owner检查和404；可能部分吸收定制 | overlay MCP协议、生命周期与后台上下文隔离 | 按行为裁决保留/吸收，原生命周期、安全、SDK与镜像门 | 已核对保留上游隔离与定制生命周期；宿主协议/镜像/SDK门通过 |
| 异步与查询授权 | ExecutionController、JDBC查询与UI变更交叠 | overlay typed V2、授权边界；plugin消费正式SPI | 主体传递、范围交集、撤权、异常及无副作用 | 宿主与插件独立门通过；生产组合由根仓最终CI核对 |
| 安装升级 | plugin-auto-install迁移异常处理变化，首次安装不覆盖已有安装升级风险 | overlay迁移、root部署配置与持久卷 | 模式A/B、新安装、已有2.0.5升级、禁用自动下载副作用、备份恢复 | 模式A/B真实升级与一致恢复已执行；最终脚本串行复核，报告单列 |
| 正式交付 | 独立仓不得读取相邻开发树或候选作为正式输入 | overlay正式镜像→plugin正式jar→root Compose | 三仓最终CI实际下载审计、digest/hash/provenance与部署一致 | 宿主与插件正式发布并下载审计；根仓选择正式输入运行组合门 |

当前进展：宿主 `1d50c01` 的正式 CI `45407070627` 五个 job 成功，11份报告及双架构
provenance已实际下载核对；正式镜像 digest 为
`05917c8f72777ab9f9fb01f106d33db344ff9d01435a3cd836b7c7a037c447e1`。
插件 `feb8230` 已从 registry 独立提取该输入，并在独立克隆执行 README 构建成功；
本地 Java332、PG115、生命周期30、Chromium960均通过；正式 CI `45420684400` 成功，artifact `14935917392` 已实际下载，三组XML与960具名浏览器矩阵通过，jar内349个UI文件及正式宿主provenance一致。
根仓离线889项全部通过。冻结脚本模式A/B各19阶段真实升级与一致恢复全部通过，证据为
`rehearsal-compat-a-01/report.json`、`rehearsal-compat-b-01/report.json`。两侧模式A六类引擎控制通过，模式B两侧创建允许、五类未登记REST控制403且无副作用；不把该既有能力缺口计为新增支持。两轮均无保留资源，源hash复核一致；本仓CI再次核对相同流程。最终部署组合以匹配本提交的成功CI及实际下载报告为准。
恢复快照比较在旧应用启动前执行，全部业务/队列表逐表hash保留；启动后的业务资源通过
真实HTTP读回验证。失败轮次和网络中断报告保留，不拼接为最终成功。

根仓首轮CI `45434637372` 在创建容器前因两个原生浏览器输入锁仍指旧宿主而失败，
已下载保留报告。主控独立复核55个输入、12项变更及42项产物源码比较，更新锁并通过
完整本地 `--publication-check`：发布、报告、产物、翻译和配置七阶段通过，未创建容器。
该公开只读模式不计生产组合通过；随后提交继续执行完整CI，不重复触发失败提交。

后续主控扫描发现根仓AI受控场景仍使用旧连字符工具名；正式镜像的真实 Tool 注解已为
`list_flows`、`restart_execution`。根仓场景与撤权断言改用同一明确名称常量，保留所有实际
工具结果、确认、拒绝、撤权与无副作用要求。新增真实HTTP模型transport正反例和注解
缺失/重复/旧名称负例；从registry正式executable读取的javap元数据验证通过。启动早期
新增实际executable工具注解门，最终报告重核其名称及hash，避免在长矩阵末尾才发现漂移。
`45437596183` 的旧输入已知无法完成末尾AI门，由修复提交替换，不计为通过。job总预算
从120调到150分钟，为历史117分钟生产门、新增有界20分钟升级门及诊断清理留时间；
不减少测试或缩短撤权/副作用观察，不声称仅改预算改善实际运行耗时。

`b68d8ec` 的 CI `45450413274` 在前置 node --check 发现主控新增import移到shebang前的
语法错误，未进入部署；日志和artifact已下载。已恢复两个CLI的shebang首行，并本地执行
相同语法、原型、Compose及完整887项离线门通过。CI增加最终检查器与进度CLI的语法门。
生产驱动新增有界数字计数进度，CI仅过滤公开这些计数；任意原始正文仍不进入实时日志。
真实CLI过滤与秘密形状负例通过，pipefail实际保留上游非零退出；原始日志仍保留脱敏上传。
修正后的完整只读发布门七阶段通过，未创建容器；不把取消的上一轮局部报告计为通过。

上游 list_flows 新增 total 字段。实际授权列表不能证明总数范围，故根仓受控模型同时
严格验证原始 function response 的精确Flow身份集合和总数：模式A为3，受限模式B为1。
缺失、非整数、全域总数或错误总数均拒绝；最终报告要求实际transport验证一次并记录
raw-function-response来源。新增HTTP正反例与报告全域计数负例通过，完整离线889项通过。

风险顺序：MCP会话与异步授权语义、数据库迁移和启动副作用、查询域、UI及依赖兼容。
先在独占新BASE树逐补丁移植并运行快速门，再完整宿主本地/镜像门，成功后发布宿主；
插件只在宿主正式发布后更新输入并独立验证；根仓最后验证生产组合与已有安装升级。
复用现有检查器和分层CI，不通过删除断言、扩大权限或增加平行业务模型处理升级。
证据目录：`.work/upgrade-2.0.11-assessment/` 和 `.work/upgrade-2.0.11-controller/`。

## 2026-11-24 单一命名空间权限表达式（实施中）

维护者确认页面与执行共同使用 `company`、`company.*`、`!company`、`!company.*`，
用末尾 `.*` 表示名称本身及所有后代，取消使用者单独配置 descendants。
正式规范与其他扩展可复用样例归插件 README 的“权限表达式规则”。

| 需求 | 目标与当前差异 | 所属仓/公开输入 | 验证与发布门 | 状态 |
| --- | --- | --- | --- | --- |
| 单一表达式 | 列表/表单/API/目录统一解析和新输出 | plugin README、application-groups、management-api；现有正式宿主 pin | 语法正反例、JSON读写、表单保存读回、真实浏览器 | plugin最终CI/下载审计通过 |
| 授权等价 | company.*含自身/后代且不含company2；补集非全局拒绝 | plugin授权及正式宿主结构化范围 | READ/LIST交集、ID关联、范围写拒绝及无副作用、旧数据等价转换 | 未验证 |
| 历史输入 | 旧双字段只在边界等价归一；新输出单一表达式，歧义输入拒绝 | plugin parser/store/初始化与维护工具 | 旧目录读取、规范保存、重启、schema2升级、非法混合拒绝 | 未验证 |
| 正式组合 | overlay无新增契约；plugin先发布，root选择正式jar | 既有正式digest+新plugin产物 | plugin最终CI报告/产物审计后root真实new-install组合CI | 未运行 |

风险顺序：先证明旧数据和新语法授权等价，再检查全部序列化出口和表单读回，最后正式
构建/发布及组合验收。不得把新语法当作任意glob，不改既有宿主范围接口或首装账号权限。
插件提交 `998fb39889f78ef0befbf6a857cb68ce11303042` 已推送，CI `45307934491` 成功，正式artifact `14882547669` 已实际下载。
下载报告验证Java332/PG115/生命周期30/UI960零失败/跳过，349个UI文件与jar bundle一致，
jar SHA `455e2b91d865add5b110d0fbfc6a74a617675e2a03e8e05a775d7c53290018d7`。
本地 Java332、逻辑250、PG存储115、生命周期30、声明升级9、Chromium960、root离线841
通过；独立克隆从registry提取公开输入构建通过，jar SHA与主树一致。首次浏览器24条旧格式
预期失败保留，修正预期后完整960通过。Ego使用明确测试transport复核表达式编辑与保存。
本机PG转发首次方案错误触发数据库恢复，用户Kestra容器曾退出，已恢复原容器；
最终使用独立socat容器转发完成PG门，临时容器/测试库/账号已删除。未替换用户jar。
插件正式发布通过；根仓最终组合CI待运行，不把独立仓结果当组合通过。

## 2026-11-23 权限明细表达式展示与等价合并

维护者要求明细优先显示表达式，仅对补集等容易误解的部分在悬停或聚焦时解释。
同一权限key内的相同前缀尽量合并；合并资源前缀时动作集合与ID范围必须一致，
不同后缀不得被展平为更大的权限组合。插件在展示副本上处理，不改API、存储或授权计算，
原始未合并多条grant仍能完整编辑。所属契约见插件`docs/application-groups.md`。

插件最终提交`594cfec25a060ff12f5f654a0826de3758a4023b`已推送，CI`45167220275`成功。
本地248逻辑（含255种资源/动作/ID关联关系等价检查）、完整构建及真实浏览器960通过；
Ego确认合并展示、补集提示和原始3条编辑项保留，测试transport未执行业务写入。
独立克隆从正式宿主registry提取输入执行clean check通过，jar与本地构建SHA一致。
本提交artifact`14815899282`已下载审计：后端324、PG113、生命周期30、声明升级9及UI960
零失败/跳过；349个jar UI文件的聚合SHA与受测浏览器bundle一致，源码/SDK/lock与最终提交匹配。
正式jar SHA为`918b5eb892ee8511360288ceaa0aadc99b29128c2d35ae5a4f8deb44b6385fef`。
宿主仍使用已发布`434955d`与digest`2ca77ebb0f2318f809741c89e5057e677555a010499645d7a731f22fa9f94aa9`，
无宿主修改或重新发布。根仓828离线通过，选择本次正式插件产物；生产组合CI须核对本次最终提交。
证据入口为`.work/permission-expression/release/`与插件`.work/permission-expression/`。
根仓`4912fe6`的CI`45171363952`中生产UI、REST、安全、MCP均通过，最后AI门因一条
旧dashboard认证日志未分类而失败。真实证据为同文档`/api/v1/configs`已200后响应体
在跳转AI新文档时ERR_ABORTED，宿主app认证栈与vendor请求栈不同，原通用栈匹配不命中。
根仓新增严格单请求/单日志/200响应体/同frame真实卸载关联，未放宽一般认证或业务错误。
12项正反例及全840离线通过，原失败报告不变，实际A/B诊断重放零未分类；仍须最终CI成功。
失败报告及重放证据保存在`.work/permission-expression/root-ci-45171363952/`。
后续`0ab4139`/CI`45189582346`的首装11业务项通过，但Flow页退出时图表200响应体取消，
唯一未分类日志是`TypeError: 200 Failed to fetch`。同请求200/ERR_ABORTED、旧文档与同frame
新登录文档均有实际证据；将既有dashboard图表取消规则限定扩展到Flow页，不改变其他端点。
新增Flow正反例后841离线通过，失败不可变诊断重放确认事件3813关联真实请求6116.2722，
证据在`.work/permission-expression/root-ci-45189582346/`；最终CI仍须成功。
下方组合及修复记录对应各自注明的历史输入，不替代本次最终组合结果。

## 2026-11-23 主控检查点：发布输入与组合验证证据

当前优先状态：本地第62轮完整单轮 `completed=true`、失败0、未运行0，REST56、检查147、UI88及AI生产门和最终报告终检通过；owner容器、网络、卷均0。该轮根提交为`ac7e8be`，不能替代最终提交CI。
根仓`990e71b`的CI45088566743在首装控制面准备时修改支持集，旧页面后台图表收到31条401/403错误。
`63d791a`改为先离开业务页面到同源静态登录页，仅在内存保留当前生产CSRF用于两次准备写入；实际撤权用例不变。
真实定向缺jar12、正常首装11（含权限59项）及严格诊断0错误通过，根仓820项离线通过。

`63d791a`的CI45092941429随后暴露另一宿主机制缺陷，不能称交付完成：错误应用组测试期间，MCP后台刷新先报Connection is closed，再报语句取消；FlowInterface队列事务中止，宿主主动exit0、非OOM。
未执行目录故障注入。原始报告与日志保存在`.work/mode-b-permission-counterexamples/ci-45092941429/`。
主控实际Micronaut/H2探针证明后台refresh继承调用方ConnectionStatus，并读取同一Connection对象；安全隔离要求原实现红。
候选0407以空传播上下文隔离后台刷新，不改变工具调用身份、typed策略、队列fatal或自动重启规则。
6项真实H2连接隔离与15项原MCP回归通过；这不证明CI取消最初来源，也不冒充PostgreSQL/组合通过。
修复与发布归overlay，接收及范围见`kestra-overlay/docs/r-ee-rbac.md`的REQ-0407。宿主完整门、CI、镜像发布后，插件与root必须重新消费正式输入验收。
根仓另补清理前完整脱敏应用/PG日志与artifact保留，828项离线通过，仅增加证据，不放宽任何门。

0407已提交并推送为overlay `434955d1482eda7fa462195b362198c41216451e`，
自动CI `45104521508`五个job全部成功并完成推广，正式digest为
`sha256:2ca77ebb0f2318f809741c89e5057e677555a010499645d7a731f22fa9f94aa9`。
11份artifact已实际下载，459文件SHA逐项复核，正式arm64 executable SHA为
`a97b79cb41a48a5977b4132db1ae3759f4ec96c20ed4fb178d8903021fd1ae99`。
双架构事件提交/run/BASE匹配，BuildKit completeness=false及空builder id限制保留。
完整发布审计位于overlay `.work/queue-context-20261123/ci-45104521508/RELEASE-AUDIT.json`。
插件已从该正式registry输入独立提取并通过本地门，提交`5e6a299999dca39ba659bfb427fe5500641dc970`
已推送，自动CI`45110689834`成功。artifact `14789922094`已实际下载，后端324、PG113、
生命周期30、schema2声明升级9、真实浏览器960零失败/跳过/未运行；349个jar UI文件的
聚合SHA与已测浏览器bundle一致，源码/测试工具/SDK/lock均经正式提交来源复核。
正式jar SHA仍为`3d2835ef14d13782d858dab81c06e87c9ebee3455650217c7de58ee7b42bd728`，
其provenance镜像与上述宿主digest一致。下载审计在`.work/compose-release-434955d/`。
根仓生产组合及最终提交成功CI仍未通过，不用独立仓结果替代。
主控已核对显式12文件工作树与暂存区SHA一致、
cached检查退出0；63补丁独立重放444文件与已测源码一致。完整local-ci退出0，core3、UI153通过；
后端原631项XML未及时在镜像专项覆盖前封存，保留原日志及当时计数，随后单独真实重跑的
134份XML为631项零失败/错误、2项原镜像专项跳过，不冒充原完整门报告或拼接一次运行。
本机候选classpath、OIDC35、MCP4份XML零跳过、form/env各11份报告、原生列表21/详情37、
SDK949及geometry64均通过。主控复核SDK949唯一用例、23934事件/483文档、零错误事件、
源文件SHA和与geometry相同的镜像/buildId。证据在overlay
`.work/queue-context-20261123/`；本地候选不作为插件编译输入，生产组合仍未通过。

本节下述第60/61轮为历史失败检查点，保留原因与未通过门，不代表当前正式版本。
当前正式输入为overlay `e27864ce6521da239148a29027607b8e8aea689a`，CI `45069032782`五job成功并推广
`sha256:116c5503bbca8b889c65de95ae86afdf196be461f1201dabda7e5f2fc8b492f8`；插件
`3645f7b5bf69d19a4560c123f846325658b668c3`，CI `45075036950`成功，artifact `14774933745`
实际下载。jar SHA-256 `3d2835ef14d13782d858dab81c06e87c9ebee3455650217c7de58ee7b42bd728`，
349个bundle文件一致；后端324、PG113、生命周期30、schema2升级9及UI960零失败/跳过。
宿主实际下载报告含列表21、详情37、UI153、SDK949、geometry64、认证22报告，均已独立核对。
生产候选Ego模式A/B首屏/刷新复测通过不代替正式root门；本仓最终CI按提交验证完整组合。

第61轮全部业务流程通过而终检拒收：旧页面卸载迟到route事件使checker误移登录边界；
少数拒绝观察最后样本时间在快照前记录，结束条件却含报告写入耗时。根仓`ac7e8be`改为首次到达
目标路径建立文档边界，保留全部原始诊断；采样完成后记录时间，并要求最终样本达到2500ms。
新增迟到route与慢快照/记录反例，全套812项离线通过。第62轮正式首装59项与独立严格片段校验
已通过，107请求、5登录、3退出有完整来源，全部最终样本符合窗口。其余完整组合与最终成功CI
以该提交的Actions及实际下载报告为交付证据，不把下方历史状态计为本次通过。

### 第60/61轮历史调查与失败原因

正式输入为 overlay `84fe614`（CI `44463537757`、镜像 digest `e53cee7718204388fdf3da2460ed0a191446298ce1bd0b98fd8f392daa297a69`）
及 plugin `c45cd91`（CI `44470593272`、jar SHA-256 `3d2835ef14d13782d858dab81c06e87c9ebee3455650217c7de58ee7b42bd728`）。
两仓成功 CI 已重新联网核对，下载缓存逐文件 hash 无变化。以下为当前优先状态，下方候选与历史段不代表当前交付结论。

根仓 `85fe4d6` 的第60轮已真实通过：缺 jar 首装12、正常首装11（包含双账号命名空间59项旅程）、
账号生命周期事务、REST56、安全28、MCP12与9个会话清理及超过两个 keep-alive 周期观察、统计范围2；
UI86/88通过，最后权限投影超时及依赖该前置的撤权失败，完整组合不通过。AI激活及最终门未完成，不计通过。
主控实际报告位于 `.work/mode-b-permission-counterexamples/root-final-compose-60-report/report.json`。
第58/59轮的异常长耗时与本机睡眠窗口重合，电源日志已保存；第60轮从启动时以 `caffeinate` 防睡眠，
未再发生前两轮的 Docker 命令超时。不能用此环境证据宣称所有 CI 时长问题已解决。

| 需求/目标 | 当前失败证据与归因 | 所属仓与最小方案 | 必须执行的门 | 已验证状态 |
|---|---|---|---|---|
| 模式B普通授权账号首次打开原生Flow列表正常显示 | 正式镜像Ego最小复现：原生列表200、同cookie API total1，页面稳定显示No Flows Found；点击原生Refresh data才显示；reload复发。Pinia观察记录config开关仍true而列表被清空。模式A另已关闭RBAC并移除jar挂载，独立复现相同首屏空列表、API total1、原生刷新恢复，证据ego-mode-a.json。 | overlay 0404列表加载/身份失效机制；逐来源比较实际身份与配置值，并在真实变化后重新装载，保留旧generation隔离。无需新SPI或放宽授权。 | 模式A/B首次直达、刷新、同值配置替换、真实身份/tenant/模式切换、延迟旧响应；宿主本地及CI发布后plugin消费正式输入，root生产复测 | 已复现，修复尚未发布 |
| 拒绝写入的完整副作用证明 | 旧观察器返回摘要而终检要求数组；存储shell管道可能掩盖读取失败；失败时观察证据未完整保留。 | root `cda6556` 统一七表count/SHA摘要、缺表失败关闭、存储退出码传递、继续完整延迟窗口并保存失败证据；复用有界持久psql，数据库statement_timeout，保留原失败。 | 真实摘要及非法摘要/缺表/即时延迟变化/错误响应反例、完整组合最终报告 | 离线795项通过；第60轮权限旅程通过，最终完整门未通过 |
| 运行时权限与撤权真实页面行为 | 最后两项因首屏空列表而未通过；不得添加自动刷新掩盖。 | root保留指定Flow ID/namespace同一可见行断言，待宿主修复发布后复测 | 生产临时密码改密、登录、真实列表、正式管理API撤权、旧会话拒绝及无副作用 | 未通过，保留失败截图 |

最小现场为本轮独占 owner `application-projects-bb-1795371000000-1`，使用同一正式image/jar和一个PostgreSQL；
证据目录 `.work/mode-b-permission-counterexamples/target-ui-diagnostic/`。其中private文件为本轮测试配置，不得提交或上传。
后续按宿主发布→插件正式消费→根仓组合与最终CI顺序推进；不得用本段局部结果代替交付。

2026-11-23 当前修复检查点：overlay `e27864ce6521da239148a29027607b8e8aea689a` 已提交推送，
自动CI `45069032782` 正在执行，尚未发布。0406按独立watch来源比较，保留真实身份变化的同步失效、
旧generation隔离与挂载后当前查询补偿。0404仅移出两行生命周期接线，最终62补丁重放443文件一致。
完整local-ci为webserver625（623通过，2原镜像专用）、core3、UI153；后续镜像门实际4份MCP XML各1项
零跳过，classpath、OIDC35、form/env各11份报告均通过；列表Ego/Playwright各21，详情各37，SDK949和
几何64通过。完整门之后10个测试文件改变，生产4711文件与executable资源hash未变，按独立绑定记录证明，
不伪称后端以最终测试hash重跑。根仓已复核全部来源与具名报告。

主控另用候选镜像在最小生产现场Ego验证：模式B受限账号真实登录回到Flow列表即显示目标行，reload仍显示；
模式A关闭RBAC且无插件jar挂载，首次访问和reload也通过，均未点击Refresh data。证据为上述目录
`ego-candidate-mode-{a,b}.json`，明确candidateOnly，不代替正式组合。测试现场已暂停、保留卷。

原生Playwright测试另发现async predicate被Promise truthy提前放行，实际Chromium的async false反例可复现。
候选在两个原生门共用有界await evaluate等待，仅literal true成功，保留异常来源；6项离线反例与实际浏览器
验证已执行。根仓不从0404初始new-file段推断被后续补丁修改的分类器，改为消费正式报告附属原文件并核对
独立SHA锁。根仓离线801项通过。上述为本地和源码检查点，正式镜像、插件兼容发布、完整组合及根仓CI仍待完成。



## 2026-11-18 模式 B 首装权限反例调查（进行中）

当前优先状态（2026-11-19）：以下过程记录保留原失败及当时待验状态；最终状态以本段及对应最终审计为准。
0403 已正式发布，不能再视为待 CI。0404a 已提交推送 `86e436582a3e154eb564ba158603da0e9dfb8330`，
自动 CI `44423330738` 的五个 job 均已成功，正式镜像已推广：
`ghcr.io/ai-specs/kestra-overlay@sha256:e5ce9e58d42274cb76aeaa8b4abbf9018aa0d510eb85e2eb6e9d7550eb2e6bad`。
十份 artifact 已实际下载，SDK949及几何64完整通过；原生列表十项及14项输入锁匹配。
正式 arm64 executable SHA-256 为 `5a9470880d86cb3510b612e7d920da0eb0fd4a3e7de9b0b0511a6532afaffe2b`。
主控核对入口为 overlay `.work/ui-execution-capability-20261119/ci-44423330738/release-audit.json`。
双架构来源匹配提交和 run；provenance 的 request/resolvedDependencies completeness=false 限制保留。
该正式版本不表示尚在实施的0404b详情修复已经交付。合法 guard 移位后的完整本地门为
619 后端（617通过、2原镜像专项）、core3、UI134；原镜像专项由四份 MCP XML 各1项零跳过单独证明。
本地 SDK949、几何64、classpath、OIDC35、form/env 已通过，不用这些结果替代本提交 CI。
主控另已核对正式 CI 下载的原生 Flow 列表十项报告与14项源码锁；根仓检查器拒绝缺项、
错误来源、伪造诊断及未覆盖错误。根仓组合仍须等最终宿主、插件正式输入后重新执行。

0404b 正在独占开发树实施，尚未提交或发布。生产第二账号仅有 company.sub 的 Flow/KV
及必要元数据授权，直接进入 Flow Overview 时原生 executions/search 返回403，已独立复现。
修复方向是按真实资源操作预检后挂载原生卡片及运行标签页，不增加执行、日志或触发器授权。
主控 Ego 已在明确标记的测试传输中核对：描述卡正常，其余九卡分别显示无权，未发越权运行数据请求。
此测试不代表生产身份验证；最新完整浏览器诊断和发布门仍须通过。
主控另外审查发现模式A原生刷新会被投影提前返回，及切换Flow的旧默认定义可能迟到覆盖新目标，
已要求在宿主阶段修正并加入真实刷新与延迟响应反例。共享矩阵由20行为+16视觉增至
21行为+16视觉；旧36项成功报告仅是历史输入，不代表最终37项与新源码通过。
根仓已接入生产Overview直达/刷新和Executions直达子矩阵，完整来源验证及未完成请求拒绝；
正式宿主详情artifact下载检查器另锁定37项，不在根仓重复完整视觉执行。
根仓完整离线脚本测试当前586项通过、零失败/跳过；这不代表真实组合验收。
主控正式安装后结构门发现en插入边界及TypedNamespaceAccessControl抽取与旧补丁来源冲突，
该轮PASS14/FAIL1，证据overlay `.work/flow-detail-20261119/controller-structure.log`；
随后新增位置已修正，主控结构复测PASS15/FAIL0，旧60补丁SHA全部未变；
最终04647569补丁的Java51及Ego/Playwright各37项通过。
完整localci首轮在Python报告检查器旧总数134断言失败，未启动PG；同步144总数及新增8+2组
精确断言后，第二轮原脚本实际exit0：后端625项中623通过、2原镜像专用，core3/UI144，
零失败。exeSHA为9c3b5cb7fc2eb70f108ac2d196441721ab96408b67e10c276c264e720d4404c5。
主控核对入口overlay `.work/flow-detail-20261119/controller-fullci-02-summary.json`。
候选本机image8c33836c5beac301e77d0c131cfb80106e4dbefc325241b092a5c1a43f019241，
原classpath/OIDC35、MCP四份各1项零跳过XML、form/env整门及dependency503各7项均已通过；
SDK949/949和geometry64完整通过，零失败/未运行。主控暂存检查拦下0405的33行单空格
context，规范后新patchSHA728f5db922fc5160f8d2e2f64d74b76cedba23fa75d096350029f4b2ce904f2a；
独立reverse旧patch/apply新版，5732源码与dev及fullci全部逐字节相同。14文件indexSHA匹配、
cached check实际0后提交推送84fe6146742f377b529e1a1b60a88ac06c905ebc，自动CI44463537757五job全部成功，11份artifact实际下载核对；
正式镜像e53cee7718204388fdf3da2460ed0a191446298ce1bd0b98fd8f392daa297a69已推广，
arm64公开exeSHA d327a55341c1cf9689d43c48de01ade0b1da9efd90eb37f089d3d9cc9f87c1b7。
审计入口overlay `.work/flow-detail-20261119/ci-44463537757/final-audit.json`。主控候选生产旅程ego-final-1795065722065完整59/59含新增详情三入口通过，
完整validator及diag0error；两轮测试同步失败报告保留，修复新文档等待与原生时间query识别，
不放宽业务断言。此组合报告仍nonFinal，最终正式镜像/jar及根仓CI未通过前不得计全部交付。
form/env归档中的local-management及Ego旧报告明确排除，仅本轮实际脚本写入的setup/env
及具名专项报告计数；依赖门静默写JSON，由主控实际读取completed与7项成功，不靠绿色日志推断。
Concurrency 的运行状态接口尚未完成 typed 分类，本阶段明确未支持，不计成功功能。
未映射的批量、导入与其他特殊功能亦不能因失败关闭而计为功能完成。


宿主阶段已正式交付：`d6c26ec` / CI `44278423018` 五个 job 成功，推广 digest
`571926cbc65f00646a03724ebb6045dbff1fd00214da2ed7197eb26c314fa889`。九份 artifact 已下载，
metadata HEAD 全等；后端597项中595通过、2项原镜像专项，另四份镜像 XML 各1项零跳过，
core3、UI130、SDK949、几何64通过；双架构来源匹配提交和 run，保留 completeness=false
限制。主控核对入口为 overlay `.work/ci-d6c26ec/final-audit.json`。
REQ-0401 提供相关补集域，REQ-0402 拒绝未分类操作；未映射的正常批量和特殊功能不计支持。
插件 `8bbdc2c` 已独立消费该正式宿主并发布，CI `44310730523` 成功。
正式 jar SHA-256 为 `3d2835ef14d13782d858dab81c06e87c9ebee3455650217c7de58ee7b42bd728`。
主控已实际下载报告并执行原检查器：后端324、PostgreSQL113、生命周期30、声明升级9、
真实页面960全部通过；349个UI文件与受测bundle逐文件一致。审计入口为插件
`.work/namespace-ci-8bbdc2c/audit-summary.json`。插件正式输入升级c45cd91/CI44470593272亦已成功并下载审计，324/113/30/声明升级9、
真实UI960全部通过，349个bundle文件与正式jar一致，jarSHA保持3d2835ef...bd728。
本轮根仓组合仍未交付。

正式新空库 `mode-b-final` 已通过 Ego 创建首装账号并生产登录。实际 GET 权限为
company 子树正向操作和 !company 补集 READ/LIST，没有 BUSINESS_INSTANCE。
company Flow、KV 原生 UI 保存读回通过；outside/company2 Flow/KV 四次创建请求
全部403，数据库目标记录与全部存储文件哈希立即及2.6秒后不变，证据
`.work/mode-b-permission-counterexamples/final-manual-denials.json`。
完整双账号旅程一次实际执行已通过57项：首账号 company/company.sub 四项原生保存，六空间列表与详情，
company2/outside 十二项创建、修改、删除拒绝及即时、延迟无副作用；第二账号生产改密、
登录、company.sub/child的Flow/KV更新、精确列表及32项范围外读写拒绝亦已实证。
该轮撤权控制面测试助手仍假定旧应用组kestra，未通过main签名身份校验，故不计撤权成功。
后续已修正助手，并加强完整队列与输出表观察；最终仍须新一轮实际运行。此前 KV 选项误将搜索字符串视为已提交值、
权限变更后真实自动注销未被测试识别、已有Flow路径不能等待保存响应，均修正测试同步，
不改变授权或减少断言；失败报告和未运行项保留。最终单轮报告尚在执行。

附带发现：仅授Flow/KV等普通资源的第二账号不具备默认dashboard执行统计权限，
直接默认落地会产生 chart403；不得补额外数据授权或忽略当前文档错误来获得绿色。
主控随后实际尝试登录前匿名请求Flow书签，最终仍回dashboard，不能作为通过路径。
启用Micronaut prior-to-login配置后再次实测，问题仍存在。已定位宿主自定义授权异常
处理器未调用框架保存原URI机制。当前安排最小宿主修复：复用框架原URI保存与消费，
同源路径约束和退出清理必须独立验证；不引入插件路由或放宽权限。候选镜像 `67ff9dfd84fd`、executable SHA-256
`334478eb71c10b919b9a1a51e0a0ebd0d59dd7462715caf671c3ef0e318a3a44`
已由主控Ego实测匿名书签→生产登录→最终Flow路径，未手工修路径。候选仍非正式输入，
未用于插件编译；完整本地门、CI与发布未完成。正式发布后再重跑
登录前目标、生产回调与范围旅程。首装admin默认dashboard旅程继续独立保留。
完整证据为ego-final-1795011446506及ego-final-1795011906283，均保留失败/未运行项。

0403 已由主控完成11文件暂存/hash核对并提交推送 `d3247f96226668350efa359625272f4a16e02a4c`。
自动CI `44407072165` 的结构应用及build-push job通过，已进入独立SDK949和OIDC镜像门。
OIDC镜像job亦已成功，已下载两份新书签正式报告并经主控根检查器复核共8项、每份432事件、
零错误。CI最终五job全部成功，含SDK949与promote。正式digest声明为
`0bbf3c61e3c3e550b42338202cd6f9ea008db31ed14a706bb42805c5e18b6efd`，最终九份artifact、完整日志76文件、OCI推广及双架构provenance均已实际下载审核。
正式arm64已拉取、仅create/cp/rm提取，未启动服务，exeSHA为
`c21d3ad941e69f4f74f32fb6ed6d13ac82c100238fcfa83fb25958e0aa4aafb2`。
公开SDK10文件与CI输入逐字节一致，form/env20份认证矩阵和两份书签报告均已逐项核对。
审计入口overlay `.work/oidc-return-20261118/ci-d3247f9/final-audit.json`；保留provenance
request/resolvedDependencies=false限制，不把上游BASE误作overlay提交。
暂存检查曾拦下0403补丁两行单空格context，主控规范后逆用旧补丁/应用格式版，395源码
逐字节相同，cached check0；原patch、格式proof与最终index哈希保留。本轮无新增无关提交。

书签修复0403完整本地门已实际通过：129份webserver XML共605项，603通过、零失败、
2项原镜像专用；core3、UI130通过。完整脚本exit0，owner PG已清理。新独立构建exe
SHA-256 `cd8a639de57b04cb0e4a8c015d7478b5724c183e2e052be413fc578dc551a3b6`，
本地镜像 `906518cc4478b955ef510dc9c557a40deaa952c7fdecb0256d7e4eab2f4e869e`。
主控独立XML审计保存在controller-host0403-localci-audit.json。稳定窗口geometry64全部
通过，SDK949完整949/949、零失败/未运行、driverPassed/passedGate均true，classpath、
OIDC35与MCP原门亦通过。form初轮新增书签生产门前三项通过，第四项cookie篡改测试存在旧文档注销导航竞争，
已保留整门失败；测试隔离修复中，不算form整体通过。env尚未通过。不能以旧候选或本地门
代替正式CI/发布。

0404a候选已由主控真实Compose完成单轮59/59权限旅程，完整报告validator及来源诊断
零未知错误，证据`ego-final-1795043068573/report.json`。候选镜像31b405f57f02、exe
2cda3a615b4e...523e4e，正式jar仍3d2835ef...bd728。此证据明确nonFinal，不证明guard
移位后的新产物或正式CI已通过。原生SDK对200零长度响应不读正文会触发Chromium
ERR_ABORTED；主控同会话对照consume=false/true已复现，四次已保存读回KV请求仅在
精确请求/文档、200且content-length=0、完成原生保存/存储证据与≤1秒取消条件下分类，
14项反例保持失败关闭；其他请求取消不豁免。合法guard移位及全量构建新镜像70ff875a...、exe33eb9045...已由主控重新生产执行59/59，
完整validator及diag0error通过，证据ego-final-1795044567069，仍为候选nonFinal。
合法guard移位后完整localci已执行后端619项（617通过/0失败/2原镜像专用），core3通过，
UI134及新exe均通过并封存。原classpath/OIDC/MCP/form/env门已通过，SDK949/geometry64
静态门仍进行，正式CI未执行。


新生产 UI 缺口（未交付）：第二账号正确登录到 Flow 列表后，原生页面仍请求
`executions/latest` 和每行 `dashboards/charts/preview`，返回403并产生可见错误提示。
来源证据 `ego-final-1795037033884` 的 event1672及1678起请求，均属于当前Flow文档。
主控核对 `Flows.vue` 已有 EXECUTION 条件，而 OSS `override/stores/auth.ts` 的
Me.hasAny/hasAnyActionOnAnyNamespace 等恒为true。实际RBAC没有向该原生UI模型提供
权限投影，故不能通过第二账号纯Flow/KV正常使用门。不得增加EXECUTION权限、关闭
错误后宣称通过或全局忽略403。该通用宿主机制须另行接收最小提案并完成独立发布。


维护者随后明确修订目标：首装 admin 允许查看所有命名空间，但普通资源写入仅限
`company` 及子空间。补缺管理声明不得覆盖普通 grant 已能表达的资源、动作和范围。
此前 README 中“全实例管理映射允许范围外写入”的描述不能推翻此最新要求。
UI 往返修复 `a62225b` 是独立缺陷修复，不代表这一授权模型修订已经交付。
维护者进一步指定：优先用类似 `!company` 的普通权限范围表达补集；全域读取也不得
封装进 BUSINESS_INSTANCE。第二账号必须能只读写 company.sub 子树的 Flow/KV。
目标模型与阶段定义归插件 `docs/application-groups.md` 顶部；宿主机制提案归 overlay
既有能力文档，本仓不接管业务策略设计。

本次先按 README 的正式镜像及插件 jar，在独立空数据库通过生产首装和登录复现。
显式指定根 Compose 文件，排除未跟踪的本地 override，不修改原文件。

| 检查 | 实际结果 | 归属与后续门 |
| --- | --- | --- |
| 默认首装账号在 `outside.counterexample` 创建 Flow、KV | Ego 真实点击保存成功，数据库分别存在记录；初始权限包含显式 BUSINESS_INSTANCE.READ/MANAGE，不能只按普通 company grant 判为越权 | plugin 策略与公开契约；root 生产组合 |
| UI 移除 BUSINESS_INSTANCE 后保存 | 前端通用失败且无 PUT；真实 GET 省略 TENANT grant 的 null namespace，前端严格 null 校验拒绝 undefined | plugin `a62225b` 修复；三资源回归、后端314、UI244及真实 Chromium888本地通过；CI `44230418620` 页面门887过1失败，未正式发布 |
| 通过正式管理 API 收窄权限 | 使用同一生产会话、CSRF、If-Match 成功更新；仅移除 BUSINESS_INSTANCE，保留身份和本组策略管理 | 此操作只用于隔离授权原因，不冒称 UI 保存成功 |
| 收窄后范围外创建 | Flow 真实 UI 保存 403；KV 同会话 API 写 403，目标数据库记录均为零；再次拒绝前后 outside 范围 Flow/KV 完整记录聚合 hash 相同 | 范围内 Flow/KV 真实 UI 保存及数据库读回通过；最终正式产物复测待 CI 发布 |
| 本地修复 jar 的生产 UI | 使用同一空库安装产生的账号，真实点击移除 BUSINESS_INSTANCE 并保存，读回 revision=4，保留 IDENTITY/LOCAL_POLICY；随后范围外 Flow UI 拒绝 | 只更换 jar 并重启 JVM；不是重新编译宿主，不是正式 jar 发布证明 |

证据目录：`.work/mode-b-permission-counterexamples/`。当前本地修复和测试不代表
插件 CI、正式发布或本轮最终组合验收通过。不得按首账号身份直接放行或隐式扩权。
BUSINESS_INSTANCE 按维护者最新裁决收窄，必须同步公开语义和升级说明，不得静默变更。

CI 失败日志及具名报告、截图、trace 已实际下载（`ci-targeted/`，Azure Range 提取
对应 ZIP 条目并校验解压长度）。失败项为 `system/zh_CN/390/ai-tenant-native-edit`：
原生滚动改变文档 scrollTop 后，点击发生在 popup 位置补偿完成前，资源仍为 FLOW。
测试同步修复必须保留真实点击和全部业务断言，不增加 timeout、force 或跳过。
本地重复200项出现188过12超时，trace 含约32分钟执行断层及启动超时，不能用它证明
重现了 CI 点击完成后的状态错误；该诊断报告不替代正式888门。

## 2026-11-15 流式授权与MCP生命周期专项（P5本地组合通过）

正式任务入口 `docs/stream-authorization-bugfix-plan.md`。按P1 root会话清理、P2宿主
监听与关闭、P3依赖范围、P4持续撤权、P5 CSV、P6 AI/MCP长会话独立推进。

| 标识 | 已核事实与当前行为 | 归属与验证门 | 状态 |
| --- | --- | --- | --- |
| SA-01/P1 | root测试客户端显式终止自建MCP session；旧session ping 404、数据库观察61.473秒为0、后续WARN为0；缺插件DELETE401明确不做协议终止成功 | root；生产登录、真实DELETE、持久观察、资源清理与最终CI artifact | `05ae6b1` / CI `43524119358`通过；报告REST56、必需集成50、生产UI88零失败/跳过/未运行 |
| SA-02/P2 | 保活只绑定active listener；删除异步关闭被订阅；旧GET dispose不能移除新GET | overlay；真实SDK生命周期/重连/身份隔离、完整相关门及正式发布 | `ba63260` / CI `43444992601`通过并发布镜像`8b92b467...`；根仓组合通过 |
| SA-04/P3 | A-only连接收到A正例15个事件、C事件0个；C直接GET403；数据库A→C边存在，`topologyAccess()`同时过滤两端namespace | root真实Compose、授权图/事件/直接GET对照 | 未复现泄露；证据`.work/stream-dependency-20261114/p3-conclusion.json` |
| SA-03/P4 | 旧正式输入撤权75.642秒后execution SSE仍收到5个事件；共享SSE入口仅在流源建立时授权，未让固定快照到期参与后续守卫 | overlay共享SSE授权边界；插件策略快照契约；root execution与logs生产撤权 | 宿主`95863ec` / CI `43552415541`通过并发布`7bef038e...`；插件`189206c` / CI `43575563419`通过；干净根仓本地组合REST56/必需集成50/生产UI88零失败/跳过/未运行，execution与logs SSE均在60秒内终止且无撤权后事件 |
| SA-05/P5 | 旧真实框架HTTP中CSV响应返回后正文查询domain为空，A-only得到空CSV；慢客户端与大正文需区分固定快照与撤权后新连接 | overlay有限正文授权边界；插件正式输入；root生产CSV范围与撤权重连 | 宿主`109d940` / CI `43667555962`通过并发布`31079b...`；插件`1ea01c9` / CI `43672660868`通过；root干净克隆本地组合REST56/必需集成51/生产UI88零失败/跳过/未运行，CSV只含A不含B/outside且撤权后重连403、恢复后200 |
| SA-06/P6 | MCP长会话与AI激活分开判定；无provider的拒绝不能证明AI工具安全 | overlay机制、plugin既有策略、root正式组合 | MCP已由根仓`26bc218`最终CI`43715053072`验证并下载审计；AI新增REQ-0399宿主及插件已正式发布；根仓激活组合验收仍未通过，不计全部交付 |

### 2026-11-18 AI 激活专项交付结果

根仓运行输入 `a9e7459` 的 CI `44157709923` 成功，已下载 artifact `14365499890`
并通过最终报告检查器。REST 56、必需集成 53、生产 UI 88；AI 模式 A 6 项、模式 B
9 项、入口拒绝 2 项及在途撤权均通过，零失败、跳过和未运行。撤权后模型连接在
606 毫秒内关闭，线程回到 IDLE，后续 chat 返回 403，晚释放返回 409，业务状态不变。
报告位于 `.work/stream-authorization-ai/root-ci-44157709923/artifacts/`。
默认 new-install 与额外 schema2 升级门均已执行；legacy-migration 未运行，不计通过。

以下保留调查和发布过程，过程中的待验状态已由上述最终证据取代。

模式 A/B 共同应用 overlay 补丁。模式 A 不要求装载 RBAC 插件 jar，关闭 RBAC；
模式 B 装载正式插件 jar并开启RBAC。不存在让模式A依赖插件实现的兼容要求。
两种模式的流程测试数据均放在`company`及子空间，不以首装账号身份直接放行。

已复现的缺陷是认证账号创建AI线程未绑定主体及另一账号可读取该线程。
宿主REQ-0399接收记录见`kestra-overlay/docs/r-ee-rbac.md`。修复覆盖可信主体、
线程归属、异步实际工具操作计划、查询域、隐藏校验读取、重启依赖、撤权、取消和输出清理。

2026-11-17已独立核对正式输入：

- overlay `4891c3ddba7b06c737cb6081864bb2c157a10519`，CI `43822188520`五项job成功，
  镜像digest `571b54829898a5e5043bcf85f8416c540732dcee16a4dd6520cfd21a00659372`。
  下载审计见`.work/stream-authorization-ai/host-ci-43822188520/release-audit.json`。
- plugin `2b7b433a59d3f29604c11cf1cbc56357275827c6`，CI `43864709576`成功，
  jar SHA-256 `357672131c14cb18200303ad11867d752e9271f73505363bbc4d6e2f29ac4a06`。
  unit314、PostgreSQL112、lifecycle30、真实UI888通过；schema2升级9项已实际执行。
  下载审计见`.work/stream-authorization-ai/plugin-ci-43864709576/download-audit.json`。
- root首次组合在容器启动前暴露报告布局变更：加入core报告后artifact保留
  `webserver/build/test-results/test/`层级，旧读取路径报ENOENT；已修正消费路径，
  保留原XML具名检查。失败证据`.work/stream-authorization-ai/root-ai-acceptance-01/report.json`。
- 根仓补强列表精确资源范围、激活后零AI和只读AI拒绝、真实断连后release及浏览器诊断失败门。
  当前真实组合正在执行，新增离线门通过不代表生产矩阵通过。

2026-11-17真实组合增量：诊断运行的原有REST56、生产UI88、安全28、MCP12及聚合2
全部通过；AI阶段模式A由Ego六项实际操作通过。模式B激活后的零AI与只读AI两项入口拒绝
通过，随后原生页面GET `/api/v1/main/ai/providers`返回403，无法装载composer。
这是宿主固定main路由缺少`AI.READ`操作计划，不是普通账号应加SYSTEM权限。
最小补充已在overlay `docs/r-ee-rbac.md`接收，独立agent先红例后0400候选补丁；
新宿主、插件正式输入及根仓最终CI均待重验，不宣称全部交付。
Ego最新失败证据`.work/stream-authorization-ai/ego-ai-stage-1794878944613/report.json`；
原组合证据`.work/stream-authorization-ai/root-ai-acceptance-02/report.json`。
OSS线程/消息使用原生内存repository，不存在AI SQL表；拒绝门观察所属线程生产API读回和
实际业务库/队列/存储，不将不存在的SQL表冒充内存全局计数。公开API不能枚举该内存全局库，
该限制必须保留；实际线程归属与拒绝前写入还由宿主真实repository独立测试证明。

REQ-0400已于2026-11-17按overlay `d326768aaf61ffe1b269e6dd99314eaa60bbe705`
提交发布；CI `44014023006` attempt2五job成功。attempt1 Maven Central 429失败原日志
保留，依赖端点恢复后仅重跑失败作业。正式镜像digest
`dd40ed1149ac322fa175055481100e70d01c345c11d67eabc4f5ee2f5e28379b`，下载九件
artifact、真实六项provider报告及SDK949均已审计；provenance的依赖完整性false限制保留。
插件`facd1dd95e45bfa029e3e3687d3a00dc3b8e4a98`已独立消费该registry正式输入，CI `44048776055`成功；artifact `14314375834`已实际下载审计，314/112/30后端及888页面门通过，正式jar SHA保持35767213...9ac4a06。下载证据`.work/stream-authorization-ai/plugin-ci-44048776055/download-audit.json`。根仓新组合正在运行，最终CI未通过。
旧571b镜像组合结果不可作为本组最终验收。

2026-11-17主控Ego正式输入验收：模式A六项、模式B九项、激活后零AI/只读AI两项入口拒绝、
模型等待期间撤权全部通过，报告检查器判定15浏览器+2拒绝+1撤权、零失败/跳过/未运行。
证据`.work/stream-authorization-ai/ego-ai-stage-1794918046558/report.json`，绑定五脚本SHA。
撤权终止814毫秒，保留READ读回IDLE、chat403、真实late-release409、无业务副作用。
原生OSS内存线程观察限制保留。对应根仓最终干净克隆组合与CI仍待完成，不能把该Ego
定向门或前置诊断组合拼成最终提交全门通过。

后续必需门：根仓用真实生产登录和公开Gemini配置接入可控外部模型HTTP服务，执行
激活/关闭/缺组件、chat、批准/拒绝、重复确认、取消、工具实际写入、撤权与无副作用；
最终根仓提交CI与报告下载审计。不得把宿主/插件成功代替根仓交付。
模型HTTP服务只替代外部模型响应，不替代身份、授权、存储或队列，不需要生产模型凭据。

当前专项证据根`.work/stream-lifecycle-20261113/`及overlay同名`.work`目录；
原用户8080保留部署仅暂停容器以满足唯一PG限制，原卷不动，专项验证结束恢复。
下文2026-11-13已交付记录是此前首账号修复，不代表本专项完成。

## 2026-11-13 首账号一致性交付结果

宿主 `c3fe848` / CI `43202366854`、插件 `a4a725c` / CI `43213408320`、
根仓 `2f0ce78` / CI `43235076617` 均成功。最终 CI artifact 已实际下载，归档
SHA-256 `62c31484223b9abeda54f125282ebed10053088fb905cb13139211ec10229bdb`，
下载后报告检查器通过：new-install REST56/必需集成50/生产UI88，144项交付检查，
失败0/跳过0/未运行0。正式输入与 README 一致，owner容器/网络/卷最终均0。
schema2 declaration-upgrade PostgreSQL8项为额外必需门，已下载核对；legacy-migration
的schema1、旧凭据及物理回滚未执行，不计通过。独立UI840/宿主认证156/SDK949/几何64
仅记为所属仓正式报告已审计，不计根仓重新执行。

生产发现的资讯Promise错误边界与Monaco兼容问题已归宿主修复发布。首账号仍按当前
明确RBAC grants判定，没有身份放行。SSE静态覆盖后续需求保留在既有需求文档，未扩大实施。
用户8080保留现场已升级正式镜像/jar，原命名数据卷未清空；生产登录和应用详情已由Ego核对。
用户未跟踪docker-compose.override.yml及本地备份未改动。下文为保留的历史调查过程。

## 2026-11-11 首账号一致性调查历史

2026-11-12 当前补充：宿主 `8900e5c` / CI `43069306397` 五 job 成功并正式发布，
插件 `3a22359` / CI `43094833073` 第二次尝试成功，正式 artifact `13891429608`
已完整下载，归档 SHA 和 ZIP 完整性、jar/provenance/840 页面报告已核对。
第一次插件 CI 仅 artifact 创建服务失败，全部测试成功，原失败日志保留。
根仓 `9f191dc` 的正式组合尚未通过：一轮 Docker daemon 中断；后两轮分别在冻结
浏览器及首装诊断中复现原生资讯 `api.kestra.io/v1/feeds` 连接关闭导致的未处理
Axios 页面异常。后者12项首装业务均通过，CSRF400是预期拒绝，不是失败原因。
现将可选资讯错误边界归宿主收窄处理，不修改根仓诊断豁免，也不扩大所有异步接口。
相关完整失败报告已保存在 `.work/first-account-consistency/final-monaco-failed03/`
和 `final-monaco-failed04/`；根仓最终 CI 尚未触发，不得宣称本轮全部交付。

当前优先状态：宿主 SSE 修复 `77de8c5` 与插件 `79c871b` 已分别通过正式 CI 并发布，
根仓 `d07429a` 本地正式组合144项检查通过，但其 CI `43023388148` 因 Monaco
内联补全释放回调不兼容失败，不能认定本轮交付通过。下文候选过程保留为历史调查。
Monaco 修复归宿主 `6e187bd`，本地后端453项（451通过、2镜像专项跳过）、UI128、
镜像四专项零跳过及其余相关门均通过；CI `43032163810` 两次因依赖安装 DNS
失败而未运行浏览器门；宿主 `9f68d94` 已修复 runner 镜像源选择，完整依赖及浏览器门
保持不变，但 CI `43059598261` 仍因官方域名 DNS 失败而未执行浏览器门。宿主
`8900e5c` 补充严格索引更新与保留 Ubuntu 签名校验的备用镜像，本地 Python25/结构15
通过，自动 CI `43069306397` 运行中。正式发布、配套插件输入及根仓最终
CI 尚待完成。具体失败与后续流式覆盖候选需求见
`docs/rbac-first-account-consistency-issues.md` 的主控独立复核；静态疑点不计为漏洞或已修复。

正式调查基线：overlay `a7598d5`，plugin `ae81aa1`，根仓最新需求 `e5ffa70`。
需求入口为 `docs/rbac-first-account-consistency-issues.md` 与对应 report。
模式 A/B 的 flow 对照限定在 `company` 及子空间；不以账号名称或首账号身份放行。
`BUSINESS_INSTANCE` 是现有明确授权映射，不能移除该语义来制造 namespace 限制。
主控此前错误提交 `1dfe10c` 已由 `0c72303` 完整回退，不属于可交付修复。

| 需求 | 独立证据与裁决 | 所属仓 | 必须检查 | 状态 |
| --- | --- | --- | --- | --- |
| 缺陷1：执行 follow 错误误报不存在及残留 | Ego 真实保存/执行 `company.consistency/consistency_repro_01` 后出现通知；普通 execution GET200、DB SUCCESS，follow 后端等待10秒取不到记录。提示误报成立；进一步定向测试确认HTTP response结束后原evaluation已关闭，延迟SSE正文订阅的ACL域为空。BASE Await已同线程轮询，不采用重复pollInSameThread修复 | overlay；root生产验收 | 首连网络/401/403/404、已接收后断流、恢复/路由清理、去重/自动关闭；真实company流程10次；ACL不变 | 已复现，修复未发布 |
| 需求3：测试范围与首账号总权限混淆 | namespace grants 与显式 BUSINESS_INSTANCE 固定映射并存；仅修正文档，不收紧授权，不增加主体旁路 | plugin README、root README/onboarding | 核对固定资源/动作、READ/MANAGE分离，撤权后无首账号特权 | 文档修订中 |
| 需求4：模式差异说明 | 未解析端点403为失败关闭现有契约，不按猜测API拉平到404/405/406 | root文档 | 生产登录与实际请求为证据，company同场景比较 | 文档修订中 |

首轮候选 executable `84338ea9…33a7a6a` 的完整本地后端447/UI126通过，但真实Ego执行仍失败，不能发布。Micronaut4.10.28对正文绑定旧上下文，外层新evaluation被覆盖；框架包装定向红例再次失败。主控已裁决将最小授权钩子移到共享SSE流源生命周期入口，下一候选重新定向、重放、构建与实际浏览器验证。

第二轮候选 executable `ef2992e4…23297a8` 已通过完整本地后端453项（451通过、2既有镜像专项未执行）、UI126；Ego共享生产脚本十次创建/保存/执行/立即详情，数据库SUCCESS、实际SSE终止id=end、错误通知0全部通过。镜像专项、安全撤权、对应提交CI与正式发布仍未完成，不能计为最终交付。

本次证据目录 `.work/first-account-consistency/`。宿主先定向红绿和独立发布，插件仅消费
已发布宿主输入，根仓随后验证正式组合。既有 CI 不作为本轮通过结论。

本轮正式发布输入：overlay `77de8c5` / CI `42990293208` 五job成功，正式镜像
`sha256:9a2176428678a07968b77a00d0c657d40c3b623c4578f75aa28c9346483cdd09`；
plugin `79c871b` / CI `43004680245` 成功，正式jar
`42b901a4b51ea53b9540aeeb87a7056ee7a223ff2ca286aee14265bbdda4bb0c`。
两仓报告已实际下载。根仓开发态正式组合全部业务门通过；T12按规则拒绝dirty/nonFinal来源，
最终干净提交验收及CI尚待执行，不将该开发报告计为最终交付。
后续SSE长连接撤权、依赖关联范围、CSV/AI/MCP专项已记录为静态待复现调查，未实施，
不扩大本次修复或宣称所有流接口已完成授权验收。

## 2026-11-05 组合验收发现退出与迟到401竞态（未交付）

宿主e9317a8/CI41817055182与插件8f3a016/CI41834156818均已成功，正式镜像
858b9629…5591af、jar35cac9ba…34a18已实际下载核对。根仓a26197b的CI41848443854
失败，不能计为交付。两首装12+9、业务矩阵通过，最终诊断门发现用户在拒绝页实际退出后，
旧页面capabilities401再次触发Authentication.login，取消既有logout→OAuth文档。
实际事件27776退出、27783迟到401、27785原OAuth取消、27786重复OAuth已下载保留；
修复归overlay认证转换状态，不向root增加网络错误豁免。须新增退出期间延迟401回归并重新
完成独立发布、插件正式输入与根仓最终组合门。本地另一轮受到macOS空闲睡眠和Docker超时
影响，10失败/107未运行的报告保留，不计通过；已启用临时防睡眠。用户数据卷保留。

## 2026-11-04 前端健壮性迭代（本轮实施中）

正式调查输入：root `5b50b16`、overlay `c4a1eb2`、plugin `6ec194a`，需求入口
`docs/frontend-robustness-issues.md`。该文档的根因与归属是待核实假设，不作为既成事实。
上一轮最终 root `c22f5af`/CI41692259460 的成功仅证明上一轮输入，不替代本轮门。

| 标识 | 目标与当前证据 | 所属仓/正式输入 | 必须执行的门 | 当前状态 |
| --- | --- | --- | --- | --- |
| FR1 | 旧会话不白屏，按现有认证链恢复；全新测试DB+存储保留旧自有JWT时GET UI超时，同其余cookie仅去JWT则立即307；原文“缺全局401处理”不充分 | overlay认证机制；plugin只消费公开request；基线镜像4a35…271b/jar bfc5…7e89 | 独立认证正反/并发/无重放，真实生产失效恢复，403/503不误判，最终CI | 已复现，尚未修复验收 |
| FR2 | 默认应用/scope规范路径回传清空已显示详情；原插件回归能复现，保留视图仍重读授权为候选方案 | plugin；宿主SDK为正式固定输入 | 原实现失败、新实现通过；真实Chromium详情连续/query/拒绝/快速导航；生产最终路径 | 有界修复与测试中 |
| FR3 | 关闭遥测必须实际停止事件请求；新增telemetry.enabled不是当前UsageReportConfig绑定项，实际为anonymous-usage-report.enabled与ui-anonymous-usage-report.enabled | root部署配置；公开镜像自带现有开关 | 配置回归、运行时flags与实际无事件请求、业务不受影响 | 本地生产运行时两flag=false且events请求0；最终CI待执行 |

主控证据保存在被忽略的`.work/frontend-robustness-20261104/`；报告不包含cookie值或凭据。
仅复用一个现有PG，测试使用独立数据库/角色和owner标记存储，不清用户数据。
只清DB保留installation receipt的部署按既有安全规则拒绝首装，此诊断不记为FR1失败，
也不得为恢复体验绕过该保护。发布顺序仍为宿主（如改）→插件→正式Compose组合；
独立仓UI门不搬回root，任何未执行或未发布门不得计为通过。

本轮组合回归增强：缺jar首装完成后只在内存捕获其真实JWT，下一次正常带jar的全新数据库/
存储安装恢复该旧JWT，通过浏览器证明仍能进入首装和重新登录；报告仅含issuer、subject与
SHA256，不写cookie值。遥测在登录后的实际配置和完整首装诊断请求中双重核对。
首装测试原有宽泛enabled替换会误开启同级遥测配置，现已限制为三个明确RBAC开关并补回归。

## 2026-11-04 最后文档提交的诊断增量

文档提交a6342b5的CI41679243571实际报告已下载，ZIP大小/hash/head核对通过。
两首装21、REST56及87/88UI通过，完整门失败于一笔旧preferences文档的原生编辑器
worker限制。事件365发出精确editor.worker GET，事件368同frame导航到新应用组文档，
事件406在新导航84ms后报告coep-frame-resource-needs-coep-header。不是当前页错误。
仅按实际request/document/frame/时序/精确worker路径和blockedReason作来源归类，
不忽略当前页/其他worker/其他COEP/业务请求，不改宿主或授权。10个负例及实际完整
失败事件只读重放通过，未知错误0；原失败报告仍保留失败。四次隔离生产登录检查的
HTTP头无COEP、原生service worker激活后偏好页无worker/page错误仅作辅助调查，
不把它们冒充完整组合验收。新最终提交仍须完整CI成功及下载复核。


## 2026-11-04 已下载核对的正式组合结果

正式宿主 c4a1eb22/CI41628600618、插件6ec194ad/CI41638334994与根仓
`d66d324dfeb9aaab16541487c8087ac352b9c253`/CI `41669412885` 均成功。
根仓artifact13251127562实际ZIP24149865字节，SHA256
`3ab6c9e4cdbab5b5a2396d9e146c45ce68cb0d9a509edf697b6dfd14bd9d97e4`，
head/大小/hash/ZIP完整性与metadata一致，正式报告检查器在下载件上再次通过。
正常首装9、缺jar恢复12、REST56、组合144、UI88全部通过，失败/跳过/未运行0，
owner容器/网络/卷0。独立仓证据未冒计根仓执行；schema2升级8实际通过，schema1
legacy-migration明确未运行、不计通过。镜像4a35...271b与jar bfc5...7e89一致。
初轮CI Linux挂载目录0700导致jar不可读，已由bc6fe5d改为无凭据专用目录0755及jar0644，
实际Linux runtime用户读取、相关真实首装21和最终完整CI通过；失败报告保留。
用户原覆盖文件、账号和main目录修订6保留；测试库/角色及临时端口清理，原PG健康。
本节记录指定提交的结果，后续源码变化不能继承；下方实施中/失败段均为历史过程。


## 2026-11-03 正式产物与根仓验证当前状态

宿主最终 `c4a1eb22`、CI `41628600618` 五job成功，正式镜像digest
`4a35c1f052474fec337c0427e00a320fb5992824413f47077d2db7363aac271b`；主控实际下载
8 ZIP并核metadata/head/大小/hash，105XML438（436通过+2镜像专用中止）、UI109、
新增Chromium21、SDK949/几何64、MCP四XML各1项零skip及认证20JSON全部核对。
双架构provenance分别确认upstream BASE与overlay事件提交，completeness=false限制保留。

插件最终 `6ec194ad`、CI `41638334994` 成功，artifact `13233400905` 已实际下载，
jar SHA256 `bfc5ea876698565f4a8a07ee41e4e51c647c9361282ec53fd99c705558807e89`。
本次正式宿主独立编译，本地与下载报告的unit298/PG108/lifecycle30/UI720全部通过，
schema2 declaration-upgrade8仍为必需门。正式jar保留在deployment/libs，旧jar按hash备份。

root开发态真实组合已通过两首装12+9、REST56、安全/MCP/聚合，以及87/88业务UI；
整门失败于零授权退出的诊断归属，不能计为全部通过。真实事件证明是初始原账号退出
后旧拒绝页的能力GET401，旧规则只核对后续零账号退出。现为两次退出分别证明实际
点击、匿名文档与受保护GET401；原请求/文档/时间/错误类型识别保持。另按双owner标签
清理恢复主服务后未再挂载的两张首装临时卷，不删除用户卷。失败报告原样保留。
修复后的最终提交必须重新执行全部真实组合、取得成功CI并实际下载核对，当前尚未完成。


## 2026-11-03 持续实施与主控复核（尚未正式交付）

翻译凭据阻塞已按维护者最新裁决撤销。新增132条首装译文、已有MCP缺译及过期英文源
指纹已实际修正；完整翻译检查、48补丁顺序重放及本地构建通过。中文英文页面在Ego
实际21项通过，随后同21项在Playwright真实Chromium通过。宿主服务为明确标识的
HTTP测试替身，不将其计为生产插件首登。原先仅本地Ego执行的CI缺口已补：宿主新增
`onboarding-browser` artifact，实际运行同21项，严格校验两个预期表单400与其余未知
错误，并使用独立XML/HTML/binary目录，避免覆盖原完整105份报告。

主控已检查实际进程和日志，独立解析同批完整XML及浏览器诊断。root消费者现要求
最终host提交/CI、精确21顺序、真实Git blob和有序patchset hash、runner/adapter/诊断/
测试入口hash、开始结束inputs相同，及实际部署executable中的同一语言资源hash。
共享Ego适配器的两条root首装流程用不可变起始快照分隔事件，不丢弃前一条失败证据。
root新增相关回归后全离线313项通过；生产首装12+9项及最终组合尚未执行。

新宿主最终输入完整local-ci在`locales-followup/final-full-ci-02`封存：105份XML，
438项中436通过、0失败、2原镜像专用中止，UI109通过；新executable为
`3843e643946221ed9768e05db4f3856c1a457b57705ef15ef02054a74f86bad0`。
新本机镜像/SDK及原镜像门继续按最终输入验证。既有原PG暂时停止以保证串行镜像门
至多一个运行PG，用户卷保留，阶段结束恢复。尚未提交、推送或运行本次正式CI；
插件仍不得从本机候选编译，需待宿主正式发布，之后才能执行插件CI和root最终验收。

## 2026-11-03 维护者翻译范围修订（当前优先状态）

维护者明确允许直接翻译：中文和英文验证实际页面文案与交互，其他宿主语言仅检查
key、非空值和插值参数，不要求翻译质量。Gemini不再是本次依赖，不要求提供API key。
主控已实际补齐132条首装译文，并修正既有MCP缺译及3项过期源指纹；完整
`npm run translations:check`通过（含编译与插值检查），没有修改或豁免检查规则。
指纹由实际英文源计算，来源为直接编写，不声称Gemini生成。旧段落中的密钥阻塞
仅为此前判断，已撤销。新输入尚需中文英文真实页面与产物复测，旧候选hash不能沿用。


## 2026-11-03：模式 B 零背景用户自动首装（实施中，未发布）

实施检查点：主控已复算宿主第三轮 executable `f6bb41da...d789b`，133272509字节，
47补丁触达346文件的dev/verify逐文件hash全部相同。正式local-ci第三轮exit0：
105份XML、438项中436通过、0失败、2项原镜像专用中止；UI109/109。
前两轮测试库污染和协作者直读Testcontainers连接的失败报告保留，不拼接最终结果。
宿主Ego14项仅证明独立宿主页面DOM与服务替身恢复，不证明真实补jar、JVM重启或插件首登。
完整local-ci不替代后续镜像门；任何candidate都不作为插件编译输入。

本轮后续本机arm64镜像 `sha256:21e92461...50d3f3` 已完成候选门：
classpath、SDK949、几何64、原OIDC35、MCP四份各1项XML零skip，以及原form/env完整门。
form首轮末尾依赖专项失败：本仓Dependency503Probe缺新首账号参与者；经批准只补
自有最小探针兼容，保持生产exe/SDK不变。相关两模式依赖各7项和最终完整form/env
重新执行通过；旧失败及首轮无法事后取得已删服务日志的限制保留。主控实际解析最终
报告并核对hash，不把中段ALL GREEN当整门通过。原PG以同一容器ID恢复，用户admin/bob
状态ACTIVE、安装1条、main目录修订6不变；本次临时镜像门服务/PG/卷/网络均清理。
上述是本机候选结果，不是正式CI、双架构发布、插件新契约编译或最终组合验收。

插件已写入首账号参与者、默认统一权限计划及12项单元/6项PG用例，完整编译与PG门
必须等待包含新SPI的正式宿主发布。仅6项纯默认计划测试使用现有正式宿主/插件jar
独立编译并运行通过，不能据此声称参与者或完整插件编译通过。默认company子树、
明确资源grants与三个管理域在插件README公开；没有全局命名空间通配或管理员名称旁路。

root新增缺jar恢复12项、正常预置jar首装9项，两条具名生产流程分别使用空数据库和
独立storage并串行复用同一个PG；正常路径明确要求容器restartCount=0。正式校验器
要求最终inputs、完整具名用例、成功状态和不可变浏览器诊断。CI失败保留脚本实际测试
证明新增onboarding报告和诊断字节不会丢失。全部root离线检查通过，准确数量见本轮
`.work/rbac-onboarding-20261103/root-all-offline-17.log`（293项）；静态入口和当前原型完整断言
通过。两条真实首装21项尚未运行。已有88UI/144组合/56REST不删除或冒计。

发布阻塞：上游要求Gemini生成非英文文案，当前进程没有GEMINI_API_KEY，overlay仓
未配置可用仓库secret。新增11个英文键对应12个非英文目录仍缺132项，中文新提示
未通过，不伪造fingerprints、不复制英文当翻译，也不降低语言门。此缺口未解除前
不发布宿主新正式版本，因此插件新SPI完整编译和最终正式组合验收仍待后续顺序执行。

本轮目标是 README 自动初始化目标体验，不是运行已有手动安装步骤。原模式 B 的
人工 JSON、CLI、scope 配置和停机初始化不得作为新用户的成功路径。此前本地服务启动
只证明旧目录可以运行，不证明本目标已实现。当前生产数据卷与账号不得作为空安装输入。

已在独立空数据库 `rbac_onboarding_20261103`、独立 storage 卷、同一个 PostgreSQL
实例上使用正式宿主 digest `9f36f43a...d907e4` 和正式插件 `c0b49dd` 复现：
真实浏览器完成 `/oidc/setup` 后账号和安装记录各创建一条，RBAC 目录表不存在；
再走生产登录，在 `/oidc/authorize` 返回 500，没有进入 dashboard。
证据位于 `.work/rbac-onboarding-20261103/baseline-*`。这是失败基线，不计通过。

| 目标标识 | 目标行为与现有缺口 | 所属仓与正式输入 | 必须验证与发布门 | 当前状态 |
|---|---|---|---|---|
| B1 | 只开启 RBAC、准备正式 jar 后正常启动；setup 明确告知自动授权，当前仅创建 OIDC 账号 | overlay 提供通用首账号事务参与者，plugin 提供实际初始化 | 宿主公开契约/独立最小参与者门，插件正式宿主输入编译，root 真实首登 | 失败基线已复现 |
| B2 | 缺 jar 不允许创建半成品账号；文件存在不等于 bean 已装载 | overlay 的 setup 装载状态与缺失提示 | 无 jar、重复/不兼容参与者、无副作用、补放但不重启仍拒绝 | 待实施 |
| B3 | 补放 jar 后允许重启 JVM，页面自动等待恢复，不保存密码或自动重放 POST | overlay；维护者本轮明确允许重启，取代提案仅刷新即装载的假设 | 浏览器断连/恢复、重新获取 CSRF、延迟刷新与人工重试 | 待实施 |
| B4 | 账号、client、安装记录、内置组、scope、应用权限与首用户授予同事务提交 | host 只传可信首装上下文，plugin 负责业务与存储；不再调用第二策略初始化命令 | 参与者失败/后续宿主失败、事务回滚、重试、并发与锁顺序、最后管理员保护 | 待实施 |
| B5 | 成功后初始化入口消失；旧安装、删标记、补插件不得重新授予管理员 | overlay 的既有首装生命周期；不另开匿名插件写 API | GET/POST 完成后404、Origin/CSRF、损坏凭据、已有用户/目录拒绝覆盖 | 待实施 |
| B6 | 新用户无需学习 OAuth scopes；首登到规范 dashboard，RBAC 管理页与允许业务可用 | root Compose 的公开 scopes 选择及 plugin 可复核初始策略 | 默认 .env 起步、生产登录/刷新/退出、允许保存读回与拒绝无副作用 | 待实施 |
| B7 | 模式 A 默认行为与现有手动维护入口保持安全；新装不得隐式升级旧目录 | 三仓独立契约；schema2 upgrade 仍为单独门 | 模式A、不具备插件、关闭功能、环境变量首装、schema2 升级 | 待实施 |

依赖顺序：先确定并接收宿主最小通用契约及锁存规则，完成宿主自身本地门、CI 和正式
发布；插件从该正式产物独立编译并验证初始化业务、CI 和正式 jar；root 最后选择正式
组合，从默认配置实际走完新用户过程。不得使用相邻源码或候选宿主编译插件。
风险顺序：半成品安装/管理员越权、并发锁与凭据锁存、缺插件装载与失败恢复、首登
scope 链路、页面可理解性与主题/语言、跨仓正式产物与最终 CI。

提案里的实现细节不直接作为事实：当前统一目录一次保存全部权限，不运行
`ApplicationGroupPolicyCommand`；classpath bean 不支持补 jar 后仅刷新即热加载；
初始化动作复用 CSRF 保护的 `/oidc/setup`，不增加并行匿名业务写入口。
receipt 写入或 commit 结果未知时仍失败关闭，不能通过删除凭据让安装重新开放。

2026-11-01 root3ae59de首次integration本地实际REST56/UI87通过，1诊断失败，0未运行；
退出换号/运行时撤权及owner资源清理通过。错误来自旧dashboard的精确preview POST，
已收200后body在同文档卸载取消，唯一对应request/response/abort与紧随新文档导航均保留。
新增窄来源分类须同文档、唯一preview200取消、100ms、已证实卸载及宿主mf-shared日志栈；
不忽略业务写入/未知错误。237离线及原始全事件只读重放错误0，原报告保持失败。
首次总时长约40分钟，非完整通过；本次诊断修正后仍重新执行完整integration并等待最终CI。

2026-11-01 插件最终33f2c09的CI41229212687成功，artifact13053656532实际下载ZIP
SHA bf5a71a5...1f1f0f，jar f0790514...ee16。主控重算实际ZIP与jar、解析正式720完整
精确ID/参数及源码/lock/harness/SDK/bundle绑定，286/108/24/195与升级8/首装3均通过。
前次7失败已由正式宿主SDK修复，强化稳定实例断言未删，未知错误0、跳过0、未运行0。
根仓已选择实际下载jar并保留旧正式jar；本次正式组合输入见`.work/ci-layering-20261031/`
`formal-release-evidence.json`。独立agent已完成并清理pane，根仓236回归/actionlint/原型
与静态计划通过，即将提交后执行真实88UI/144check/56REST，不把独立发布当组合通过。

2026-11-01 宿主最终253e5e9的CI41224044004五job成功并推广，主控重算7ZIP及
candidate/release/commit/latest原始index一致，正式digest9f36f43a...d907e4；两架构
实际pull/create(created且不启动)/cp executable与SDK核对通过，exeSHA f1899282...1993。
SDK949/几何64/UI105/后端412与MCP4/认证20报告全部实际下载核对，completeness=false
限制保留。插件仅从registry正式输入独立提取后，本地720/286/108/24/195全通过，
原7失败的精确trigger稳定测试保留且修复后通过，349UI bundle等jar f0790514...ee16。
4文件锁已获main提交发布授权，最终HEAD与自身CI尚待执行。root当前只更新候选image
选择，不消费本地jar作正式输入，88流程/144组合计划仍待实际Compose和最终CI。

2026-11-01 宿主首轮CI41220686385的认证job在主UI流程通过后，dependency503前置
socket就绪门误放行初始化临时PostgreSQL，首次SQL报database system is shutting down。
本地独立PG诊断实证socket先成功而TCP未就绪；主控只授权测试前置条件修复为TCP
pg_isready+SELECT1、有界60次失败退出。4离线反例和本次CI实际candidate下两模式
各7项通过，503/恢复/无副作用断言不改，资源清理。当前runSDK job仍在收尾，须先保存
其报告再推新提交，防并发取消丢证据；不rerun碰运气，不给插件未推广镜像。
root已物理移除迁出视觉回调，保留业务流程和拒绝副作用，236项本地回归及静态计划通过。

2026-11-01 最终新候选SDK949/几何64/镜像classpath/OIDC35/MCP4/两模式认证20报告
全部通过，后端412（410通过+2专项另验）与UI105通过。主控复核冻结12文件工作/index
hash、0330测试仅消费方式修正、0384最小reference算法和完整patch replay后授权发布。
overlay已提交推送46065ac，自动CI41220686385运行中，源码冻结；尚未推广，插件不得
消费候选。root当前候选仍等待新正式宿主与插件门，没有把旧成功CI当本次完成。

2026-11-01 宿主额外复测失败已定位为测试取首值后取消与异步关闭之间的竞态：
AuthorizationEvaluationRestTest两条测试先用Mono.from(Flux).block取得首响应，再立即读close
计数；独立候选Reactor latch探针确认响应可先返回、清理随后完成。主控授权只在0330已有
测试文件改Flux.single().block(Duration.ofSeconds(10))等待完整流并要求单响应，403/200、
零effects、snapshot、begin/close==1全部断言不变，取消专项门不变，生产Java未改。
相关组及完整local-ci后端412（410通过+2镜像专用）/UI105通过。新executable rawhash
64c978...与旧候选不同，尽管每次ZIP条目内容相同；主控不以内容比较转绑旧报告，要求
最终新候选重跑classpath/OIDC/MCP/两模式认证/SDK949/几何64。当前仍未提交发布。

2026-10-31 新实证改变发布依赖：插件完整CI中7个popup toggle失败，经完整ZIP/七份trace
及本机稳定红例确认属于0384公开SDK的reference outside误判，不是允许删除的视觉重复。
主控按overlay入口C接收最小同根精确ARIA/reference归属修复，提案写其既有能力文档；
不改业务CRUD、Java授权、存储、vendor或动画，不加公开API。宿主先发布新正式SDK，
插件后消费，根仓最后集成；旧“无需宿主改动”的计划前提已被此证据推翻，明确修订。
本地局部门：shadow单元红3/31→绿31/31，真实几何/交互64/64，新增四主题稳定trigger
关闭/重开/滚动具名结果已由主控解析。232项根回归通过，新增门拒绝旧60及缺关系/缺
稳定证据。完整宿主local-ci/镜像/SDK949/自身CI推广仍待执行，不称已发布。
插件b32f560失败报告及两项强化测试保留，当前不消费候选、不继续推CI；其pane已清理。

2026-10-31 CI职责迁移候选：根仓默认integration计划为85个基础流程UI加退出换号/运行时
投影/撤权3项，共88；49个原视觉/组件项迁归plugin或overlay，不计root执行或skip。
完整主题/抽屉/认证视觉循环及重复宿主参照测量已从根运行代码移除，N/T门改消费所属仓
原始正式报告。plugin新增实际Chromium720（四主题×中英×三宽度×30行为），候选本地
720/720与Java286、组件195通过，349个bundle文件逐字节等同jar；主控已亲核。
插件提交b32f560已在最终HEAD重跑完整本地门并推送，自动CI41211531677失败：Java/PG/
生命周期通过，Chromium713通过/7失败，桌面筛选滚动后关闭/重开断言失败。当前实际下载
完整日志与artifact并按trace归因，不盲重触发、不删除断言，root不消费该失败产物。

主控独立审查修复三项消费证据缺口：derive重验raw报告/hash/精确720计划，不信全绿摘要；
宿主认证4份报告按精确主题/语言/宽度/页面ID核对156行，不允许同数替换；source/lock
读取所选Git commit对象，bundle重算正式jar，SDK先绑定正式provenance，再从实际运行
容器的executable复制并核对10份SDK文件。跨OS下载审计不使用原runner源码目录。
220项根仓回归通过，含伪摘要、同数错误矩阵、自洽伪hash、未提交源码拒绝反例；
静态计划、actionlint、原型校验通过。既有正式host认证156行和真实executable SDK布局
已只读核实；新runtime复制路径仍须本次Compose实际运行。证据见`.work/ci-layering-20261031/`。
此段仅说明候选进展，不将旧aec1ebd成功CI用于证明新分层交付。

独立远端克隆按README完成正式host提取及clean check，Java286通过，jar仍为402a1388。
主控Ego人工复核独立页面测试transport：原生抽屉双图标、20px body间距、保存图标及
实际Escape关闭通过；实际视口1434，不计作720矩阵的1280样本，也不冒充生产授权。
Ego任务已结束，自有静态server已停止，未升级浏览器。另核实Playwright HTML的
`password=null`为zip库静态代码，会触发根通用凭据扫描；根不再重复上传这份上游HTML，
原下载及插件正式HTML保留，JSON/manifest/诊断与本仓报告的凭据拒绝规则保持，新增
实际workflow反例验证只排除不上传区域，不排除会上传的browser JSON。

2026-10-31 维护者最新CI分层裁决：根仓只负责流程与部署集成，八组原生抽屉等完整视觉
矩阵不应继续在根仓运行。此前“没有重跑上游基础测试”的结论仅描述调用链，不足以证明
测试职责正确；原分层把插件尚无真实浏览器视觉门误留在root，现明确纠正。
归属：overlay承接原生机制/SDK/通用认证页主题，plugin承接插件页面呈现与组件交互，
root保留生产登录、实际业务保存读回、权限分离、退出换号、撤权与拒绝无副作用等流程。
当前差异：plugin只有Happy DOM与组件回归，须先补独立Chromium视觉门及正式CI artifact；
不得仅删除root矩阵或把上游SDK949当插件页面已通过。主控先实施所属仓门，再让root
消费绑定正式版本的下载报告，并用不同ID/计数明确标识“上游验证”和“本仓执行”。
计划与风险细项在`.work/ci-layering-20261031/root-plan.md`；当前状态为实施中，未发布，
既有最终提交aec1ebd成功CI仅证明旧验收计划，不证明本次分层已交付。

2026-10-31 根417ffe1自动CI41191909359已结束：完整Compose步骤成功，实际下载
artifact13040643564（ZIP SHA-256 `46cd7e37365d03808aea5773ce45dfa1bea5dc186618cb8993b3d2c1e19e1b59`）
报告completed=true，REST56/UI137/组合192全部通过，失败0、未运行0；owner容器/卷/网络0。
主控用正确文件路径对下载报告执行最终checker通过，但workflow最终步骤失败，不能称CI成功。
失败是PYFINAL中`path`先保存report.json又被submodule循环覆盖，最终传插件目录给checker，
报EISDIR。现独立`report_path`保留文件路径，新增实际执行workflow Python正文的离线回归，
188项通过、actionlint与diff检查通过。没有改业务代码、镜像、jar、矩阵或断言；
不重复无关本地业务门，最终新提交CI仍执行完整矩阵。

实际远端组合阶段4698.25秒（78.3分钟），133具名UI合计2630.23秒（43.8分钟）；
相较前次相应CI组合阶段约155分钟明显缩短，但仍不能承诺恢复早期旧矩阵20分钟。
报告完整包含115k级事件，精确源规则修复后未知错误0、34项恢复及运行时撤权通过。
上游基础矩阵未在根仓重跑，最终审计证据在
`.work/access-control-v3-20261027/resumed/root-final-ci-41191909359/`。
下一步为该工作流修复最终提交取得成功CI并实际下载完整报告，不以本次业务绿色替代。

2026-10-31 根3717e52完整本地运行已结束，原始结果保留为失败：REST56通过、UI135通过/
2诊断失败/0未运行；192门含派生失败9，不计为完整通过。生命周期并发、REST安全、MCP、
refresh、34项恢复及两项真实运行时UI撤权均通过，owner容器/卷/网络清理为0。
28目录client完成生产owner同意，主控只读查实际数据库确认两个专用owner各14个，
全部owned且pending到期字段清除；不改默认20配额。独立审查未发现本次事件冻结丢失、
脱敏去重退化或根仓重跑上游基础矩阵。

本轮耗时：组合阶段约63.5分钟，133个具名UI用例合计2056.9秒（34.3分钟），
八组原生抽屉对照完整覆盖96样本。该数值是本机实际运行，不是新CI成功耗时；
最近失败CI的组合步骤为133/162分钟，平台和输入有差异，不宣称精确倍数。
最终以当前提交成功CI及实际下载报告为准。用户新增CI分层要求已写README，
根仓消费独立仓正式结果，重点验证Compose中的真实跨仓链路。

两项诊断失败归因已由115966条原始事件核对并只读重放：主体event26100来自旧文档
`/api/v1/configs`读取取消，原发起栈与错误栈精确相同，3ms后同frame新文档装载；
仅补此配置读取路径，仍要求精确栈、同文档、取消和卸载。零授权event114941/114942
属于logout307后、同frame最终登录装载前旧拒绝页capabilities401及对应网络日志；
现要求真实退出点击、匿名401、精确请求ID、logout请求/307、最终登录文档及1秒界限，
不按401或错误文本整体忽略。187离线通过，实际原始事件重放剩余错误0、文件hash不变；
原失败报告不追认。证据为`root-final-dedicated-owner-local/main-exact-diagnostic-source-replay.json`
（目录位于`.work/access-control-v3-20261027/resumed/`）。本次只修诊断来源规则，
未改业务断言、矩阵、生产账号切换或正式镜像/jar。后续最终CI重新执行完整矩阵。

2026-10-31 根2111fa9完整本地验收：正式发布核验经本机代理31秒通过；REST56、
生命周期真实并发及安全26项均通过，MCP与refresh撤权通过。UI准备在第若干客户端
owner同意返回400，未进入真实UI；原始失败报告保留，owner容器/卷/网络均清理为0。
当前所有catalogue客户端使用admin所有权，与前置协议用例共享默认每用户20客户端配额，
宿主实际所有权事务明确检查并拒绝超额。当前400公开响应仅invalid_request，
不冒称已取得唯一内部异常栈。现用生产API创建独立普通owner账号、强制改密和scope授予，
每账号最多14个catalogue客户端；不调整产品配额、不延长pending时间、不跳过owner同意。
后续新输入须实际重新完成全28集合以及真实UI和最终CI。失败与完整日志在
`.work/access-control-v3-20261027/resumed/root-final-layered-performance-proxy-local/`。

2026-10-31 CI 耗时与职责分层复核：实际下载的 job 时间表显示，早期成功
39723050346/head071ece1 的组合步骤为1345秒，近期失败41145966528为7976秒，
41166920979为9703秒；最后一轮发布核验约10秒，组合阶段之前约6分钟，主要耗时在
真实REST/MCP/UI组合。早期提交尚无当前v3独立浏览器模块，不能当作同量覆盖性能基线。
根工作流没有重跑宿主/插件完整单元矩阵；读取正式报告与具名门属于发布证据核验。
现移除未使用的Gradle初始化，并在README明确三仓分层：overlay机制/SDK/镜像，
plugin业务/存储/组件/jar，root正式产物组合、生产登录、安全与真实UI。
不得把上游已证明的基础测试再次放到根仓执行，也不得用组件绿色代替真实组合。

实际失败报告包含146次生产登录、114536条诊断事件。登录重复追加相同凭据后，报告脱敏
反复扫描重复列表；诊断读取又反复JSON深复制累计历史。现脱敏先去重，诊断事件在写入时
递归冻结、读取时只复制历史数组，仍保留全部事件、旧文档来源、嵌套栈与未知错误。
每个UI用例新增开始/结束时间，便于准确定位后续耗时。离线167项通过，包含不可篡改、
快照隔离、迟到旧文档错误、重复登录及新凭据脱敏反例；完整矩阵和断言未缩减。
主控对下载报告的局部实测：4.73MB阶段证据、240条/8种合成凭据时，脱敏570.6ms降至
41.3ms且输出精确相等；114536事件的JSON复制219.5ms，独立数组读取0.046ms。
这些是本机局部测量，不代表端到端提速倍数或最终CI已通过。证据在
`.work/access-control-v3-20261027/resumed/root-ci-duration-layer-audit.json`与
`root-ci-performance-measurement.json`。b71本地复验在发布核验请求ETIMEDOUT处失败，
未创建容器；原报告保留。当前优化输入需从空库重新验收并取得最终提交成功CI。

2026-10-31 根CI41166920979/head322d5be失败包已完整下载，artifact13033269866 ZIP
digest校验通过；续传仅只读下载，凭据不写证据。实际UI134通过/3失败，零未运行，
主机诊断采集亦失败；报告完整写出并证实owner容器/卷/网络0，前次序列化溢出未复发。
本次实际准备28个目录client但仅2个owner激活，其他pending最长120分钟，CI长时运行后
恢复scope/typed/external权限及target授予返回400；目录update实际逐应用要求active或
未过期pending，故不能只激活直接编辑的两个。现全部client经生产owner/S256/consent
激活并owner-only详情读回，新增完整集合复算门和旧行为拒绝反例，不改协议TTL/清理器。
诊断另有configs/login取消的两个宿主console，现仍按精确发起栈/同文档/实际卸载分类，
恢复400保持未知失败，不豁免。管理助手只记录机器错误码，完整Docker日志缓冲提高至
128MiB且不截断采集，采集失败仍失败。共享164离线通过；完整新提交真实验收和最终CI待验。

2026-10-31 51b4dd1完整本地复验：REST56、检查192、UI137、主体/target诊断及全部清理
通过，独立快照116404事件和hash实际落盘；最终checker仅因固定脱敏标签不一致失败：
collector用[redacted-login-target]，父报告用[redacted]。现只归一该固定占位符，事件ID、
来源、错误内容和文件原hash不变；精确使用本轮原始report-for-final-check.json复测通过，
原失败report.json不修改、不追认。此次仅checker固定标签修正已完成相关本地复测，
无需重复无关业务门，后续新提交CI仍全量执行。最终CI成功和实际下载门尚待取得。

2026-10-31 最终根CI41145966528/head d3e8134失败，实际artifact13025119097已下载核ZIP
digest和head。报告保留134UI通过、1诊断失败、2行未同步，target内部两业务已通过但根报告
没有最终写出；driver实际错误为Invalid string length，不得计最终验收通过。
唯一未分类浏览器事件42752为宿主规范application选择时capabilities GET取消，同文档、
同frame/发起栈的替代请求30811随后200且路由完成~client选择。现仅按该精确路径、请求栈、
1000ms内替代200和规范路由分类，其他失败仍拒绝。实际失败包只读重放零未知错误，非新验收。
失败诊断重复嵌入父报告导致序列化膨胀，现将完整adapter快照写不可变独立JSON并保留
SHA256/条数/完整性索引；原主体事件仍保留。实际113744事件无损回归通过，父报告由约396MB
降至210MB。CI保留步骤实际复制diagnostics，清理步骤保原字节且拒凭据形状，最终检查器
实际读取/hash复算/检查完整性与主体事件一致。共享154离线、实际workflow保留/清理和旧
成功报告无损格式回归均通过，旧CI仍保持失败。下一次本地相关复验后才能触发新提交CI。

## 当前适用门状态（2026-10-31）

正式组合为overlay `ff707dd` / CI`41129076310` / image`15c7cace…472bac`，plugin
`0d97555` / CI`41135257271` / artifact`13017281224` / jar`402a1388…39cbadf`；
完整hash、来源与下载审计见下文正式输入及README。两个独立仓最终成功CI报告和正式产物
均已实际下载。根代码提交`9c97bc0`完整空库`new-install`本地验收通过：REST56、检查192、
UI137，失败/跳过/未运行均0；最终检查器重新执行通过，owner容器/网络/卷均0。
证据位于`.work/access-control-v3-20261027/resumed/root-final-origin-composition-local/`，
含`main-final-local-audit.json`、完整`report.json`和主控复算日志；此前失败报告不覆盖、不追认。

| 当前需求映射 | 所属与正式输入 | 已验证门与状态 |
| --- | --- | --- |
| N1–N3/N6 / T1 | plugin目录/API/UI；正式宿主SDK | 卡片、只读详情、显式编辑、统计链接、内置拒删、退役key及真实保存；本地组合通过 |
| N7–N9 / T2 | plugin scope key/name/description | key不可变、重名、应用/用户/typed引用删除保护及拒绝无副作用；本地组合通过 |
| N10–N14 / T3 | plugin统一permissions，公开ProjectionV2 | 主动登记、支持并集、机器key/人类名称、Kestra typed/external边界；REST/UI/MCP本地组合通过 |
| N15/N16 / T4 | plugin用户scope授予与交集 | subject筛选、scope交集、授权投影、旧会话撤权和refresh；本地组合通过 |
| N4/N5/N15/N16/N19 / T5/T6 | overlay目录V2/借用事务；plugin参与者 | 首改密、账号删除/停用、全组清理、历史保留、双等待者互删/互停及回滚；本地组合通过 |
| N11/N19 / T7/T8 | overlay凭据V1/维护CLI；plugin管理API/UI | 掩码提示、一次性明文、CSRF、复制重试、响应丢失、维护取消/激活/回退；本地组合通过 |
| N17/N18/N19、N1–N19主题子集 / T9–T11 | plugin管理域；正式宿主原生组件 | READ/MANAGE分离、零授权换号、原生筛选/抽屉、计数间隔、中英文四主题三宽度；本地组合通过 |
| N20 / T12 | plugin schema2 PostgreSQL升级；root发布组合 | declaration-upgrade8必需门及全部正式来源检查通过；schema1历史迁移14项明确范围外，不计通过 |

其余11语言的重复业务浏览器操作按维护者裁决范围外；13语言各110 key、非空值与插值参数
均检查通过，不声称这些语言实际排版/交互通过。历史T6锁前拒绝与请求来源反例同源未证明；
本次新正式组合的T6已实际4/4且清理通过，不删除此前失败或降低双等待者标准。
本次后续变更仅同步验收文档，不修改9c97bc0的运行输入和断言。根最终提交仍须通过其自身
完整CI并实际下载核对；该最终门的状态以匹配HEAD的Actions及下载报告为准，不以本节代替。
以下各日期段落和“初查状态”表保留为历史调查与失败输入，由本节当前已执行状态覆盖。

2026-10-31 正式发布顺序已重新执行：overlay ff707dd/CI41129076310五job成功且推广，
7件artifact实际下载、412后端（2镜像前置由实际4份镜像XML另核）、UI95、20认证JSON、
SDK949、几何60全核，新增5具名来源门全过。正式digest15c7cace895531459fa1ef03446ec3945cd9ec1440c36a165c62b52e21472bac，
arm64正常pull/created未启动提取exe7142f7d86b29a611bd08a471616dc28d57f47c43b81081cef7cdb2462d218f22，
双架构after/run/BASE和三推广tag逐核；BuildKit completeness两项false限制保留。
plugin 0d97555只消费该registry正式输入，独立CI41135257271成功，artifact13017281224
实际下载并亲核Java286/PG108/生命周期24/UI195、schema2升级8/新装3、23bean/349资源。
正式jar402a13886bedd87c55b30fe62d55509bb8224f15381e01904cf919eea39cbadf与最终远端
独立克隆README构建件一致。根选择新正式组合、精确下载新增5具名来源门，不用旧结果替代。
证据入口resumed/request-origin-ci-main与plugin-origin-host-ci-main；完整根新装与最终根CI
尚待新干净提交执行，未宣称交付。历史失败同源仍未证明，新组合真实T6必须重新验证。

2026-10-31 当前首要阻塞为T6锁前拒绝：0563560完整本地两次分别在互停、互删观察到
请求index0约103ms提前403、双等待者未成立，均按失败保存和清理；第二次是有界本地复测，
未重复触CI。另一次有界hash诊断同类失败，证据见resumed/t6-early-refusal-credential-diagnostic。
JWT在有效期内且CSRF头与cookie哈希相等，不能据此宣称服务端全部鉴权分支正确。
保留部署上三次直接T6为4/4，包括一次JFR诊断；这些成功不抵消全量失败。异常栈仅保留
类名/方法/行号，不保留消息或凭据；诊断容器、PG、卷和网络均已精确清理。

独立宿主反例已红/绿复现：TypedRestRbacFilter收到真实request及Authentication，但无
ambient来源时，异步可信身份入口找不到请求，安全锁入口0并返回403；最小显式绑定该
HTTP request到Reactor来源后200。主控按overlay入口B接收最小来源传播修复及具名回归，
不得将真实HTTP调用改internal或放宽主体校验。该反例与历史T6失败同源尚未证明，必须以
修复后的正式独立发布和真实组合重验裁决。overlay候选在独占request-origin-boundary树，
尚未提交、CI或发布；当前正式851/3ff组合不升级为根验收通过。

2026-10-31 1525843精确本地门：全部137项真实UI业务、主体错误来源审计、零授权退出换号、
REST56、安全26、MCP11、聚合2、T6并发4均通过；测试数据和Compose资源均清理通过。
组合汇总仍失败：最后runtime target模块调用强制改密助手时未接收新onDenial回调，
其预期401及同requestId的console两条进入未知错误，target.completed=false。
主控已定位精确request8840.82230，现将助手返回的requestId、源文档、状态和预期写入
target自身清单，匹配时核对已记录requestId；不删除诊断断言。原失败报告保留在
resumed/root-final-response-drain-local，全部137项通过不代替最终组合和最终根CI。

2026-10-31 请求标记轮437db53：REST56、安全26、MCP11、聚合2、T6并发4及UI133通过，
最终诊断仍18条未分类而失败，后续3项UI未运行；业务清理和Compose清理均通过。
新导航page-error未再出现。主控逐项核实：8条为测试读取预期401后主动cancel响应正文，
现改为完整读取；宿主认证fetch的异常源栈在消息正文，现解析其文件/函数/行号，与请求
initiator精确关联；规范路径重定向时manifest取消须同文档实际路由变化且同URL替代
请求200，才分类；一次性响应丢失console须关联已记录的精确故障请求。旧失败保持失败，
只读重放仍留下8条主动cancel，不伪造全绿。下一轮必须实际运行正文完整读取后的全量门。

2026-10-31 f323c91精确本地门再次通过REST56、安全26、MCP11、聚合2与T6真实并发4，
但首次UI登录的测试主动capabilities GET与宿主并发GET同URL，旧测试助手无法唯一选择
响应，按规则失败关闭。未计UI通过，原报告保存在resumed/root-final-navigation-local，
自有资源已清理。现为测试主动fetch增加非凭据随机X-Acceptance-Request-Id观察头，
采集器只保留符合固定格式的标记，精确关联Network请求ID；不改变生产鉴权与业务API。
UI原生点击不加此头，仍按实际点击响应ID核对。共享离线133项通过，新干净提交须重跑。

2026-10-30 最新导航与诊断修正：根 d1de15a 精确本地 new-install 的 REST56、安全26、
MCP11、聚合2、T6真实并发4及 UI133 通过，但最终浏览器诊断1失败、后续3项未运行，
不得计完整通过。真实 page-error 为未处理的 Extension navigation rejected；自动规范路径
在读取锁仍持有时请求宿主导航，触发自身守卫。插件3ff3d09已修复并发布，CI41079323294
成功，artifact12988732576实际下载，Java286/PG108/生命周期24/UI195全部0失败/错误/跳过；
原175项顺序保留，新增20项，schema2升级8和新装3另核。独立远端克隆README构建通过，
jar SHA402a13886bedd87c55b30fe62d55509bb8224f15381e01904cf919eea39cbadf与正式下载件一致。
根只选择该正式jar；旧2d正式jar保留。宿主851/image0238无须修改或重新发布。

根清理原执行记录首次DELETE204、第二次因不存在对象失败关闭403，现记录已成功清理状态，
不放宽拒绝断言。根诊断新增精确请求ID、来源文档、导航顺序、请求发起栈和生产身份窗口；
预期拒绝与卸载逐项保存关联证据，不豁免page-error/integrity/未知当前故障。旧失败报告与
只读重放位于`.work/access-control-v3-20261027/resumed/root-final-en-zh-reviewed-local/`，
其自有Compose/PG/卷/网络已清理。独立复核的诊断缺口及修正证据保留于resumed，
最终新提交必须重新从空库执行完整137UI及全部适用门，再推送自动根CI并实际下载审计。
根诊断门进一步要求重新登录同一身份后精确capabilities200，才分类已确认授权变更边界的
旧会话403；scope名称等纯元数据写入不满足该分类。最终报告检查器独立重算分类结果，
不信任仅填零的错误汇总。公开错误响应仅按精确requestId归属；宿主fetch console还须
与请求发起栈共有同一文件、函数、行号，所有关联来源保留。未完成门保持失败或未运行。

2026-10-30 维护者更新语言验收范围：业务浏览器完整执行英文、中文，保留四主题、三宽度及
全部业务断言；其余 11 语言以最终插件提交的翻译 key、非空值、插值参数检查验收，重复浏览器
操作明确范围外，不计通过。已发布宿主 SDK949 审计保持全量。原 d75a847 全语言任务按此裁决
终止，172 项通过、1 项运行中、96 项未运行，原报告保存在
`.work/access-control-v3-20261027/resumed/root-final-exact-local-round2/`，不计最终验收。
根共享矩阵、最终报告门和 CI 同步此次范围；新完整本地验收和最终根 CI 尚待执行。
静态实际核对 13 种语言各 110 key，缺失、额外、空值与插值参数不一致均为零；共享离线
94/94 通过。新增缺语言、缺键、全语言共同缺键、空值和参数差异的拒绝反例。最终报告门
重新读取精确插件提交复算证据，不信任仅填零的汇总。离线复测还发现 T6 诊断的提前完成
标记漏记 validate-two-waiters 阶段，现已修正，真实并发要求及拒绝断言不变。
独立只读复核确认 SDK949 与业务断言未误减，并指出条件表达式 key 和未配对花括号两项
静态检查漏检。主控已亲核修正：显式维护当前动态调用 key 清单、拒绝残留花括号，补充相应
反例；共享离线复测 98/98，13 语言各 110 key 重新检查通过。T6 反例明确锁定实际失败阶段。
最终报告检查器从当前检出根仓的插件提交重算翻译证据，允许独立审计下载的 CI 报告，
不依赖 CI runner 的绝对路径。首轮中英文环境漏传 NODE_PATH 的失败保留；第二轮在发布门
因上述复核缺口主动终止，未将其计通过。将从下次干净提交重新执行完整 new-install。

## 当前交付阻塞（2026-10-29）

### 维护者补充：原生筛选弹层对照矩阵（2026-10-29）

2026-10-30 19:07精确提交本地首轮保留失败：23c65c6最后正式851/2d输入在T6互停用
请求提前完成、未观察到双waiter；实际响应403/200，失败时仅一个holder样本，原报告
不含充分毫秒时序，不能裁定原因。两回滚/互删通过，账号与管理员恢复且owner清理成功。
没有直接重跑CI或降低双waiter/1.5秒门。根仅增加观察证据：请求开始/结束毫秒、失败
当刻settled及耗时，响应只保存白名单机器code/type；不存原文/凭据，不改业务断言。
新离线早完成诊断回归通过，根85/85。其后一个新空库有界T6及同独占环境2次顺序
完整T6均4/4实际通过（共3次），各cleanup空并最终按owner清理，不将后续绿色反推
原失败通过或声称原因消失。证据`resumed/root-final-exact-local/`及
`t6-final-source-timing-diagnostic`、`t6-final-source-repeat1/2`。
下一精确根提交包含诊断增强，再完整本地new-install；最后仍须推送并取得最终根CI
成功及实际下载报告，外部阻塞门未解除前不得宣称最终交付。

2026-10-30 18:42最终来源收敛：宿主最后文档/manifest提交`851e9ea`的CI41027744615
五job成功，7原ZIP下载SHA/提交均核，99XML407/UI95/MCP4/20认证JSON/SDK949精确
顺序/geometry60及8诊断均核。正式digest`0238b214fdd284dab3017c8cd2049e5f599f2f2e71afe3dbf1d94c0d26ba4784`，
正常arm64pull及created未启动提取exeSHA`6c4bd609bd6a5e19b521b543cf3811da6e20ea20f454524c66f75d512522f7f7`，
66076个运行class等489已验证版，SDK10等实际CI tar；双架构after/run/BASE匹配，
BuildKit completenessfalse限制保留。插件仅pin/README更新为正式宿主，独立prepare-host
及clean check Java286/UI175通过，jar与2b正式件同SHA。精确2文件提交`2d01437`，
CI41041932608已success，最终artifact下载审计进行中，不将候选装载。

前一完整本地组合已达到UI168通过，失败2项：法语390 user无副作用只queue源hash
变化；实际宿主09:30:51 JdbcQueueCleaner清理flow_interface71/follow_execution23等
日志与失败窗口吻合，源码公开默认retention1h。原队列/数据库/存储hash与日志保留，
不改为通过。另一Hindi390原生KV创建等待超时，截图停在KV页；Ego语言菜单操作因
工具选项定位失败未复现到目标，明确未验证。根新KV步骤等待实际可见/可用/样式稳定
按钮再点击并记录阶段，不自动重试、不用脚本点击绕过。Ego提示更新后本任务已finish，
未升级浏览器。为避免长时证据被自身过期，隔离验收新增24h队列保留，清理器仍原调度，
实际容器环境必须核验；不丢queue记录、不放宽hash/副作用断言，不改生产Compose。
原运行精确owner runner经TERM未退出后KILL结束，保存168pass/2fail/98not_run/1running
及原报告；容器/网络/卷按owner清理，未计最终通过。

根将以精确干净提交执行下一次完整本地new-install资格门，本地通过后才推送自动最终
根CI；报告必须对应最终提交，360分钟job预算仅容纳全矩阵，不减少269UI或安全门。
根最终CI成功及下载证据尚未取得，不宣称交付。前述16:12等记录均为当时阶段状态。

2026-10-30 16:12正式修正插件门通过：`2b56348`/CI`41023207575` success，实际下载
artifact`12962612480`，ZIP SHA`458e85dac54bb93c090689134e22edbc46d5d8cb2d3a46122b2b878ce4ea4222`。
主控重解析unit286/PG108/lifecycle24全0fail/error/skip，UI175精确等本地顺序、原172
全部保留，upgrade8/newinstall3、薄jar23bean349资源逐hash、新host provenance均核。
正式jar SHA`2d24dc1e092712676bdbf62766bac4f6cb176c04ffc0db7ec985348329c8acfe`已从下载件
选择至deployment/libs，前正式bd71 jar保留。审计`resumed/plugin-native-focus-repaired-ci-main/`。
原完整269UI、REST56、安全26、MCP11、schema2等矩阵从新空库运行于
`resumed/root-native-focus-ci-browser/`，并未选择跳过失败项。当前T6实际4/4、互删
204/403、互停403/200及两轮双waiter、原会话撤权、cleanup空已独立审计；REST56/56
通过，安全/MCP/UI继续执行。仅一个主Compose/PG，辅助宿主只按用例共享隔离数据库。
本地显式nonFinal只用于运行前未提交根源码的完整资格验证，T12最终来源门不计通过；
根最终提交成功CI及实际下载门仍未取得，不能宣称全部交付。

2026-10-30 15:57插件CI失败已归因并修复测试：`85b277f`/run`41021754049`实际失败
artifact`12961448854`已下载并核ZIP与head；Java286/存储PG108/UI175通过，lifecycle24
仅`AuthorizationDependencyPostgresTest.signedContextAuthorizeExplicitFailuresAre503SecurityAndUnknownRemain403`
失败，XML为Mockito UnfinishedStubbingException，指向同context在异步close期间重设authorize。
不把此CI计通过，不部署其jar，不盲重跑。测试改为每个分类独立context/runtime并显式verify
恰好一次close；所有403/503、effects0、前后持久状态相等断言保留，未改产品/宿主/UI。
唯一自有PG实际完整lifecycle24/24及原失败方法3次具名定向全0fail/error/skip已复测，
owner容器/卷清零。精确一个测试文件working/index SHA相同、cachedcheck0后提交推送
`2b5634838efe38b6590114c7b9467bc61724fbd4`，远端main回读一致/工作树干净。
自动新CI`41023207575`运行中；等待本提交成功及实际下载，不复用失败85产物作正式输入。
证据`resumed/plugin-native-focus-ci-main/failed-*`及plugin `.work/async-context-test-fix/`。

2026-10-30 15:43修复与发布进度：根Ego原操作修正后，四类maximize逐项对照实际KV
99%几何、dark/zh_CN三宽度等定向9/9通过；上一light/en及四脏稿确认流程通过。
原定向首轮因错误调用pressFocused(Enter)失败已保留，改回已有元素原生press后重测。
根derive要求实际nativeMaximized参照/还原，新增反例后离线84/84通过，不将选例诊断
或离线计为完整UI通过。
插件最小修复确认为延后公开closed才卸载（SDK注册必须保留到原生focus-after-released），
每次打开独立周期闭包与key；不调用私有setup，不加焦点修复timer，不改SDK。
主控已审两源码、旧18真实浏览器13pass/5fail→新20/20、production349资源逐hash、
3项可提交实际组件生命周期旧0/3→新3/3，175UI保全部旧172。canonical clean check
及Java286通过，Java class逐字节等前正式bd71，host/Java/SQL未变，本地不重复PG；
最终插件CI仍执行完整PG/lifecycle门，不以UI回归替代。
精确4文件（2源码/测试+README/接口文档）working/index等SHA、cachedcheck0、
parent/remote一致后已提交推送`85b277f9232b1df546158abad8fee886dd9ffbff`，
自动CI`41021754049`运行中。主控证据plugin `.work/native-focus-release/`；子agent
独立检出 `.work/native-focus-after-unmount/.work/native-focus/`全部保留，本次pane已清理。
原失败根owner容器/网络/卷已按label清零，Ego18调查任务finish，未改原报告；
等待85正式artifact实际下载审计后，从新空库执行原完整new-install矩阵，范围不减少。

2026-10-30 15:26真实新组合结果与Ego归因：正式48946/bd71的T6实际4/4通过，互删
204/403、互停403/200，两轮双waiter、原会话撤权及cleanup均通过；REST56、安全26、
MCP11、聚合和新装/登录维护/冻结真实UI通过。完整UI出现焦点、最大化及主题关闭失败。
已按用户补充使用Ego生产登录调查，不改权限/不保存数据，也不启动另一套部署。
实际命中证明390宽scope多选wrapper中心落在已选tag的删除SVG：打开/Tab后scope存在，
wrapper点击后变空，随后关闭要求丢弃是正确产品行为。改点combobox真实输入，搜索
前后scope不变且clean close通过。Ego原共享theme诊断3轮保留，全部是选例诊断，
不计完整矩阵通过。最大化公开原生CSS为99%，旧根要求100%错误，截图证明已最大化。
根改为实际打开KV原生抽屉最大化取得几何参照，并保键盘Enter真实操作；主题搜索改真实
input并新增选集不变断言；header pointer保hit-test，新增等待确认层实际退出而非立即点击。

继续余主题只会重复错误测试操作，主控核对精确本次runner PID40373/命令后结束该有误
非最终运行（SIGTERM未退出后SIGKILL，仅本次owner进程）。保留当时UI102passed/
39failed/127not_run/1running、原始报告、截图、请求、源hash及operator说明；不计完整
UI通过，不清空失败，不将后续诊断回填原报告。下一轮必须原完整矩阵从头执行。
Ego另外精确复现subject抽屉expand Enter→close Enter后焦点落BODY；Escape可回原trigger，
事件trace显示trigger曾恢复后又被覆盖。现由本次Herdr子agent`plugin-native-focus`/
`wW:p1X`在插件独立检出目录研究公开close-auto-focus释放，无canonical修改权限、
无PG/服务权限、不得提交发布。主控继续根修复与Ego定向复测；产品焦点尚未裁定修复通过。
证据入口`resumed/native-drawer-ego-failure-investigation/`与`native-drawer-ego-shared-diagnostic*`。
根新增等待反例离线80项执行中；独立检出修复不得冒称正式发布或根组合通过。

2026-10-30 14:18新正式插件下载审计通过：`bd71c02`/CI`41012282222` success，artifact
`12957594983`原ZIP SHA`71b1a6dc62edfedf2858e12982eb1260df5f63de41573f307a9d25940c24222e`。
主控实解析Java286/PG108/lifecycle24/UI172（精确顺序等本地）全0fail/error/skip，
upgrade8/newinstall3、23bean349资源逐hash、薄jar及新正式host provenance均核。
正式jar SHA`fa5c6f38837a159f9ec0c9a789a0b3315ab7e869189a28f68ba61031561db68a`，
已从下载件选择到deployment/libs，旧73fa正式jar保留；根正式组合输入为
`resumed/formal-release-evidence-native-layout.json`。完整new-install本地CI浏览器矩阵
`resumed/root-native-layout-ci-browser/`已从空库启动，全部源hash冻结；不包含选例改写。
主控下载审计`resumed/plugin-native-layout-ci-main/main-audit.json`。
尚未有本轮根组合完成结论，根改动未推送、未触最终CI。

2026-10-30 14:09插件独立门通过后已提交推送`bd71c02beaeb2481e0a86f9ca0464bd6fd3466c4`，
精确8文件working/index/commit SHA等冻结表、cachedcheck0、parent/remote73fa一致，
推送回读远端一致且工作树干净。正式新host registry独立提取后，主树与独立clone
README clean check通过且jar同SHA`fa5c6f38837a159f9ec0c9a789a0b3315ab7e869189a28f68ba61031561db68a`；
Java286/PG108/lifecycle24/UI172全0fail/error/skip，upgrade8/newinstall3、23bean349资源
逐hash/薄jar已亲核，owner容器/卷清零。证据plugin `.work/native-save-icon-spacing/final/`。
自动CI`41012282222`运行中，未dispatch。根部署jar仍是旧正式8fdc，不消费候选fa5c。
宿主agent完成实际双架构pull/未启动提取，正式exe两架构逐字节相同，主控已亲核，
其本次pane`wW:p1V`已清理。下一步下载新插件成功CI产物后，使用正式组合全量复验。

2026-10-30 14:04正式宿主发布门通过：`48946d6`/CI`41007119467`五job均success，
7原始ZIP实际下载摘要/最终head一致；主控重解析99XML407(405过、2专项由实际MCP4
另核)、UI95、双模式20JSON、SDK949精确顺序及geometry60/8诊断零错误。推广实际
日志/rawindex/三tag一致，正式digest`d0d770076f026dd6c94d1c46ee7b6bbaa0dc5d3858645245cd0d74766549bfbe`。
双架构provenance事件after/run/BASE均匹配，completeness request/resolvedDependencies
false保留。arm64正常pull、RepoDigests、created未启动提取、owner与卷清理已亲核，
正式exe SHA`2e91a34a3bd0751eff756bdd9ea38b85831d342600ba1c1ea62a102d7445721a`，
10SDK等实际下载CI tar。主控审计`resumed/host-authorization-io-ci-main/main-audit.json`。
插件现在只从registry此正式digest独立提取，已更新host pin；8文件（7UI/文档+pin）
冻结并同步独立clone，主树及独立README构建执行中；唯一PG交插件，尚未发布新jar。
`.env.example`同步正式host，但deployment/libs仍保旧正式73fa jar，不将未发布新jar部署。

2026-10-30 13:28独立只读复核收敛：`root-native-assert-review`/本次pane`wW:p1W`
按指定命令启动，初始与后续通信标记、实际进程和焦点已核；只写自有work报告，未启动
浏览器/容器。确认1项报告门遗漏：localized行缺新增卡片布局仍可通过，主控已亲跑
同一合成反例（保留前后输出与修复说明），现在失败关闭。根derive要求3种宽度实际
计数/标题测量，保留混合overflow记录结构和所有提交/产物/source绑定；新增8项离线
回归，全部根79/79通过。20px间距无明确上限的候选缺陷撤回，不凭空提高要求。
报告`resumed/root-native-assert-review/review.md`已亲读，完成后只清理本次pane，
主控pane仍聚焦。它没有确认实际浏览器最终通过，不能替代下一正式组合矩阵。

2026-10-30 13:15发布状态：宿主精确8文件已提交推送`48946d63e4a806ac52b79d44e815240601a66a2b`，
主控回读远端main一致，工作树干净，原实现patch与精确测试门等本地主控审计hash。
自动CI`41007119467`的patch-verify已成功，build-push运行中；没有重复dispatch。
正式镜像未发布，插件host pin仍1b2b旧正式值，7文件UI增量及独立检出目录保留，
只准备公开产物提取与完整本地门脚本，未从候选镜像取得编译输入。

2026-10-30 13:10宿主本地门审查通过：SDK949最终全部通过/0fail/0notRun，ID顺序逐项
等e0e正式父报告；同源几何60精确主题/宽度/行为组合全部通过，8诊断源零error，
同build`b4271b56c3cb6b2c3b95c7f88d12499730376bcdedff9e3d2188cff97b3fc0cb`。
主控此前读到几何执行中第37行passed:false为检查入场预置值，误判失败；亲读实现及最终
报告后已纠正并通知agent无需重跑，没有因此修改断言/输入或制造修复。
主控独立审计已补最终949/60/诊断/source/owner全门，明确授权所属精确8文件提交推送，
要求working/index/commit逐hash和cachedcheck0、parent/remote一致，只跟踪自动CI。
此刻尚未正式发布，不允许插件消费本地候选；插件7文件待正式host pin和完整独立门。

2026-10-30 13:03主控独立重解析宿主候选门：归档99XML407/0fail/0error/2镜像专项skip，
实际MCP4份各1项0skip另核；20份双模式JSON全部completed，目录22/扩展7/主题26/
语言52/密码215/失效身份24/资料26/明确依赖503故障7均实核。UI实际报告为95/95，
此前agent及主控转述87是检查器最低数量，与实际报告不符，现纠正并要求文档同步。
335触达文件最终重放SHA一致、公开ABI无差异、3个实际class等executable及镜像内
exe SHA`c18a0ab95c40dea505881211ef9ff66115c10f96ed5610499eac509068866476`已核。
独立审计入口`resumed/host-authorization-io-main-review/audit-local.py`。
SDK949仍运行零失败，几何门尚待完成；未批准提交推送，未发布此候选。
根共享审计新增原生Save icon wrapper/SVG/实际间距与卡片标题纵向实测门，禁止旧
计数/抽屉报告替代。根离线70/70、原型完整脚本与共享入口静态门通过；静态396项
not_run不是生产通过。插件7文件补充修复和文档已显式冻结本地SHA，等正式宿主输入。

2026-10-30 12:44阶段核对：旧正式组合独立呈现调查实际比较31/48个唯一主题/宽度/抽屉
组合，其中4个1280主题组合完整；其余在窄屏主题或权限抽屉关闭的Ego原生CSS pointer
操作失败，保留17个未完成观察，不计为48通过。header/body/footer、SVG与贴底等已比较
行均匹配原生KV；不能据此推断全部交互通过。失败报告及主控精确数量在
`production-native-drawer-final/separate-viewport/audit.json`。
发现部分失败发生在已记录权限抽屉呈现之后的关闭，不是permission-add缺失；原始
阶段active字段不能单独用于归因。根共享关闭操作现改为每次从真实DOM、可见性、
enabled/inert、视口与两层hit-test确定原生按钮中心，再由两个浏览器适配器的原生
pointer点击；不触发DOM.click、不改样式或跳过按钮。离线反例新增11项，根共63/63通过；
新关闭路径仍待正式新组合真实复验，未以离线结果计UI通过。
主控已按owner清理第二套（顺序运行的）根Compose及PG，当前唯一PG容量已明确交宿主
agent做完整本地/镜像门。Ego16已about:blank，不与其安全测试并发业务请求。
关闭工厂的两项新独立红测也确认eventloop阻塞，主控亲核2fail/0error/0skip后明确接收
最小closeOnce调度隔离：同步唯一权、空上下文、有界池、保原released与异常/超时。
宿主还未完成发布，不触发根CI。

2026-10-30 12:30新增归因与实施：第二次完整根运行复现单waiter，实际线程栈确认
`default-eventLoopGroup-1-2`同步阻塞于`OidcSecurityTransactions.lock`，调用链为
`OidcProtocolState.lockSecurityState → OidcTrustedIdentity.currentForAuthorization →
AuthorizationEvaluations.boundary`。这属于宿主既有0330边界调度缺陷，已按入口C在
overlay所属能力文档、差异表和机制文档接收最小修复，不用扩大线程数/超时规避。
本次Herdr新子agent`authorization-io-host`/`wW:p1V`按指定no-daemon命令实际启动，
probe和同agent后续标记、真实进程及未抢焦点已核。独占overlay实现/本地门，主控独占
插件4文件补充UI修复和根验收；禁止子agent在未获主控释放前启动容器。
宿主旧实现新增2项实际红测为2失败/0错误/0跳过；新实现定向32项通过，尚未完整本地
检查、提交、CI或发布。仅传播必要授权来源，保持安全锁、403/503及取消恰好一次释放。

主控真实Ego已对照正式`e0e952b/73fa96e`：1280宽组抽屉header/body/footer计算样式、
原生SVG、展开/关闭按钮尺寸与KV原生一致，footer贴底；3个卡片计数Range均实测4px。
另真实发现Save图标与文字gap0（直接slot图标不是原生icon属性），卡片key/name/badge
被按钮slot内部inline-flex挤为一行。插件使用公开icon属性及自有纵向wrapper修复，
旧实现新增断言实际失败，新实现完整UI仍172/172通过且UI构建成功。尚未发布或生产复验，
待新正式宿主后与host pin一起独立重编译发布，不消费候选jar。
额外呈现矩阵保留全部失败：首轮不合法opaque identifier缺~为主控路径错误；后续
原生PWA安装提示遮挡按钮；Ego部分click报错后实际目标drawer已打开。按实际DOM核对、
保留action receipt错误及真实后置条件，不重复点击已打开控件，不跳过原业务断言。
这些是独立呈现调查，不是根完整UI/角色/写入验收通过。

2026-10-30 12:08根运行失败与诊断：`root-native-drawer-ci-browser`在T6进入UI前失败，
前两项真实事务回滚通过，但互删在原1.5秒内只观察到一个JDBC waiter与本次holder；
没有达到两个同时等待的原门，故保持失败。测试已恢复管理员授权且cleanup.remaining为空。
原报告、全部样本和持久状态hash保留；本次未执行的269项UI不得计通过。
随后同一独占环境两次定向原T6完整操作均4/4通过，第二次先实际运行原冻结CI浏览器，
两次均实际双waiter/原会话撤权/持久及清理通过。没有修改共享源码/断言/超时，
也未触发备用SIGQUIT诊断，故目前原因仍未核实，不能把独立诊断替换原失败报告。
已按owner核对并清理原Compose，启动新的完整`root-native-drawer-ci-browser-round2`，
若同一个waiter形态复现则采集真实JVM线程栈；不调整断言或放宽1.5秒门。不并启第二PG。

2026-10-30 11:54正式插件审计：`73fa96e6`自动CI`40999171025`成功，主控实际下载
artifact`12952369487`并核ZIP SHA-256`08fd992515666a2be4c20bd22ba91e9767164db07e5de3df020d93b3b2a5e410`。
Java286/PG108/lifecycle24及UI172均零失败/错误/跳过；UI逐名顺序与本地报告一致，
schema2升级8/新装3、薄jar23bean/349资源逐hash和正式宿主provenance已核。
正式jar SHA为`8fdcf25649e300c11dcfd83e0ceca71c5667f3dff6ac300b0722d5166fc67fea`，
已从下载件选择到deployment/libs，旧f456正式jar保留。主控证据为
`resumed/plugin-native-drawer-ci-main/main-audit.json`；完整根CI浏览器新空库矩阵
`resumed/root-native-drawer-ci-browser/`已启动，源码已冻结。尚无本轮根组合通过结论，
尚未推送根改动或触发最终根CI。

2026-10-30 11:49发布进度：主控已独立复核精确13文件和独立clone源码SHA、两jar相同
`8fdcf25649e300c11dcfd83e0ceca71c5667f3dff6ac300b0722d5166fc67fea`、Java286/
PG108/lifecycle24、UI172保全部164旧名及8新名、upgrade8/newinstall3、23bean/349资源
逐hash、薄jar、锁图不变和owner清理。授权后插件已提交推送`73fa96e6`，远端main回读一致，
工作树干净。自动CI`40999171025`运行中，未重复dispatch。尚未取得此提交成功CI及下载
审计，不消费候选jar，不宣称根Compose或最终CI通过。下述11:30/11:43为当时状态记录。

2026-10-30 11:43续查：主控直接执行`docker ps`成功，只有插件本地门拥有的一个
PostgreSQL；磁盘实际空闲121GiB，空间阻塞已解除，不需要清理缓存或证据。
删除焦点新候选实际UI172/172通过，原164项全部保留，新增8项覆盖延迟授权reload、
canonical导航、原trigger存活、取消、412、reload失败、导航失败与失权。
主控已亲审App实现和测试，根最终下载审计现在要求至少172项及全部8个新增具名回归。
完整后端、独立构建、13文件冻结表及owner清理仍在核对；尚未批准本候选提交或发布。
根可提交离线回归已重新实际运行52/52通过，不将此计为生产UI通过。

2026-10-30 11:30新增UI审查状态：维护者清理磁盘后主控实测13GiB，旧空间阻塞解除。
原生抽屉候选已收窄为直接默认KsDrawer/header/SVG/body/footer和KsForm，不派生setup，
不替换全局按钮；saving仅保留纯呈现最大化，关闭/字段/保存/取消/重复提交保护不变。
主控已审12file SHA、完整UI164保156旧名和8新名、Java286/PG108/lifecycle24、upgrade8/
newinstall3、独立clone正式registry输入/同jar、薄jar23bean349UI及锁图不变。提交前发现
真实删除焦点竞态仍阻塞：App先deletion=null再load替换sidebar，旧fallback随即断开。
现已撤销旧12file提交授权，扩大仅一个定向测试文件并在已有App写集修复授权reload及
canonical导航完成后当前fallback恢复；未提交、未推送、未触CI，须按新文件表重审。

根聚焦诊断`root-ui-round3-driver-recheck`实际8/9通过，清全部/subject空交集刷新/末页
删除规范URL均已通过同原断言，旧卡片/抽屉不作为新候选通过。另一次复制/删除聚焦
5/7通过：Clipboard已证当前Ego Task.cdp不实现Browser.setPermission（Browser.getVersion
也明确method not found），这不是产品复制通过。Page.targetId为lazy句柄，初始化前
undefined/后为真实ID，根现按初始化后实际ID限定origin/context，未作用其他用户页面。
不修改其他客户端权限，不用全局reset绕过。工具不支持的本地复制用例明确not_run且
整轮不通过；最终完整CI-browser仍必须实际拒绝/重试/剪贴板核对。独立本地Playwright
实际Browser.setPermission denied→prompt已验证可用，仅为工具能力证据，不算生产复制门。
敏感凭据截图继续禁止；预期抑制单独留artifact-suppressed记录，不污染后续诊断，真正
协议/文件系统错误仍失败关闭。6项适配器离线回归已过，全部根离线当前44项通过。
根共享矩阵现逐主题/语言/宽度对照真实KV原生抽屉样式/SVG/footer，并用Range测卡片
数量单位正gap；未实际跑新版本前不能声称其呈现通过。最终下载插件门至少164及8个
新具名用例，旧156报告不能满足本轮要求。唯一PG资源交插件本地最终门，主控不并启环境。

维护者2026-10-30新增原生抽屉与卡片分隔复核：主控按指定KV Create生产实测，1280
原生header右padding16、body/footer20，原生ArrowExpand/ElDrawer Close均SVG且无方框，
footer贴底；正式plugin f456自造⤢/×方框32，header右padding20，清零native body后
另设form padding20，footer在内容流bottom326。宽屏输入有效右距实际均20，不伪称
宽屏输入右距不同；窄屏plugin还覆盖为16/12，仍须按原生复验。图片/数值在
`resumed/production-drawer-native-review/`，主控已实际查看原生与插件图片。卡片DOM
textContent虽含`54 scope`等空白，Range实测三类数量右端到单位起点均0px，原因是
native按钮内部flex将`<b>`与匿名文本间空白折叠；不能用增加模板空白应付。
已将插件前端独占写集交新Herdr native-drawer-plugin（wW:p1T），同agent探测/后续
标记和实际启动进程已亲核，最初startup admission blocked的真实错误及恢复过程保留。
任务只复用正式1b2b宿主的公开原生组件，不改Java/API/SDK，不启动PG/浏览器；UI/H2
候选和原生计数gap由其实施，主控独占根驱动与现有Compose，未授权提交/推送/CI。

根候选a4d224f已本地提交但未推送。完整Ego round3尝试269个UI行，失败环境保留，
并非完整通过；REST56、安全26（包含v3子矩阵）、MCP11、聚合和强化T6已过。原生
筛选四位置/四主题48观察、80打开及四个底锚点Clear/Close由主控重解析通过，其他UI
仍失败。已确认根驱动两类问题：手造CDP Escape在Mac/Ego不产生DOM keydown，而公开
page.keyboard.press确实关闭同一个空抽屉；敏感凭据截图拒绝被错误写成协议完整性错误，
继而使后续主题等用例连锁失败。当前修复保留原始失败与显式截图抑制，不捕获凭据；
真正协议损坏仍失败关闭。4项离线保护已过，真实聚焦与新完整门尚待。清筛选、撤销
subject范围和末页删除的URL断言已改为等待同一原定最终规范状态，不手动跳正确URL。

2026-10-30 08:59根并发测试前置修正后的Ego定向round7四项实际全过，清理通过，
互删与互停用各有精确双waiter、holder已释放、一成功一安全拒绝、持久结果与原会话
撤销证据。后台准备实际观察并排空，未关闭清理任务。准备等待后重新取得mutation
客户端及CSRF，原会话见证不重新登录且在操作前再次实测允许；完整账号行hash在所有
准备登录之后取得（正式宿主登录会更新last_login_at），不将合法准备写误算拒绝副作用。
此前round5旧mutation客户端在等待后提前403、round6新登录后旧账号hash失败的报告均
保留，不计通过。最终定向证据`resumed/t6-desktop-observer-ego-round7/main-audit.json`。
这只证明T6，完整新空库Ego与根最终CI仍必须执行；不继承首两轮完整失败报告。

2026-10-30 08:44并发观察器的额外writer已取得正式运行证据：第二轮新空库实际
采样为一个holder加三个JDBC waiter，未放宽断言，仍判失败。无业务HTTP请求的独立
有界探测再次观察到一个后台waiter，同刻HotSpot线程栈明确为scheduled线程调用
`OidcOwnershipService.cleanup → OidcProtocolState.lockSecurityState → OidcSecurityTransactions.lock`。
本次SIGQUIT只打印线程，正式JVM始终运行，holder已释放；报告与限定栈保留于
`resumed/t6-scheduled-writer-probe-round2/`。宿主0190公开源码的每分钟清理与该证据一致，
不是把第三个未知事务任意忽略。前一探测缺SQL终止分号失败，亦保留；07:53:21合盖睡眠
至08:37:19的系统事件只影响诊断窗口，不用它解释此前07:47的真实三waiter失败。
根测试增加独占cohort准备：不发HTTP写、不关闭scheduler，实际观察一个后台writer并
释放、确认安全锁已排空后才取业务before快照。初版分段短事务的定向round4仅互删
通过，互停用准备失败，报告保留且不计全过；分段间隙可能漏过清理，因此当前改为单个
连续有界测试事务，500ms心跳和服务端4秒空闲断连兜底，总准备期限75秒。它只阻塞
本次隔离部署且没有业务HTTP请求的准备阶段，不修改产品60秒撤权门；随后原1.5秒
真实双waiter观察与第三writer拒绝完全保留。7项离线拒绝保护通过；新定向真实T6
round5仍在执行，尚未把准备代码宣称为完整组合通过。首两轮完整报告及失败保持不变。

2026-10-30 07:44新正式组合首轮Ego已在T6观察器失败，不能计通过：冻结原型真实UI、
维护、首装与两项回滚检查通过，但并发DELETE虽为204/403，未取得双waiter证明；
报告`resumed/root-compose-desktop-final-local/`保留。初始错误未保存具体观察断言，
不能断言是产品缺陷或已确定的环境故障。主控补充失败phase与实际PG采样，不延长
1.5秒观察期限、不允许顺序结果通过。普通Node定向诊断中互删真实双waiter通过，
后续因诊断回调写同一tmp文件竞争失败；该诊断失败与源码、旧报告均保留。另一次Ego
诊断因工具PATH未传入立即失败；修正独立诊断PATH及串行记录后，真实四项T6全部
通过，互删/互停用均实际双waiter、holder释放与恢复通过，证据
`resumed/t6-desktop-observer-ego-round3/report.json`。这不是完整组合通过，也不追认首轮。
主控另将本地冻结检查后仍存活的Ego页面导航到about:blank，保证并发门的独占两请求
前置；CI冻结浏览器原先已关闭。该隔离不放宽产品门，不能据此断言首轮根因已证实。
首轮owner已核label定点清理，下一轮复用同一Ego14空间但必须新空库完整执行。

2026-10-30 07:27插件f45641b/CI40972006759成功，artifact12940707783实际ZIP SHA
f59cb42b11e5eb9850e39ca8120e13f6083bd92456e4018a66d737e6b4a0005f由主控核元数据。
实际下载XML286/108/24、UI156完整本地顺序/10新具名门、升级8/新装3、审计PG见证、
23bean/349UI逐hash及正式host provenance均亲核。正式jar SHA为
c65805d4cb088032f2fed4ff0e4021b5cebc01ba246fdf2c6fefd590b240d418。主控只从该下载件
选择本地正式jar，保留d099旧件；`.env.example`同步正式1b2b镜像，三仓源码与正式组合
证据绑定到`resumed/formal-release-evidence-desktop-final.json`。主控下载复核脚本和结果为
`resumed/plugin-desktop-final-ci-main/audit.py`及main-audit.json。
唯一PG已交回主控，准备新空库完整Ego共享矩阵，不选例、不改业务断言。根最终提交和CI
仍未取得，不将独立发布写成根交付成功。

2026-10-30 07:15插件最终7文件本地门已由主控重解析：unit286、PG108、lifecycle24、
UI156均零失败/错误/跳过，升级8及新装3具名用例存在，审计实际PG见证已核。
canonical与独立克隆均从正式registry输入提取，两份插件jar SHA一致为
c65805d4cb088032f2fed4ff0e4021b5cebc01ba246fdf2c6fefd590b240d418；仅为本地候选。
23bean索引、349UI资源逐hash与薄jar门亲核，唯一测试PG/owner资源已清理，未知原卷保留。
主控审计`resumed/plugin-final-desktop-main-audit.json`，明确授权仅精确7filehash提交推送，
随后必须实际下载最终自动CI产物。根仍不得选择候选jar。此处不代表新插件CI或组合通过。

2026-10-30 07:02桌面视口宿主e0e952b/CI40964088091五job成功并推广，主控重解析
7实际ZIP及报告：后端97XML/395（2镜像专用skip另由4实际MCP报告核验）、UI95、
20认证JSON、SDK949精确父版ID顺序、几何60精确组合/8诊断源零错误。原digest为
1b2b11023c35adf44f3f0dd534d591eaeeb243acab76ddcb9fc98625486e269a，正常pull/
RepoDigests及未启动提取已核；正式exe为9f563ad6d2498bf2923a0c9088c4f6152027bc89a2ab849cbfaa279fe740e450。
SDK10逐字节等实际CI tar，双架构after/run/BASE匹配，completeness两项false继续保留。
主控已将canonical overlay干净快进到正式提交。审计入口
`resumed/host-desktop-final-ci-main/main-audit.json`及同目录可复跑audit.py。
唯一PG与插件7文件/独立验证树的写入权已交rbac-plugin-final；其本地完整门亲审前
不得提交推送CI。根当前仍选择27520a2/d099594的旧正式输入，不能冒称新组合通过。
根新增几何断言已纳入T11/T12底层重derive：必须有四主题真实底锚点Clear/Close及几何
证据，旧正常位置绿色行不能通过；8项合成报告拒绝保护已过，不算浏览器通过。
新版宿主Compose配置检查也通过且未创建容器；旧正式jar仅作为只读挂载路径验证语法，
不表示新旧组合兼容。报告为`resumed/root-review-agent/new-host-compose-config-only.json`。

本次续接主控另亲跑插件全部156项UI，零失败/取消/跳过，5文件SHA仍等冻结表，日志
`resumed/plugin-ui-main-recheck.log`；不算新宿主编译或正式CI。根定位谓词增加当前锚点
水平夹入检查，11项离线保护通过（8项几何、3项滚动归属与恢复）；生产共享矩阵另增加四主题权限页底锚点实际宿主滚动、
上翻及Clear/Close点击，未修改页面样式或业务数据。这些新增浏览器断言尚未运行，
必须在最终正式组合执行，不能沿用此前正常位置的通过结果。最终插件报告门同步提高至
156并逐名要求10项subject/页签回归。根静态26项检查通过，396项业务仍明确not_run。

2026-10-30 06:43重新核对：Docker正常命令可用，`docker ps`为空，Compose v5.5.1，
可用磁盘约1.5GiB；未检查socket或清理缓存。桌面底部锚点缺口的独立宿主提交为
e0e952ba77804e84724d23d415ec11bbcc8f3684，自动CI40964088091的patch/build/OIDC
三项成功，SDK job尚在执行；未推广，不是插件正式输入。原949保留，几何门由48增至60，
另12项覆盖四主题的桌面底部、离屏和展开重开/resize；本地通过不替代本次CI或根组合。
当前根正式组合仍是27520a2/d099594，根完整验收未通过。插件5文件候选已主控逐SHA核对，
22定向与156全部UI测试通过，但尚待新正式宿主输入的独立编译、存储门和发布CI。
其中subject授予重验空交集不得退回全表、原生box页签取消丢弃必须保留当前选择；
两项须在正式生产登录组合中复验。根T6离线12项本次重跑全过，既有真实双waiter结果
仅属于此前组合，最终组合仍须重跑。证据入口为`resumed/host-desktop-main-approval.json`、
`resumed/plugin-scope-tabs-main-source-audit.json`及`resumed/local-ci-full146/`。

2026-10-30 04:19宿主27520a2/CI40941713707最终5job全成功并推广，7artifact实际
下载、ZIPdigest核对；主控重解析SDK949/几何48/8诊断源零错误、后端395及UI93、
20首装JSON/4MCP专项。registry原digest为bd04a93453bc57d26d7ab2e8292823cbdb81de4398f2b6935f88ae221460e191，
正常pull/RepoDigests及created未启动cp/rm已核，正式exe SHA为
211d6095cb641584ef7797de604aaa74ee5abcc03a775aad354aaac11249d8af。双架构after/run/BASE
匹配，BuildKit completeness两项false保留。canonical已干净快进；插件获准从registry
自己提取编译输入并补公开KsTabs type=box对齐MCP参照，尚未发布新插件或组合通过。

独立根审查F1–F4已形成实质修复：最终checker重derive底层T门/摘要一致；T6并发必须
同一主PG实际安全锁两waiter及精确owner释放证据；workflow只清本run登记且owner核对的
资源；最终期望input从镜像文件/实际jar/root gitlink独立计算。离线12保护通过，真实
强化T6与最终根CI仍待。审查pane wW:p1R本次创建，任务结束已清理，证据保留root-review-agent。

2026-10-30 02:40跨浏览器新宿主缺口已接收、未发布：生产权限长详情页390×900中，
mobile-bar.bottom=1669.031、sheet top约1677/maxHeight=0，字段在视口外；Ego与
CI Playwright共享原断言均失败，不能仅用键盘绕过。实际几何保留于
`resumed/production-mobile-bottom-anchor-gap.json`。overlay独立release树先形成
r-ee-rbac最小通用契约提案：下方够空间保原偏移，不足上翻/夹入视口且保持正高度、
实例归属/滚动/resize/焦点清理。不得引入plugin业务路径。原949/36保持，底锚点另增
精确门；未审/未发布前禁止插件消费。主控旧owner已全部清理，唯一PG验证位置交宿主。

后段诊断（非整轮）另发现并已修根驱动：管理client并行登录竞争改串行显式认证；
Dialog隐藏保留节点按可见判断；原生textarea/wrapper焦点均按计算样式核；冲突刷新
限当前抽屉；掩码提示等待实际读回；默认page1/size25与编码等价按参数核；历史条目
等待当前URL与业务稳定。生产19项聚焦曾全过，后续原完整矩阵仍有失败，全部报告保留。
最新local-ci-full144在移动视口失败后停止，尚未完成全部主题/语言/账号/凭据矩阵，
更未取得根最终提交CI。宿主新正式产物发布后仍须插件独立消费、完整组合重验。

2026-10-30 00:23正式插件70cb552/CI40908627243成功，artifact12911564479实际下载，
主控核286/108/24/144零失败错误跳过、349UI摘要及host9e266/exe6e1一致，jar为
b4866c5b6e184a0ef08804ea8976948edadeb5cb6e9d57375b9e224833ac0800。该版本补原生
size100的同tick重复page更新覆盖；此前3e7正式版本已保留上游styleBase修复真正缺失
overlay样式和删除成功规范导航。主控生产聚焦19个共享操作已全部通过：卡片搜索、
历史、完整分页/100、焦点最大化、删除next/previous/empty、非法query及四类遮罩。
报告`resumed/shared-ui-final-pagination-diagnostic/`；其余not_run，不能代全量。旧owner
部署/PG/卷已定点清理，当前准备从空库完整重验，根最终提交/CI仍未完成。

20:47正式plugin6eb6bc0/CI40872250865通过，artifact12896672301实际下载后主控重核
286/108/24/133零失败错误跳过、host9e266/exe6e1一致及349UI逐hash；正式jar为
4b7b223c0f7ca0a05adbf820a402fd33e8bff88a09bba95ae93a5aac4fb2b1a3。
本轮修复真实SDK portal层在内容完整性失败前的原生关闭顺序，主控在正式运行产物上
执行共享原断言诊断：六条关联导航通过，筛选四主题×四位置桌面/390的48条观察、
16次Apply删除后的真实Clear/重挂载/列表恢复均通过。报告为
`resumed/shared-production-filter-recovery-round3/report.json`，主控审计`main-audit.json`。
诊断只选择六项，其余明确not_run且完整module返回未完成，不能替代全量或根CI。
外部物理移除生命周期scrim的探索失败仍保留，当前SDK不保证该情况安全恢复，不计通过。

18:36第二次完整本地组合因环境干扰作废：macOS日志实证17:33:53 Clamshell Sleep、
17:36:43 DarkWake及反复睡眠至18:24:24；同区间Docker子命令和HTTP发生超时。
此前新空库REST56、冻结原型/T6/维护通过，但安全v3准备失败、UI未运行，不能计最终。
主控核专属Node75227后停止并确认CLI退出；睡眠事件、原报告、环境判定及owner清理
均保留于`resumed/root-compose-query-final-local/`。唯一主Compose/PG/卷已定点清理。
未改产品来掩盖此环境超时，不延长60秒撤权标准。下一轮使用任务专属caffeinate防空闲
睡眠，不修改系统设置；合盖仍不能保证被阻止，若重现仍不计通过。

17:17正式plugin4e2ed30/自动CI40845571223通过，artifact12885066771已实际下载，完整
ZIP SHA与metadata digest匹配。主控重解析286/108/24/125全零失败错误跳过、349UI资源
逐hash及host9e266/exe6e1一致；jar3d388db75d15c3a2578330558003c21f7b20d0a71aeca23137ba41386d922e5b。
在保留诊断部署重启JVM装载该正式下载jar后，生产Ego query聚焦32/32（四主题×四位置
×桌面/390）真实选值、query保存、弹层连续操作及关闭通过，64个打开定位样本已绑定
运行hash。旧失败报告和辅助脚本错误保留，不能算整轮通过。诊断owner主Compose/PG及
卷已定点清理，接下来从空库执行新全量组合；根最终CI仍未触发。

16:43生产几何独立诊断已完成32/32（四主题×四管理位置×1280/390），实际64次打开/
重开。主控核运行镜像9e266及jar b44b，对应正式plugin5628；报告与SHA在
`resumed/production-filter-geometry-themes/`。此结论不覆盖已知query连续编辑失败。
插件候选App级回归已复现有效值host echo导致实例卸载、连续query被busy挡、过时host ack
回退新query三类问题。7项权限/身份/403/503/历史清敏回归曾通过，但ack顺序门仍红，
候选未提交。主控发现并纠正过时load清掉新query刷新标志的generation边界；要求真实
refresh点击和外部路径/tenant/dispose取消待发query回归，禁止以保实例为由绕过授权。

16:29真实组合首次本轮已失败并停止，不能记交付：正式host1e363/plugin5628下REST56、
安全26、MCP11、聚合、维护、冻结原型及T6事务均通过；UI先10项通过，scope/app深链
跨侧栏页时选中项不可见导致4项等待超时。PID335为本次嵌入Node，核lstart/进程后已
SIGTERM并确认退出，CLI退出；报告/截图及owner部署保留诊断，不将局部通过归最终。
插件侧栏红2→绿2、完整UI113并实施候选；尚未发布。

聚焦生产筛选round2实际8/8（4位置×1280/390，各2opens）通过；round1因用户单字段
重复添加不会生成第二行而断言错误，已改真实Clear归零，不降低合法添加检查。round3
实际选值触发另一个产品缺口：query保存后App整页load清敏卸载KsFilter，父弹层消失，
Close找0。已交插件修同路径query同步并保留组件/焦点，身份/路径改变仍重载且非法query
失败关闭。必须补App级context.navigate回传回归及真实生产多条件/重开，不能仅靠孤立
KsFilter绿测。报告路径`resumed/root-compose-filter-final-local`及`production-filter-focused-round*`。

15:21正式宿主本机产物门已通过：OCI缓存13个可达blob主控逐hash/size亲核，正常
docker pull原9e266成功、RepoDigests包含原index digest；created未启动容器提取后已rm。
正式exe SHA为6e1a19a258917e1d40e00b0abde9d80371d3dfe471ae133f79760a479e3af09f，
主控复算SDK10与CI/被测输入逐字节相同、宿主UI532。镜像获取阻塞解除，已交插件从
自身registry入口独立提取并执行完整本地门，禁止把host.work文件当编译依赖。根仍保留
旧正式jar/pin，待最终插件CI和产物后切换；根396项完整生产验收尚未运行。

15:08主控已解析插件候选原生Node JUnit：111具名用例全passed，新增移动false配置、
en→fr/de切换、合法选择/Clear/Apply及结构损坏后的卸载→清除→重挂载两项均存在。
根发布门已强制下载最终插件`.evidence/ui/results.xml`并核这些具名用例、真实数量及
零失败/错误/跳过；最终报告再绑定commit/run/artifact/SHA与后端同件产物。不是插件CI
或生产浏览器通过。移动保存裁决已收窄为落实既有false，不新增保存功能；适配代码不
读取/迁移/删除旧保存记录，但原生KsFilter自身仍会useStorage读取默认key，未虚报消除。
新镜像层保留约91MB连续前缀及已验证非连续块，完整SHA/正式exe/插件新输入门尚待。

14:46新增消费风险尚未裁决：DS0.5移动层忽略`buttons.savedFilters.shown=false`，
仍露Save/My Filters；其保存key依赖prefix与route.name，插件尚未提供隔离prefix，
删除还调用未声明适配的KsMessageBox服务。已要求插件核最小范围：落实原有隐藏配置
或明确支持后按公开prefix隔离，不为修界面引入全局服务劫持或复制vendor。不能把这些
按钮计有效。Ego空间7已在14:42返回not found、list为空；已停止该空间操作并保存
`ego-space7-disappeared.json`，原因未验证，之前8组报告保留，生产UI仍未运行。

14:39重新核根当前HEAD的真实CI：a6fe358对应40467372007为failure，已下载失败日志
并在写入前脱敏。失败发生在正式插件选择：当时gitlink16869c1没有成功发布CI；不是
浏览器通过，也不是缺少读取凭据的证据。最终根提交必须更新为本轮正式两仓gitlink并
重新成功运行，不能复用此失败run或旧绿色。日志为`root-existing-head-ci-failure-redacted.log`。

14:37下载缓存补救取得可复核进展：主控正常`docker image save`上一正式90388，流式
检查而不保存整archive，得到9个与新arm64 manifest逐SHA/size相同的原压缩blob，合计
123,598,967字节；报告与文件在`resumed/formal-parent-blob-cache/`。此为正式Docker
缓存复用，不读取相邻源码、不构建宿主。已交下载owner复核，只剩新层120,292,156及
157字节需获取；仍须原digest正常pull/RepoDigests及created/cp门。前述fork辅助下载
失败日志保留并已改独立subprocess硬截止，不能把工具失败误记为产品或网络失败。

14:28正式产物获取诊断：Docker客户端/daemon29.8.2正常，普通只读df容器立即执行，
VM盘剩279.1GiB，未启动PG。registry鉴权、manifest及两新blob HEAD200；实际Range
GET从pkg-containers.githubusercontent.com取得206及精确Content-Range，公开传输并非
完全不可达。Docker原pull停在新层，已停止本次自有挂起pull，未停daemon。子agent仅从
正式registry按原index/arm64 manifest/config/逐层SHA下载OCI缓存补救；仍必须正常
pull原多架构digest、RepoDigests精确匹配及created/cp正式exe，不能用单架构archive
冒充发布digest或通过状态。插件和根完整门仍待，未降低。

14:15主控核下载949的ID/顺序与根完整计划精确相同，几何driver/fixture三源码摘要与
canonical一致；双架构provenance事件after1e363/run40822882820/BASE172匹配，BuildKit
两项completeness=false仍明确保留。canonical overlay从干净4151安全快进至正式1e363，
无自造提交。根部署pin仍90388配原正式jar，未误混新宿主。arm64首次拉取600秒超时，
原collector未保存partial stdout/stderr是证据限制；已要求独立流式重试及具体错误定位。
根生产门另增加52主题语言的AND说明精确翻译及独立说明块无溢出检查，仍全部未运行。

14:04宿主1e3632e的自动CI40822882820最终5job全部成功，推广成功。7件artifact已实际
下载，主控重解析97XML=395/0失败/0错误/2镜像专项skip、SDK949全部通过、几何36全部
通过且8诊断源零错误；同build691f78及driver/source/frozen结束摘要一致。registry raw
index摘要为9e2667744f9f0515a9902aa3d83bca3a3433aa9b752ec72fd8c07f3c539acdd0。
正式arm64拉取及exe审计正在继续，canonical尚未快进；插件待消费正式输入，根组合未通过。
主控独立报告：`.work/access-control-v3-20261027/resumed/host-filter-main-downloaded-audit.json`。

13:36主控独立Ego补验完成：同冻结SDK691f78的4主题×桌面/390共8组，每组依次
打开实例0、1、0，等待锚点偏移稳定、真实选择First并保存，验证实例1未改变。报告
`filter-native-comparison/host-candidate/ego-review-round-20261029.json`为8/8，明确只证明
独立SDK，不证明生产插件。当前根静态检查0失败/396未运行，完整§11原文脚本通过。
根发布门修正几何报告字段核对：driverSha256才是driver摘要，sourceSha256是多文件映射；
同时强制finalSourceHashesEqual和finalInputHashesEqual，未降低36项/8诊断/949门。

13:48根真实生产筛选断言已补齐，尚未运行：4主题×4页面，桌面各重开两次并核同主题
Namespaces原生计算样式、AND禁用说明、键盘跳过禁用OR、添加行、字段选择及二级Escape；
390窄屏实际选值、等待URL保存与唯一结果、Apply关闭及重开定位。单比较符原生下拉本应
disabled，旧脚本尝试点击不合法；改断言禁用及正确Equals/Contains，有多比较符仍真实选。
打开高级筛选按当前原生状态识别直接高级面板或入口，不重复假定入口存在。插件候选
组件106/106仅是子agent输入，主控仍需复核，正式宿主消费/完整插件门/组合UI均待执行。

13:27复核：宿主b363001的CI40818562486实际失败，原949通过但新增几何在dark/390
选择值后Apply超出视口，promote跳过。旧失败JSON、截图及日志完整保留，不计正式发布。
子agent在本地重新完成36项后提交1e3632e，仅为内层select仍打开时先用Escape关闭并
断言父层保留；不改SDK、样式、949或矩阵数量。自动CI40822882820仍在运行，禁止消费
候选。主控Ego空间7实际dark390选择First、Apply保存、再次打开保留值，证据为
`filter-native-comparison/host-candidate/ego-ci-driver-review.json`。根仓生产门同步修正
重开入口状态识别，新增四位置disabled/aria-describedby的AND说明检查；未执行仍不计通过。

12:48发布进度：宿主b363001/自动CI40818562486的patch、build和OIDC job已成功，
SDK job仍执行原949及新增几何，推广未开始。主控已复算14提交blob等批准SHA，不切换
插件/部署。插件AND消费限制裁决已记录：DS0.5公开接口没有logical能力开关，后续
用版本绑定、精确owned filter/portal的薄封装明确禁用不支持OR入口并提供本地化说明，
同时阻止mouse/Enter/Space；不得仅CSS、全局事件、OR静默转换或复制vendor。合法AND
与手工OR错误清除恢复必须真实验证。该方案未实施，不能将当前groupable修复计完整。

12:34宿主14文件主控最终快审接收并授权提交：最终localci后端395/前端89、MCP四项、
两首装20JSON、原949完整及新增36几何同build691f78均通过；主控亲核零浏览器错误。
333触达文件正确parent4151加46patch独立重放一致，UI532未变，SDK10仅helper/README
更新。CI失败前初始化geometry未运行报告/隐藏PNG上传已审。候选exe9638e2f7…a8dcabd
不作为正式输入；新提交CI/推广/下载尚待取得。插件inline冲突取消与groupable配置候选
继续冻结，正式SDK发布后一起消费重验，不能把宿主36通过写成真实插件UI通过。

12:24最终候选补验：无追踪冻结buildId为691f78fc…1f52664，独立真实几何36/36、
8份collector零错误，主控亲解析。原949同快照已593通过/零失败，尚未结束。主控Ego
复核双实例：第2锚点x114/bottom391.187→弹层x114/y397.187，宿主同名decoy x8不影响，
二级ESC保留父层；dark390第2栏x12/w366→面板x12/w366，真实Second选择及Apply仅更新
第2实例。截图/JSON在host-candidate/ego-frozen-*，不是正式插件组合通过。先前16条
移动锚点console已通过逐实例关联修复，未豁免；root内滚动捕获及已登记advanced样式
重算防宿主全局锚点覆盖。仍须949结束、普通镜像完整门/最终CI/发布，然后插件消费。

12:03补充：生产对照时宿主Namespaces曾出现授权拒绝提示，主控核实为测试观察者未配置
该参照页的NAMESPACE读取。根配置只补四个既有测试命名空间READ/LIST及默认MCP server
精确ID的READ/LIST，供正式页面参照，不扩普通账号/不加写权限。下一轮必须实际核对
允许列表与无拒绝诊断，不能以组件可见代替页面授权成功。

| 位置/动作 | 正式版本实际证据 | 当前裁决与所属仓 | 本次已验证状态 |
|---|---|---|---|
| 宿主Namespaces添加筛选→高级筛选 | 按钮(301,92)，弹窗left301/top130；重开同位置，添加条件有效 | 实际发布宿主的比较基准 | Ego真实点击与JSON已保存 |
| 插件应用组列表高级筛选 | 按钮(311,163)，弹窗(0,0)、style空；重开仍错 | SDK桌面锚点无法穿透ShadowRoot，最小宿主适配 | 旧SDK新增回归真红；候选unit14及Ego定位/重开通过，未发布 |
| 插件用户/权限列表高级筛选 | 弹窗(0,0)，enabled“添加条件”点击后0行 | 定位归SDK；groupable:false配置归插件 | Ego分别复现；插件候选组件门通过，未正式组合验证 |
| chip编辑与二级select | 候选真实选择First后仅one/three两行 | 保留原生chip自身定位，SDK不覆盖 | Ego实际选择/数据结果通过；完整多主题及重开门仍待 |
| rules-pill/同根多个filter | 额外入口曾未记录，可能沿旧锚点 | SDK只跟踪本根真实控件，不使用全局query或固定坐标 | 单元新增rules-pill/scroll/dispose；真实多filter单列几何门待完成 |
| 390窄屏 | 宿主原生移动面板与栏位x32/w326对齐；候选同样x32/w326 | 保持宿主响应式行为及主题 | Ego对照JSON已存，全部主题/语言/焦点仍待最终矩阵 |
| 插件AND业务约束 | nativeChips拒绝OR；原生条件组提供OR入口 | 不擅改业务语义，必须核公开配置/明确支持范围 | 风险已记录，不将enabled但必错按钮计通过 |

2026-10-29 11:40，维护者新增筛选交互重点已实际调查：Ego对照正式宿主Namespaces与
正式插件，宿主按钮(301,92)→高级弹层left301/top130，插件应用组按钮(311,163)→
弹层(0,0)、无style，关闭重开仍错误；用户和权限页同样复现。主控源码核上游高级
筛选document.querySelector无法找到ShadowRoot锚点，最小SDK候选只定位本根真实
customize/rules-pill，不全局替换查询、不复制vendor。旧正式helper新增几何用例红1/
13通过，候选14/14；Ego候选最终x86/bottom319.328→弹层x86/y325.328、条件/组和
嵌套select真实点击过滤有效，390移动与原生对照无横向溢出。仍是候选，不计发布。
另插件AccessList所有keys配置groupable:false使用户/权限/subject高级“添加条件”
点击零行，已分配插件合法原生配置修复；不将业务字段迁宿主。正式证据与截图在
`filter-native-comparison/`。已授权宿主完整原949加单列几何门，随后插件消费发布及
根真实全组合验收，尚未通过。诊断root20已正常结束并按owner清理，无遗留执行Node。

2026-10-29 10:50：发现主控中止方法错误：SIGINT仅断开ego-browser CLI，embedded
Node执行仍可继续。已核round19 runtime PID40092及启动时间，仅SIGTERM该本次执行，
ps确认消失；Ego服务29466未signal。原operator-stop文件保留，并为16/17/18/19新增
更正证据；不能把CLI退出视为执行停止，存在后续输入变化的轮次标operatorInvalidated，
不计验收。round19原partial报告保留，主控owner部署已拆除。重复名409后取消禁用
已作为插件真实UI缺陷授权最小修复；最终仍须全新冻结输入从头运行，不能用这些局部
诊断或先前绿色结果代替根最终提交的组合与CI。

2026-10-29 10:11：插件 `862ccf9` / CI `40803869433` 成功，artifact `12867218072`
已实际下载，主控复解析286/108/24全零失败错误跳过，新jar99f1已装入忽略目录，旧6318
保留。最终clone/UI89/升级8/首装3通过，正式host90388不变。round19现从空数据库
执行包含原生筛选/焦点/冲突修复的最新组合；非最终根提交运行，不能计最终根CI通过。

2026-10-29 10:00：插件唯一冲突11文件通过主控逐SHA审查并授权提交；scope创建/改名
及跨组client三项旧400真红均修为精确409，无副作用。final-success286单元/108PG/
24生命周期全零失败错误跳过，UI89/升级8/首装3通过；测试client旧登记前置错误与
多轮exit1报告单独保留，不当成产品红测。候选jar99f1f5e1…bec818，最终提交CI/下载/
独立clone待取得。宿主90388不变，根完整组合与全UI、最终提交CI仍未通过。

2026-10-29 09:40：round18再次通过真实T6四项、REST56、MCP全11项，安全仅旧内置组
400断言失败，已改精确409 protected_group待新轮重验。真实UI前十项通过，重复scope名
真实PUT400（预期409）确认为插件分类缺口；已授权仅事务写边界的scope_name_exists/
client_already_assigned专用409，损坏快照/非法输入不改分类。其余UI诊断失败涉及
导航稳定内容、原生复选框隐藏input、advanced filter二级入口、chip定位及授予派生
授权版本比较，已按实际DOM和公开契约修测试，未记通过。主控仅SIGINT中止本轮CLI，
保留partial报告与operator-stop记录，owner独占部署已清理。新插件正式发布、全UI/
完整组合和根最终提交CI仍待完成。

2026-10-29 09:00：插件 `192062d` / CI `40788946268` 成功，artifact `12859849870`
实际下载，主控复解析286/108/23零失败/错误/跳过，新jar6318已装入忽略目录且旧e071
保留。独立最终clone/UI89/首装3/升级8通过。round18现从空数据库执行正式90388+
6318组合，包含最新根UI/安全断言修正；仍为根仓未提交的非最终运行，不计最终CI通过。

2026-10-29 07:39：插件删除冲突七文件通过主控逐SHA审查并授权提交：内置组409
protected_group、非空409 group_not_empty，CAS412/非法400/权限403保持。286单元/
108PG/23生命周期全零失败错误跳过，新增真实Controller无副作用检查通过；候选jar
63189673…9189303，薄jar/索引/349资源通过。新最终CI、正式下载及独立最终clone待取得。
root业务UI定位/原生可见焦点修正与完整runtime已实现，但未完成全矩阵，不能计通过。

2026-10-29 07:28：round12真实T6四项、REST56、MCP全部11项（含三撤权/refresh/缺插件）
通过。安全失败四项中：两503实际状态正确但测试漏宿主traceId；旧路由扫描误把无
Controller注册的历史类方法计活动路由；零授权capabilities应按宿主403拒绝而非200。
这些已据实际契约修正，原报告不改。业务UI初始菜单/路径等待及多处定位错误已用
Ego实际DOM纠正；诊断13–17保留，16/17因具体失败由主控中止，仅本次CLI收到SIGINT，
未停止Ego/Herdr服务，不记通过。CI运行时控制丢失已补共享hydrate并实际执行，仍需
最终完整矩阵。内置/非空组删除目前400，主控裁决分别409 protected_group/group_not_empty，
已授权插件最小分类修复及真实PG无副作用回归；CAS412/非法400/权限403保持。
本轮owner部署已清理；新插件发布、完整UI/组合及最终根提交CI仍未通过。

2026-10-29 06:34：插件 `42ceeeb` / CI `40780018961` 成功，artifact `12857491022`
实际下载，主控复解析286/108/22零失败/错误/跳过并重算新jar e071；最终提交独立克隆
clean check通过。已保留旧801d，根仓选择正式90388镜像及新jar，round12从空数据库
执行。前置输入及故障断言修复须由该轮重验，原round11失败不改。当前仍非最终根提交
运行，真实完整组合、业务UI和最终根CI尚未通过。

2026-10-29 06:25：插件消费正式90388镜像及授权复查接口，十三文件已主控逐SHA审查
并授权提交推送。42 XML/286单元、17 XML/108 PG、3 XML/22生命周期均零失败/错误/
跳过，UI89、upgrade8/newinstall3与候选独立克隆通过；正确路由下3项真红→3绿，
首轮缺路由失败单独保留，不误算产品红测。候选jar `e071ca20…37f88f`，薄jar/23索引/
349资源重算通过。最终提交CI、正式下载及最终clean clone尚待取得；根仓未切换候选。

2026-10-29 05:58：宿主 `4151e1b` / CI `40767280055` 五项job成功并正式推广
`90388a6d…d9bdfe`，executable为 `169fe749…58ebd9`。主控实读最终下载97 XML/395
（零失败错误、2专用跳过）、SDK949与20认证JSON全通过；实际推广/registry及双架构
provenance匹配，完整性false限制保留。canonical已安全ff且干净。已分配插件消费
正式default授权复查入口和精确依赖异常；其本地门/新提交CI/产物仍待验证，根仓尚未
切换部署组合，不继承旧镜像的局部通过。完整根组合及最终根提交CI仍未通过。

2026-10-29 04:58：宿主503修复 `4151e1b` 已推送，自动CI `40767280055` 正在构建，
patch-verify成功；主控复算17提交blob全等批准表，release干净。尚未推广，不能供插件
消费。根故障断言保留精确503，并按新增公开契约核安全RFC7807 service-unavailable
正文或原插件directory_unavailable错误码；403继续失败，不把安全拒绝当依赖故障。

2026-10-29 04:52：503宿主17文件通过主控逐SHA审查并授权提交推送；两种首装各10份
JSON全部completed，新增真实生产cookie503各7项、原身份复查24/资料26/favicon26等
均保持。MCP审计原错误计零份，主控实际解析四XML各1项零失败/跳过并要求修正，
不是省略专项。新增脚本先拒绝五类同名资源冲突且不取得清理权，安全复测通过；58源
独立重放、SDK10/UI532保持父正式输入。最终提交CI/SDK949/推广尚未取得，插件仍
消费旧正式2b67镜像；根仓后续完整组合与最终提交CI仍未通过。

2026-10-29 04:42：503宿主候选完整local-ci 395项（393通过、2镜像专用跳过）及UI87
通过，仍未提交或发布。主控另核真实生产签名cookie与应用组claim的镜像探针7项：
允许200→自有投影表不可读503→恢复后同cookie200，无账号副作用。该证据文件名含red，
但实际为成功诊断，不记为红测；真正begin-sync403→503红测另存。classpath/OIDC35/MCP4
通过，两种首装完整门仍在执行。V1普通异常与V2借用连接兼容保持，新增default授权
入口，不以旧SDK949代替新提交CI。根仓静态检查0失败、395未运行；完整组合仍未通过。

21:42 round11真实T6四项及REST56全部通过，后续安全/MCP/UI准备失败仍保留，不作组合
通过。已实证两项根前置问题：TENANT grant的GET省略null namespace，严格写输入需补
合法null，原输入PUT400、补null后200；MCP资源audience曾误用登录kestra-ui，改成精确
MCP资源URL后真实DCR/PKCE/consent及tools/list200返回精确4工具，证据
`mcp-resource-audience-diagnostic.json`。根测试据此规范输入/刷新支持变化后会话，保留
错误audience拒绝，不扩大业务授权。另集合顺序比较与RFC7807拒绝正文已按正式契约修正。
依赖表不可读的管理GET仍403，违反明确503门；主控已接收宿主最小授权依赖异常分类
提案，V1普通/V2生命周期原契约保持，新增default授权复查入口和明确异常传播，不把
未知异常/缺插件全改503。宿主实施与发布、插件消费、根重验仍未完成。原round11及
故障回执保留，本轮独占部署已按owner清理，不删除用户部署或未知匿名卷。

20:51 新正式组合已取得：宿主 `e720f55` / CI `40663374442` 五门成功并推广
`2b67b233…2644b8`，正式exe `aad527bb…095cbcc`；主控核实际下载385 XML/SDK949与exe。
插件 `3cb6a33` / CI `40681482628` 成功，artifact `12813530231` 实际下载；主控复解析
281/108/19全部零失败/错误/跳过，新jar `801d3d56…159870` 已保留于deployment/libs，
旧b7a另保留.work。最终clone门与schema2升级8/首装3/UI89通过；BuildKit完整性false
限制不变。round11现以新正式组合从空数据库执行，仍是未提交根仓的非最终诊断。
真实HTTP互删/互停用、后续业务UI、完整根组合与最终根提交CI仍待该轮核验。

17:19 宿主V2分类修复11文件通过主控审查并授权提交推送：真实锁等待4红→4绿、分类
单元6、完整93 XML/385（383通过、2镜像专用跳过）、UI87、OIDC35/MCP四项及两模式
18份认证报告通过，新增每模式V2复查24项。借用连接无提交/回滚/关闭副作用，SQL/投影
损坏仍UNAVAILABLE，V1原异常契约保持。21源码重放一致、SDK10/UI532等正式父输入；
本地候选exe `77d49fd2…8967c0` 不作为正式插件输入。最终提交CI/949/推广待取得，
真实插件互删、互停用与完整根仓验收仍未通过。

16:41 round10 两项真实事务回滚检查通过，互删管理员请求实际204+503失败，互停用未运行。
已确认宿主借用连接身份复查将锁等待后账号删除/停用等明确身份失效折叠为普通异常，
生命周期分派再转UNAVAILABLE；插件最终映射503。主控接收最小宿主异常分类修复提案，
仅明确安全拒绝映射FORBIDDEN、SQL/投影/组件故障保持UNAVAILABLE，不按异常消息分类，
不把503纳入根允许集。原事务清理中permission及报告回调失败仍保留失败；独占round10
部署已按owner拆除。根仓另修报告并发持久化队列，30并发回执测试最大同时写入1，
业务状态门不变。宿主新修复测试/CI/发布、后续插件消费及完整根验收均尚未通过。

16:33 插件修复 `a1894b7` / CI `40656389624` 成功，artifact `12802191008` 实际
下载，主控复解析281/108/16全零失败/错误/跳过；新jar `b7a872aca460739020c9655c4f570e38c093877c1e2402b8f6b71d0323789ecc`
已装入被忽略的 deployment/libs，旧正式jar另保留于.work。最终提交独立克隆门通过。
round10正在从空数据库执行正式a56镜像与新jar组合，publication已通过；本次根仓
仍带未提交改动，属于非最终诊断，不能计为最终提交组合或根CI通过。

16:22 插件目录缺组404最小修复九文件已主控审查接收：仅目录入口先校验IDENTITY动作，
通过安全 optional 边界区分未知404与跨issuer403；upperBound、capabilities与LOCAL_POLICY
拒绝规则保持。新增4项单元和1项真实PG生命周期用例，完整281/108/16及UI89均零失败
零跳过，schema2升级8和首装3保持通过。已授权按显式九文件提交推送及自动CI，尚未
取得该修复最终CI/产物；候选jar为 `b7a872ac…89ecc`，不得继续以旧47cf作修复后产物。

16:10 round9 冻结生产准备及真实浏览器检查已通过，原 favicon/父入口问题不再阻塞。
随后 T6 准备失败，清理原管理员授予成功、无剩余事务测试资源。主控实际生产登录后
复现有 IDENTITY READ/MANAGE 的 bootstrap 对未知组 GET 返回403；插件目录入口先调用
缺失目标会拒绝的 upperBound，未返回公开管理 API 规定的404。裁决为插件缺陷，不能把
403当不存在或放宽断言。已授权仅插件目录入口修复与红绿回归，保留无权/跨issuer403、
capabilities未知403及LOCAL_POLICY失败关闭。根仓新增仅请求方法/规范路径/状态的安全
事务回执，不保存请求体或凭据；原失败报告保持不改。完整组合与根仓最终CI仍未通过。

16:02 插件 `1aecf6f` / CI `40650697989` 正式成功，artifact `12799642126` 已实际
下载；主控重新解析 41 XML/277 单元、17 XML/108 PG、2 XML/15 生命周期，全部零
失败/错误/跳过，jar 保持 `47cf65f8…68f9`；独立最终提交克隆 clean check 通过。
根仓已选择新正式 digest 与插件，round9 使用真实已下载 artifact 输入，从空数据库
执行。publication、feature-off 首装、显式目录 apply 与统一权限初始化已通过，正进行
功能启用后 JVM 阶段；当前仅为未提交根仓的非最终诊断运行，不能满足最终验收。

15:23 宿主 favicon 正式发布门通过：`dae2b4a` / CI `40645098489` 五项 job 全成功，
registry 推广 digest 为 `a56adfb92b775ec586e70918bbebd6509557b71173faa7c7eb80fea260b84ade`。
主控独立实际下载核心报告核对 91 XML/375 项、16 JSON、SDK949 精确唯一 ID、零失败
及零未分类错误；四份镜像专项覆盖原两项专用跳过，元数据七项均对应最终提交。
正式 executable 为 `33d21c2055c1e3e14063144627d1c4e5f4095364b55f6a249b8e43dfee4565a4`，
双架构 provenance 的 completeness=false 限制仍保留。canonical 已安全快进且干净。
已分配插件消费正式输入并独立复测；当前根 `.env.example` 尚保持上一组合，待插件
对应 CI/产物通过后再整体切换。根仓业务 UI、完整 Compose 和最终提交 CI 仍未通过。

14:47 宿主 `dae2b4adaa9cc0fadbfc9a44a6ba58633dac0419` 已按 14 文件提交推送，
主控逐文件复算提交 blob 等最终批准 SHA。`0385` 仅一行空上下文格式规范化，
19 源码与 SDK10 不变，真实 cached check exit0。自动 CI `40645098489` 正在执行，
patch-verify 成功、build-push 运行中；尚未有新正式镜像推广结论。canonical 保持
旧正式提交，插件输入与根仓组合不抢先切换。

14:36 提交前 cached 检查实际失败：新 `0385` 的单空格空上下文行被判尾随空白。
此前主控普通 `git diff --check` 未覆盖未跟踪 patch，是本次审查遗漏，不能记为索引检查
通过。提交和推送尚未发生。已授权仅规范空上下文格式，必须保存原 patch、重放核对
19 源码与 SDK10 不变、更新输入 hash 后取得真实 cached exit0，才可继续提交。

14:34 主控完成宿主 favicon 14 文件快审并授权提交推送：显式工作文件 SHA 全等审计表，
19 触达源码经正确父提交加 46 补丁独立重放一致；新定向 7 项、完整后端 375 项
（373 通过、2 镜像专用跳过）、UI87、OIDC35、四份 MCP 专项、form/env 原有完整门
及各 favicon26 均核对，新增诊断回归由主控独立重跑 10/10。两模式最终未分类错误零；
早期两份浏览器失败和错误生成基线保留。SDK10 与 UI532 实际文件等正式父镜像，
旧 SDK949 只作为不变输入证据，最终新提交 CI 必须实际执行并下载949，不继承旧绿。
当前仅授权发布步骤，尚无本次新提交 CI/推广结论；正式产物门通过后插件才可更新输入。

14:00 宿主审查：主控亲读新增 favicon HTTP 红测和最终定向日志，后者 7 项通过、零跳过，
但未据此接收候选产物。候选 `0385` 还重复增加父提交 `0230` 已有的改密协议判定；
主控已明确拒绝该 patch，要求从核对完整输入的父基线重新生成并复测，不准仅手删 hunk
掩盖来源问题。完整 local-ci、镜像专项、真实浏览器、新提交 CI 与推广均未通过，根仓
仍只保留未完成结论。

13:51 续核：已接收宿主 favicon 最小提案，实施只限独立 release；共享分类必须核对
规范原始路径、GET/HEAD、真实静态解析及宿主打包资源归属，不能放行所有无方法路由。
宿主 agent 正在补红测，尚无新提交、CI 或镜像通过结论。round7 的两个 owner 容器、
本轮卷和网络已清理，独立清理记录为 `root-compose-round7-cleanup.json`，原失败报告不改。
根仓同类父入口断言已统一：通过公开集合取得首项预期，仍实际进入父路径或点击计数
入口，再等待精确规范子路径；该变更须待新正式组合真实复测。静态检查为 0 失败、
395 未运行，最终 checker 使用完整参数实际拒绝该报告，未将静态成功计为交付。

13:40 续核：正常 `docker ps` 与 `docker compose version` 均成功，未访问 Docker socket。
根仓 round7 在冻结页面的父路径与实际自动选择首个 scope 的规范路径断言不一致处失败；
已修正为从父路径进入并等待实际规范子路径，不手动跳转隐藏失败。随后独立诊断 round8
实际读回 22 用户、19 scope、19 权限和 1 subject，但保留五项未分类浏览器错误，未记通过。
其中首页八个真实图表请求已按请求 ID 与请求正文再次核对：七项执行图表为 200，
`next_executions` 的 `Triggers` 数据源为 403。原因是根仓测试观察者只登记 FLOW/EXECUTION，
缺少 TRIGGER 读取；本次仅给该观察者的四个既有测试命名空间增加 READ/LIST，未增加写入
或普通账号授权。证据为 `.work/access-control-v3-20261027/resumed/dashboard-preview-diagnostic.json`。
匿名登录文档 `/favicon.ico` 的 401 及配对 console 错误仍在调查，不作噪声豁免。
插件正式提交 `32d6f443`、CI `40636316445` 与已下载 jar 已核对；真实完整 Compose、生产
业务 UI 与最终根提交 CI 尚未通过。

12:59 续核：overlay `3a96e111` 的 CI `40632084140` 五项门全部成功并推广。主控实际
下载七项 artifact 元数据与报告，核对后端 368、UI 87、四份 MCP 专项、两种首装 14 份
JSON（包括各 26 项空资料）及 SDK 949 精确矩阵/零错误。registry index、推广日志和
SDK candidate image 一致为 `e5f8a2e5…0014fb26`，双架构 provenance 的提交/run/BASE
均匹配，完整性 false 限制保留。正式 arm64 镜像已拉取，未启动提取容器删除，正式
executable SHA 为 `190fb02df7923f096bc8a540b49c5e96f16a25736f3c1649749dcb51a7eae15b`；
十项 SDK 资源等最终 CI 输入包，canonical 已干净 fast-forward 至同一提交。插件正在
消费新正式输入并执行新增空资料 readback；根仓冻结准备、生产业务 UI、完整组合和
最终根提交 CI 仍须继续，不继承旧输入的局部成功。

12:25 续核：账号空资料最小修复已完成本地门并提交为 overlay `3a96e111`，自动 CI
`40632084140` 运行中。主控实读红测两项失败、修复后目录 14 项全过，归档后端 368
项（366 通过、2 项镜像专用前置跳过）、UI 87 项；新镜像 classpath/OIDC35/MCP四项
和 form/env 各 22/7/26/52/215/14 + profile26 全部通过，后端两项专用在镜像门实际
执行零跳过。候选 executable 为 `7398388f…88dee6`。14 文件提交 blob、remote、父提交
及干净 release 已亲核；323 编译源、441 SDK 缓存及 9 入口哈希实际重算一致。
需取得该提交最终 CI、实际下载报告及正式镜像推广后，插件才可消费并执行新增空资料
读回断言。根仓不能改非空测试数据绕过；生产业务 UI 和最终组合/根 CI 仍未通过。

11:39 续核：插件 `4f7fa9a` 的 CI `40626018407` 成功，主控已实际下载 artifact
`12789646503`，核对 277/108/15 项 XML、新装三项、升级八项及 349 项 UI 资源，正式
host provenance 为 f7d195b6/ fd16fcfa，jar 47cf65f8。根仓 `root-compose-round5` 使用
这两个正式产物，真实通过新装五表、完整维护轮换、临时密码强改及重新登录。
随后冻结准备的 bootstrap 账号空姓名/邮箱 PUT profile 返回 400。需求明确姓名/邮箱
可空，原型“—”转空；实际插件 HTTP/UI 允许空字符串，宿主 OidcUserDirectory 的
createTemporary 将空转 null 后生成 subject/@localhost 默认资料，update 的 text 校验
又拒空。属于新发现的宿主公开账号目录契约缺口，不能改非空测试数据或另造插件存储。
已授权仅 V2 临时创建保存空资料及 update 清空能力的最小修复方向，保留历史 V1 默认
行为和 subject/凭据/权限边界；须先真实 PG 红测，再完整宿主门并正式发布，插件之后
才可消费。失败轮留证后已核 owner 清理唯一 Compose/PG，旧报告不改写为通过。
当前无环境阻塞，正在处理实际产品缺口；生产业务 UI、根仓最终组合和 CI 仍未通过。

10:58 续核：最终 overlay `cfd81ec` 的 CI `40619438865` 五项 job 全成功。主控实际
下载 7 个 artifact 元数据及报告，核对后端 365、UI 87、MCP 4、两种首装 12 份 JSON
和 SDK 949 全门；registry raw index、真实推广日志和 SDK report 的 candidate image
均为 `f7d195b6…36ffe1f`。双架构 provenance 对应最终提交/run/BASE，完整性 false 限制
保留。正式 arm64 镜像已实际拉取，未启动的提取容器已删除，正式 executable SHA 为
`fd16fcfa82fe8ebed22cbcb22dcb7be215b9c40d703050920365201194866acd`，10 个 SDK 资源逐字节
等最终 CI 输入包；canonical overlay 已干净 fast-forward 到同一提交。插件现获准只从
正式 registry digest 独立提取并复测；新插件发布及根仓真实生产 UI/组合/最终 CI 仍未通过。
当前无 Docker 或执行权限阻塞，不把下方历史故障继续当成当前状态。

10:11 续核：首次改密修复的本地 classpath、OIDC 35、MCP 四份各 1 项零跳过，以及
form/env 两种首装各 22/7/26/52/215/14 项均已通过，候选 image 中 executable 由主控
实际提取并重算为 `021abcf5…2f72ad`。修复提交 `a21417f` 后又发现宿主黑盒脚本依赖
PostgreSQL 自动匿名卷，owner 查询会漏掉这类卷。已改三脚本为显式 owner/run 命名卷、
拒绝同名已存在卷，并按标签清理；重新完整执行受影响镜像门，前后卷清单相同、未新增
匿名卷。本次修复为 `cfd81ec`，自动 CI `40619438865` 运行中，最终发布必须对应此提交。
4 个此前无 owner 标签的卷未凭时间推断删除，正在只读核对归属；不得把它们冒称已清理。
上述本地门不代表正式宿主推广、插件新输入发布或根仓生产 UI/组合通过。

09:45 续核：执行权限已恢复，主控仅使用正常 Docker 命令确认 `docker ps -a` 成功且
零容器、context 为 desktop-linux、磁盘约 16 GiB。固定 IMAGE_BASE digest 与新
executable `021abcf5…2f72ad` 的候选镜像已实际构建成功；旧只读和会话权限阻塞均不再
作为当前结论。当前正串行补跑 classpath、OIDC、MCP 和两种首装镜像门，尚未通过，
不继承旧产物结果，也未触发 CI。下方 09:22 及 08:39 记录保留其历史语境。

09:22 续核：维护者反馈 Docker 已可执行，主控实测宿主可用空间约 16 GiB。当前会话
执行权限已变为 workspace-write、网络受限、approval never；`docker ps -a` 返回
permission denied，Unix socket 直接连接返回 errno 1 / Operation not permitted。
不能据此声称 Docker 仍是只读，也不能通过 Herdr、其他 pane 或子进程绕过沙箱。
候选补丁结构 15 项及来源回归 10 项重新通过；驱动测试 16/17，唯一失败为
`listen EPERM 127.0.0.1`。原型完整断言及根仓静态检查通过，但不代表组合通过。
当前首先需要恢复本会话的 Docker、本机监听及发布操作所需执行权限，随后继续下列
宿主镜像门；不是要求重新确认已授权的业务范围。实测证据见
`.work/access-control-v3-20261027/resumed/docker-resume-session-permission-20261028.json`。

尚未完成 v3 最终交付。正式 overlay 为 `2906d795`（CI `40576953734`），正式插件为
`9e10e4d`（CI `40600248458`）；两者实际报告和产物均已下载核对。根仓真实新装五表
和 R25 维护流程已通过，但生产首次改密遇到宿主精确协议路由遗漏。修复候选的
365 项后端中 363 项通过、2 项镜像专用未执行，UI 87 项通过；候选镜像导出因 Docker
VM 写 I/O 错误、journal 中止及 containerd 只读而失败，后续镜像门未运行。
空间保真回收不能证明内部存储恢复可写。用户禁止停止共享后台进程，未重启 Docker
或删除其数据，未越过本地门提交/推送该候选或触发 CI。需先恢复 Docker 可写环境，
再按宿主→插件→根仓顺序续验。生产业务 UI、根仓最终组合和最终提交 CI 尚未通过。
精确候选、原失败、恢复的 SDK 缓存和所有正式 jar 保留在 `.work` 与部署目录。

## 2026-10-27：需求 v3 重新调查与实施裁决

本节依据当前工作树、真实 Git 远端、当前 CI 和本次浏览器调查，优先于下方历史状态。
目标入口为 `docs/access-control-ui-requirements.md` 的 v3，R21 替代双分节权限设计。
以下“已核对源码”不等于行为测试、正式发布或组合验收通过。

### 环境、版本与前置检查

- 实际环境为 Darwin、zsh、`/Users/xuybin/kestra-monorepo`。Docker 正常，Compose
  v5.5.1、context 为 desktop-linux；调查开始时没有运行中的容器。
- Herdr 0.9.5 的真实主控为 CLI 返回的 `wW:p1A`。继承 pane 已失效，终端内容匹配
  确认归属后新建后台 `wW:p1B`，实际运行指定 Codex 参数。只读任务、同 agent 后续
  消息及保持焦点复测通过；初次焦点变化来源未确定，原始记录和复测均保留在
  `.work/herdr-probe-20261027/`，不以 idle 或创建成功代替通信证据。
- root HEAD/远端均为 `a6fe358c22a8188427a6c2f41f39e8f23ba76f82`；overlay 为
  `c2390ff22705135ba2773bce23aab27bb4e9472b`；plugin 为
  `40715daee761043783a9dd53f9ec1694f5d53fb3`。两子仓工作树干净。root 已有插件
  指针差异（记录 `16869c1`、实际 `40715da`），不得回退或冒称本次新增改动。
- 当前 overlay CI `39712369397`、plugin CI `40468205769` 成功，仅说明各自旧契约。
  root 当前提交 CI `40467372007` 失败：发布选择器拒绝没有成功 CI 的 gitlink
  `16869c1`；没有运行 Compose。日志已下载到 `.work/access-control-v3-20261027/`。
  修正最终指针不能代替新增需求验收，不盲目重跑旧提交。
- §11 完整原文校验已实际执行，**失败在 hash 断言**。当前原型与 HEAD blob 一致，
  实际 SHA-256 为 `7bb5c48639f78c018971bb7b768625f463a421c8a6251f60330ed8f7829f929a`，
  不等于正文的 `089b9a...5140`。独立诊断为12条 ruling、20处字段提示、计数
  `19/1/19/22/18`。失败与诊断分别保留，不能算冻结门通过。已用 ego-browser 实际
  点击卡片、应用页签及侧栏“＋”：登记表单在详情内容区，不在侧栏、不是第五抽屉。
  裁决为核对已提交原型差异后显式修正文档冻结值及过时19处/内联表单记录，不修改
  原型交互来凑旧 hash；全部断言重跑后才能作为新基线。
- `.env.bak-round-ap` 不读取、不修改、不删除、不提交。已有 `.work` 与正式 jar 保留。

### N/T → 实现、契约与发布门

P0 是授权/事务/凭据风险，P1 是数据升级与协议一致性，P2 是界面行为和样式；均为必需门。
表中的测试路径表示现有入口及必须扩充的位置，不表示已有测试覆盖新目标。
“目标行为与差异证据”保留本轮首次调查的缺口定位；当前进度以下面的状态更新表及最新
阶段证据为准，不将初始旧源码描述继续当作当前能力结论。

| 范围 | 当前已核对进度 | 剩余发布门 |
|---|---|---|
| N4/N5/N19、T5/T6 | 宿主账号生命周期、受限首次改密和借用连接机制已随协议 44 正式发布；最终 CI 的 17 个具名账号/密码/凭据用例已由主控读取下载 XML 核对通过 | 插件真实 V2 适配、审计、最终 PG 与组合事务仍未通过 |
| N11/N19、T7/T8 | 宿主掩码提示、普通轮换及维护 CLI 已正式发布；插件控制器为候选，当前正在消费正式 digest 接线 | 完整生产 UI 一次性明文、CSRF、响应丢失、维护与新旧 secret 协议组合未通过 |
| N10–N14、T3 | 插件统一权限实体及单表 UI 候选已存在；先前单元和 PG 结果只覆盖各自记录的版本，不代表当前源码 | 最终正式输入的编译、独立 CI、发布和真实 typed/external 边界组合未通过 |
| N20、T12 | declaration-upgrade 候选及八个具名真实 PG 用例在先前版本通过；当前新审计表增量须再次纳入升级门 | 当前最终源码、最终正式输入的升级 CI 与根仓核对仍未通过 |
| T10/T11 | overlay `2906d795` 的 CI `40576953734` 五个 job 全成功，SDK 949 报告实际下载核对；正式镜像 `91827c9d…79f0a2e6` 推广及 arm64 拉取成功，正式 executable `67f0d8a6…cb21134` 的全部 10 个 SDK 资源等最终 CI 输入 | 插件已获准只从正式 registry digest 独立提取 SDK 并接线；生产插件 UI 和根仓 Compose 仍未通过 |

2026-10-28 续核：合法空 context 未计数是结构解析器缺口。独立 release 的最小修复及
10 个正反回归、45 补丁结构 15/0 已由主控实际运行通过；两次失败回归保留。原补丁
`b57b59a8` 仅规范精确单空格 context 后为 `0bd5022a`。主控复算重放树、已测构建树
全部 323 个触达文件及 SDK owner 的 13 文件，差异均为零。最终 cached 检查另发现
共享矩阵末尾多余空行；仅独立 release 删除一个 LF，矩阵 SHA 为 `1bac5b40`，不改
当前运行中的旧矩阵。最终 29 文件逐项哈希与 parent `64c4498` 已核对，index 为空。
新 build `6c7873d3` 的完整双浏览器门各 949 项通过，不改写或继承 `f34331c5` 的结果。
主控于 2026-10-28 04:16 后核对实际报告、冻结哈希、29 文件变更集合及父提交，明确
授权独立 release 提交推送，证据为 `.work/access-control-v3-20261027/resumed/` 内
`sdk45-final-main-precommit-review.json`。随后正式提交 `2906d795` 的五项 CI 和镜像推广
通过。主控独立下载并核对 89 XML/364 项（362 通过、2 镜像专用跳过）、四份镜像专项
各 1 项零跳过、UI 87 项、两种首装十份 JSON 及 SDK 949 报告。真实推广日志与 registry
raw index 的 SHA-256 一致，双架构 provenance 的事件提交、run 和上游 BASE 相符；
`buildkit_completeness` 为 false 的限制保留，不把上游 revision 冒充 overlay 提交。
正式 arm64 镜像已实际拉取，主控读取 executable 并复算完整 hash，全部 10 个 SDK
资源逐字节等下载的 CI 输入包。证据为 `sdk45-main-full-downloaded-ci-audit.json`、
`sdk45-main-downloaded-sdk-audit.json`、`sdk45-main-named-lifecycle-checks.json`。
canonical 在完整备份 43 项旧候选后只作 fast-forward，当前 HEAD/远端均为 `2906d795`
且工作树干净，未新增提交，未改 `.work` 或 SDKdev。插件生产 UI、插件最终发布和
根仓 Compose 验收仍未通过，不以宿主 SDK 发布替代这些门。

插件与根仓只读对照又确认三项缺口：subject 创建时 scope 下拉选择器不唯一；插件
自身失权页换号只跳 `/ui/`，未执行公开退出；LOCAL_POLICY.READ+MANAGE 且无
IDENTITY.READ 时缺父修订和受限 scope 输入。归插件修复，不新增宿主业务 API，也
不隐含授予 IDENTITY.READ。root 已补明确 scope 控件定位、双权限账号真实修改保存/
刷新及拒绝目录读取、插件错误页实际退出后换号断言；尚未运行，不能算验收通过。

2026-10-28 插件消费正式 SDK 后，主控又确认两项提交前缺口。实际 Micronaut 路由红测
把合法 key `mutation-metadata` 分派到集合管理方法；原生语言红测显示德语上下文仍为
英语。集合 metadata 已改为 `permissions/-/mutation-metadata`，保留合法 key 的普通
READ 和逐项 metadata，不保旧集合别名。原生 ElConfigProvider 现消费公开 locale 并
随宿主偏好更新。根仓新增真实合法同名权限读写及全部主题/语言/宽度的 Select 无匹配
文案检查，不以新逻辑测试代替浏览器。两处红测、初次测试准备失败和最终复测均保留。
主控已核最终本地 40 套 Java 274、16 套 PG 105、生命周期 2 套 15 项全部零失败/跳过，
亲跑 UI 89 项通过；正式 host/SDK 输入未变。当前本地 jar 为 `17b7f079…68468e8`，不是
正式 CI 产物。精确 135 路径（133 文件、2 个旧 UI 文件删除）提交为 `37c7560`，随后
自包含 `file:// --no-local` 独立克隆实际执行 README 提取与 clean check，通过 274 项
Java 和 89 项 UI 逻辑。主控重算克隆 133 文件、薄 jar、349 项 UI 清单资源及正式宿主
provenance，全等已审结果；无 alternates，node_modules 非链接且由独立 npm ci 安装。
独立 clone 门通过后已授权推送，远端 main 为 `37c7560`，自动 CI `40595114003` 运行中，
没有重复 dispatch。仍须实际下载该提交成功 CI 的正式 jar 和全部阶段报告。

插件 `37c7560` 的 CI `40595114003` 已成功，主控下载 artifact `12775364735` 并核对
三个隐藏阶段 274/105/15 项、升级 8 项、薄 jar、349 项 UI 资源与正式宿主 provenance。
正式 jar `17b7f079…68468e8` 已保留在 `deployment/libs`，旧不同 jar 按 hash 备份。
根仓真实开发轮 `root-compose-round2` 已用这两个正式产物创建唯一 Compose/PG，通过
发布输入、功能关闭首装、显式目录 preview/apply、统一权限初始化及功能开启重启。
**新装存储门失败**：实际存在 `rbac_application_scope_declaration` 旧平行表。根因是
插件 `ApplicationScopeDeclarationMigration` 作为生产 `MigrationScript` bean，仅受
PostgreSQL 条件约束，会在功能关闭首装自动建旧表。此失败归插件，不放宽新装五表
断言，不把 schema2 升级降为可选。插件正在修复生产发现与显式历史升级边界。
失败报告和未执行项保留；根仓该轮 finally 已核 owner 清理全部容器、网络和卷，数量
均为零。真实 UI 尚未运行，不能以宿主 SDK 双矩阵或已发布插件 CI 代替组合验收。

该新装修复仅变更六个插件路径，移除旧迁移类的自动 bean 注解，保留类本体、原
scriptId/checksum 以及显式旧入口。真实 PG 红测已复现旧表创建；修复后新装三项、
原升级八项、Java 277、PG 108、生命周期 15 和 UI 89 项通过。主控读取实际 XML、
检查新 jar 的旧类保留但 bean 索引缺失；根仓新增同样的产物预检，以实际旧 jar 为
拒绝反例、新 jar 为允许正例，不放宽数据库断言。精确六路径提交为 `9e10e4d`，
独立克隆复用前核对 BASE、干净状态、无 alternates 与全部已装依赖哈希，随后精确
fast-forward 并重跑 README 提取和 clean check，新 jar `47cf65f8…5d068f9` 与主树相同。
已授权该提交推送；必须再取得对应成功 CI 和实际下载产物，此处仍未取得新版本根仓
组合通过证据。

插件新装修复已随 `9e10e4d` 的 CI `40600248458` 发布，artifact `12779210882` 由主控
实际下载并核对。根仓 `root-compose-round3b` 已用正式新 jar 从空库重新执行，五表门
通过。R25 维护门首次失败归根仓断言：旧消费者 secret 在 `/oauth/login/kestra` 入口
被宿主以 500 拒绝，具体 host 日志含唯一 traceId 和明确初始化配置错误；旧断言只认
回调拒绝。已按精确请求阶段与唯一来源日志修正分类，不接受任意 500/网络故障。
`root-compose-round4` 从头运行，完整 R25 prepare/cancel/activate/旧配置拒绝/rollback/
confirm/真实登录十步通过，所有失败轮保留，恢复登录及 owner 清理均核对成功。

round4 随后在冻结账号真实准备阶段失败：宿主接受临时密码 POST 并 303 至
`/oidc/password`，但 GET 返回 401。主控定位正式宿主的 `TypedRestRbacFilter` 在
匿名身份检查前调用精确 `RestRbacFilter.protocol` 清单，该清单遗漏
`OidcPasswordChangeController`。公开 Compose 的 `/oidc/**` 匿名规则不能绕过此独立
授权过滤器，故属于 overlay 必要协议激活点缺口，不是插件业务模型或 root 放宽认证。
已授权仅实际控制器、精确路径、GET page/POST submit 的最小补足方向；受限交互、
CSRF/Origin、首次改密前零授权和错误路由失败关闭必须完整保留。宿主独立修复、CI 和
正式发布后，插件才能消费新正式输入。当前 root 仍无最终组合/UI/CI 成功结论。

2026-10-28 08:39（本地时间）宿主候选镜像导出遇到环境阻塞。实际 Docker 构建日志为
containerd `tmpmounts` 的 `read-only file system`。主控读取 Docker VM 系统日志确认
vda 写入 I/O 错误、vda1 journal 中止及 containerd/BuildKit 元数据只读；不是根据
socket 路径猜测故障。恢复空间后，当前 `desktop-linux` context 的 `docker ps -a`
与 `docker desktop status` 分别仍在 15 秒超时，Compose CLI 5.5.1 可正常执行。
正常命令输出和具体日志保留在 `docker-storage-readonly-diagnostics.json`、
`docker-storage-readonly-log-excerpts.txt` 与 `host-password-image-build.log`。
主控另对已停用自有依赖的 4,014 个小文本文件保真压缩，实际减块 355,938,304 字节，
路径、逻辑 SHA、大小、mode、纳秒 mtime 与归属保持；未删除缓存或正式产物。
可用空间回升约 461 MiB，但不能据此宣称 Docker 内部已恢复可写。
用户禁止停止共享后台进程，因此没有重启共享 Docker、Herdr 或 Codex，也未 prune、
删除 Docker 数据或越过本地镜像门触发 CI。宿主协议定点修复仍是未发布候选；必须先
恢复 Docker 可写性，完成新镜像和两种首装的 RBAC 改密门，再依次发布宿主、重验插件
正式输入及根仓真实组合，最后才可取得根仓最终提交 CI。当前不是全部交付成功。

| N/T | 目标行为与初查差异证据 | 归属、公开输入与实施方案 | 必须测试与发布门 | 初查状态 |
|---|---|---|---|---|
| N1–N6 / T1 | 卡片 key 主标题、同快照 counts 链接、组描述和创建抽屉；`ui/src/ApplicationGroupCards.vue` 仍以 displayName 为主且无 counts；`ApplicationGroupDirectory.Group` 无 description | plugin 目录/API/UI；只用正式宿主 UI SDK，组 id 不改名、内置标识与退役约束保留 | 扩充模型/服务/UI测试；真实卡片、统计点击、普通空组删除、内置拒删；plugin→root门 | 已核对源码，目标未验收（P2） |
| N7–N9 / T2 | scope key/name/description 与 key 不可变已存在；`ApplicationGroupChanges.deleteScope` 只检查独立支持集和用户授予，尚无权限激活引用阻塞明细 | plugin；改为按统一权限激活关系/用户授予/残留策略受限删除，READ过滤错误明细 | scope并发加引用/删除、重名、不可变key、MANAGE-only不泄露、拒绝前后DB一致；真实侧栏与双深链 | 部分旧行为存在，新门未验收（P0） |
| N10–N14 / T3 | `ApplicationGroupDirectory.Application` 仍有 approved 与可写 supportedScopeKeys；`ApplicationScopeDeclarationStore.StoredScope` 按 scope 嵌套权限且禁止跨scope重复key；不满足多对多、单一事实源 | plugin 独立权限实体 key/name/scopeKeys、description；支持取全部关系并集；server决定 kestra-policy/external-declaration；主动登记真实标准client、不绕过pending/owner | P1→s1,s2/P2→s2、空关联、最后引用撤权、metadata不撤权、外部“管理员”文本不扩权；真实PG和REST；plugin发布门 | 已核对源码，模型需替换（P0/P1） |
| N14/N19 / T3/T9 | `management/ManagementController` 同时注册 runtime-permissions；declaration控制器另有scope-declarations。UI App.vue 仍有独立 declarations 页签；R21明确替代这些入口 | plugin：当前Kestra grants/managementGrants存入同一权限实体并直接typed投影，不另建实际策略区；保留同scope完整授权，不跨scope拼接 | 新权限CRUD及旧两套写路由不注册；grants变更真实允许/拒绝；IDENTITY与LOCAL_POLICY独立，支持变化双域、只写回执；单/多角色精确namespace；plugin→root门 | 已核对源码，未实现（P0） |
| N15/N16 / T4/T5 | 当前UserGrant可保存空scope；eligibleScopeKeys已求支持∩授予；涉及应用、禁用过滤、ANY/AND深链、分页与同快照枚举仍需重做 | plugin；(issuer,subject)精确身份；用户目录提供候选，subject删除不删账号、禁用保留授予 | 两组两应用、同名scope、超过25行、失效深链、筛选后Total、刷新/返回、组外拒绝；真实UI→DB | 交集源码存在，其余未验收（P1/P2） |
| N4/N5/N19 / T5/T6 | `ManagementController.createUser` 仍接收调用方password；UserDirectoryV1没有公开delete；宿主已有同连接IdentityLifecycleGuardV1与安全锁，但不满足物理删除全组清理和完整首次强改 | overlay先发布通用生命周期机制；plugin借用宿主连接清全组授予并重验当前操作者/最后管理员；宿主不读插件表；临时凭据宿主生成、生产改密页受限会话 | 参与者写后抛错/宿主删失败全回滚；缺失重复参与者拒绝；并发互删/停用；历史执行审计保留；首次改密前拒绝业务/code/token/refresh绕过；overlay→plugin→root门 | 缺口已确认，需最小宿主提案（P0） |
| N11/N19 / T7/T8 | 当前宿主pbkdf2哈希不能还原提示；没有公开credential状态/轮换/维护CLI；插件无credentials入口 | overlay F4：maskedHint与哈希同存、历史无提示明确显示；普通secret原子轮换、强修订；配置登录client只允许维护prepare/activate/cancel/回退/清回退材料。plugin仅调用公开契约 | public拒绝、旧secret失败、新secret成功、并发/CAS/CSRF、一次性no-store与内存清理；维护全链真实登录/回退后单值有效；overlay→plugin→root门 | 未实现，不以“已设置”替代R20（P0） |
| N19 / T9/T12 | 单issuer、签名组claim、client登录audience与MCP资源audience已有机制；不能被UI重构误改。旧metadata更新由DirectoryStore.update无条件推进epoch，会误撤权 | overlay保留精确issuer/签名/audience机制；plugin只在有效支持/授予变化推进epoch、真实grants更新失效缓存；60秒为维护者可调参数，不是技术必然 | 真实签发/验签/错issuer/audience/未知scope整单拒绝、metadata凭据保持、缩减60秒内失效、扩大不升级旧code/token/refresh/UI/MCP | 源码部分存在，目标未验收（P0） |
| N17/N18/N19 / T10/T11 | 现有页面以整页表单与独立声明表维护，未达到四抽屉、侧栏只读详情/显式编辑、失败草稿和焦点行为；KsFilter已从正式设计包导入，可复用但不是交互通过证据 | plugin使用正式SDK、宿主主题/13语言与原生组件；不复制原型壳层、独立偏好按钮或私有宿主翻译；根仓ego/CI共用断言 | 403/409/412/503、保存中禁闭、ESC/焦点返回/丢弃确认；四主题×全部语言、中英计算样式、1280/768/390；宿主实页对照；plugin与root门 | 原型已浏览，生产UI未验收（P2） |
| N20 / T12 | 现有脚本仅new-install/legacy-migration，无独立declaration-upgrade门；旧声明与实际策略分存，需显式映射，不能猜测grants归属或静默丢弃 | plugin离线preview/apply：绑定schema/revision/hash、显式冲突决策、停写安全锁事务、新单一事实源；root同步生产安装计划和验收输入 | 真实PG schema2干净转换/同key冲突/旧独立支持不等价/approved=false/未知引用/映射冲突、回滚/幂等/并发；升级前后等价及旧凭据不扩权；独立必需发布门 | 未实现（P1，不能归入历史排除） |
| 全部 / T12 | 旧project类名/脚本/历史README、旧绑定/恢复/配置状态描述仍有残留；当前业务路由多已改application-groups，不能用历史文档恢复旧机制 | 各仓自足文档按当前目标同步；root保留历史schema1显式legacy-migration，不把脚本文件名等同于仍有旧运行API；正式输入从已发布digest取得 | 独立克隆README流程、薄jar/bean索引/provenance、下载最终报告；new-install REST/MCP/安全/UI/缺插件/关闭功能加declaration-upgrade；最终三仓HEAD/远端/CI | 当前无v3发布与组合通过证据 |

### 实施方案、依赖顺序与裁决边界

1. 先修正已核对的冻结输入冲突，按 N/T 建立完整测试映射；保存失败，不把历史绿色
   CI 计入新目标。模型设计归 plugin 自足文档，通用宿主提案归 overlay 能力文档。
2. P0 宿主前置先行：复用现有安全锁/guard，新增账号删除同连接参与与受限首次改密、
   client公开状态及secret轮换/维护机制；R24/R25保持“维护者可复核设计”来源限定。
   不引入组CRUD/存储；候选明确未发布。主控负责共享manifest/机制/差异表一致性。
3. P0/P1 插件统一权限模型与升级设计可以并行推进，但新增宿主类型的编译与交付必须
   等宿主本地完整门、独立CI及正式镜像发布。外部声明不得进入Kestra资源授权。
4. 插件从正式digest提取类型/SDK，完成服务、API、UI与new-install/declaration-upgrade
   测试、独立克隆和CI发布。保留拒绝/撤权/最后管理员门，不降低旧有效断言。
5. root只选择正式镜像/jar；一个主Compose与一个PG，辅助JVM按真实阶段启动且owner
   label可追踪。真实生产登录、允许写入保存、拒绝无副作用与完整矩阵本地通过后，
   才提交最终组合并取得该提交成功CI及实际下载报告。最终证据不足不得宣称交付。

### 本轮已取得证据与剩余门

- 冻结值已按提交`716f00a`实际原型显式修正，原型文件未修改。重新执行§11完整脚本
  通过；新增CI/静态入口复用的原型检查器通过，改原型字节和正文/脚本hash不一致的
  两个反例均拒绝。原失败保留，不覆盖为通过记录。
- 已输出19条逐key映射（保留scope名称/说明及permission key/name）、22个标准用户和
  1个持久subject的期望。原型impl缺完整typed字段和managementGrants，仅作历史
  参考，实际初始化必须来自明确typed测试策略，不推断管理员权限。
- 实际下载plugin当前CI`40468205769`的artifact`12717382010`，jar SHA-256为
  `5ccb6a569d2450f572cda00ee20f52234af9fab7e90cc9ef18353d4be0b374df`。
  下载报告实际为Java219、PostgreSQL77，失败/错误/跳过均0，两个现有数量检查器通过。
  provenance镜像为正式`sha256:50315684e3826c4fafadac834ed1fc5438c3e2c77c394740634b59a1f6591024`。
  这只确认旧契约基线，不是本轮模型、生命周期或UI通过。
- overlay当前CI的host-scoped-tests已下载：XML合计325项，失败0、错误0、跳过2；
  两项的镜像专项执行证据尚需单独核对，不能把该报告说成零跳过全通过。
- root静态入口通过且明确`completed=false`、167项not_run、未创建容器。新增T1–T12
  与declaration-upgrade均从not_run开始；没有真实执行证据不得从静态通过转换为通过。
- overlay、plugin后端、plugin UI分别由独占修改范围的本次Herdr agent实施；主控保留
  root全部验收文件。当前仅候选修改，无本轮正式提交、发布或Compose通过证据。
- 继续实施时发现正式UI SDK只承诺按钮/输入/表格，明确不支持dialog/popover/复杂
  dropdown；v3四抽屉/居中确认不能因公开npm中有组件就描述为宿主已支持。已按现有
  管理UI能力文档要求调查通用portal/focus/主题/卸载兼容提案，未发布前仍为明确缺口。
  新增一次性凭据截图防泄露门只完成源码/语法检查，实际浏览器反例尚未通过。
- **外部浏览器前置阻塞**：本次唯一ego空间35曾成功用于原型调查，随后
  `taskSpace(35)`返回`task space not found: 35`，`listTaskSpaces()`无同id或同名空间。
  没有创建第二空间绕过，也没有claim用户空间或擅自升级。具体输出保存在
  `.work/access-control-v3-20261027/browser-space-failure.md`。本地真实UI组合及截图门
  未运行，不能用CI另一个矩阵替代；不依赖浏览器的实现和独立检查继续。

### 2026-10-27 候选检查点（未发布，未完成最终交付）

2026-10-28 续行早期检查点：本地日期已核对进入次日。当时第五轮 SDK 矩阵仍在运行；插件正式
协议输入已实际提取并由主控核对 executable SHA-256 与五个公开类型。首次编译通过，
后续单元及生命周期 PG 当时有真实失败，按日志修复，未触发插件 CI 或宣称 PG 通过。
该阶段本地只运行插件 owner 标记的一个 PostgreSQL，没有第二套验收服务。

2026-10-28 01:10 更新：主控已重新运行插件的真实报告检查器，并读取保存的全部 XML。
正式协议 44 输入的本地候选为单元 39 套 272 项、PG 存储与业务 16 套 104 项、正式
宿主适配器生命周期 2 套 15 项，均零失败、错误、跳过；另核八个具名 declaration-upgrade
用例及宿主 image/executable provenance。各阶段不相加冒充唯一用例；这不是最终 SDK
输入、插件 CI、正式 jar 发布或生产登录/UI 通过。插件 PG owner 容器已清理。
SDK 第六轮因无稳定 key 的探针列表复用触发 DOM 失败（8/1/940），主控实际节点引用
证明其不是节点删除；已修探针 key，并强制断开前置及准确 fallback。第七轮同一新
冻结输入的 13 个行为已全部通过，936 个配置检查仍在运行。宿主已获单 PG 窗口并行
执行新版候选本地门；最终完整 949、本地镜像门及精确 diff/hash 未审查通过前不得触发
新版宿主 CI 或发布，不改变宿主→插件→root 的正式交付顺序。

2026-10-28 02:15 更新：旧候选 `69e11808` / probe `02d12978` 的 Ego 与本仓独立
CDP+Log 驱动均已完整 949/949、零失败/未运行/诊断错误，主控亲自核对精确同一用例
集合及结束源哈希。完整 local-ci、UI83 和该候选新镜像门也已核过。但最终公开契约
审查发现打包 contract.json 仍标 overlay 为未发布候选且 README 仍称 dialogs 不支持，
因此主控没有批准提交或推送。当前只修契约元数据、SDK README 与一致性测试，核心
renderer/helper 不变；必须按新最终输入重算补丁、jar、镜像及完整矩阵，不将旧绿色
结果冒充新输入通过。根文档另已改条件式发布规则，`r-oidc-server.md` 同步正式44
状态，待审显式文件集合从26增至27；后续仍按实际新补丁与文件集合重新审查。

2026-10-28 02:30 更新：公开契约修复输入为 SDK `2f2984a`、0384 patch `b57b59a8`，
实际触达13文件（原11加SDK README和一致性单元）；完整UI单元87项，保留原83并新增
4项。正式能力字段为 overlayCompatibility，不保留 candidate 别名；四个原生组件须
经公共适配，未适配 overlay/popover/KsPagination 仍不支持。发布资格以对应提交 CI 与
推广为准。新 probe `f34331c5` 已冻结，主控和宿主按新输入重跑全部门。原 Ego 空间2
实际失效，本轮尚无浏览器检查时即失败；已按维护者授权建立真实空间3，续跑8b完整
949，未把工具恢复当通过或外部阻塞。证据分别保留，不改原型或降低任何断言。

最新续接状态：协议 44 已由独立 release 树提交并推送为
`64c449867b09ec21a5462104783fd2b8c7a4b4c5`。主控实际回读远端 main 一致，CI
`40523539018` 的 headSha 一致，四个 job 全部成功。主控实际读取推广日志和注册表
`:64c4498` 原始 OCI index，二者 digest 一致：
`sha256:bebf7a7c06a6205c151ffd35882c54965918357f4e1c71bc0cd2879c3177a22e`。
主控实际下载该 run 的认证 artifact，10 份报告完整覆盖两种首装；也实际解析已下载的
89 份后端 XML 和 4 份镜像 XML。该正式协议输入已允许插件核对 provenance 后消费，
但不包含新 SDK。canonical overlay HEAD/index 与 SDK 开发树未改。
26 个工作文件和 index blob 的 SHA-256 已由主控逐一核对；44 补丁不含 0384。
实际 XML 为后端 364 项（362 通过、2 项镜像专用跳过），镜像 4 份 XML 各 1 项、
零跳过；UI 单元 8 文件 64 项。独立 44 镜像 OIDC 35 项及两种首装完整门通过。
详见被忽略的 `.work/access-control-v3-20261027/resumed/protocol44-main-review-verdict.md`
及同目录最终 provenance、原始日志和 XML。此处不将该阶段证据计为 SDK 或组合通过。

SDK 完整 949 计划的第三次诊断运行：4 通过、1 失败、944 未运行。原生筛选器
触发 `Unknown extension Teleport target`。SDK owner 已修复通用原生 Tooltip 弹层
归属机制，完整 UI 单元 83 项通过。第四轮最终为 707 通过、1 失败、241 未运行；
主控实际测量确认 system 主题失败发生在原生 0.3 秒过渡中，终态颜色正确。共享测试
已改为等待实际原生 token 目标及连续稳定样式，不关闭动画或降低对比度标准。
第五次原 949 计划实际为 936 通过、1 失败、12 未运行：全部主题/语言/宽度配置已通过，
首个导航行为因测试把原始 `%2F` 编码当规范 URL 失败。主控核对实际 runtime 与公开
契约：宿主沿用 Vue Router 的 parseQuery/stringifyQuery，解码值、重复值、null、空值
均正确，查询中的斜线规范输出为 `/`。不改已正确的宿主实现；共享测试正修为独立
规范预期，并将 13 个行为前置，仍须同一冻结输入完整 949，不合并前轮绿色结果。
Ego 空间 2 继续复用；空间失效时已获授权重新创建。
根仓共享 UI 当前初始计划 268 行；12 个 T 门已严格聚合，但生产运行仍未通过。
新增实际缺口：当前已调查范围未找到可绑定主体的生产审计 writer/reader；测试中的
`test_history.subject` 不计生产审计，`AUDIT_LOG` 枚举和普通执行日志也不能代替。
该缺口归插件管理生命周期与凭据业务审计，不扩建宿主完整审计业务。主控已接收并
收窄方案：仅对正式 `IdentityLifecycleParticipantV1` 已有五种操作，在宿主借用连接
追加 `rbac_management_audit` 提交记录；不扩展无公开钩子的创建/资料更新，也不新增
执行审计。读取沿用 §4.7 的 issuer 范围 IDENTITY.READ，包含同 issuer 已退役组历史，
不新增组级 IDENTITY 权限。此前主控按组隔离的提案已纠正。subject 原值无级联关系，凭据、
哈希和请求内容均不记录。失败与审计写入共同回滚。新安装及 schema2 升级必须包含
该第五业务表与真实 PG 检查；候选实施中，尚未发布。
审计保留门不排除、不计通过；测试不得强加需求未规定的 executionId 关联或伪造记录。
根仓维护验收另修复一处误判：确认后的回滚必须明确收到正式 CLI 的 `CONFLICT`，
网络故障及 `UNAVAILABLE` 不能算拒绝。三项离线控制流回归通过；生产维护门仍未运行。
以下旧检查点中的“未提交”“空间前置”“顶层门未整合”和旧数量仅说明当时状态，
不能覆盖本段最新结果。最终发布、生产 UI、独立插件及最终根 CI 仍必须实际验证。

2026-10-27续接纠正：维护者明确授权旧Ego空间失效时新建空间。已实际创建新空间
`kestra-access-control-20261027-resumed-1915`（本次返回spaceId=1、page=p1），打开实际
原型并取得页面内容。下方旧空间35丢失仅保留为历史工具故障，**不再是当前阻塞**。
后续浏览器操作复用新空间；宿主公开契约、独立发布和真实组合验收门仍须完成。

续接已实测同一新空间中的截图安全门：可见一次性凭据标记位于ShadowRoot时截图被拒绝，
没有输出PNG；移除公开测试标记后普通截图成功。证据在
`.work/access-control-v3-20261027/resumed/adapter-security/report.json`。这仅证明工具安全门，
不证明生产凭据、授权或UI通过。R19最小协议区分和UI SDK通用扩容已分别分配独占修改
范围重新实施；R19方向已接收，新增接口版本和UI兼容细节仍须主控审查及实际测试。

维护者续接补充：UI优先上游原生组件和主题，不另造全部控件或独立配色。已同步根需求
§6及各实施owner。SDK完整浏览器矩阵已发现真实宽度、筛选、窄屏与关闭回焦问题，失败
和未运行项保留，修复后仍须完整执行原949条，不以单元绿色或独立探针代替生产验收。

主控阶段发布裁决：先隔离并完整验证、发布0380–0383的账号/凭据/R19公开协议契约，
不包含尚未通过浏览器门的0384；插件仅在该协议正式CI与镜像推广后取得真实编译输入，
推进事务参与者和真实PG检查。0384仍须独立完成原矩阵及宿主门，再发布正式SDK。
最终插件UI、正式jar与根仓组合必须消费包含已验收SDK的正式版本；该阶段发布不代表
完整目标交付，不删除SDK断言，不将45补丁的镜像测试冒充44补丁测试。

| 所属 | 主控实际核对结果 | 不代表通过的门 |
|---|---|---|
| overlay | 0380账号删除/同连接参与、0381临时密码/受限改密、0382凭据状态/轮换/维护CLI的候选patch已生成；主控结构检查43个patch、PASS=15/FAIL=0 | 完整local-ci、最终镜像HTTP/浏览器、正式CI与镜像发布未运行；定向测试的不同阶段不得相加冒充完整门 |
| plugin后端 | 最新保存XML为Java34套239项、真实PG13套91项，均零失败/错误/跳过；主控亲自运行PG检查器与8个具名declaration-upgrade检查器通过 | F3/F4尚未接入正式新契约；独立克隆、最终新宿主输入CI与发布未通过 |
| plugin整体 | 主控执行clean check，日志显示BUILD SUCCESSFUL、69项前端逻辑与verifyThinJar通过；外层zsh误用只读status变量报错后，以正确变量重新执行check，退出0 | 构建仍消费旧正式宿主SDK；SDK明确未支持的弹层、导航守卫不能因候选编译成功升级为公开能力；真实UI没有通过证据 |
| root | 统一formatVersion=2安装计划保留19条scope及权限key/name、typed测试grants；静态/语法及输入反例通过；新REST/UI用例从not_run初始化，不造通过行 | REST/MCP/安全/UI/维护CLI/缺插件/关闭功能与最终组合CI均未运行；顶层T门尚未整合；静态不等于部署验收 |

候选源码与报告保存在原工作树及各仓被忽略的`.work`。没有本轮正式提交、推送、CI触发或
产物发布；根仓已有插件gitlink差异保留，没有回退用户修改。正式jar及原有缓存保留。
本轮唯一手动PG容器在确认测试退出并核对owner后用`docker rm -f -v`清理，未删除用户数据。

下一步必须先解决并正式发布宿主最小机制：弹层/ShadowRoot/导航query与离开守卫的公开
SDK兼容边界，以及资源Audience可空与登录client audience分离的R19提案。插件的空资源
Audience登记仍被正式V1投影限制，未用默认clientId伪造资源列表。随后才消费正式新digest，
接入F3/F4，执行独立克隆与正式插件CI、完整根仓真实组合并下载最终提交报告。
冻结22用户与初始1个subject的生产准备/浏览器阶段也仍须落实，不能用之后的多页随机
测试数据计数代替。Ego空间恢复或新的明确浏览器上下文授权仍是本地Ego检查的外部前置。

收尾核对：本次创建的5个子agent均已结束任务或中止报告轮，读取其状态/输出后逐个关闭
本次pane；最终CLI只列原主控`wW:p1A`且focused=true，未关闭原pane。owner容器、网络、
卷查询均为空。三仓HEAD、upstream及远端main仍分别为`a6fe358`、`c2390ff`、`40715da`，
所有候选改动保持未提交，三仓diff空白检查通过。没有创建交接文件，未读取用户秘密备份。
根静态最新报告为`completed=false`、224项not_run、无容器，保留于
`.work/access-control-v3-20261027/root-checkpoint-static-report.json`；不作为业务通过报告。

## 2026-10-22 当前交付验证

正式组合为宿主 `c2390ff` / CI `39712369397`，插件 `6f23eeb` / CI `39715045248`。
已实际下载插件 artifact `12398852521`，核对 Java 218 与 PostgreSQL 76 项零失败、零跳过，
provenance 与镜像 digest 一致，jar hash 与独立克隆构建一致。正式 jar 保留在忽略的
`deployment/libs/kestra-rbac-authorizer.jar`。

本地完整新安装验收通过：REST 56/56、安全 15/15、MCP 11/11、UI 99/99，52 个主题语言
组合及目标声明 CRUD、撤权、退出换号通过，失败和未运行为零，历史迁移 14 项明确排除。
缺插件旧凭据/新授权拒绝及无副作用、关闭功能、实际七表与产物门通过。默认一个 PostgreSQL，
辅助 JVM 与其独立数据库已阶段清理，最终 owner 容器、网络与卷已清理。证据为
`.work/application-group-final-acceptance/local-new-install-passed-nonfinal.json` 及第七轮日志。
该报告因开发期根仓未提交而保持 `nonFinal=true/completed=false`；最终提交 CI 和下载报告
仍是交付门，不能把本节写成最终 CI 已通过。下方记录是各阶段的历史调查。

## 2026-10-22 执行权限恢复

第四轮正式新组合实际通过 REST 56/56、安全 15/15、MCP 11/11 与聚合。缺插件专项核对
旧会话/refresh 拒绝、新授权 invalid_scope、code/token 无新增及辅助数据库清理。UI 已通过
声明 CRUD、用户撤权、退出换号、卡片只读详情及主要编辑；完整 UI 在 scope 标签的子串
匹配歧义处停止，root 已改用精确文案定位，正在第五轮完整重跑。第四轮所有 owner 资源
已清理，失败报告为 `.work/application-group-final-acceptance/ambiguous-tab-failure-report.json`。
仍没有最终根提交成功 CI，不将这些部分结果写成三仓交付完成。

宿主修复提交 `c2390ff22705135ba2773bce23aab27bb4e9472b` 的 CI `39712369397` 全部通过，
镜像 digest 为 `sha256:50315684e3826c4fafadac834ed1fc5438c3e2c77c394740634b59a1f6591024`。
实际下载后端与两种首装浏览器报告，全部规定数量门通过；CI 中缺投影专项也实际执行。
插件新候选 `6f23eeb` 已使用该正式输入，本地完整 Java 218、UI 逻辑 39、PostgreSQL 76
通过，独立克隆构建与 jar hash 一致，CI `39715045248` 已通过构建门，正在执行 PostgreSQL。
CI `39715045248` 现已全部通过，正在下载新 artifact `12398852521`，根仓仍未取得最终新组合成功证据。

正式产物组合第三轮实际通过 REST 56/56、安全 15/15 和 MCP 前 10 项。缺插件启动后的
标准登录失败归因于宿主会话过滤器，新宿主提交 `c2390ff` 已通过完整本地 CI 与镜像专项并
推送，CI `39712369397` 正在运行。UI 首轮暴露卡片仍按表格定位与不支持的 `:has` 选择器，
已在 root 修正；插件账号 guard 对实际策略的多 audience 错用了单个调用人 audience，
修复及新增回归通过本地 Java 218 项，最终发布输入仍须等待新宿主。没有把该轮未完成的
MCP/UI 记为通过。失败与清理报告保留在 `.work/application-group-final-acceptance/`。

宿主正式提交 `de8a0c05d9f9b9832a52a33fee02b841ec9af453` 已推送，CI `39702163788`
的 patch-verify、build-push、oidc-blackbox 和 promote 全部通过。已下载后端 artifact，
按当前数量门核对应用组与类型化授权 XML 通过。镜像 digest 与浏览器 artifact 正在核对；
插件已消费该正式输入，三仓最终验收尚未完成。

插件提交 `14b062a227332f73c3aab4c61b1c7f1fc953b561` 已推送，CI `39707713761`
正在运行。独立克隆使用 README 的正式产物入口完成 `clean check`，Java 217 项、前端逻辑
39 项与薄 jar 门通过，jar SHA-256 为 `4cd6f049c7d4c8aa98d10341f081f4d1fa036ad7ad78954eb79627e3ecdf693c`。
本地 PostgreSQL 发布门最终 75 项通过。插件当前包含自有业务目录、只读协议提供者、
生命周期 guard、事务内身份复查、受限删除与安装 CLI，不再依赖旧宿主业务 SPI。
正式插件产物下载和最终 Compose 仍待执行，不将本地 jar 当作发布产物。

插件自有存储已新增借用连接与事务安全锁回调，真实 PostgreSQL 26 项通过；新增安装计划
校验 8 项在 H2/纯模型检查通过，合计 34 项。根仓安装计划已对应新业务字段，移除首方成员
标志和旧目录快照字段。根仓辅助实例已改为复用主 PostgreSQL 的独立数据库，保留数据库
与容器 owner 校验；MCP 阶段后立即清理辅助实例。以上根仓新路径只通过语法检查，实际
组合须等待正式插件，不得作为通过证据。

当前会话权限已更新。直接执行 `docker ps` 与 `docker compose ls` 成功，均没有运行中的资源；GitHub API 查询也已成功。下文访问拒绝记录仅说明权限更新前的限制，不再是当前阻塞。主控已在新的独立宿主验证树运行完整本地 CI，日志为 `kestra-overlay/.work/application-group-unrestricted-ci.log`。正式宿主发布、插件消费和最终组合验收仍须按顺序取得新证据，不能沿用历史绿色结果。

实施顺序维持为：先完成宿主只读协议机制的完整构建、PostgreSQL 和镜像验收并正式发布；再完成插件业务接线与独立发布；最后更新 root 正式产物并运行完整 `new-install`。风险优先级为事务锁与撤权、单 issuer 和签名绑定、安装及最后管理员保护、插件业务持久化与 API、真实 UI 和最终提交证据。

## 2026-10-22 当前职责迁移进度

宿主签发、refresh、可信身份读取和 consent 描述已接入当前账号/client 的只读协议投影。这些运行路径不再读取宿主组表、完整组目录或 `firstPartyUi`，不使用权限声明副本限制资源授权或另设 scope 开关。scope 仍按应用支持与用户授予求交，并检查标准协议注册；零授权标准 UI 登录不产生组 claim，旧授权码和 refresh 不得因 provider 恢复而自动取得组身份。

宿主账号/client生命周期现已通过同连接guard接线；旧组CRUD、可写目录SPI、业务管理SPI、初始化CLI及组表迁移已经移除，不保留兼容转发。最终候选40补丁重放、57份相关主源码编译、25份源码逐字节核对和源码职责门通过。进程内检查为可信身份10项、授权12项、consent控制器5项、账号guard6项、client guard7项、MCP异步5项、协议契约/查询13项，共58项。PostgreSQL签发/集成13项与guard7项只通过源码编译，未执行；控制器方法探针不作为网络HTTP或浏览器证据。

发布构建新增实际executable的公开类型、旧业务类型/表与字节码依赖检查；本轮确实拒绝保留的旧executable，没有新产物通过证据。宿主32项错误归属或旧模型检查随实现退役，不计通过；业务行为的归属、已有覆盖与未完成门已记入插件设计。插件当前4项模型、7项变更、12项存储检查在H2通过，包含新增内置外键与删除/创建并发；没有消费未发布宿主产物。

普通pending client接入前置冲突已在宿主源码修复：新增标准pending登记只读查询，生产authorize和说明渲染使用只读consent预览；应用支持须先由插件登记，最终绑定、token和refresh仍只接受已完成确认的有效client。预览/批准之间撤销支持时返回OAuth错误，不绑定凭据。插件取得正式宿主输入后仍须实现pending登记接线，root生产OAuth helper现有“DCR→登记→重新登录→consent”顺序保留，未用模拟结果证明真实组合通过。

本轮重新核对环境：Docker socket访问仍被拒绝，GitHub API仍无法连接，不能执行数据库容器、镜像发布和CI核验。真实数据库、完整构建、HTTP/浏览器和最终产物门未通过之前不得发布；随后仍按正式宿主→正式插件→root完整new-install顺序交付。

进一步诊断覆盖40补丁影响的全部140份主Java源码和82份测试源码，均编译通过。主源码涵盖core24、jdbc7、queue1、webserver108；只启用Lombok，没有生成Micronaut bean/index或执行JUnit，不能扩大解释为完整宿主构建通过。再次尝试项目Gradle9.7.1的`:webserver:compileTestJava`，在创建`FileLockContentionHandler`时因socket权限被拒绝而终止，未进入任务。日志为同审查目录的`all-patched-main-compile.log`、`all-patched-test-compile.log`和`full-gradle-compile-attempt.log`。

本轮证据在 `.work/application-group-ownership-review/pending-consent-replay-tests.log`、`pending-protocol-replay-tests.log`、`pending-consent-source-audit.log`、`pending-consent-replay.log`、`current-docker-access.log` 和 `current-github-access.log`；原始树为 `kestra-overlay/.work/application-group-pending-consent-replay`。旧executable拒绝证据仍保留在同目录。三仓尚未收口，未执行项不计通过，不沿用旧CI或旧产物替代最终提交证据。

## 当前最高优先差异：业务归属纠正

维护者最新边界明确 plugin 负责应用组、scope、支持、用户授予、管理与存储，overlay 只提供公共机制和激活点。前序候选曾把 `JdbcApplicationDirectoryV1`、组 CRUD、内置/退役表和组初始化 CLI 放在 overlay，属于主控沿用旧实现的错误，现已从宿主候选移除。插件业务接线尚未完成；不能用源文件命名、宿主源码编译或纯探针通过替代最终业务验收。

纠正顺序与风险：P0 执行宿主pending consent阶段边界及生命周期的真实数据库/HTTP门，再完成正式宿主发布；P0 组CRUD、内置/退役、引用约束和初始化在plugin接线；P1 验证撤权、最后管理员、锁顺序、连接复用与回滚；P2 按正式输入完成独立插件发布和root组合验收。完整方案归所属仓文档：overlay `docs/r-oidc-server.md` 的职责纠正提案，plugin `docs/application-groups.md` 的职责迁移方案。禁止插件据未发布新 SPI 编译。

本轮已在插件新增纯业务 `ApplicationGroupDirectory` 模型，包含组、scope、应用支持、用户授予和不可变快照，未引入宿主 DTO、表或未发布 jar。仅使用 JDK 与现有 JUnit 编译并运行4项模型测试，通过稳定 key/元数据边界、支持与授予交集、重复/未定义引用拒绝及快照不可变检查。证据为 plugin `.integration/application-group-owned-model-compile.log` 和 `application-group-owned-model-tests.log`；不证明业务存储、初始化、最后管理员或真实协议适配已完成。

root 产物门现额外要求插件组业务模型、存储和初始化命令；新安装表门改为要求 `rbac_application_group_*`，并禁止宿主 `oidc_application_group_*` 业务表，防止再次接收错误归属组合。组存储已有内部候选，初始化命令和业务接线尚待实现，旧宿主组 CLI 调用也已改为插件目标入口；这些是待实现的新门，不是已有可运行产物。下方旧候选各阶段证据保留，但不代表最新职责和最终验收通过。

插件自有模型4项、业务变更7项、存储10项测试通过，未使用宿主 jar。覆盖稳定 key、应用支持与用户授予独立变更、所有应用释放后的受限删除、内置组固定、退役 ID 禁止复用、引用和 client 唯一性、并发、溢出回滚及撤权记录不一致失败关闭。存储测试已接入 PostgreSQL profile 和真实后端标记门；本轮实际执行 H2，不计 PostgreSQL 通过。原始日志复制到 `.work/application-group-ownership-review/plugin-owned-storage-compile.log` 和 `plugin-owned-storage-tests.log`。存储尚未接入管理 API、初始化 CLI、最后管理员和宿主协议投影；不证明完整插件构建通过。

宿主 `0370` 新增只读协议投影、事务内标准协议查询和身份生命周期 guard 契约，并实现不返回凭据的标准查询与统一安全锁。固定 BASE 的42补丁重放、65份相关主源码编译、投影5项纯契约与标准查询6项探针通过。新增职责边界门已接入宿主正式构建与本地 CI，并实际拒绝当前仍保留旧组业务和未迁移调用点的重放树；不能凭这些编译/探针通过发布。证据入口为 `.work/application-group-ownership-review/host-protocol-state-tests.log`、`host-protocol-state-replay.log` 和 `host-boundary-rejection.log`；设计和具体实现归宿主文档，不是 root 的业务实现。

本轮重新核对 Docker 与 GitHub 访问：Docker socket 连接被权限拒绝，`gh run list` 无法连接 `api.github.com`。当前会话仍受文件系统与网络限制，不能修改运行会话的启动参数，也不能自行提升权限。Git 元数据此前已确认不可写；三仓尚未提交或发布。禁止把旧 CI、离线定向测试或已有正式 jar 作为本轮最终提交证据。

状态：初始调查与持续实施记录。目标以 `docs/application-group-target-model.md` 和维护者本次裁决为准。下表保留首次调查时的源码差异；后续状态按日期记录，不得将初始差异当作当前发布事实。发布输入和历史验收不能证明新模型已实现。

## 当前未发布变更核对（2026-10-21）

- 实际环境为 Darwin，三仓 HEAD 分别为根仓 `3b51ebb`、overlay `d50199d`、plugin `d74488c`，均存在未提交修改。本次没有覆盖用户备份。
- overlay 候选已从 scope DTO 删除 `active/resourceIntents/managementIntents`，保留稳定标识、名称、说明和修订；`scripts/local-ci.sh` 的现存日志末尾为 `ALL GREEN`，本次补丁结构门重新运行结果为 `PASS=15 FAIL=0`。证据分别为 `kestra-overlay/.work/application-group-scope-local-ci.log` 与 `kestra-overlay/.work/application-group-scope-structure.log`。候选尚未提交、发布。
- plugin 候选新增独立 `ScopeCatalog/DirectoryScope` 目录投影，不再用空 grants 的实际策略对象表示目录角色。实际策略仍拒绝空权限；目录名称和说明不授予资源动作。相关独立 Java 测试实际执行 `38/38`，无失败；覆盖目录名称及修订变化、未声明的应用内部映射保持无授权、未知 scope 整体拒绝、实际策略的 namespace/动作限制和管理权限。另有存储管理测试 `7/7`，覆盖普通保存、并发修订冲突和最后管理员保护。证据为 `.work/application-group-scope-review/application-group-policy-tests.log` 与同目录 `application-group-policy-management-tests.log`。这些检查使用已发布宿主输入（`host-provenance.json` 与实际 jar hash 一致），不代表完整插件构建、插件 CI 或 Compose 验收。
- plugin 候选已删除恢复 HTTP 路由、专用授权方法、整组覆盖存储入口、UI 恢复组件、标签、跳转和 13 语言恢复文案。策略授权不再把插件保存的目录修订与当前目录锁死；宿主可信身份修订与撤权校验仍保留。scope API/UI 输入已收窄到标识、名称、说明。UI 逻辑 `36/36`、公开 SDK 翻译检查与 UI 构建通过；相关日志已保存到同一证据目录。5 项旧 UI 恢复组件/helper 测试随已移除行为删除，不计为跳过或通过；Java 目录旧意图测试由独立目录模型测试取代。真实管理 HTTP 与浏览器组合仍未验证。
- 前序曾用未发布候选宿主 jar 编译插件，该结果不作为交付证据。正式插件仍必须等待宿主 CI 及正式镜像，再从固定 digest 提取输入并完整编译和验证。
- 当前执行沙箱拒绝写入 `.git/modules/kestra-overlay/index.lock`，所以本次提交未形成；访问 GitHub 与本机代理连接被拒，Docker socket 也被拒。不得将这些未执行门标为通过，也不得重复触发旧提交 CI 代替新提交证据。本次未创建 Compose 资源，既有资源状态因 socket 权限无法重新核对。
- plugin 策略 schema 已删除旧 `directoryRevision` 字段，API 与解析器拒绝旧字段；身份新鲜度与目录分页仍保留其独立目录修订。应用组卡片不再合并策略记录，scope 表格只展示标识、角色名称、说明；已移除默认操作列及普通应用表单的首方 UI 标志。旧身份目录、本地绑定、分开保存翻译键已删除。
- Kestra 实际权限表单与 API 均已迁入配置所标识的具体应用：`application-groups/{id}/applications/{clientKey}/runtime-permissions`。API 对目标组、当前应用及 READ/MANAGE 分别校验；GET 只返回目标策略，写入只返回修订回执。旧全局 `/policy`、策略 `/projects`、`roles/bindings/role-mappings` 处理器已删除，无兼容入口；scope 策略体使用 `scopeKey`，旧 `name/id/directoryRevision` 输入拒绝。Java 控制器定向 `13/13`，UI 逻辑 `38/38` 与构建通过。包含无 READ 的合法写入且无策略泄露、只读拒绝全部写操作、错误应用/关闭功能/缺配置无副作用，以及精确响应目标与原型属性检查。证据为同一目录 `application-group-controller-tests.log`、`application-group-ui-logic.log`、`application-group-ui-build.log`；未访问真实 HTTP 或浏览器。
- 组目录 API/UI 路径已迁移至 `application-groups`，成员使用 `applications`，用户授予使用 `scope-grants`；旧 `/identity/projects` 注册已删除，旧 UI 页面路径不会自动转入新入口。scope 输入已使用 `key/name/description`，响应为插件 `ApplicationGroupScope` DTO 的 `applicationGroupId/key/name/description/revision`，拒绝旧字段、改 key 请求、错误组和错误 key 的宿主投影。宿主 SPI 中的 `projectId/scope` 仍未改名，当前适配并不证明宿主目标模型完成。
- UI 模块已改为 `application-group-model.js` 与 `ApplicationGroupList.vue`，无旧模块别名。修复声明新增仍要求 `scope.active` 的残留：当前定义、应用支持登记、尚无声明的合法 key 才可新增。最终本轮 Java 控制器定向 `14/14`、UI 逻辑 `39/39`、翻译检查和 UI 构建通过；其他定向仍为策略 `38/38`、存储 `7/7`。证据仍位于 `.work/application-group-scope-review/`，不是完整插件 CI 或真实 HTTP、浏览器验收。
- 成员和授予公开字段已移除 project 命名：应用使用 `supportedScopeKeys`，用户授予使用 `scopeKeys`，响应均使用 `applicationGroupId`。详情校验精确目标，用户授予额外校验 issuer。普通 API 不接受首方标志；新增成员使用 false，更新由目录适配器保留现有宿主标志。旧字段拒绝测试与投影测试已执行；适配器保留标志新增测试仅有源码，完整执行仍待匹配宿主正式发布，不计通过。
- 本轮控制器 Java 层定向 `16/16`、UI 逻辑 `39/39`、翻译检查和 UI 构建通过，策略及存储仍为 `38/38`、`7/7`；证据保存于同一 `.work` 目录。控制器模拟宿主目录，未验证真实 HTTP、签名身份、CSRF 或完整目录适配器，不替代最终发布门。
- overlay `0360/0363` 已加入显式 `builtInApplicationGroupId` 安装计划字段、审批 hash 绑定、安装记录非空外键、只读 ID 查询及受限组删除候选。内置删除拒绝；其他组须无 scope、应用和用户授予引用，且修订精确匹配。41 个补丁已从固定 BASE 顺序重放，结构 `15/15`、计划测试 `4/4`、相关源码和数据库测试源码编译通过。数据库持久化/删除/并发、完整本地 CI、正式 CI 和镜像尚未验证；旧 scope 候选的完整本地 CI 不能证明新候选。证据在 overlay `.work/application-group-builtin-*.log`，插件不得以该候选 jar 编译正式产物。
- 插件策略 JSON 集合已改为 `applicationGroups`、管理目标为 `applicationGroupIds`，旧字段严格拒绝；Java 值类型改为 `ProjectPolicy.ApplicationGroup`，未保留旧值类型。schemaVersion 暂为 2，不将此变更算作历史 schema1 迁移验收。删除普通组后的旧内部策略和管理引用不再阻塞其他组编辑，也不保留管理授权；仅原样保留或撤除旧引用，新无效目标拒绝。新增控制器测试验证真实策略存储结果，当前定向为控制器 `17/17`、策略 `38/38`、存储 `7/7`、UI 逻辑 `39/39` 与构建通过；Docker socket 复核仍被权限拒绝，数据库与真实删除组合尚未运行。
- 后续插件内部命名已改为 `applicationgroup` 包及 `ApplicationGroupPolicy/Parser/Authorization/PolicyBoundary/ManagementSafety` 等核心类型；服务、配置、存储、写入和 CLI 也改为 `ApplicationGroup*`，无旧类型转发。值类型现为 `ApplicationGroupPolicy.ApplicationGroup`，上一条记录的是该阶段的中间名称。验收脚本同步测试完整名称。新安装表已改为 `rbac_application_group_policy_head/snapshot`，空库新表创建和 JSON 持久化 H2 测试 `1/1` 通过；原定向策略 `38/38`、管理存储 `7/7`、控制器 `17/17` 仍通过。正式 clean 编译、旧类排除、完整插件 CI 和 PostgreSQL 仍待验证。
- overlay 当前命名候选已将公开 `Project/ProjectInput` 改为 `ApplicationGroup/ApplicationGroupInput`，身份字段为 `applicationGroupId/applicationGroupScopes`，成员支持为 `supportedScopeKeys`，scope 定义和输入为 `key/name/description`。快照、计划字段及 `oidc_application_group_state/bootstrap/invalidation` 表同步；内部包为 `oidc.applicationgroups`。从固定 BASE 顺序重放 41 补丁和结构门通过，60 份相关主源码编译、纯契约与计划测试 `16/16` 通过；数据库及登录集成测试源码编译通过但未运行。当前验证树是 overlay `.work/application-group-naming-replay-3`，旧 `.work/application-group-model-dev` 保留但命名已不匹配，不能覆盖最新补丁。证据为 overlay `.work/application-group-naming-*.log`。
- 此宿主候选尚未发布。插件仍固定旧正式宿主 digest，当前 Java 适配代码仍使用该发布 SPI 的旧访问器；以上插件定向结果不能证明新宿主兼容。必须先完成宿主完整测试、正式 CI 和镜像发布，再以其固定 digest 运行插件 `prepare-host.sh`、适配新 SPI、clean 编译和独立 CI，最后根仓验证新组合；不得用本地宿主候选 jar 编译插件交付。
- 删除安全复核发现组 ID 复用会重置版本，可能在后续操作中重新匹配旧凭据。主控裁决组 ID 按安装生命周期唯一，overlay 候选新增事务内 `oidc_application_group_retired` 记录，创建同时检查现存与退役 ID；被拒删除不写入，内置组始终拒绝。创建/更新公开方法补齐为 `createApplicationGroup/updateApplicationGroup`，无旧别名。本次验证树为 overlay `.work/application-group-retirement-replay`：41 补丁重放、60 份主源码编译、纯契约 `16/16` 与结构门通过；20 项目录 PostgreSQL 用例及登录集成仅源码编译，未运行，不能沿用 naming-replay-3 或旧数据库结果。Docker socket 复核仍被权限拒绝，证据在 `.work/application-group-retirement-*.log`。
- 已修正目标文档把“多应用组”误列为延期的冲突：当前新增组仍使用真正单一 issuer，仅多 issuer 单独延期。组 ID 退役及普通组受限删除的授权裁决同步到 `docs/application-group-target-model.md`；该裁决不是数据库验收通过声明。
- 插件实际策略入口复核后补上“当前应用确实登记为目标组成员”的检查。配置 client ID 不能单独证明成员关系；通过公开目录适配器在当前组快照修订读取精确成员，核对组、client 和成员版本。普通成员不需首方标志；缺登记或错误返回值拒绝且策略存储不变。允许的目录调用仅为成员 FIND，不授予目录写入权。控制器 Java 层定向现为 `18/18`，策略 `38/38`、管理存储 `7/7`、新表 H2 `1/1` 仍通过，未作为新宿主兼容、真实 HTTP 或并发验收证据。
- 宿主公开授权码绑定和 token/claim/audience 方法也已去除旧 Project 命名；发布检查器同步新类名。最新验证树为 overlay `.work/application-group-token-contract-replay`：重放41、主源码编译60、纯契约16项通过，额外身份/V2/MCP异步撤权13项实际通过。18个必需测试类的源码计数静态核对通过，但不代表数据库套件执行；相关证据按 `docs/r-oidc-server.md` 入口保存。完整 Gradle 编译尝试先遇用户目录锁权限，工作区缓存方案仍被本机锁协调 socket 权限拒绝，日志保留，未宣称全量构建通过。数据库、正式CI及镜像没有新增通过证据。
- 根仓验收输入开始同步目标模型：策略集合/目标字段改为 `applicationGroups/applicationGroupIds`，移除策略目录修订及组级权限意图；安装计划使用新组快照、scope key、应用支持字段与显式内置组 ID。默认驱动更新 CLI 包名和策略命令名，安全无副作用快照增加内置登记、退役 ID 和声明表，并使用新表名。输入形状检查生成19个scope、56个REST探针、13个测试账号且通过；仅检查数据生成，未连接应用或数据库。
- 新产物预检模块 `scripts/application-group-artifact-contract.mjs` 已接入真实 jar 的 artifact-inputs 阶段及最终报告检查器，并纳入执行源码 hash。要求12个新核心类、无旧核心类/包和重复类；以本地保留旧正式 jar（SHA-256 `e344b7e53dab54aa021596922a732cf336019178218570515c7bb91bcaaf5b92`）验证确实拒绝，混合模型/重复类拒绝检查也通过。尚无新正式 jar 的通过证据，不能用该检查推断运行兼容性。证据为 `.work/application-group-root-input-review/input-audit.log` 和 `artifact-preflight.log`。根仓旧恢复 helper、管理/UI调用和真实断言仍须全面替换，当前不能执行或宣称新模型矩阵通过；legacy-migration 仍单独保留，不记通过。
- 核心管理 helper 现为 `ApplicationGroupManagement`，删除 `reconcile/mutateIdentity` 和完整策略恢复回调，不提供旧 helper 别名。`mutateDirectory` 写入后只重新登录、读取实际组和核对签名身份 epoch；`saveRuntimeScope/updateRuntimeAudiences` 使用具体应用实际策略 API、强 If-Match、最小回执及独立读取验证，不因目录修订自动重存策略。OAuth 验证 helper 和报告身份字段改为 `applicationGroupId/applicationGroupScopes`，仍先验签和精确核对 issuer、client、audience，再读组 claim。新安装 MCP 撤权改为独立的应用实际策略、指定应用支持登记、用户授予撤销，禁止再停用组 scope。对应默认检查 ID 同步；数量仍为11项，不表示运行通过。
- 内存请求轨迹检查已验证目录写入不触发策略保存、实际策略精确改动且其他 scope 保留、旧路径/helper/恢复回调拒绝；结果为 `.work/application-group-root-input-review/management-helper-audit.log`。首次检查发现 `/policy` 旧路径未被本地防护拒绝，失败日志保留为 `management-helper-audit-failed.log`，修正后重跑通过。此检查模拟 OAuth 与 HTTP，不证明真实登录或授权。真实 UI 仍有旧恢复编辑器、暂存映射及旧路径，安全用例和历史迁移适配也未完成；legacy-migration 的旧恢复回调不再被默认 helper 接受，不能把未运行历史流程计为通过。
- UI 数据准备源码已移除恢复暂存 Map 和组级意图上界：scope 仅 `key/name/description`，实际策略单独通过应用 API 保存并核对；新建组前后检查全局策略修订及当前应用策略未变，避免目录创建暗中创建实际策略。成员、授予和声明调用已切换新路径/字段，不操作首方标志。筛选配置使用应用组 ID 和 scope key；26组、28scope、26应用、26用户及4组筛选计划的生成检查通过，未实际创建服务端数据。UI namespace 移至 `scope.acceptance.ui.*`，使业务拒绝写入纳入默认副作用观察域；此项修正不作为已经观察到真实无副作用的证据。日志为 `.work/application-group-root-input-review/ui-preparation-plan.log`。
- 根仓安全源码已替换 `reconciliation-complete-project-atomic`：新增元数据与实际策略独立检查，允许修改角色名称和说明，核对实际策略与修订不变、原有资源允许/拒绝不变，拒绝改 key、重复名称及仍有引用的 scope 删除。最后管理员用例改从实际策略读取管理 grant，不再从组元数据意图推断；旧用户授予字段改为 `scopeKeys`。新建空组不自动创建策略、未登记应用的组不能配置 Kestra 策略，清理要求真实空组删除，不保留旧“完整恢复/停用替代删除”流程。这些用例尚未运行，不能计为安全通过。
- 跨 scope 管理用例源码改为当前应用上下文：同一账号有当前应用策略 READ、A 业务范围 UPDATE、B 范围 READ 及另一组的管理 grant；核对 A 真实写入/保存、B 读取、实际列表及总数只覆盖精确 A/B，拒绝 B 业务写入、当前应用策略写入和未接入另一组的策略创建。使用已有范围外真实记录验证拒绝，拒绝前后检查完整安全/业务快照；临时策略、支持登记、声明、授予、scope 和普通组按独立 API 清理，不再为当前应用未加入的组建立旧式策略。此替换保留跨 scope 不得拼接动作和目标的拒绝门，不把旧模型的 B 组策略写入当作新能力。
- 跨租户拒绝用例不再读取旧 `projection.project` 或以无效空体发请求；先实际允许并恢复 scope 描述字段，再向错误租户发送有效策略体。账号资料及认证方式稳定字段已纳入安全快照，仅排除正常登录时间，凭据内容只在数据库内聚合哈希、不写入报告。旧角色/绑定/全局策略路径必须 403/404 且无副作用，不再接受 410 兼容处理器。
- 插件旧 schema1 建表 bean 新增 RBAC 开启、应用组关闭条件；Java 编译及原定向策略38、存储管理7、控制器18、新表H2一项仍通过，但未验证 Micronaut 条件元数据生成或实际建表行为。根仓新增 `new-install-storage-contract` 实际 SQL 表集合门并纳入最终报告，要求七个新模型表及零旧项目/schema1 策略表。合成表名集合的拒绝检查、15个安全计划 ID 与默认清单一致、14项历史排除未计通过的静态核对通过，证据为 `.work/application-group-root-input-review/storage-and-security-plan-audit.log`。第一次核对发现旧跨 scope 响应字段，失败日志保留为 `storage-and-security-plan-audit-unfinished.log`；源码重构后重跑通过。未观察真实数据库，未运行安全矩阵。
- 错误应用组用例源码已移除完整目录权限意图与旧 `/identity/projects` 依赖：先在当前组取得真实签名 token，保留工具可见、工具调用成功及数据库执行记录基线；再以同一 issuer、相同 audience、同名 scope，在另一组登记普通客户端和用户授予后取得另一合法 token。显式核对组 ID 与 client ID 不同、scope/protocol/audience 相同，另一组元数据不改变当前应用策略，并要求其 list/call 拒绝或空可见且无安全/业务副作用，当前组仍可见工具。临时声明、成员、授予、scope 和普通组通过独立 API 删除，不再停用保留旧“项目”。此真实 OAuth/MCP 用例尚未执行；默认检查 ID 已改为 `wrong-application-group`。
- 核心 helper 新增普通测试应用清理：先删声明，在移除最后一个已登记测试客户端前显式恢复本测试此前保存的 audience 设置，再删成员并重新登录。若其他测试应用仍在，则不重写 audience；不改 grants，也不得移除当前登录应用。该行为是验收数据清理，不是运行时从声明副本推导资源权限。两个内存场景均通过，使用非空资源 grants 检查保留，日志为 `.work/application-group-root-input-review/ordinary-client-cleanup-audit.log`；真实 API 和数据库未验证。
- 尚未创建的新安装测试角色 key、名称和说明已去除旧 local/project 用户术语，明确应用组管理员、Kestra 实际策略管理员及独立 MCP 撤权角色；没有执行已存在 scope 的改 key 或改名操作。当前输入与清单核对通过：19个scope、56个资源探针、15个安全计划、11个MCP计划、14个历史排除，均未记为运行通过。日志为 `.work/application-group-root-input-review/current-input-plan-audit.log`。真实浏览器、旧恢复编辑器用例、目标管理 UI、最终语言目录 hash、正式产物兼容和完整矩阵仍未收口。
- 公共浏览器用例源码已删除目录写入后的完整恢复分支和旧恢复页面专用诊断例外。写入前通过同 cookie 捕获实际策略，旧身份失效后真实重新登录，再核对策略内容与修订未变，并记录 `directory-mutation-no-policy-rewrite`；不得出现旧恢复 capability。实际策略目标为显式当前应用，读取校验组及 client；原组 scope 详情中的实际编辑改为当前应用详情选择 scope、先断言只读再显式编辑。定位来自候选源码属性，尚未核对真实 DOM，不能称作浏览器验证通过。
- 旧“未知本地绑定必须拒绝”UI 用例已替换为 `ui-scope-registration-no-runtime-grant`：真实表单新增元数据 scope，独立核对实际策略、应用支持和用户授予未变，再通过 UI 删除未使用 scope。成员及授予恢复体使用新字段且不含首方标志；诊断异常只对应具体新请求路径。目录保存成功以通知和重新登录入口为证据，不再要求已从产品删除的原始保存 JSON 面板。
- 13 语言目标文案改为应用、scope、scope 授予和通用保存；删除13个旧翻译源码 hash，不将过时 hash 写为新目录审核证据。运行绑定由父验收报告的正式 image/jar hash 和实际渲染断言提供，当前仅是目标文案清单。源码/输入核对保留13语言、4主题、52行计划，移除旧恢复路线和旧全局策略包装，日志为 `.work/application-group-root-input-review/ui-browser-contract-source-audit.log`，其中 `actualDomVerified=false`、`realBrowserExecuted=false`。目标管理专用 UI 文件及真实页面样式、筛选、键盘、窄屏、语言和完整矩阵仍待验证，未降低任何必需门。
- 公共浏览器用例再次核对并修正残留：scope 详情只要求组元数据，不再要求同页实际 grant 编辑器；详情 URI 对 scope key 使用普通编码，非 scope 的 opaque 标识仍使用其既有编码；初始语言页进入新应用组入口。并发 API 写入前标记需要恢复，失败清理先走生产登录，再为目录恢复单独捕获实际策略基线，避免空基线或旧身份造成误判。
- 浏览器诊断分类已提取为同一个公共函数，在主流程结束和清理结束分别执行；清理阶段的新 console/page/request 错误不再只收集不判定。清理登录失败、恢复失败、诊断失败均独立记失败，不能把原错误覆盖为成功。源码及输入核对通过，日志为 `.work/application-group-root-input-review/ui-cleanup-source-audit.log`；第一次临时核对脚本的 `index/indexOf` 笔误日志保留为 `ui-cleanup-source-audit-runner-error.log`，修正后重跑，未改变产品断言以获得通过。实际浏览器和清理行为尚未执行，不能以该静态结果宣称控制台无错误或无副作用。
- 目标 UI 模块改为 `runTargetGroupBrowser`，删除未参与两项现有检查的旧目标策略创建、恢复 helper 和停用保留清理。仍要求声明元数据 CRUD、实际 UI cookie 撤权两项：声明检查新增真正的额外权限 key/name UI 操作，并核对改名称、新增、删除、重建及失败清理不改实际策略；控制数据初始一个权限，清理恢复全部原权限。撤权用户在创建后立即跟踪，使用新 `scopeKeys`、明确准备的参考 scope/namespace，真实列表必须仅含该范围；拒绝只接受401/403，不把网络状态0当授权成功。
- 目标 UI 同 cookie 请求现记录 URL、页面代次和 documentId，失败也保留来源；native 保存仍按发起文档和精确 method/URL 等待响应。目标模块清理后额外分类新诊断事件，仅允许具体记录的预期拒绝、与对应响应同 requestId/文档的 console 错误、以及有文档切换证据的指定导航中止；其他错误令清理和目标验收失败，不再漏过后半程 console/page/request 错误。源码与数据清单核对通过，证据为 `.work/application-group-root-input-review/target-ui-source-audit.log`；实际DOM、候选CSS定位、真实OIDC、撤权时限和数据库无副作用未验证，不能将2项计划计为通过。
- 根仓真实执行 `blackbox-application-projects.mjs --static` 通过 source-inputs 和 shared-module-interface 两阶段，17个共享模块语法检查通过；报告保留 `mode=static`、`completed=false`、`notRun=154`、14项历史排除及 `containersCreated=false`。默认 blocker 文案不再把历史迁移或物理回滚列为交付条件，只有显式 legacy profile 才加入；真正完成时 blocker 必须为空，最终检查器验证该条件。实际调用最终检查器拒绝静态报告，错误为 `Acceptance did not complete`，不能将本次静态入口通过作为组合交付证据。报告、核对和拒绝日志分别为 `.work/application-group-root-input-review/static-driver-report.json`、`static-driver-audit.log`、`static-final-check-rejection.log`。
- 仍须完成全栈应用组命名（宿主 SPI/存储及插件少量内部标识）、内置组数据库及并发验收、正式 SPI 发布后插件的内置状态和删除 UI/API、真实删除后的跨组隔离验收、根仓安装计划新字段与旧恢复测试替换、管理 API/UI 其余适配，以及最终正式产物组合验收。下一步继续在所属仓移除旧模型行为；提交与发布须在实际权限允许后执行。

## 当前组合检查（2026-10-21）

- overlay `6a7184554bb9dde0b6f4c5ffb128e075025ee948` 的 CI `39481985700` 通过；镜像 digest 为 `sha256:3db0323ec0b949b13be33f3dacb504a4881d0316ad14d11d95da98724647cd8d`。
- plugin `ead09d675b4a1ea7423a5e55d143709fa203b974` 的 CI `39497274115` 通过；下载的 jar SHA-256 为 `dadebf3499a8b2027a4af3211bf677b4fe167498853b748cbe5dfc3289cc37dd`，provenance 指向上述宿主镜像。独立克隆按 README 运行构建命令，通过并产生同一 jar hash。
- 根仓隔离 `new-install` 使用上述正式输入，在本地开发模式下实际执行 REST `56/56`、MCP `11/11`、安全 `15/15`、UI `98/98`；失败、跳过和未运行均为零，历史迁移 14 项明确排除。故障注入后重启隔离宿主 JVM，核对仍可读；资源已按 Compose 项目清理。报告入口为 `.work/application-group-acceptance/local-run.log` 最后一轮首行指向的 `report.json`。该报告的 `nonFinal=true`、`completed=false`，不能替代根仓最终提交 CI。
- 当前组合仍是过渡模型。旧 `projects` API、应用组级 `resourceIntents/managementIntents`、全组 `reconciliation`、`applicationProjects` 策略字段和用户可见旧文案仍存在。现有矩阵保留了部分历史模型用例；全绿只证明该发布组合的已执行断言，不能宣称新目标模型全量交付。下一阶段必须先按 overlay 的“应用组管理授权边界提案”删除共享意图和全组恢复，发布宿主后再更新插件与本仓矩阵。

## 2026-10-21 阶段证据

> 后续组合诊断：正式旧镜像和 `860a12b` 插件产物的隔离 `new-install` 已通过首装、目录激活、声明初始化和 REST `56/56`。缺插件用例在生产登录流程出现循环；overlay 源码缺口已按宿主公开机制归因，`dd5f6c3` 修复候选在本地 CI 全链通过，正式 CI `39475687713` 尚在运行。之前 `0361458` 镜像不得充当该修复的验收输入。报告路径由 `.work/application-group-acceptance/local-run.log` 的首行指向，失败用例与已通过 REST 检查均保留。

> 修复发布更新：overlay `dd5f6c3a69e9081c7d0d60ebf4c8c67955d2de60` 的 CI `39475687713` 全部通过，镜像 digest 为 `sha256:b40482b44fb1af5902dd57985770411fe0be27ab567fc66a8de8419461becce5`。插件已将编译输入改为该正式镜像；提交 `7833ed6` 的独立本地检查通过、CI `39478808913` 运行中。根仓仍须用这对最终正式输入重测缺插件及其后续片段。

> 第二次组合诊断：使用上述正式输入再次通过 REST `56/56`，缺插件用例的 UI 登录回调后文档返回 401。失败已定位到 overlay 的 `OidcTrustedIdentity.validate`，它在零 scope 情况也要求声明提供者。宿主 `0362` 补丁已追加零 scope 验证分支和拒绝非空 scope 的定向测试；新 CI 与发布仍待执行，旧镜像不得作为修复证据。

> 第二次修复发布：overlay `6a7184554bb9dde0b6f4c5ffb128e075025ee948` 的 CI `39481985700` 全部通过，镜像 digest 为 `sha256:3db0323ec0b949b13be33f3dacb504a4881d0316ad14d11d95da98724647cd8d`；插件已将正式输入固定到该 digest，提交 `a792f1a` 的独立克隆构建通过，CI `39484521574` 运行中。缺插件回调与后续 UI/MCP 组合仍须复测。

> 第三次组合诊断：`a792f1a` 的 CI `39484521574` 已通过。隔离 `new-install` 的 REST `56/56`、MCP `11/11`、缺插件登录与无副作用拒绝、UI 测试数据准备均通过；本地 CI 浏览器首次因 `NODE_PATH` 未指向已安装 Playwright 停止。修正工具环境后，浏览器发现插件入口已改为卡片而旧断言仍定位表格。卡片筛选/分页已归插件仓修正，插件提交 `b220f86` 的独立克隆检查通过，CI `39491647145` 运行中；根仓共用浏览器断言已改用真实卡片 DOM，尚未完成真实浏览器重测。此阶段仍未证明新目标模型全量交付。

- 宿主 `036145814a0abf9eed6c43953bc75e213b879585` 的 CI `39453574911` 全部通过；已发布镜像为 `ghcr.io/ai-specs/kestra-overlay@sha256:f42f4bc98b419e59f165287ea460f0f9900a33ae76562784e9bbe2d5d6e11881`。已下载 `host-scoped-tests` 报告至 `.work/application-group-host-ci-0361458` 并执行报告数量检查。该版本只交付 scope 名称、受限删除、声明只读 SPI、新签名 claim 与部分复查，仍保留旧项目对象、应用组级意图和完整恢复机制。
- 插件 `09d1dfb47ab3761a9dcc250647eaa6ac4564b447` 的 CI `39466995207` 通过，产物 jar SHA-256 为 `a2a6d5c0b3d71d51984d3a1c6220139a22b5616b80ed43009d7397526a84cd9c`。已下载 `.work/application-group-plugin-ci-09d1`，核对宿主 provenance 与单元 `150/150`、PostgreSQL `37/37`；该提交漏跑新增声明表的 PostgreSQL 用例。修复门的插件提交 `4232bda` 已推送，其最终 CI 与产物仍须重新核对。根仓尚未运行新模型 Compose。UI 构建与 40 项旧逻辑测试通过，不作为新模型 UI 验收。
- 本地按上述正式镜像 digest 校验 OCI index、manifest 与全部层 SHA，并导入 Docker；标准 `prepare-host.sh` 从该 digest 拉取镜像和提取 jar 成功。独立克隆 `.work/application-group-plugin-independent` 从 `09d1dfb` 执行 README 构建入口，jar hash 与 CI 一致。新增声明表的 PostgreSQL `2/2` 已通过，单个带 owner label 的临时容器已清理。下文“核对基线”记录调查启动时状态，不是此刻的 HEAD。

## 核对基线

- 实际环境为 Darwin；根仓 `f269468`，领先 `origin/main` 三个提交；根仓仅有未跟踪的用户文件 `.env.bak-round-ap`，本次未读取其内容。
- overlay 为 `e10448596ca7fc4564be4621dd60757d6adcc31d`，与本地 `origin/main` 一致，工作树干净。
- plugin 为 `5607a17e4a37ae97224fd28fc29c02c67fa6568f`，领先本地 `origin/main` 一个文档提交，工作树干净。根仓 submodule 指向该提交；用户提供的 jar 对应旧提交 `7b163d5a6dd5121920ed2a2b18d9d9c243700f96`，不能视为新模型产物。
- 根仓最近可见成功 Compose CI 为 `39388109303`，对应 `fe59082`，不是当前 HEAD。`3360530` 对应 CI `39381943065` 失败。当前 HEAD 没有可用的最终成功 CI 证据；本报告未运行 Compose。
- `docs/application-group-target-model.md` 已存在，状态为当前实施规范。`docs/application-project-ui-terminology-optimization.md` 保留裁决和调查线索；plugin 的 `docs/application-projects.md` 与 `docs/application-project-implementation.md` 已标记为历史设计，不作为新目标。

## 目标、现状和所属仓

| 目标或检查项 | 当前源码证据与差异 | 所属仓、公开契约及验收门 |
|---|---|---|
| 全栈“应用组”名称 | overlay `patches/webserver/0360-application-project.patch` 的 `Project`、`projectId`，`0363-application-project.patch` 的 `oidc_project_state`；plugin `src/main/java/io/kestra/extensions/rbac/project/ProjectPolicy.java` 的 `applicationProjects`；root `docker-compose.yml` 与 `scripts/application-project-*.mjs` 均沿用 project。 | overlay 改公开身份契约、claim、持久化与配置；plugin 改策略/API/UI；root 改部署和测试。先冻结英文标识，再按宿主发布、插件发布、Compose 验收顺序实施；禁止旧别名。 |
| scope `key/name/description` | overlay `0360` 的 `ScopeDefinition` 只有 `scope`、`description`，没有独立 `name`；plugin `ProjectPolicy.ScopeDefinition` 只有 `description`、`enabled` 和 grants；UI `App.vue` 以 `scope` 原值编辑。稳定 key 已有近似字段，但目标三字段不存在。 | scope 业务语义与管理 UI 归 plugin；跨应用共享登记及签发所需公开目录字段归 overlay 最小契约。测试创建、读取、唯一性、key 不可改、name/description 的已裁决修改规则、token 只使用 key。 |
| 应用支持 scope 登记 | overlay `0360` 的 `ClientMembership.allowedProjectScopes` 和 `0363` 的写入/验证已经记录 client 范围；`0362` 签发检查与用户授予交集。它仍与当前旧目录和 first-party 规则耦合，不能直接等同目标的应用主动声明。 | plugin 负责应用页业务和登记接口；overlay 负责签发端消费已发布的支持范围。测试应用新增/移除支持、申请范围、撤权与 refresh；正式镜像先发布。 |
| 应用权限声明元数据 | 现有 `allowedProjectScopes` 只是字符串集合；overlay `ScopeDefinition.resourceIntents/managementIntents` 和 plugin 完整 grants 是旧授权/上界模型。未发现按应用、scope、权限 `key/name` 的独立 CRUD 模型。 | plugin 负责元数据模型、存储、API、应用页 CRUD 与展示；若签发和授权页需跨进程读取，overlay 只新增最小公开消费机制。测试 CRUD、授权页可读名称、支持范围变化；证明元数据不驱动应用运行时资源授权。 |
| 用户 scope 授予 | overlay `0360` 的 `SubjectAssignment.projectScopes`、`0363` 的 replace/revoke 与 `0362` 的交集逻辑已存在，但仍使用 project 字段。plugin `ui/src/App.vue` 的 assignments 页代理共享目录。 | overlay 维护可信身份与签发/撤权公开机制；plugin 管理应用组内授予 UI/API。测试真实账号登录、`应用支持 ∩ 用户授予 ∩ 请求`、撤权、refresh、零授权及拒绝无副作用。 |
| 运行时权限事实来源 | plugin `ProjectTypedPolicy.java` 读取 `ProjectPolicy` 中完整 grants 并调用 `ProjectAuthorization`；overlay `0362` 校验目录 scope/意图。当前资源授权依赖插件策略，不依赖尚不存在的应用权限声明副本。旧 shared intent 上界、目录版本联锁与新元数据定位冲突。 | 当前 Kestra 应用运行时事实来源尚待维护者裁决。plugin 必须明确内部策略与声明副本的分界；overlay 只保留实际需要的可信身份机制。测试更改声明元数据不会悄悄更改资源权限；资源允许/拒绝仍按已裁决事实来源。 |
| issuer、应用组 claim、audience | overlay `0362` 的签名身份 claim 为 `kestra_project_v1`，内有 `project_id`、`project_scopes`、`client_id`；校验 `configuration.getIssuer()` 与 `project.issuer()`。`0363` 使用单一 OIDC 配置 issuer 并保存项目 issuer。plugin `ProjectTypedPolicy.java` 消费可信 `identity.issuer()`、`projectId()`、audiences。共享端点和精确 issuer 方向有基础，但 claim 和模型仍是 project，项目自身 issuer 字段需收敛。 | overlay 改签发和验证的应用组 claim，保持共享 discovery/authorization/token 与标准 `iss` 精确校验；plugin 只消费发布的可信契约。安全测试签名、错 issuer/audience/client/应用组、旧 claim 拒绝、refresh；root 用正式组合复测。多 issuer 不在本轮。 |
| scope 删除约束 | overlay `0363` 提供 create/update scope，公开接口未见 deleteScope；`ClientMembership.allowedProjectScopes` 可表达使用关系，但没有“全部应用登记不再使用才可删除”的端点与冲突检查。 | overlay 的共享目录持久化/公开操作须实现原子删除检查；plugin 管理 UI/API 暴露受限删除。测试有任一应用登记时拒绝且状态不变、全部登记退出后允许、并发和旧 token 撤权。用户授予的处理仍待裁决。 |
| 首个内置应用组不可删除 | 目前未见项目删除 API；这是功能缺省，未见明确的内置识别与服务端不可删除约束。`firstPartyUi` 是 client 标记，不等同内置应用组。 | overlay 的共享目录约束，plugin 显示内置状态；测试首个组删除始终被拒且数据库不变，其他组行为按已裁决需求。内置识别方法待裁决。 |
| 卡片、只读详情、显式编辑 | plugin `ui/src/ProjectList.vue` 是表格，固定“操作”列和编辑按钮；`ui/src/App.vue` 的 overview 直接展示可编辑表单，未区分进入详情与点击编辑。 | plugin UI/API 区分 READ/MANAGE；root 真实浏览器覆盖卡片点击、键盘、只读、编辑/取消/保存、只读账号、主题/语言/窄屏和存储结果。 |
| 旧术语与流程 | plugin `ui/src/App.vue` 的 `independentSaves` 横幅、`localStatus` 列、`identityDirectory`、`localPolicy` 与 reconciliation 页仍可达；`ui/src/translations/*.json` 包含旧文案。plugin 管理路由仍有 `/projects/{id}/reconciliation`。root UI 测试仍执行完整恢复。 | plugin 删除目标用户概念并调整 API/UI；overlay 检查旧全组 revision/意图上界机制的必要性；root 替换测试行为。保留并发和撤权安全，不把旧恢复改个名称继续提供。 |
| 默认验收 profile | root `scripts/application-project-integration-cases.mjs` 与 `check-application-project-report.mjs` 已区分 `new-install` 和 `legacy-migration`，后者 14 项不计入默认结果。当前矩阵仅证明旧模型。 | root 改成目标模型测试并保持 profile 隔离；正式发布输入下运行 REST、MCP、安全、撤权、refresh、无副作用、UI、缺插件、关闭功能；只在显式 `legacy-migration` 运行旧 schema1/物理回滚。 |

## 实施方案与风险顺序

1. **已裁决阻塞项。** 维护者授权主控裁决；英文目标标识、Kestra 运行时权限事实来源、范围外 scope 整体拒绝，以及内置识别、first-party 标记与字段规则已写入 `docs/application-group-target-model.md`。实施须以这些冻结规则为准。
2. **先冻结公开宿主边界。** 对照现有 OIDC 和目录机制，明确共享身份/签发端所需的最小公开契约及实际失败路径；若需 overlay 修改，先在所属能力文档提出未发布扩展点并完成宿主独立测试和正式镜像发布。最高风险是签发、撤权、issuer/audience 与旧 claim 混用。
3. **再重构插件模型与管理面。** 将应用组 scope、用户授予、应用支持登记、应用权限声明副本和 Kestra 实际资源策略分开；实现独立 API/UI 和受限删除。高风险是把声明副本误当授权事实、跨 scope 拼接、旧目录修订恢复流程残留。
4. **最后更新根仓组合。** 选正式镜像与独立发布 jar，先本地 `new-install` 全矩阵，再触发最终提交 CI 并下载报告；旧迁移只在显式 profile 运行。UI 与实际请求结果、拒绝副作用、缺插件和关闭功能均须核对。

首次调查已完成差异与实施排序。当前已有部分正式机制和后续未发布候选，完整目标模型及其最终验收尚未通过；不得把阶段测试结果作为三个项目的最终交付。

## 2026-10-22 宿主 KsButton link 组合缺陷（插件已兜底）

`@kestra-io/design-system` 的 `KsButton` 在 `type="primary"` 与 `link` 组合下，
`--kel-button-text-color` 先被 primary 覆盖为白色，`is-link` 的透明背景规则随后生效，
亮色主题下渲染为白字白底不可读（实测 `--kel-button-text-color: #fff`、背景继承行背景）。
插件已在 `style.css` 以 `.rbac-page .kel-button.is-link { color: var(--ks-text-link) }`
兜底并通过明暗双主题验证；该组合缺陷属宿主组件，建议向上游或 overlay 报修，修复后
可移除兜底。


## 2026-11-15 P6：AI 与 MCP 长会话专项（本地通过，最终CI须独立审计）

正式输入沿用 P5：宿主 `109d940`、插件 `1ea01c9`；P5 根仓成功 CI
`43693099900` 只证明 P5，不作为 P6 成功证据。P6 初始本地运行失败，
原临时目录已不可获取；现重新运行并持续保存完整报告，不将原运行计为通过。

| 需求 | 目标行为与当前差异 | 所属仓及正式输入 | 必须验证 | 发布门与状态 |
| --- | --- | --- | --- | --- |
| SA-06 / AI 能力边界 | 不能用普通账号的403推断provider未配置；不能把源码存在写成AI已支持。运行时configs公开是否已注册provider service；AI控制器当前走通用SYSTEM操作。全403不计为provider分支执行。 | root生产组合；宿主与插件沿用P5正式版本 | 实际生产登录读取provider状态；管理与只读账号分别创建、读取、chat、批准、拒绝、重复确认；两张AI表及全局执行表周期采样存在性、计数与内容摘要，失败仍留证；执行、队列、存储持续无副作用 | 本地12次拒绝、7份专项采样通过；未触达provider分支。最终CI按本提交报告独立审计。已配置provider后的chat/工具写入能力未在默认无provider组合激活，不计通过 |
| SA-06 / MCP 等待中撤权 | 现有生产11项覆盖同session撤权后的新请求、refresh与缺插件；不能替代已提交工具等待输出期间撤权。宿主独立异步探针是机制证据。 | root负责真实生产链；overlay负责独立机制；plugin负责策略 | 工具允许提交、真实等待状态、等待期间正式管理API撤权、输出拒绝、同session与重连拒绝、恢复允许、取消与资源释放；观察实际执行及副作用 | 新增在途撤权与允许长等待实际通过，12项MCP及9个session清理通过；最终CI仍须下载审计 |

默认仅一套验收Compose和一个PostgreSQL；保护用户的未跟踪
`docker-compose.override.yml`。P6正式提交、本地完整组合、成功CI及下载审计
全部取得后，才能将本节改为已交付。

P2 本轮组合（2026-11-29）：提交14c73b4的完整模式A/B24个生产用例全部通过，
容器、卷和网络清理通过；最终reader曾错误要求首次表单结果出现在恢复区域。
修正为复用已有类型化可见结果校验后，主控对原始保留24份证据重新独立验证通过；
原始runner报告的final-report-validation失败保持不改。最终提交仍需CI完整重跑，
不得用内存复核结果冒称最终提交runner已通过。AMIS77ebd89的CI46225647730及发布
46226606503成功，真实下载/OCI预备器审计通过。P3/P4仍未交付。

P2 最终交付核验（2026-11-30）：root03f6fafd221127c42596fa799813108e54cb681e，
CI46306063278三任务全部success。主控实际下载全部6份artifact，head_sha均匹配，
P1/P2独立reader对下载证据复跑通过。P0 44、P1 24、P2 24；Compose REST矩阵56、
checks147、UI88、stages22；升级A/B各19阶段，均无失败/跳过/未运行。
14项schema1历史迁移明确排除，不计通过；升级为HTTP门，browser notRun不冒充UI。
正式输入由deployment/amis-apps-release.json维护，来源与jar hash经正式预备器核对。
owner资源清零。审计入口.work/amis-p2-controller-20261129/p2-final-delivery-audit.json。
P2已通过；P3编辑器与P4完整能力尚未交付。

## P3 编辑器当前差异与交付顺序

本节记录当前调查，不改变 P2 的正式部署选择，不将测试 transport 作为生产通过。

| 需求 | 当前证据与剩余差异 | 负责仓 | 必须通过的门 |
| --- | --- | --- | --- |
| 文件树、页面列表、JSON 与可视编辑、预览 | 独立 Chromium 15 项及中英文、四主题、双宽度 16 组本地通过。主控复跑报告检查器 20 项负例与异地解包校验通过。仅测试 transport；最终提交 CI 必须重新执行。 | AMIS 插件 | 精确 15 项、零失败/跳过/未运行、输入与附件 hash 稳定；下载报告复验 |
| 真实保存与渲染读回 | 第九轮生产定向三项通过：登录、真实 UI 保存与渲染读回、CSRF 拒绝。原 503 来自直接连接 NoConnectionException 和不存在的限定连接操作 bean；改用实际宿主事务 bean 后保存 200、字节与渲染标题一致。完整 14 项尚未通过。 | AMIS 插件 | 真实 UI 修改、保存、namespace file 字节读回、运行页面刷新；正式事务 API 及异常释放 |
| 管理授权与运行授权分离 | 候选入口先验证入口能力、精确 Flow READ，再检查文件管理权限；父级文件只读。当前生产完整 14 项未通过，不接受源码存在作为证明。 | AMIS 插件；root 复验真实 RBAC | 无修改权、仅运行权、目标替换、父级写、撤权/refresh、拒绝后存储/执行/队列持续无副作用 |
| 并发与失败保留草稿 | transport 已验证 412 与草稿保留。第十二轮生产双会话 200/412、外部先行修改拒绝、锁超时与释放通过；双 JVM 仍失败，未取得完整 14 项成功报告。旧响应未消费与迟到请求的目标绑定正在修正，最终源码必须重跑。 | AMIS 插件 | 相同版本仅一次保存成功、失败稿保留、最终字节对应胜者；框架连接不得由插件越权提交/关闭 |
| 独立发布与组合 | 当前正式选择仍为 P2。P3 的 CI、发布器、正式产物审计及 root 模式 A/B 尚未完成。 | 插件先发布；root 后组合 | 保留 P0–P2 原具名回归；最终提交成功 CI、实际下载报告和 jar/provenance；正式输入的 A/B 登录与保存授权流程 |

优先解决生产保存失败，再完成插件 14 项生产门及报告反控。随后执行插件完整回归、
独立 CI 和发布；root 只消费正式产物，新增真实 RBAC 编辑器流程并运行组合 CI。
宿主暂未发现需要修改的公开契约缺口，不为本阶段制造宿主发布。
P3 通过后才进入 P4 的完整能力硬化与最终文档收敛。

根仓已固定 21 项 P3 集成清单（8 项分别运行模式 A/B，另 5 项使用真实 RBAC）。
当前仅完成清单结构核对，尚未执行生产矩阵。下载报告 reader 的 14 项本地正反控通过，
并对已有解包 transport 报告独立复验 15 项通过；这不证明 P3 正式发布。
策略专项部署发现最小测试 jar 挂载路径不在正式宿主 Class-Path 中，导致测试账号未创建、
策略未激活；必须使用宿主已登记的测试输入位置并核对实际装载，不修改宿主来补偿测试配置。

文件树权限裁决：正式宿主对 NAMESPACE_FILE 的受限 ID COMPLETE_QUERY 失败关闭。
本阶段复用现有机制：取得 namespace 的完整 LIST 许可后才枚举，再对有界候选逐项检查
精确路径 SINGLE READ。没有完整 LIST 时不得枚举；没有文件 READ 时不得返回该文件。
不承诺受限 ID LIST 查询，不通过扩大权限或伪装覆盖类型绕过宿主拒绝。
根仓账号计划已相应表达完整 LIST 与精确 READ，旧受限查询失败作为调查证据保留。

本地第二十九轮生产报告已由主控核对：14/14、零失败/跳过/未运行，sourceStable=true，
owner 容器/网络/卷均为零。候选 jar 为
`c3c01834aaecfe07fa170472763c7c9cbbcdf5c1a39286606d43503f47a8e03d`。
该批包含真实可视保存、目录点击、双 JVM 冲突、锁超时释放及授权码/PKCE refresh 后
新 bearer 的拒绝。证据为插件 `.work/p3-editor-plan/production-29/public-evidence/`。
它是本地候选证据，不是最终提交 CI 或正式发布。后续报告检查器、CI 和发布器接线尚需完成，
最终提交必须重新生成一致报告；根仓正式组合仍选择 P2。

P3 后续组合调查：已发布 `7950dd7` 的独立 CI 与 OCI 经主控实际下载审计，
但根仓真实组合使用正式表单示例复现可视编辑失败。表单的隐藏 actions 被 AMIS 自动补全，
合并逻辑错误校验临时节点 ID；不得将简单 schema 的通过替代正式表单可用性。
插件 `6dc8a22` 修复受保护动作恢复、隐式 actions 状态和受限组件稳定占位，并将正式表单
加入浏览器与生产保存门。本地完整15项浏览器、14项生产通过；该提交 CI 仍需核对，
不得继续以 `7950dd7` 宣称此缺陷已交付。根仓本地 `78790f7` 为集成开发提交，尚未推送。
两轮组合失败报告分别保留 `.work/amis-p3-production-01` 与 `02`；前者是重复 POST
创建测试 Flow 的409，后者是已确认的表单编辑缺陷。两者均不改记通过。

真实 RBAC 精确文件读取缺口（REQ-0416）：第六轮组合16项基础流程通过后，
`B-complete-list-filters-exact-file-read-scope` 的 tree 返回403，报告保留
`.work/amis-p3-production-06`。正式 RBAC 的列表域按同一 scope 的 READ/LIST 求交，
精确 READ 与完整 LIST 得到 RESTRICTED_IDS；正式宿主 gate 明确拒绝 NAMESPACE_FILE
受限完整查询，JDBC metadata 也未将 resourceId 映射到 path，精确读取适配仍只支持
FLOW/EXECUTION。独立测试策略返回完整 LIST 域，因此不能替代此组合证据。
主控按 overlay 入口 B 接收最小宿主适配：namespace file metadata 受限路径过滤及精确
READ；业务 CRUD、schema 和策略仍归插件。先完成宿主独立门与镜像发布，再让插件消费
正式输入并发布，最后根仓重跑；不得扩大账号 READ、改 coverage 或跳过该专项取得通过。
独立 overlay 实施树为 `.work/amis-file-domain-0416`。

REQ-0416 发布核验（2026-11-30）：overlay 最终提交
`4c5ba4d59ab231c00e84722aac4865c8074e0d01` 的 CI `46373108361` 五个 job
全部成功，正式镜像 digest 为
`sha256:4a5096f0c22506c0ad58be3a87ab47f86af67ffc18424f5d02fbb00ee16e391c`。
主控实际复算下载审计的545个文件，全部 hash 一致；正式 arm64 executable 为
`a1308561fcb9e216d86070ddf741017557817b13ce3762a495817d897cedc369`。
宿主 webserver710项中2项镜像专用跳过单独由MCP四份零跳过XML证明；core7、jdbc7、
jdbc-h2 14、UI160，以及SDK949、几何64和认证门报告已下载。
provenance 的上游 BASE revision 不作为 overlay 提交证据；使用实际 GitHub run/head
字段核对，保留 BuildKit completeness 限制。canonical overlay 已安全快进至上述正式提交。
这替代上文“暂未发现宿主缺口”和完整 LIST 足以解决组合问题的早期判断。
两个插件正在分别消费此正式镜像，完成独立验证、CI与发布；根仓选择尚未切换，
21项P3正式组合、原阶段回归与最终根仓CI仍未通过，不构成P3交付。


P3 最终交付核验（2026-12-01）：根仓 `c423f62` 的 CI `46528727539` 三个job全部成功。
主控实际下载并复验P0 44、P1 24、P2 24、P3 21，零失败/跳过/未运行；Compose
原检查器复验REST56、必需集成53、生产UI88；升级A/B各19阶段通过。正式输入与
`deployment/amis-apps-release.json` 一致。下载报告保留在 `.work/amis-p3-controller/root-ci-46528727539/`。
原报告保持原样；Compose本地复验副本只将源码仓路径映射到同提交本地仓。全部owner资源清理为零。
Ego代表流程被工具禁止读取cookie所阻，未计通过；生产Chromium共享业务矩阵通过。
历史失败不改写。测试辅助请求现使用可清理计时器，避免响应完成后迟到abort；真实UI
代次控制器的取消仅在精确响应、同请求/文档、结果读回与完成步骤证明下分类。

P4实施计划：复用既有单PG生产环境和公开管理接口，增加编辑器文档/资产/tree/file
在缺jar、关闭、入口拒绝与授权故障下的具名检查；验证非法公开配置恢复；验证已有
入口明细复用与管理页无新增应用tab。P0–P3回归保留，组件视觉矩阵继续归独立仓。
P4最终成功CI与下载审计前，不将AMIS清单标为已接入。
