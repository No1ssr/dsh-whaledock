# Changelog

All notable changes to WhaleDock are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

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
  start, restart, stop, adopt stray dsh, logs, check update, switch icon, exit.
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
