# AMIS Apps 部署

本文在根仓目录执行，负责正式镜像、jar、Compose 和安装更新。首次部署前先完成[根仓快速开始](../README.md#快速开始)的环境准备；启用 AMIS 前先安装 jar。

文档按三层分工：本节负责镜像、jar、Compose 和更新；宿主
[扩展接入指南](https://github.com/ai-specs/kestra-overlay/blob/main/README.md#通用扩展接入指南)
负责公开承载机制；[AMIS Apps README](../kestra-plugin-amis-apps/README.md)
负责 Flow、页面/schema、API 及权限契约。本节不复制权限模型或业务声明。

### 1. 核验正式选择并下载

正式选择由 `deployment/amis-apps-release.json` 维护，包含三个独立项目的提交、
不可变宿主镜像 digest、两个插件的 Release ID、完整提交 tag、资产 ID 与摘要、
宿主 executable 与两个 jar 的 SHA-256，
以及精确 Java 测试数。缺失或与 root 已提交 gitlink、
`.env.example` 不一致时，预备器必须失败，不得手填示例 hash 绕过。

在本仓根目录执行。需要 Node.js 24、Python 3、JDK 25、Git、GitHub CLI、Docker
及 probe 编译脚本所需的 `curl`、`sha256sum`。两个插件均从按提交固定的 GitHub Releases 下载，
使用已有 GitHub CLI 登录权限；宿主镜像的 GHCR 读取权限另外配置
（本地可执行 `docker login ghcr.io`）。不克隆 AMIS 源码或构建插件。
分发规则、保留期限及历史版本兼容见[插件 jar 发布与消费](plugin-artifact-delivery.md)。

```bash
# macOS / Linux；每次使用尚不存在的输出目录，保留旧证据。
mkdir -p .work
node --input-type=module <<'JS'
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
writeFileSync('.work/amis-install-options.json', JSON.stringify({
  directory: resolve('.work/amis-install-inputs'),
  selectionFile: resolve('deployment/amis-apps-release.json')
}), {mode: 0o600, flag: 'wx'});
JS
node scripts/prepare-amis-apps-acceptance.mjs .work/amis-install-options.json
```

预备器核对两个 Release 的来源快照、tag 指向、资产元数据、实际摘要及完整报告，
下载并核对 RBAC 产物，
拉取固定宿主镜像，仅创建未启动容器提取 executable，随后移除该容器并编译根仓 probe。
它不启动 PostgreSQL 或 Kestra，不创建业务数据。成功结果保存在
`.work/amis-install-inputs/runner-options.json`；`prepared: true` 只表示输入准备通过。

### 2. 安装已核验 jar 并启用

首次部署先按快速开始准备 `.env` 的数据库密码及 UI client secret。下列命令再次核对
实际下载字节，将 AMIS jar 放入 Compose 已挂载的 `deployment/libs/`，并打印所选宿主：

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, mkdirSync, copyFileSync} from 'node:fs';
const prepared = JSON.parse(readFileSync('.work/amis-install-inputs/runner-options.json'));
assert.equal(prepared.prepared, true);
const selected = prepared.selected;
const selection = JSON.parse(readFileSync('deployment/amis-apps-release.json'));
assert.equal(selected.hostImage, selection.hostImage);
assert.equal(selected.amisJarSha256, selection.amisJarSha256);
assert.equal(createHash('sha256').update(readFileSync(selected.amisJar)).digest('hex'), selection.amisJarSha256);
mkdirSync('deployment/libs', {recursive: true});
copyFileSync(selected.amisJar, 'deployment/libs/kestra-amis-apps.jar');
console.log('KESTRA_IMAGE=' + selected.hostImage);
JS
```

将打印的完整 `KESTRA_IMAGE=…@sha256:…` 写入 `.env`，设置
`KESTRA_AMIS_APPS_ENABLED=true`（默认 `false`）。不要使用 `latest` 或复用旧版本标签。
Compose 将 `deployment/libs/` 只读挂载到 `/app/libs`；AMIS jar 必须位于
`deployment/libs/kestra-amis-apps.jar`，不能放进任务插件目录。

| 模式 | jar 与配置 | 登录和授权准备 |
|---|---|---|
| A | `KESTRA_RBAC_ENABLED=false`；不安装、也不保留可装载的 RBAC jar | 使用宿主生产登录，仍执行认证和 CSRF 检查 |
| B | `KESTRA_RBAC_ENABLED=true`；安装同一 selection 对应的 RBAC jar | 通过既有 `kestra-ui` 运行时权限表，显式授予 AMIS entry 与目标 Flow 所需权限并关联用户 scope；按插件 README 配置 |

模式 B 使用上一步预备器取得的对应 RBAC jar，不能混用其他版本：

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, copyFileSync} from 'node:fs';
const {prepared, selected} = JSON.parse(readFileSync('.work/amis-install-inputs/runner-options.json'));
const selection = JSON.parse(readFileSync('deployment/amis-apps-release.json'));
assert.equal(prepared, true);
assert.equal(selected.hostImage, selection.hostImage);
assert.equal(selected.rbacJarSha256, selection.rbacJarSha256);
assert.equal(createHash('sha256').update(readFileSync(selected.rbacJar)).digest('hex'), selection.rbacJarSha256);
copyFileSync(selected.rbacJar, 'deployment/libs/kestra-rbac-authorizer.jar');
JS
```

模式 A 不执行上述 RBAC 复制命令；从模式 B 切换时，先将原 RBAC jar 移出挂载目录保存，
再更新配置。首装管理员不会自动获得 AMIS 入口能力，不能用管理员登录成功推断授权已配置。
先创建容器并完成首装与登录，再配置权限、保存业务 Flow 和 schema。

```bash
docker compose pull kestra
docker compose up -d
```

启动后打开 `http://localhost:8080/ui/`，完成首装与生产登录。模式 B 先按
[AMIS 权限准备](../kestra-plugin-amis-apps/README.md#p0-页面与权限准备)授予入口及目标资源权限，
再按插件 README 的首个应用示例保存 `company.p1` 的 `p1-async` Flow 和 `/p1/controls.json`。
访问 `http://localhost:8080/company.p1/p1-async/pages/home`，选择 `Scenario=save`，
填写 Name 与 Category，点击 `Save changed data`；应显示 `Saved: <Name>`，并能在 Kestra 查看对应执行。
报错时先查实际响应及容器日志，不通过关闭授权或跳过 CSRF 处理。

变更 `.env` 或挂载配置后使用 `docker compose up -d` 更新容器；仅替换 jar 时必须执行
`docker compose restart kestra` 重启 JVM，才能装载新字节。保留所用 selection、provenance
和 hash；关闭 AMIS 时设置 `KESTRA_AMIS_APPS_ENABLED=false` 并更新容器。

### 3. 维护者验收

日常使用无需执行测试 runner。生产组合矩阵、探针配置和报告检查入口见
[维护者组合验收](compose-acceptance.md#amis-p0p4-组合验收)。

