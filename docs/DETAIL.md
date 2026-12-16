# 鲸坞 WhaleDock — 详细说明

## 位置

- 设置页：**Settings → 鲸坞**（`settings.section` 里 id 为 `whaledock`，排在 maintain 之后）。
- 插件页：本 bundle 的详情页会显示同一份配置的入口说明。
- 托盘：Windows 通知区，图标可在菜单里切换。

## 页面分区

### 1. pm2 状态卡

四种形态，逐级降级，任何一种都不会把错误藏起来：

| 形态 | 显示 | 可用操作 |
| --- | --- | --- |
| 没装 pm2 | 搜索到的 prefix 列表、`npm i -g pm2`、复制按钮 | 重新检测 |
| 守护进程未运行 | `pm2 jlist` 的失败摘要、终端里 `pm2 resurrect` 的指引 | 只读（页面不能自己拉起 pm2） |
| 应用不存在 | 终端创建指引；若被非 pm2 进程占端口则标出 pid | 只读（可改下方配置） |
| 应用存在 | 在线/停止、重启次数、CPU、内存、运行时长、脚本、cwd | 重启 / 停止、看日志；发现端口被 pm2 之外的 dsh 占用时提供「接管」 |

停止与重启都会二次确认：停止之后 pm2 **不会**自动拉起，这正是它和「托盘里杀掉再自己拉一个」的区别。

页面没有「启动 / 创建并启动 / 恢复」按钮：本页只在 DSH 运行时存在，它自己的按钮永远不可能是把 DSH 拉回来的路径。要重新拉起请用托盘；页面只负责展示和「重启 / 停止 / 接管」。

### 1.1 接管

当 pm2 记录是 `stopped`（或根本没有该应用），而配置端口上实际有监听者时，`pm2ctl status` 会逐个确认监听进程：

- 命令行含 `dsh` 且不是 pm2 该应用的 pid → 视为失控的 dsh，页面显示「接管」；
- 其它占用者 → 只显示「端口被非 dsh 进程占用」，**不提供接管**；
- pm2 自己的子进程 → 不算冲突。

「接管」会 `SIGTERM` 失控的 dsh，等端口释放后 `pm2 start <appName>`，并轮询到新实例真正开始监听才报告成功。它只结束符合上面条件的进程，找不到同名应用或遇到非 dsh 占用者时直接拒绝、不杀任何东西。

### 2. 开机自启

这里其实是**两个互相独立的登录钩子**，页面分开显示，避免「我开了自启但 DSH 没回来」的困惑：

| 开关 | 机制 | 作用 |
| --- | --- | --- |
| 托盘图标随登录启动 | 计划任务 `WhaleDock Tray`（`Interactive`、无执行时限、忽略重复实例） | 登录后图标就在 |
| pm2 应用随登录恢复 | `pm2-windows-startup` 的 HKCU `Run` 项（执行 `pm2 resurrect`） | 应用自己回来，与托盘开关无关 |

两个状态都**回读系统真实值**：任务状态来自 Task Scheduler，pm2 自启来自注册表 `Run` 项，不靠本地记忆，所以手工删掉后页面不会继续显示「已启用」。

关掉 pm2 自启会删除那个 `Run` 值；重新开启时若 `pm2-windows-startup` 在，就写回与它**完全一致**的 `wscript.exe invisible.vbs pm2_resurrect.cmd` 命令行；不在，则写等价的 `node <pm2> resurrect`，并提示可以先装那个包。

### 3. 更新检查

`GET <registryBase>/@deepseek-ai/dsh`，8 秒超时，取 `dist-tags[channel]`，与当前运行版本做 semver 比较（含 prerelease）。结果缓存 10 分钟，页面显示运行版本、最新版本、通道、检查时间与两个外链（npm 版本页、GitHub Releases）。

**只报告**：没有下载、没有安装、没有 profile 改写，也不调用其它插件的升级接口。

### 4. 托盘

`tray.ps1` **不由 Host 作为子进程启动**，而是由计划任务 `WhaleDock Tray` 承载：凡是 Harness 拉起的进程都会随 Harness 一起结束，那样「停止 DSH」会顺手杀掉负责再次启动 DSH 的图标。计划任务由 Task Scheduler 服务（`svchost.exe`）持有，DSH 重启与插件重载都不影响它。托盘自己持有 `Global\dsh-whaledock-tray` 互斥量，重复拉起会静默退出。

托盘只从 `%DSH_HOME%\dsh-whaledock\tray.config.json` 读参数（Host 写入），所以任何启动方式都不需要拼带空格的路径。

托盘的所有动作都是 `node bin/pm2ctl.mjs <cmd> --json`：
`status`（每 `pollIntervalMs` 轮询）、`start`、`stop`、`restart`、`adopt`、`update`。
关闭方式只有两种：菜单「退出托盘」，或设置页「关闭托盘」（结束计划任务实例 + 写入 `tray.stop` 标记）。标记带时间戳，只对写入时间晚于本实例启动时刻的实例生效，避免上一次的停止把下一次启动立刻杀掉。

## 边界与已知限制

- 仅 Windows 有托盘与开机自启；其它平台页面仍可用（pm2 相关部分）。
- `appName` 改名等于新建一个应用，不会迁移 pm2 里的旧应用，也不会删它。
- 端口被非 dsh 进程占用时只会标红，不会去杀进程；只有确认是 dsh 的失控进程才由「接管」处理。
- pm2 的日志路径沿用应用自身配置（`pm_out_log_path` / `pm_err_log_path`），鲸坞不接管。
- 与 `dsh-tray-launcher` 共存期间，托盘由旧插件提供，鲸坞只在页面里说明；卸载旧插件后自动接管。
- 开机自启只验证了「任务能注册、触发器能在 Task Scheduler 里正确增删、`pm2 save` 成功」；真实的注销→登录端到端链路未在本机实测，交付说明里会如实标注。

## 安全

- 每条路由都经过 Host 闸门：无 cookie/非本机来源的请求在业务逻辑之前被拒；写请求还要求同源且 `content-type: application/json`。
- 所有外部命令使用固定 argv 调用，不拼 shell 字符串；`appName`、`port`、`registryBase`、`cwd` 在 Host 侧与 pm2ctl 侧各校验一次。
- 不读取、不转发任何凭据。
