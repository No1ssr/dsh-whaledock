# 鲸坞 WhaleDock

DSH 的 **托盘 + pm2 控制台**。它把「托盘常驻启动器」和「pm2 守护」合成一个插件：状态只看 pm2 的真实记录，动作只走 pm2，托盘负责在 DSH 停掉之后还能把它叫回来。

> English: [README.en.md](README.en.md)

## 它做什么

- **状态**：pm2 是否安装、守护进程是否在跑、`dsh-web` 的在线状态、重启次数、CPU、内存、运行时长、脚本路径与工作目录。
- **重启 / 停止**：走 `pm2 restart` / `pm2 stop`。停止后 pm2 不会自动拉起，这是有意的——要恢复请用托盘。
- **接管**：当 pm2 显示 `stopped`、但端口上有一个不受 pm2 管辖的 dsh 在跑（旧启动器遗留的野进程），一键结束它并把端口交还 pm2。非 dsh 进程只会被提示，不会被杀。
- **开机自启**：两个独立开关 —— 托盘图标随登录启动（计划任务 `WhaleDock Tray`），以及 pm2 应用随登录恢复（沿用已有的 `pm2-windows-startup` 注册表项，开启时先 `pm2 save`）。
- **托盘**：Windows 通知区图标，由计划任务承载（不在 DSH 进程树下，DSH 停了它还在），右键菜单可直接打开界面、重启/停止、接管失控的 dsh、查看日志、检查更新、切换图标。
- **更新检查**：读取 npm `dist-tags` 与运行版本比对，只报告，不下载、不安装、不改 profile。

## 它不做什么

- 不自己拉起第二个 DSH：启动/重启都交给 pm2。唯一会结束进程的是「接管」，且只针对经核对、占用本端口的 pm2 之外的 dsh；没有「按命令行匹配 node 进程批量强杀」的逻辑。
- 页面不提供「启动」按钮：页面只在 DSH 运行时存在，它自己的按钮永远不可能成为把 DSH 拉回来的路径；重启由托盘负责。
- 不改写已有的 pm2 应用：`dsh-web` 已存在时只接管展示，不重新定义、不删除。
- 不做 DSH 升级/回滚（请继续用你自己的流程或 maintain）。
- 托盘与开机自启仅 Windows；其它平台其余功能照常。

## 界面

在线状态（示例数据，真实渲染）：

![WhaleDock 设置页](docs/shots/settings-online.png)

下面这张是真实拍到的本机状态：pm2 记录为 `stopped`，端口上却有一个不受 pm2 管辖的 dsh（pid 10156），页面据此给出「接管」：

![pm2 显示已停止但端口被占](docs/shots/settings.png)

## 快速开始

前置：Windows 10/11、Node.js ≥ 22、DSH `^0.3.0-rc.1`（已在 0.3.0-rc.1 实测）、**pm2 ≥ 5**（`npm i -g pm2`）、已用 pm2 托管 `dsh-web`。

```powershell
dsh plugin --profile web add @no1ssr/dsh-whaledock
```

或从 GitHub 安装：

```powershell
dsh plugin --profile web add github:No1ssr/dsh-whaledock
```

装好并重启 DSH 后：

1. 打开 **Settings → 鲸坞**，确认状态卡为 `online`。
2. 需要登录后图标就在 → 打开「托盘图标随登录启动」。
3. 需要登录后应用自己回来 → 保持「pm2 应用随登录恢复」开启。
4. 没有托盘图标时点卡片里的「启动托盘」。

### 用 pm2 托管 DSH（一次性准备）

鲸坞不会替你改已有应用，但会把当前配置写成 ecosystem 文件供你参考：

```powershell
# 让鲸坞生成 %DSH_HOME%\dsh-whaledock\ecosystem.config.cjs
node .\bin\pm2ctl.mjs ecosystem --json
pm2 start "$env:DSH_HOME\dsh-whaledock\ecosystem.config.cjs"
pm2 save
```

## 配置

设置页可改，也可直接写 `cordis.patch.yml` 的 `whaledock.config`：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `appName` | `dsh-web` | pm2 应用名，改名前请先手工迁移已有应用 |
| `port` | `3080` | 应用监听端口 |
| `cwd` | 空 | 应用工作目录，空则用 Host 默认目录 |
| `dshBin` | 空 | dsh CLI 入口，空则取当前运行的 `lib/bin.js` |
| `channel` | `latest` | 更新检查跟随的 npm dist-tag |
| `registryBase` | `https://registry.npmjs.org` | registry 地址，可换镜像 |
| `trayEnabled` | `true` | 是否随 Host 拉起托盘（托盘存活由计划任务负责） |
| `trayIcon` | `whale-girl` | `liangzu` / `whale-girl` / `deepseek` |
| `pollIntervalMs` | `5000` | 托盘轮询间隔 |
| `updateCheckOnLoad` | `true` | 打开页面时检查一次更新 |

状态数据在 `%DSH_HOME%\dsh-whaledock\`：`state.json`、`tray.config.json`、`ecosystem.config.cjs`、`logs\`。

## 路由安全

所有 `/api/whaledock/*` 路由都以 `auth: 'required'` 显式注册，由 DSH 0.3+ 的 WebServer / Connection 宿主准入在进入业务逻辑之前完成 Host/Origin 来源检查与登录凭据验证。插件内的守卫要求 WebServer 已准入的 Peer；宿主既没有 `connection.admit` 也没有旧版 `connection.requestRejection`，或者检查抛错时，一律 fail-closed 返回 `503`，不会静默放行。写请求还要求同源 `Origin`（如有）与 `content-type: application/json`。细节见 [docs/DETAIL.md](docs/DETAIL.md#安全)。

## 为什么托盘用计划任务而不是子进程

凡是 Harness 拉起的进程都会随 Harness 一起结束。托盘要是它的子进程，「停止 DSH」就会顺手把那个负责重新启动 DSH 的图标也带走。计划任务由 Task Scheduler 服务持有，DSH 重启、插件重载都不影响它；同一套机制也正好承载开机自启。

托盘不会再跟着一个 cmd 窗口：计划任务经 `bin\tray-launch.vbs`（`wscript.exe` 无窗口宿主）以 SW_HIDE 方式启动 `tray.ps1`，控制台从一开始就隐藏创建，而不是先弹出再被 `-WindowStyle Hidden` 藏掉。所以托盘只有通知区图标，没有额外的黑框。

同理，pid 为 0 的 `stopped` 记录配上仍然占用端口的进程，说明端口被不受 pm2 管辖的进程占着（常见来源是旧托盘插件的 `cmd /c node bin.js web`）。「接管」就是为这个场景准备的。

## 与 dsh-tray-launcher 共存

两个插件都装着时，鲸坞启动托盘前会探测 `dsh-tray-launcher` 的互斥量；它在跑就跳过自己的托盘，并在设置页说明原因（可点「强制启动」）。但**请尽快卸载旧插件**：它的「重启」会绕过 pm2 直接起一个野进程，正是本插件要收拾的局面。

```powershell
dsh plugin --profile web remove dsh-tray-launcher
Get-Process powershell -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*dsh-tray-launcher*tray.ps1*' } | Stop-Process -Force
```

## 致谢

鲸坞的**灵感来自 [dsh-tray-launcher](https://github.com/fancr-code/dsh-tray-launcher)**（作者 fancr-code，MIT）：
它先做出了「给 DSH Web 配一个常驻通知区图标」这件事，也是本插件的出发点。三个托盘图标
（`liangzu` / `whale-girl` / `deepseek`）原样取自该项目，其自身的素材来源记录在
[NOTICE.md](NOTICE.md) 里。如果你只需要轻量的托盘启动器，那个项目本身就很合适；
鲸坞是在它之上把「pm2 作为唯一进程管理者」和「状态只读 pm2」做成了核心。

也感谢它把坑踩在了前面——本插件的「接管」功能，正是为了解决旧启动器绕过 pm2 直接
`node bin.js web` 所留下的野进程。

## 卸载

先点「关闭托盘」，再从 Plugins 移除本插件；若还留着计划任务，删掉它：

```powershell
Unregister-ScheduledTask -TaskName 'WhaleDock Tray' -Confirm:$false
```

## 开发

```powershell
npm run check   # 三个 JS 入口语法检查
npm test        # 30 项单测（含 19 个界面渲染断言、5 个路由准入断言与 1 个版本读取断言）
```

目录结构：

```
client.js          设置页（React.createElement，无外部 UI 依赖）
index.js           Host 半区：路由 + 配置 + 托盘与更新检查生命周期
bin/pm2ctl.mjs     pm2 唯一入口（状态/启停/接管/日志/更新/自启）
bin/task.ps1       计划任务与登录项管理
bin/tray-launch.vbs 无窗口启动托盘（wscript 宿主，避免跟随的 cmd 窗口）
tray.ps1           WinForms 通知区图标
icons/             托盘图标（沿用 dsh-tray-launcher，MIT）
assets/            icon-180.png 商店卡片图标（由 icon.svg 渲染）
locale/            中英文文案
docs/              详细说明与截图
screenshots.json   市场详情页截图清单
```

## 许可

MIT。托盘图标资产来源见 [NOTICE.md](NOTICE.md)。
