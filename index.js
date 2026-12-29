/**
 * WhaleDock — Host half.
 *
 * One job: make pm2 visible and operable from inside Harness, and keep a tray
 * icon that speaks the same language. It never starts `dsh web` itself and
 * never kills processes by command line; every action goes through
 * `bin/pm2ctl.mjs`, so the tray and this Host half cannot drift apart.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const name = 'whaledock';
// Connection owns the browser trust fence and cookie verification that
// WebServer's `auth: 'required'` routes delegate to. Wait for both services so
// every route is registered into a host that can actually admit it.
export const inject = ['webServer', 'connection'];

/**
 * Defaults and coercion live here instead of a Config schema: the row's
 * config is written by our own settings page through the config editor, and
 * a missing or partial row must still boot the plugin with usable values.
 */
const DEFAULTS = {
  appName: 'dsh-web',
  port: 3080,
  cwd: '',
  dshBin: '',
  channel: 'latest',
  registryBase: 'https://registry.npmjs.org',
  trayEnabled: true,
  trayIcon: 'whale-girl',
  pollIntervalMs: 5000,
  updateCheckOnLoad: true,
};

function normalizeConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const pick = (key) => (source[key] === undefined || source[key] === null ? DEFAULTS[key] : source[key]);
  const port = Number(pick('port'));
  const poll = Number(pick('pollIntervalMs'));
  return {
    appName: String(pick('appName') || DEFAULTS.appName),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULTS.port,
    cwd: String(pick('cwd') || ''),
    dshBin: String(pick('dshBin') || ''),
    channel: String(pick('channel') || DEFAULTS.channel),
    registryBase: String(pick('registryBase') || DEFAULTS.registryBase),
    trayEnabled: Boolean(pick('trayEnabled')),
    trayIcon: ['liangzu', 'whale-girl', 'deepseek'].includes(String(pick('trayIcon'))) ? String(pick('trayIcon')) : DEFAULTS.trayIcon,
    pollIntervalMs: Number.isInteger(poll) && poll >= 1000 && poll <= 60_000 ? poll : DEFAULTS.pollIntervalMs,
    updateCheckOnLoad: Boolean(pick('updateCheckOnLoad')),
  };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CTL = path.join(HERE, 'bin', 'pm2ctl.mjs');
const TASK = path.join(HERE, 'bin', 'task.ps1');
const TRAY = path.join(HERE, 'tray.ps1');
const ICON_DIR = path.join(HERE, 'icons');

// The settings page asks the Host what is actually loaded, rather than keeping
// a second version string in client.js that a release bump could forget.
function readPackageVersion() {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'));
    return typeof manifest.version === 'string' ? manifest.version.trim() : '';
  } catch {
    return '';
  }
}
export const PLUGIN_VERSION = readPackageVersion();

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const DATA_DIR = path.join(DSH_HOME, 'dsh-whaledock');
const STATE_PATH = path.join(DATA_DIR, 'state.json');
const TRAY_CONFIG = path.join(DATA_DIR, 'tray.config.json');
const TASK_NAME = 'WhaleDock Tray';
const OLD_TRAY_MUTEX = 'Global\\dsh-tray-launcher';
const OUR_TRAY_MUTEX = 'Global\\dsh-whaledock-tray';
const APP_NAME_RE = /^[A-Za-z0-9._-]+$/;
const CONFIG_KEYS = new Set([
  'appName',
  'port',
  'cwd',
  'dshBin',
  'channel',
  'registryBase',
  'trayEnabled',
  'trayIcon',
  'pollIntervalMs',
  'updateCheckOnLoad',
]);

// --------------------------------------------------------------- state file

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function writeState(patch) {
  const next = { ...readState(), ...patch, updatedAt: new Date().toISOString() };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // A read-only home directory must not break the page; the response still
    // carries the live pm2 status.
  }
  return next;
}

// ------------------------------------------------------------ pm2ctl bridge

function ctlArgs(config, extra) {
  return [
    CTL,
    ...extra,
    '--json',
    '--data-dir',
    DATA_DIR,
    '--app',
    String(config.appName ?? 'dsh-web'),
    '--port',
    String(config.port ?? 3080),
    '--cwd',
    String(config.cwd ?? ''),
    '--dsh-bin',
    String(config.dshBin ?? ''),
  ];
}

function runCtl(config, extra, timeout = 40_000) {
  const res = spawnSync(process.execPath, ctlArgs(config, extra), {
    encoding: 'utf8',
    windowsHide: true,
    timeout,
  });
  const text = `${res.stdout || ''}`.trim();
  const line = text.split(/\r?\n/).filter(Boolean).pop() ?? '';
  try {
    return JSON.parse(line);
  } catch {
    return {
      ok: false,
      error: (res.stderr || text || 'pm2ctl produced no JSON').slice(0, 500),
      exit: res.status,
    };
  }
}

function spawnCtlDetached(config, extra) {
  const child = spawn(process.execPath, ctlArgs(config, extra), {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

// ------------------------------------------------------------------- tray

/**
 * Probe a named mutex from a helper script file. Returning "is someone else
 * holding it" needs a real attempt to create it, and inline `-Command` quoting
 * of the backslash in `Global\...` is a trap, so the probe lives in a file.
 */
function mutexHeld(name) {
  if (process.platform !== 'win32') return false;
  const probe = path.join(DATA_DIR, 'probe-mutex.ps1');
  const script = [
    '$m = $null',
    '$fresh = $false',
    'try {',
    `  $m = New-Object System.Threading.Mutex($true, '${name}', [ref]$fresh)`,
    '  if ($fresh) { Write-Output "free" } else { Write-Output "held" }',
    '} catch { Write-Output "unknown" }',
    'finally { if ($m) { try { if ($fresh) { $m.ReleaseMutex() } } catch {}; $m.Dispose() } }',
    '',
  ].join('\r\n');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(probe, script, 'utf8');
  } catch {
    return false;
  }
  const res = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', probe], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15_000,
  });
  return String(res.stdout || '').trim() === 'held';
}

function writeTrayConfig(config) {
  // A tray-menu icon switch writes state.json (the user's choice); the loaded
  // profile config is only rewritten when the Host applies its configuration,
  // so it can still name the previous icon. Prefer the recorded choice here so
  // a later tray restart does not silently revert the icon.
  let iconKey = String(config.trayIcon ?? 'whale-girl');
  try {
    const recorded = readState()?.trayIcon ?? readState()?.settings?.trayIcon;
    if (recorded && ['liangzu', 'whale-girl', 'deepseek'].includes(String(recorded))) {
      iconKey = String(recorded);
    }
  } catch {}
  const payload = {
    node: process.execPath,
    pm2ctl: CTL,
    appName: String(config.appName ?? 'dsh-web'),
    port: Number(config.port ?? 3080),
    dataDir: DATA_DIR,
    iconKey,
    iconDir: ICON_DIR,
    pollMs: Number(config.pollIntervalMs ?? 5000),
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TRAY_CONFIG, JSON.stringify(payload, null, 2), 'utf8');
  return TRAY_CONFIG;
}

function runTask(action) {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported-platform' };
  if (!fs.existsSync(TASK)) return { ok: false, error: 'task script missing' };
  const res = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', TASK, '-Config', TRAY_CONFIG, '-Action', action],
    { encoding: 'utf8', windowsHide: true, timeout: 45_000 },
  );
  const line = String(res.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() ?? '';
  try {
    return JSON.parse(line);
  } catch {
    return { ok: false, error: (res.stderr || line || 'task script produced no JSON').slice(0, 400) };
  }
}

function trayStatus() {
  if (process.platform !== 'win32') return { supported: false, running: false, autostart: false };
  if (!fs.existsSync(TRAY_CONFIG)) return { supported: true, running: false, autostart: false, exists: false };
  return { supported: true, ...runTask('status') };
}

function startTray(config, { force = false } = {}) {
  if (process.platform !== 'win32') return { ok: false, reason: 'unsupported-platform' };
  if (!fs.existsSync(TRAY)) return { ok: false, reason: 'tray-script-missing' };
  if (!force && mutexHeld(OLD_TRAY_MUTEX)) {
    writeState({ trayNotice: 'dsh-tray-launcher' });
    return { ok: false, reason: 'old-tray-running' };
  }
  writeTrayConfig(config);
  const result = runTask('start');
  writeState({
    trayDesired: true,
    trayNotice: result.ok === false ? result.error ?? 'start-failed' : null,
    traySpawnedAt: new Date().toISOString(),
  });
  return { ok: result.ok !== false, reason: 'task', task: result };
}

// ----------------------------------------------------------- update check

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

function runningVersion() {
  const candidates = [];
  if (process.argv[1]) candidates.push(path.resolve(path.dirname(process.argv[1]), '..', '..', 'package.json'));
  candidates.push(
    path.join(process.env.NPM_CONFIG_PREFIX || path.join(process.env.APPDATA || '', 'npm'), 'node_modules', '@deepseek-ai', 'dsh', 'dsh_link', 'package.json'),
  );
  for (const file of candidates) {
    try {
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (manifest?.name?.includes('dsh') && manifest?.version) return { version: manifest.version, file };
    } catch {
      // next candidate
    }
  }
  return { version: '', file: null };
}

const updateCache = { at: 0, key: '', value: null };

async function checkUpdate(config, { force = false } = {}) {
  const channel = String(config.channel || 'latest');
  const base = String(config.registryBase || 'https://registry.npmjs.org').replace(/\/+$/, '');
  const cacheKey = `${base}|${channel}`;
  if (!force && updateCache.value && updateCache.key === cacheKey && Date.now() - updateCache.at < 10 * 60_000) {
    return { ...updateCache.value, cached: true };
  }
  const running = runningVersion();
  const result = {
    runningVersion: running.version,
    runningFrom: running.file,
    channel,
    registryBase: base,
    latest: '',
    tags: {},
    publishedAt: '',
    isNewer: false,
    checkedAt: new Date().toISOString(),
    pageUrl: 'https://github.com/deepseek-ai/deepseek-harness/releases',
    npmUrl: 'https://www.npmjs.com/package/@deepseek-ai/dsh?activeTab=versions',
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${base}/@deepseek-ai/dsh`, {
      signal: controller.signal,
      headers: { accept: 'application/vnd.npm.install-v1+json, application/json' },
    });
    if (!response.ok) throw new Error(`registry answered ${response.status}`);
    const body = await response.json();
    result.tags = body?.['dist-tags'] && typeof body['dist-tags'] === 'object' ? body['dist-tags'] : {};
    result.latest = result.tags[channel] || '';
    result.channelKnown = Boolean(result.latest);
    result.publishedAt = result.latest ? body?.time?.[result.latest] || '' : '';
    result.isNewer = Boolean(result.latest && result.runningVersion && compareSemver(result.latest, result.runningVersion) > 0);
  } catch (error) {
    result.error = error?.name === 'AbortError' ? 'registry request timed out' : String(error?.message ?? error);
  } finally {
    clearTimeout(timer);
  }
  updateCache.at = Date.now();
  updateCache.key = cacheKey;
  updateCache.value = result;
  writeState({ lastUpdateCheck: result });
  return result;
}

// -------------------------------------------------------------- http utils

function sendJson(res, status, body) {
  const text = JSON.stringify(body ?? {});
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(text);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        resolve(null);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

const ADMISSION_UNAVAILABLE = 503;

function refusalStatus(value) {
  return Number.isInteger(value) && value >= 400 && value <= 599 ? value : 403;
}

/**
 * Extra check inside a handler that WebServer has already admitted.
 *
 * DSH 0.3+ (this plugin's supported line) has no `requestRejection`: the host
 * enforces the route's `auth: 'required'` before calling the handler and passes
 * the admitted Peer as the third argument. No Peer means the handler was not
 * reached through that gate, so refuse instead of treating the missing old API
 * as permission.
 *
 * A host that still publishes `connection.requestRejection(req)` (DSH 0.2) is
 * asked too. Neither primitive — or a primitive that throws — fails closed.
 */
export function routeRejection(connection, request, peer) {
  if (!connection || (typeof connection !== 'object' && typeof connection !== 'function')) {
    return ADMISSION_UNAVAILABLE;
  }
  if (typeof connection.admit === 'function') {
    return peer && !peer.signal?.aborted ? undefined : 401;
  }
  if (typeof connection.requestRejection !== 'function') return ADMISSION_UNAVAILABLE;
  try {
    const rejection = connection.requestRejection(request);
    if (rejection === undefined) return undefined;
    return refusalStatus(rejection);
  } catch {
    return ADMISSION_UNAVAILABLE;
  }
}

function refuse(res, status) {
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(status === 401 ? 'unauthorized' : status === 503 ? 'authentication unavailable' : 'forbidden');
}

/**
 * The Host gate: an unadmitted browser (no cookie, wrong host) is rejected
 * before any business logic, and write requests must be same-origin JSON.
 */
function guard(ctx, handler) {
  return async (req, res, peer) => {
    let rejection;
    try {
      rejection = routeRejection(ctx.get('connection'), req, peer);
    } catch {
      rejection = ADMISSION_UNAVAILABLE;
    }
    if (rejection !== undefined) {
      refuse(res, refusalStatus(rejection));
      return;
    }
    const method = String(req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = req.headers.origin;
      if (origin) {
        let sameOrigin = false;
        try {
          sameOrigin = new URL(origin).host.toLowerCase() === String(req.headers.host || '').toLowerCase();
        } catch {
          sameOrigin = false;
        }
        if (!sameOrigin) return sendJson(res, 403, { error: 'cross-origin request rejected' });
      }
      const essence = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
      if (essence !== 'application/json') return sendJson(res, 400, { error: 'content-type must be application/json' });
    }
    try {
      await handler(req, res);
    } catch (error) {
      if (!res.headersSent) sendJson(res, 500, { error: String(error?.message ?? error) });
    }
  };
}

// --------------------------------------------------------------- plugin body

export function apply(ctx, config) {
  const cfg = normalizeConfig(config);
  const platformSupported = process.platform === 'win32';

  // The tray and pm2ctl are separate processes: they read the effective
  // settings from the shared state file, never from this object.
  writeState({
    settings: {
      appName: cfg.appName,
      port: cfg.port,
      cwd: cfg.cwd,
      dshBin: cfg.dshBin,
      channel: cfg.channel,
      registryBase: cfg.registryBase,
      trayIcon: cfg.trayIcon,
    },
  });

  // Two independent logon hooks exist and the page shows both:
  //   - the tray itself (a scheduled task, so the icon is there after sign-in)
  //   - pm2's own resurrect entry (so the apps come back even if the tray is off)
  // Both are read back from the system, never remembered here.
  function autostartStatus() {
    if (process.platform !== 'win32') return { supported: false, enabled: false };
    const task = fs.existsSync(TRAY_CONFIG) ? runTask('status') : { exists: false, autostart: false };
    return {
      supported: true,
      enabled: task.autostart === true,
      taskName: TASK_NAME,
      exists: task.exists === true,
    };
  }

  const statusPayload = () => {
    const live = runCtl(cfg, ['status']);
    const state = readState();
    const tray = trayStatus();
    return {
      ...live,
      whaleDockVersion: PLUGIN_VERSION,
      platform: process.platform,
      supported: platformSupported,
      tray: {
        enabled: Boolean(cfg.trayEnabled),
        running: tray.running === true,
        taskExists: tray.exists === true,
        notice: state.trayNotice ?? null,
        spawnedAt: state.traySpawnedAt ?? null,
        oldTrayRunning: platformSupported ? mutexHeld(OLD_TRAY_MUTEX) : false,
      },
      autostart: autostartStatus(),
      logonStartup: live.logonStartup ?? null,
      update: updateCache.value,
      settings: {
        appName: cfg.appName,
        port: cfg.port,
        cwd: cfg.cwd,
        dshBin: cfg.dshBin,
        channel: cfg.channel,
        registryBase: cfg.registryBase,
        trayEnabled: cfg.trayEnabled,
        trayIcon: cfg.trayIcon,
      },
    };
  };

  const routes = [
    {
      path: '/api/whaledock/status',
      handler: async (req, res) => sendJson(res, 200, statusPayload()),
    },
    {
      path: '/api/whaledock/pm2/install-check',
      handler: async (req, res) => sendJson(res, 200, runCtl(cfg, ['detect'])),
    },
    {
      path: '/api/whaledock/app/adopt',
      handler: async (req, res) => {
        // Ends the DSH that pm2 does not own and hands the port back to pm2.
        // This disconnects the page when the page is served by that very
        // process, so answer first and work afterwards, like restart.
        sendJson(res, 202, { accepted: true, action: 'adopt' });
        setTimeout(() => spawnCtlDetached(cfg, ['adopt']), 400);
      },
    },
    {
      path: '/api/whaledock/app/stop',
      handler: async (req, res) => {
        sendJson(res, 202, { accepted: true, action: 'stop' });
        setTimeout(() => spawnCtlDetached(cfg, ['stop']), 400);
      },
    },
    {
      path: '/api/whaledock/app/restart',
      handler: async (req, res) => {
        sendJson(res, 202, { accepted: true, action: 'restart' });
        setTimeout(() => spawnCtlDetached(cfg, ['restart']), 400);
      },
    },
    {
      path: '/api/whaledock/logs',
      handler: async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        const which = url.searchParams.get('which') === 'err' ? 'err' : 'out';
        const lines = String(Math.min(Math.max(Number(url.searchParams.get('lines')) || 80, 10), 400));
        sendJson(res, 200, runCtl(cfg, ['logs', '--which', which, '--lines', lines]));
      },
    },
    {
      path: '/api/whaledock/autostart',
      handler: async (req, res) => {
        const body = await readBody(req);
        if (!body || typeof body.enabled !== 'boolean') return sendJson(res, 400, { error: 'body must be {"enabled": boolean}' });
        // `target` picks which of the two logon hooks the switch drives:
        //   tray  -> the tray icon's scheduled task
        //   pm2   -> pm2's own resurrect entry (works with the tray disabled)
        const target = body.target === 'pm2' ? 'pm2' : 'tray';
        if (target === 'pm2') {
          const result = runCtl(cfg, ['logon-startup', '--set', body.enabled ? 'on' : 'off']);
          writeState({ lastLogonStartup: { enabled: body.enabled, at: new Date().toISOString(), ok: result.ok !== false } });
          return sendJson(res, result.ok === false ? 500 : 200, result);
        }
        if (!fs.existsSync(TRAY_CONFIG)) writeTrayConfig(cfg);
        if (body.enabled) {
          // pm2 resurrect needs a saved dump; without one logon starts an empty daemon.
          runCtl(cfg, ['save']);
        }
        const result = runTask(body.enabled ? 'autostart-on' : 'autostart-off');
        writeState({ lastAutostart: { enabled: body.enabled, at: new Date().toISOString(), ok: result.ok !== false } });
        sendJson(res, result.ok === false ? 500 : 200, result);
      },
    },
    {
      path: '/api/whaledock/update',
      handler: async (req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1');
        const force = url.searchParams.get('force') === '1';
        sendJson(res, 200, await checkUpdate(cfg, { force }));
      },
    },
    {
      path: '/api/whaledock/tray/start',
      handler: async (req, res) => {
        const body = (await readBody(req)) ?? {};
        const result = startTray(cfg, { force: body.force === true });
        // 409, not 200: a tray deliberately skipped because of the old plugin
        // must not look like success in the page.
        sendJson(res, result.ok === false ? 409 : 200, result);
      },
    },
    {
      path: '/api/whaledock/tray/stop',
      handler: async (req, res) => {
        // End the task and drop a stop flag: whichever the tray notices first,
        // it exits through its own cleanup path.
        const result = runTask('stop');
        writeState({ trayNotice: 'stopped-by-user', trayDesired: false });
        sendJson(res, result.ok === false ? 500 : 200, result);
      },
    },
    {
      path: '/api/whaledock/config',
      handler: async (req, res) => {
        const body = await readBody(req);
        if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'body must be a JSON object' });
        const patch = {};
        for (const [key, value] of Object.entries(body)) {
          if (!CONFIG_KEYS.has(key)) continue;
          patch[key] = value;
        }
        if (!Object.keys(patch).length) return sendJson(res, 400, { error: 'no known configuration keys in the body' });
        const invalid = validatePatch(patch);
        if (invalid) return sendJson(res, 400, { error: invalid });
        const editor = ctx.get('configEditor');
        const entry = ctx.fiber?.entry;
        if (!editor || !entry) return sendJson(res, 503, { error: 'this profile cannot save plugin configuration' });
        try {
          await editor.edit(entry, (current) => ({ ...current, ...patch }));
          return sendJson(res, 200, { ok: true, saved: patch });
        } catch (error) {
          return sendJson(res, 500, { error: String(error?.message ?? error) });
        }
      },
    },
  ];

  for (const route of routes) {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: route.path,
      auth: 'required',
      handler: guard(ctx, route.handler),
    }));
  }

  // Tray lifecycle: owned by Task Scheduler, never by this process. Anything
  // Harness spawns dies with Harness, which would take the icon down at the
  // moment the user needs it to start Harness again.
  if (platformSupported && cfg.trayEnabled) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        // "Stop tray" must stick across plugin reloads; only an explicit
        // "Start tray" (or clearing the marker) brings it back.
        if (readState().trayDesired === false) return;
        if (mutexHeld(OUR_TRAY_MUTEX)) return;
        startTray(cfg);
      }, 1500);
      return () => clearTimeout(timer);
    });
  }

  if (cfg.updateCheckOnLoad) {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        checkUpdate(cfg).catch(() => {});
      }, 3000);
      return () => clearTimeout(timer);
    });
  }
}

function validatePatch(patch) {
  if (patch.appName !== undefined && !APP_NAME_RE.test(String(patch.appName))) {
    return 'appName may only contain letters, digits, dot, underscore and hyphen';
  }
  if (patch.port !== undefined) {
    const port = Number(patch.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return 'port must be an integer between 1 and 65535';
  }
  if (patch.cwd !== undefined && String(patch.cwd).trim()) {
    if (!fs.existsSync(String(patch.cwd))) return 'cwd does not exist';
  }
  if (patch.registryBase !== undefined && String(patch.registryBase).trim()) {
    try {
      const url = new URL(String(patch.registryBase));
      if (!/^https?:$/.test(url.protocol)) return 'registryBase must be http(s)';
    } catch {
      return 'registryBase is not a valid URL';
    }
  }
  if (patch.trayIcon !== undefined && !['liangzu', 'whale-girl', 'deepseek'].includes(String(patch.trayIcon))) {
    return 'trayIcon must be liangzu, whale-girl or deepseek';
  }
  if (patch.pollIntervalMs !== undefined) {
    const ms = Number(patch.pollIntervalMs);
    if (!Number.isInteger(ms) || ms < 1000 || ms > 60_000) return 'pollIntervalMs must be between 1000 and 60000';
  }
  return '';
}
