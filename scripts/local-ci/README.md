# 本地组合验收

在主仓根目录运行。act 的 host executor 会在本机执行提交中的代码，只用于已审查、可信的提交。需要 Node 24、JDK 25、Python 3.11+、act、Docker Compose、已登录且有读取权限的 gh 和镜像仓库。先 `npm ci`，初始化锁定子模块。安装 `npm install --prefix .work/amis-ci-browser playwright@1.61.1`，再运行 `.work/amis-ci-browser/node_modules/.bin/playwright install chromium`。

按正式工作流的准备步骤生成输入（目录须未被占用）：

```sh
node -e 'const p=require("node:path");require("node:fs").writeFileSync(".work/local-prepare.json",JSON.stringify({directory:p.resolve(".work/local-ci-inputs"),selectionFile:p.resolve("deployment/amis-apps-release.json")}),{flag:"wx"})'
node scripts/prepare-amis-apps-acceptance.mjs .work/local-prepare.json
```

也可用 LOCAL_INPUTS 指向本仓已有的准备目录，LOCAL_ARCHIVES 指向可选的 Actions 压缩包缓存。发布锁、准备程序或探针变化时重新准备。工作流摘要变化时先审查适配，不可只刷新摘要。

`npm run ci:local` 默认两路并行准备与离线回归。Upgrade 和 AMIS P4 要求 Docker 没有运行容器，AMIS 还会检查已有 PostgreSQL。因此共用一个 Docker 守护进程时，从进入真实环境到清理结束由一个作业独占，不与两个插件仓的真实验收同时运行，LOCAL_JOBS=1 可串行。各作业独立克隆和日志；远端专属检出鉴权、上传不计分，环境安装及产物获取使用本机工具和校验过的输入。保留正式验收命令。`npm run ci:local:status` 查看各项时间和路径。异常中断后先确认无遗留进程，再移除`.work/local-ci/active` 空目录；若 `.work/act-docker-slot` 残留，先核对链接指向的作业与其资源已经退出，再删除链接本身。

`npm run ci:local:amis`、`:upgrade`、`:compose` 只复查对应作业。`npm run ci:local:resume` 重新验报告，补跑未通过项。仅在授权推送时运行 `npm run ci:local:push`，检查本地报告和远端前序作业后推送 main；它不拦截直接 git push。正式结果按主仓接续规则核对。用 `python3 scripts/local-ci/iterations.py --help` 查看相邻成功间隔统计方法。
