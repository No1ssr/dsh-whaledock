# Changelog

All notable changes to WhaleDock are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [0.2.3] - 2026-12-30

### Fixed

- `adopt` no longer races pm2's autorestart. It now stops the pm2 app first,
  then ends every dsh listener on the port until the port is actually free,
  and only then resets and starts the managed instance and waits until it
  serves. Previously it killed the stray and waited for the port while pm2
  kept spawning a fresh child every few seconds, so the port never freed, the
  takeover timed out, and pm2 looped start/stop with an EADDRINUSE crash loop
  while the tray ballooned on every flip.
- `restart` now routes through `adopt` when an unmanaged dsh holds the port,
  so a plain restart can never manufacture that EADDRINUSE crash loop.
- The tray's adopt action gets a 180s budget (was 40s), which is shorter than
  adopt's worst case (~175s) and used to cut pm2ctl off mid-flight.
- The settings page reloads after adopt only once no stranger still holds the
  port; it used to reload on any transient `online`, hiding the real failure.

## [0.2.2] - 2026-12-28

### Fixed

- Every `/api/whaledock/*` route now explicitly declares `auth: 'required'` when
  it is registered on `ctx.webServer`, and the plugin waits for both
  `webServer` and `connection` before registering anything. DSH 0.3+ therefore
  checks the browser session and the Host/Origin source policy inside the
  WebServer/Connection route-admission gate before any WhaleDock handler runs.
- The old in-handler guard only called `connection.requestRejection(req)` when
  that method existed. DSH 0.3 removed the method, so the guard silently
  passed every request to the handler and relied entirely on the route default.
  The guard now requires the live Peer that an admitted `auth: 'required'`
  route receives from DSH 0.3+, and fails closed with `503` and
  `Cache-Control: no-store` when a host publishes neither `connection.admit`
  nor `connection.requestRejection`, or when the check throws. The legacy
  `requestRejection` path is still honoured. Same-origin and JSON
  `content-type` checks for write requests remain as a second layer.
- Added five admission tests (including an end-to-end handler call through the
  registered route table): all 11 routes are exact and require auth, a request
  with no admitted Peer never reaches business logic, missing admission
  primitives fail closed, legacy rejections and exceptions stay closed, and an
  admitted Peer still has to send same-origin JSON for writes.

### Added

- The **WhaleDock** settings-page header now shows the version of the loaded
  plugin next to its title (for example `v0.2.2`). The Host reads it from its
  own `package.json` and includes it as `whaleDockVersion` in
  `GET /api/whaledock/status`, so a release bump cannot leave a stale copy in
  the browser bundle. It is separate from the DSH "Running" version in the
  update-check card; an older Host that omits the field shows no badge.
- `screenshots.json` declares the two existing settings-page captures for
  storefronts that read the repository's screenshot manifest.
- `assets/icon-180.png` is a 180×180 raster rendering of the existing
  `icon.svg` for storefront cards that require a GitHub-hosted PNG rather than
  a vector.
- Refreshed `docs/shots/settings-online.png` from a real DSH 0.3.0-rc.1
  render (isolated profile, current plugin tarball) so the documentation and
  store cards show the new `鲸坞 v0.2.2` header badge.

## [0.2.1] - 2026-12-16

### Fixed

- The tray no longer comes with a console (cmd) window. The scheduled task
  used to run `powershell.exe` directly; Windows always allocates a console for
  a console executable, and `-WindowStyle Hidden` only hides it after it exists,
  so on some hosts a window appeared and followed the tray. The task now starts
  `tray.ps1` through `bin/tray-launch.vbs` on `wscript.exe` (a windowless GUI
  host) with `WScript.Shell.Run(cmd, 0, True)`, creating the console hidden from
  the start. The VBS waits for the tray to exit, so the task still reads
  `Running` while the tray lives.
- `task.ps1 start` re-registers the task every time (not only when it is
  missing), so an install upgraded from an older version moves to the hidden
  launcher the first time the tray is started. `task.ps1 stop` also ends any
  leftover tray host by its `tray\.ps1` command line, so an upgrade cannot leave
  a second (old-launcher) tray or its console host behind.

## [0.2.0] - 2026-12-16

### Changed

- The Windows notification (toast/banner) icon now follows the icon the user
  selected. The tray registers its own AUMID (`WhaleDock.Tray`) whose `IconUri`
  points at a PNG rendered from the chosen `.ico`, instead of inheriting the
  shared PowerShell identity whose notification picture the shell caches from
  whichever process showed a toast first.
- `state.json`'s `trayIcon` is the authoritative icon choice, ahead of
  `tray.config.json`, so a tray restart no longer reverts an icon picked from
  the tray menu.
- Credits: the README, README.en and NOTICE now state that WhaleDock was
  inspired by [dsh-tray-launcher](https://github.com/fancr-code/dsh-tray-launcher)
  and thank its author.

### Fixed

- The tray context menu still offered 启动 / Start even after the settings page
  dropped the equivalent control. The redundant entry is gone; the menu is now
  open UI · status · adopt stray dsh · restart · stop · logs · check update ·
  switch icon · exit.
- Windows notifications showed a stale icon (`liangzu`, cached by the old
  launcher) regardless of the selected icon, because every PowerShell process
  shared one AUMID and the shell caches that identity's picture after the first
  toast. An explicit per-plugin AUMID fixes it.
- Several bundled `.ico` files made `Icon(path, size)` throw, so the tray could
  fall back to the generic application icon. Icons are now read frame by frame
  from the container instead.

## [0.1.0] - 2026-12-16

First public release.

### Added

- A **Settings → WhaleDock** page (slot `settings.section`, id `whaledock`) that
  shows pm2 availability, daemon state and the `dsh-web` record: status, restart
  count, CPU, memory, uptime, script and working directory.
- Restart and stop controls that drive `pm2` directly. Stop leaves the service
  down on purpose; `pm2` does not bring it back.
- Guidance when pm2 is not installed (`npm i -g pm2` with a copy button and a
  recheck) or when the application is missing from pm2 / the daemon is down:
  the page states the situation and points at the terminal command, without
  trying to start anything itself. `pm2ctl ecosystem` can still generate an
  ecosystem file from the current settings for manual `pm2 start`.
- **Adopt**: when pm2 reports `stopped` but a dsh process that pm2 does not own
  is listening on the configured port, one action ends that stray process and
  hands the port back to pm2. Refuses to touch non-dsh process.
- Two independent start-at-sign-in switches:
  - the tray icon via a per-user scheduled task (`WhaleDock Tray`);
  - pm2 apps via the existing `pm2-windows-startup` logon entry, with an
    equivalent registry fallback when that package is absent.
- Windows notification-area tray (`tray.ps1`) hosted by the scheduled task, so
  it survives DSH restarts and plugin reloads. Menu: open UI, status line,
  restart, stop, adopt stray dsh, logs, check update, switch icon, exit. There
  is no start item — the tray cannot start a service it is talking to, and
  start/restore belongs to pm2 at sign-in.
- Read-only update check against the npm registry (`dist-tags`, channel,
  current vs latest version, release links). Nothing is downloaded or installed.
- zh/en locale dictionaries, self-drawn `icon.svg`, tray icons reused from
  dsh-tray-launcher with attribution in `NOTICE.md`.
- Tests: 22 cases covering pm2 output parsing, SemVer comparison and 15 render
  scenarios (loading, pm2 missing, daemon down, app missing, stopped, port held
  by a dsh or a foreign process, old tray running, non-Windows, overlays).

### Changed

- Tray lifetime moved from a child process to a scheduled task after observing
  that child processes die with the DSH process tree, which would take the icon
  away exactly when it is needed to start DSH again.
- A stale stop flag is ignored on startup and cleared before starting.

### Removed

- Any "start DSH" control on the Settings page: the page only exists while DSH
  runs, so it can never be the path back. Removed the Start button, the
  Create-and-start path (`/app/ensure`), the Restore button (`/pm2/resurrect`)
  and their host routes. Restarting belongs to the tray.
- Killing processes by matching the command line.
