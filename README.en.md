# WhaleDock

A **system-tray launcher and pm2 console** for DeepSeek Harness (DSH) Web.
One plugin instead of two: pm2 keeps owning the process, WhaleDock gives it a
face and an icon.

> 中文说明见 [README.md](README.md)。

## What it does

- **Status** — pm2 installed / daemon running / the `dsh-web` record: online
  state, restart count, CPU, memory, uptime, script path, working directory.
- **Restart / Stop** — always `pm2 restart` / `pm2 stop`. Stopping leaves the
  service down on purpose; bringing it back is the tray's job.
- **Adopt** — when pm2 says `stopped` but something that is a dsh process and
  *not* pm2's child is listening on the port, Adopt ends that stray process and
  hands the port back to pm2. Non-dsh listeners are only reported, never killed.
- **Start at sign-in** — two independent switches:
  - the tray icon: a per-user scheduled task `WhaleDock Tray`;
  - the pm2 apps: the existing `pm2-windows-startup` logon entry (with an
    equivalent registry fallback when that package is not installed).
  Both states are read back from the system, never remembered locally.
- **Tray** — a Windows notification-area icon hosted by the scheduled task,
  so it outlives DSH and plugin reloads. Right-click: open UI, status, restart,
  stop, adopt stray dsh, logs, check update, switch icon, exit.
- **Update check** — reads npm `dist-tags`, compares with the running version,
  links to npm and the releases page. It never downloads or installs anything.

## What it does not do

- It never spawns `dsh web` itself; every lifecycle action goes through pm2. The
  only process it ends is Adopt, and only a verified dsh that is not pm2's own
  child and is listening on the configured port.
- There is no *start* button on the Settings page: the page only exists while
  DSH is running, so it can never be the way back. The tray is.
- It never redefines an existing pm2 application (an app already named
  `dsh-web` is only inspected).
- It does not upgrade or roll back DSH.
- Tray and start-at-sign-in are Windows-only; the rest of the page still works.

## Screenshots

Online state (illustrative status data, real component render):

![WhaleDock settings page](docs/shots/settings-online.png)

And a real capture of this machine: pm2 records `stopped` while an unmanaged dsh (pid 10156) holds the port, so the page offers **Adopt**:

![pm2 says stopped but the port is held](docs/shots/settings.png)

## Install

Requirements: Windows 10/11, Node.js ≥ 22, DSH `^0.3.0-rc.1` (tested on
0.3.0-rc.1), **pm2 ≥ 5**, and DSH already managed by pm2 as an application
named `dsh-web`.

```powershell
dsh plugin --profile web add @no1ssr/dsh-whaledock
```

Or straight from GitHub:

```powershell
dsh plugin --profile web add github:No1ssr/dsh-whaledock
```

Then open **Settings → WhaleDock**:

1. the status card should read `online`;
2. turn on **Tray icon at sign-in** if you want the icon after logon;
3. keep **Restore pm2 apps at sign-in** on if the app should come back by itself;
4. no icon in the tray? press **Start tray**.

### Let pm2 host DSH (one-time setup)

WhaleDock does not touch existing apps, but it can write the ecosystem file for
your current settings:

```powershell
node .\bin\pm2ctl.mjs ecosystem --json
pm2 start "$env:DSH_HOME\dsh-whaledock\ecosystem.config.cjs"
pm2 save
```

## Configuration

Editable on the settings page, or directly in `whaledock.config` inside
`cordis.patch.yml`:

| Key | Default | Meaning |
| --- | --- | --- |
| `appName` | `dsh-web` | pm2 application name; renaming is a new app |
| `port` | `3080` | listening port |
| `cwd` | empty | app working directory, empty = Host default |
| `dshBin` | empty | dsh CLI entry, empty = the running `lib/bin.js` |
| `channel` | `latest` | npm dist-tag followed by the update check |
| `registryBase` | `https://registry.npmjs.org` | registry base, mirror-friendly |
| `trayEnabled` | `true` | launch the tray with the Host |
| `trayIcon` | `whale-girl` | `liangzu` / `whale-girl` / `deepseek` |
| `pollIntervalMs` | `5000` | tray polling interval |
| `updateCheckOnLoad` | `true` | check once when the page opens |

Runtime state lives in `%DSH_HOME%\dsh-whaledock\`: `state.json`,
`tray.config.json`, `ecosystem.config.cjs`, `logs\`.

## Route security

Every `/api/whaledock/*` route is registered with an explicit
`auth: 'required'`, so the DSH 0.3+ WebServer / Connection admission gate checks
the Host/Origin source policy and the login credential before any WhaleDock
business logic runs. The handler guard requires the Peer that WebServer
admitted; when a host publishes neither `connection.admit` nor the legacy
`connection.requestRejection`, or the check throws, it fails closed with `503`
instead of letting the request through. Writes also need a same-origin `Origin`
(when present) and `content-type: application/json`. See
[docs/DETAIL.md](docs/DETAIL.md#安全) for the full model.

## Why the tray is a scheduled task

Anything Harness spawns dies with Harness. A tray that were a child process
would disappear at the exact moment the user pressed "Stop DSH" and still needs
the icon to start it again. Task Scheduler (a service, `svchost.exe`) owns the
process instead, so DSH restarts and plugin reloads leave it alone — and the
same task carries the logon trigger.

The tray no longer drags a console window around: the task starts
`tray.ps1` through `bin\tray-launch.vbs` (a windowless `wscript.exe` host) with
SW_HIDE, so the console is created hidden instead of popping up and then being
hidden by `-WindowStyle Hidden`. The tray is just the notification-area icon.

For the same reason a `stopped` pm2 record with pid 0 plus a live listener on
the port means the port is held by a process pm2 does not own — typically a
leftover `cmd /c node bin.js web` from an older launcher. **Adopt** exists for
exactly that.

## Coexistence with dsh-tray-launcher

When both plugins are installed WhaleDock probes `dsh-tray-launcher`'s mutex
before starting its own tray and steps aside with a note on the page (there is
a **Start anyway** button). Still, **remove the old plugin soon**: its restart
bypasses pm2 and starts a stray process — the very situation this plugin cleans
up.

```powershell
dsh plugin --profile web remove dsh-tray-launcher
Get-Process powershell -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*dsh-tray-launcher*tray.ps1*' } | Stop-Process -Force
```

## Credits

WhaleDock was **inspired by [dsh-tray-launcher](https://github.com/fancr-code/dsh-tray-launcher)**
by fancr-code (MIT). That project was the first to give DSH Web a resident
notification-area icon, and it is where this plugin started. The three tray
icons (`liangzu` / `whale-girl` / `deepseek`) are taken from it unchanged; its
own asset provenance is recorded in [NOTICE.md](NOTICE.md). If all you want is a
lightweight tray launcher, that project is a good fit on its own — WhaleDock
builds on it by making pm2 the single process owner and reading state from pm2
rather than guessing.

It also deserves credit for surfacing the failure this plugin fixes: a launcher
that bypasses pm2 with `node bin.js web` leaves a stray process behind, and
**Adopt** exists to hand that port back to pm2.

## Uninstall

Press **Stop tray**, remove the plugin from Plugins, then delete the task if it
is still around:

```powershell
Unregister-ScheduledTask -TaskName 'WhaleDock Tray' -Confirm:$false
```

## Development

```powershell
npm run check   # syntax of the three JS entry points
npm test        # 30 tests: 19 UI render tests + 5 route-admission tests + 1 version-read test
```

```
client.js          settings page (React.createElement, no host UI package needed)
index.js           Host half: routes, config, tray/update lifecycle
bin/pm2ctl.mjs     the only pm2 gateway (status/actions/adopt/logs/update/logon)
bin/task.ps1       scheduled task + logon entry management
bin/tray-launch.vbs  windowless tray launcher (wscript host, no console window)
tray.ps1           WinForms notification icon
icons/             tray icons (from dsh-tray-launcher, MIT)
assets/            icon-180.png storefront card icon (rendered from icon.svg)
locale/            zh/en strings
docs/              detail doc and screenshots
screenshots.json   storefront screenshot manifest
```

## License

MIT. Tray icon provenance is recorded in [NOTICE.md](NOTICE.md).
