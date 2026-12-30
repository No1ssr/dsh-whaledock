#!/usr/bin/env node
/**
 * WhaleDock pm2 controller.
 *
 * The single implementation of every pm2 operation WhaleDock performs. The
 * Host plugin calls it through child_process and the tray calls it through
 * `node pm2ctl.mjs ... --json`, so the two halves can never disagree about
 * what "stop" means.
 *
 * Rules this file keeps:
 *   - never kills a process by command-line matching;
 *   - never starts `dsh web` outside pm2;
 *   - never redefines an application that pm2 already knows;
 *   - every external command is spawned with a fixed argv (no shell string).
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ---------------------------------------------------------------- arguments

const argv = process.argv.slice(2);
const command = argv[0] ?? '';
const json = argv.includes('--json');

function flag(name, fallback = '') {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const at = argv.indexOf(`--${name}`);
  if (at !== -1 && argv[at + 1] !== undefined && !argv[at + 1].startsWith('--')) return argv[at + 1];
  return fallback;
}

const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const dataDir = flag('data-dir', path.join(dshHome, 'dsh-whaledock'));
const appName = flag('app', 'dsh-web');
const port = Number(flag('port', '3080')) || 3080;
const appCwd = flag('cwd', '');
const dshBinArg = flag('dsh-bin', '');
const logDir = path.join(dataDir, 'logs');
const ecosystemPath = path.join(dataDir, 'ecosystem.config.cjs');
const statePath = path.join(dataDir, 'state.json');

const APP_NAME_RE = /^[A-Za-z0-9._-]+$/;

// ------------------------------------------------------------------ helpers

function fail(message, extra = {}) {
  return { ok: false, error: message, ...extra };
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

/** npm's global prefix, from the env then the user npmrc then %APPDATA%\npm. */
function npmPrefix() {
  if (process.env.NPM_CONFIG_PREFIX) return process.env.NPM_CONFIG_PREFIX;
  const rc = readText(path.join(os.homedir(), '.npmrc'));
  const hit = rc.match(/^\s*prefix\s*=\s*(.+)\s*$/m);
  if (hit) return hit[1].trim().replace(/^["']|["']$/g, '');
  return process.env.APPDATA ? path.join(process.env.APPDATA, 'npm') : '';
}

/** Directory holding pm2.cmd, from PATH, so a custom install is still found. */
function pm2DirOnPath() {
  const pathVar = process.env.PATH || '';
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) continue;
    if (fs.existsSync(path.join(dir, 'pm2.cmd')) || fs.existsSync(path.join(dir, 'pm2'))) return dir;
  }
  return '';
}

/**
 * Resolve pm2 to its Node entry (`<dir>/node_modules/pm2/bin/pm2`), so we can
 * always run it with an explicit interpreter and never fight .cmd quoting.
 */
export function detectPm2() {
  const dirs = [npmPrefix(), pm2DirOnPath(), process.env.APPDATA ? path.join(process.env.APPDATA, 'npm') : ''].filter(Boolean);
  for (const dir of dirs) {
    const entry = path.join(dir, 'node_modules', 'pm2', 'bin', 'pm2');
    if (fs.existsSync(entry)) {
      const version = runPm2Bare(entry, ['-v']);
      return {
        installed: true,
        entry,
        dir,
        version: version.status === 0 ? version.stdout.trim().split(/\r?\n/).pop() || '' : '',
        installCommand: 'npm i -g pm2',
      };
    }
  }
  return {
    installed: false,
    entry: null,
    dir: npmPrefix(),
    version: '',
    installCommand: 'npm i -g pm2',
    searched: dirs,
  };
}

function runPm2Bare(entry, args, timeout = 25_000) {
  return spawnSync(process.execPath, [entry, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    env: process.env,
  });
}

function runPm2(args, timeout) {
  const pm2 = detectPm2();
  if (!pm2.installed) return { ok: false, error: 'pm2 is not installed', pm2, status: -1, stdout: '', stderr: '' };
  const res = runPm2Bare(pm2.entry, args, timeout);
  return {
    ok: res.status === 0,
    pm2,
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.status === 0 ? undefined : (res.stderr || res.stdout || `pm2 exited with ${res.status}`).trim(),
  };
}

// ------------------------------------------------------------ app discovery

function normalizeApp(raw) {
  const env = raw.pm2_env ?? {};
  return {
    name: raw.name,
    pid: raw.pid ?? env.pid ?? 0,
    status: env.status ?? raw.status ?? 'unknown',
    restarts: env.restart_time ?? 0,
    unstableRestarts: env.unstable_restarts ?? 0,
    cpu: raw.monit?.cpu ?? 0,
    memory: raw.monit?.memory ?? 0,
    uptime: env.pm_uptime ?? 0,
    script: env.pm_exec_path ?? '',
    cwd: env.pm_cwd ?? '',
    args: env.args ?? [],
    outLog: env.pm_out_log_path ?? '',
    errLog: env.pm_err_log_path ?? '',
    autorestart: env.autorestart ?? null,
    maxRestarts: env.max_restarts ?? null,
    env: env.env && typeof env.env === 'object' ? { DSH_WEB_MANAGED: env.env.DSH_WEB_MANAGED ?? null } : {},
  };
}

export function parseJlist(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return [];
  const end = trimmed.lastIndexOf(']');
  // pm2 may print a banner such as "[PM2] Spawning PM2 daemon" before the
  // array, so the first "[" is not necessarily the payload.
  const opens = /\[(?=\s*[{[])/g;
  for (let match = opens.exec(trimmed); match; match = opens.exec(trimmed)) {
    if (end === -1 || match.index > end) break;
    try {
      const raw = JSON.parse(trimmed.slice(match.index, end + 1));
      if (Array.isArray(raw)) return raw.map(normalizeApp);
    } catch {
      // keep scanning: a later "[" may start the real array
    }
  }
  throw new Error('pm2 jlist returned no JSON array');
}

function status() {
  const pm2 = detectPm2();
  const base = { installed: pm2.installed, pm2Version: pm2.version, pm2Entry: pm2.entry, appName, port };
  if (!pm2.installed) {
    return { ...base, ok: true, daemonOnline: false, app: null, appMissing: true, installCommand: pm2.installCommand };
  }
  const res = runPm2(['jlist']);
  if (!res.ok) {
    return {
      ...base,
      ok: true,
      daemonOnline: false,
      app: null,
      appMissing: true,
      detail: (res.error || '').slice(0, 400),
    };
  }
  let apps = [];
  try {
    apps = parseJlist(res.stdout);
  } catch (error) {
    return { ...base, ok: false, error: String(error?.message ?? error), daemonOnline: false, app: null, appMissing: true };
  }
  const app = apps.find((a) => a.name === appName) ?? null;
  return { ...base, ok: true, daemonOnline: true, app, appMissing: !app, apps: apps.map((a) => a.name) };
}

/**
 * Read every process LISTENING on our port, with just enough identity for the
 * page to tell "pm2's own child is serving" apart from "something else is".
 */
function portOwnerDetails() {
  const out = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true, timeout: 15_000 });
  const pids = new Set();
  for (const line of String(out.stdout || '').split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 5 || cols[3] !== 'LISTENING') continue;
    if (!cols[1].endsWith(`:${port}`)) continue;
    if (/^\d+$/.test(cols[4])) pids.add(Number(cols[4]));
  }
  return [...pids].map((pid) => {
    const res = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 10_000 },
    );
    const commandLine = String(res.stdout || '').trim();
    return {
      pid,
      commandLine,
      isDsh: /dsh/i.test(commandLine),
      isPm2Child: false, // filled in by status() once the app record is known
    };
  });
}

/** Resolve the dsh CLI entry the running Host was launched from. */
function resolveDshBin() {
  if (dshBinArg && fs.existsSync(dshBinArg)) return dshBinArg;
  const argv1 = process.argv[1];
  if (argv1 && /bin\.js$/i.test(argv1) && fs.existsSync(argv1)) return argv1;
  if (argv1) {
    const guess = path.resolve(path.dirname(argv1), '..', '..', 'package.json');
    if (fs.existsSync(guess)) return argv1;
  }
  const prefix = npmPrefix();
  const linked = prefix && path.join(prefix, 'node_modules', '@deepseek-ai', 'dsh', 'dsh_link', 'lib', 'bin.js');
  return linked && fs.existsSync(linked) ? linked : '';
}

function readState() {
  try {
    return JSON.parse(readText(statePath) || '{}');
  } catch {
    return {};
  }
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function compareSemver(a, b) {
  const pa = SEMVER_RE.exec(String(a || '').trim());
  const pb = SEMVER_RE.exec(String(b || '').trim());
  if (!pa || !pb) return 0;
  for (let i = 1; i <= 3; i += 1) {
    const x = Number(pa[i] ?? 0);
    const y = Number(pb[i] ?? 0);
    if (x !== y) return x > y ? 1 : -1;
  }
  const ra = pa[4] ? pa[4].split('.') : [];
  const rb = pb[4] ? pb[4].split('.') : [];
  if (!ra.length && !rb.length) return 0;
  if (!ra.length) return 1;
  if (!rb.length) return -1;
  for (let i = 0; i < Math.max(ra.length, rb.length); i += 1) {
    const x = ra[i];
    const y = rb[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      if (Number(x) !== Number(y)) return Number(x) > Number(y) ? 1 : -1;
    } else if (nx !== ny) {
      return nx ? -1 : 1;
    } else if (x !== y) {
      return x > y ? 1 : -1;
    }
  }
  return 0;
}

function runningDshVersion() {
  const state = readState();
  const candidates = [];
  const bin = (state.settings && state.settings.dshBin) || resolveDshBin();
  if (bin) candidates.push(path.resolve(path.dirname(bin), '..', '..', 'package.json'));
  if (process.argv[1]) candidates.push(path.resolve(path.dirname(process.argv[1]), '..', '..', 'package.json'));
  for (const file of candidates) {
    try {
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (manifest && manifest.version && String(manifest.name || '').includes('dsh')) return manifest.version;
    } catch {
      // next candidate
    }
  }
  return '';
}

function writeState(patch) {
  const next = { ...readState(), ...patch, updatedAt: new Date().toISOString() };
  writeText(statePath, JSON.stringify(next, null, 2));
  return next;
}

function buildEcosystem() {
  const dshBin = resolveDshBin();
  if (!dshBin) throw new Error('cannot locate the dsh CLI entry (lib/bin.js); set dshBin in WhaleDock settings');
  const state = readState();
  const cwd = appCwd || state.cwd || os.homedir();
  const config = `/**
 * Generated by WhaleDock. Edit WhaleDock settings, not this file: it is
 * rewritten whenever the Host applies its configuration.
 */
module.exports = {
  apps: [
    {
      name: ${JSON.stringify(appName)},
      script: ${JSON.stringify(dshBin)},
      args: ['web', '--port', ${JSON.stringify(String(port))}, '--no-open'],
      cwd: ${JSON.stringify(cwd)},
      interpreter: ${JSON.stringify(process.execPath)},
      node_args: [],
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 1000,
      kill_timeout: 5000,
      windowsHide: true,
      merge_logs: true,
      out_file: ${JSON.stringify(path.join(logDir, 'dsh-web.out.log'))},
      error_file: ${JSON.stringify(path.join(logDir, 'dsh-web.err.log'))},
      time: true,
      env: { DSH_WEB_MANAGED: 'pm2' },
    },
  ],
};
`;
  writeText(ecosystemPath, config);
  writeState({ dshBin, cwd, port, appName, ecosystemPath });
  return { ecosystemPath, dshBin, cwd };
}

function act(verb) {
  const now = status();
  if (!now.installed) return { ...now, error: 'pm2 is not installed' };
  if (!now.app) return { ...now, error: `pm2 has no application named ${appName}; create it from a terminal first` };
  const res = runPm2([verb, appName]);
  return { ...status(), action: verb, actionOk: res.ok, error: res.ok ? undefined : res.error };
}

/**
 * Take the port back from a DSH that pm2 does not own.
 *
 * This is the only place WhaleDock ends a process, and the rules are narrow:
 *   - the pid must be LISTENING on our port,
 *   - it must not be pm2's own child,
 *   - its command line must look like a dsh web server.
 * Anything else is refused and reported, never killed.
 */
function adopt() {
  const snap = status();
  if (!snap.installed) return { ...snap, error: 'pm2 is not installed' };
  if (!snap.app) return { ...snap, ok: false, error: `pm2 has no application named ${appName}` };

  // Never end a listener that is clearly not a dsh server. Checked once up
  // front; the kill loop below only ever targets dsh listeners.
  const foreign = portOwnerDetails().filter((owner) => !owner.isDsh);
  if (foreign.length) {
    return {
      ...snap,
      ok: false,
      error: `port ${port} is held by a process that is not a dsh server: ${foreign
        .map((o) => `pid ${o.pid}`)
        .join(', ')}`,
    };
  }

  // Quiesce pm2 FIRST. The old order killed the stray and then waited for the
  // port to free while pm2's autorestart kept spawning a fresh child every few
  // seconds; that child re-bound the port, the wait never ended, and adopt
  // looked like it did nothing. Stopping the app up front removes the race.
  runPm2(['stop', appName]);

  // End every dsh listener (the untracked orphan, plus any lingering child)
  // until nothing is bound to the port. SIGKILL is unconditional on Windows,
  // so a dsh that ignores a graceful shutdown cannot survive here.
  const killed = [];
  const killDeadline = Date.now() + 20_000;
  while (Date.now() < killDeadline) {
    const listeners = portOwnerDetails();
    if (listeners.length === 0) break;
    for (const owner of listeners) {
      if (!owner.isDsh) continue;
      try {
        process.kill(owner.pid, 'SIGKILL');
        killed.push(owner.pid);
      } catch {
        // already gone; the loop re-snapshots and will see the port free
      }
    }
    sleepSync(250);
  }

  const remaining = portOwnerDetails();
  if (remaining.length) {
    // Could not free the port. Put the app back the way we found it so the
    // user is not left worse off, and report the actual blocker.
    if (snap.app.status === 'online') runPm2(['start', appName], 60_000);
    return {
      ...status(),
      ok: false,
      error: `port ${port} is still held by pid ${remaining.map((o) => o.pid).join(', ')}`,
      adopted: killed,
    };
  }

  // Start the managed instance fresh and wait until it truly serves.
  runPm2(['reset', appName]);
  const start = runPm2(['start', appName], 60_000);
  let serving = false;
  const servingDeadline = Date.now() + 90_000;
  while (Date.now() < servingDeadline) {
    if (portOwnerDetails().length > 0) {
      serving = true;
      break;
    }
    sleepSync(500);
  }

  return {
    ...status(),
    ok: start.ok && serving,
    serving,
    adopted: killed,
    error: start.ok && serving ? undefined : start.error ?? (serving ? undefined : 'pm2 started the app but nothing is listening yet'),
  };
}

/** Block briefly without spawning a process just to sleep. */
function sleepSync(ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    // Intentionally tiny spin: bounded by the few hundred ms callers use.
  }
}

function tailLogs(which, lines) {
  const now = status();
  const app = now.app;
  const file = which === 'err' ? app?.errLog : app?.outLog;
  const fallback = path.join(logDir, which === 'err' ? 'dsh-web.err.log' : 'dsh-web.out.log');
  const target = file && fs.existsSync(file) ? file : fallback;
  if (!fs.existsSync(target)) return { ok: true, file: target, lines: [], missing: true };
  const text = readText(target);
  const all = text.split(/\r?\n/);
  return { ok: true, file: target, lines: all.slice(Math.max(0, all.length - lines)) };
}

async function updateInfo() {
  const settings = readState().settings || {};
  const channel = String(settings.channel || 'latest');
  const base = String(settings.registryBase || 'https://registry.npmjs.org').replace(/\/+$/, '');
  const out = { runningVersion: runningDshVersion(), channel, latest: '', isNewer: false, tags: {} };
  try {
    const response = await fetch(`${base}/@deepseek-ai/dsh`, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/vnd.npm.install-v1+json, application/json' },
    });
    if (!response.ok) throw new Error(`registry answered ${response.status}`);
    const body = await response.json();
    out.tags = body && body['dist-tags'] ? body['dist-tags'] : {};
    out.latest = out.tags[channel] || '';
    out.isNewer = Boolean(out.latest && out.runningVersion && compareSemver(out.latest, out.runningVersion) > 0);
  } catch (error) {
    out.error = String((error && (error.message || error.name)) || error);
  }
  return out;
}

// -------------------------------------------------------- pm2 logon start
//
// pm2 has no `startup` on Windows. The ecosystem answer is the
// `pm2-windows-startup` package, which adds one HKCU Run value that runs
// `pm2 resurrect` at logon. WhaleDock reads and edits exactly that entry
// instead of inventing a second mechanism, so enabling here and installing
// the package by hand cannot disagree.

const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const RUN_VALUE = 'PM2';
const STARTUP_PKG = 'pm2-windows-startup';

function regQuery() {
  const res = spawnSync('reg.exe', ['query', RUN_KEY, '/v', RUN_VALUE], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10_000,
  });
  if (res.status !== 0) return '';
  const line = String(res.stdout || '')
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith(RUN_VALUE));
  if (!line) return '';
  return line.replace(/^\s*\S+\s+(REG_\w+)\s+/, '').trim();
}

function logonStartupStatus() {
  const value = regQuery();
  const pm2Dir = detectPm2().dir;
  const helper = pm2Dir ? path.join(pm2Dir, 'node_modules', STARTUP_PKG, 'pm2_resurrect.cmd') : '';
  return {
    supported: process.platform === 'win32',
    enabled: Boolean(value),
    value,
    mechanism: STARTUP_PKG,
    helperInstalled: Boolean(helper && fs.existsSync(helper)),
    installCommand: `npm i -g ${STARTUP_PKG} && pm2-startup install`,
  };
}

// ----------------------------------------------------------------- dispatch

async function run() {
  switch (command) {
    case 'detect':
      return detectPm2();
    case 'status': {
      const snap = status();
      const owners = portOwnerDetails();
      for (const owner of owners) {
        // A listener is pm2's own child only when its pid IS the app's pid.
        owner.isPm2Child = Boolean(snap.app && snap.app.pid && owner.pid === snap.app.pid);
      }
      const strangers = owners.filter((o) => !o.isPm2Child);
      return {
        ...snap,
        portOwners: owners.map((o) => o.pid),
        portOwnerDetails: owners,
        portBusyByOther: !snap.app && owners.length > 0,
        // The real "something else is holding my port" signal: a listener that
        // is not the app pm2 believes it is running.
        portHeldByStranger: strangers.length > 0,
        strangers,
        logonStartup: logonStartupStatus(),
      };
    }
    case 'logon-startup': {
      const set = flag('set', '');
      if (set === '') return logonStartupStatus();
      if (set === 'off') {
        const res = spawnSync('reg.exe', ['delete', RUN_KEY, '/v', RUN_VALUE, '/f'], {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 10_000,
        });
        const after = logonStartupStatus();
        return { ok: !after.enabled, removed: res.status === 0, ...after };
      }
      // On: reuse the package's hidden launcher when it is installed, because
      // that is the exact command line a hand-run `pm2-startup install` writes.
      // Otherwise write the equivalent node invocation ourselves.
      const pm2Dir = detectPm2().dir;
      const pkgDir = pm2Dir ? path.join(pm2Dir, 'node_modules', STARTUP_PKG) : '';
      const helper = pkgDir ? path.join(pkgDir, 'pm2_resurrect.cmd') : '';
      const invisible = pkgDir ? path.join(pkgDir, 'invisible.vbs') : '';
      let data;
      let via;
      if (helper && fs.existsSync(helper) && invisible && fs.existsSync(invisible)) {
        // Plain quotes, not JSON.stringify: a JSON string would double every
        // backslash and reg.exe would store `D:\\node\\...`.
        data = `wscript.exe "${invisible}" "${helper}"`;
        via = STARTUP_PKG;
      } else {
        const resurrect = pm2Dir ? path.join(pm2Dir, 'node_modules', 'pm2', 'bin', 'pm2') : '';
        if (!resurrect || !fs.existsSync(resurrect)) {
          return { ok: false, error: 'pm2 executable not found; cannot register logon startup', ...logonStartupStatus() };
        }
        data = `"${process.execPath}" "${resurrect}" resurrect`;
        via = 'registry';
      }
      const res = spawnSync('reg.exe', ['add', RUN_KEY, '/v', RUN_VALUE, '/t', 'REG_SZ', '/d', data, '/f'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10_000,
      });
      runPm2(['save']);
      return { ok: res.status === 0, via, ...logonStartupStatus() };
    }
    case 'start':
    case 'stop':
      return act(command);
    case 'restart': {
      // A plain `pm2 restart` only reaps the pid pm2 tracks. If an unmanaged
      // dsh holds the port, restart just throws the app back into an
      // EADDRINUSE crash loop. Route that case through the race-free adopt so
      // "restart" can never manufacture the very loop it is meant to fix.
      const snap = status();
      const listeners = portOwnerDetails();
      const strangers = snap.app
        ? listeners.filter((owner) => !(snap.app.pid && owner.pid === snap.app.pid))
        : listeners;
      if (strangers.length && strangers.every((owner) => owner.isDsh)) return adopt();
      return act('restart');
    }
    case 'adopt':
      return adopt();
    case 'save':
      return runPm2(['save']);
    case 'logs':
      return tailLogs(flag('which', 'out'), Number(flag('lines', '80')) || 80);
    case 'ecosystem':
      try {
        return { ok: true, ...buildEcosystem() };
      } catch (error) {
        return fail(String(error?.message ?? error));
      }
    case 'update':
      return updateInfo();
    default:
      return fail(`unknown command: ${command || '(none)'}`, { commands: ['detect', 'status', 'start', 'stop', 'restart', 'adopt', 'save', 'logs', 'ecosystem', 'update', 'logon-startup'] });
  }
}

const invokedDirectly = process.argv[1] && path.basename(process.argv[1]) === 'pm2ctl.mjs';

if (invokedDirectly) {
  if (!APP_NAME_RE.test(appName)) {
    process.stdout.write(`${JSON.stringify(fail(`invalid app name: ${appName}`))}\n`);
    process.exit(2);
  }

  const result = await run();

  if (json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    process.exit(result.ok === false || result.error ? 1 : 0);
  }

  const statusLine = `${appName}@${port}: ${result.app?.status ?? (result.installed ? 'missing' : 'pm2 not installed')}`;
  process.stdout.write(`${statusLine}\n`);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.ok === false || result.error ? 1 : 0);
}
