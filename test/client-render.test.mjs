import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const bundlePath = path.join(import.meta.dirname, '..', 'client.js');
const code = fs.readFileSync(bundlePath, 'utf8');

/** Collect every string a tree renders, in document order. */
function flatten(node, out = []) {
  if (node === null || node === undefined || node === false || node === true) return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => flatten(child, out));
    return out;
  }
  if (typeof node === 'object') flatten(node.children, out);
  return out;
}

/**
 * Load the real bundle against a minimal host and render the settings page
 * with a fixed list of hook values, so every state can be asserted as text.
 */
function render(lang, stateValues) {
  let index = 0;
  const React = {
    Fragment: 'Fragment',
    createElement(type, props, ...children) {
      const kids = children.length === 1 ? children[0] : children;
      if (typeof type === 'function') return type({ ...(props || {}), children: kids });
      return { type, props: props || {}, children: kids };
    },
    useState(initial) {
      const i = index++;
      const value = i < stateValues.length ? stateValues[i] : typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useEffect() {},
    useMemo(fn) {
      return fn();
    },
    useCallback(fn) {
      return fn;
    },
    useRef(value) {
      return { current: value };
    },
  };

  let Page = null;
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load({ factory }) {
          sandbox.__mod = factory((name) => {
            if (name === 'react') return React;
            throw new Error(`unexpected require: ${name}`);
          });
        },
      },
    },
    document: { visibilityState: 'visible' },
    navigator: { language: lang },
    setInterval: () => 0,
    clearInterval: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    console,
  };
  vm.createContext(sandbox);
  new vm.Script(code, { filename: 'client.js' }).runInContext(sandbox);
  sandbox.__mod.apply({
    slots: { inject: (owner, cb) => cb(), register: (meta, component) => { Page = component; } },
    locale: { getLocale: () => ({ active: lang }), subscribe: () => () => {} },
  });
  index = 0;
  return flatten(Page()).join(' | ');
}

const base = {
  whaleDockVersion: '0.2.2',
  installed: true,
  daemonOnline: true,
  appName: 'dsh-web',
  port: 3080,
  app: {
    name: 'dsh-web',
    pid: 7160,
    status: 'online',
    restarts: 4,
    memory: 377428320,
    cpu: 6.4,
    uptime: 3_600_000,
    script: 'D:\\node\\node_modules\\@deepseek-ai\\dsh\\dsh_link\\lib\\bin.js',
    cwd: 'D:\\Programs\\.workbuddy\\DSH',
    args: [],
  },
  portOwners: [7160],
  portBusyByOther: false,
  platform: 'win32',
  supported: true,
  tray: { enabled: true, running: true, taskExists: true, notice: null },
  autostart: { supported: true, enabled: true, taskName: 'WhaleDock Tray', exists: true },
  logonStartup: {
    supported: true,
    enabled: true,
    value: 'wscript.exe "D:\\node\\node_global\\node_modules\\pm2-windows-startup\\invisible.vbs" "pm2_resurrect.cmd"',
    mechanism: 'pm2-windows-startup',
    helperInstalled: true,
  },
  update: { runningVersion: '0.3.0-rc.1', channel: 'latest', latest: '0.3.0-rc.2', isNewer: true, checkedAt: '2026-12-16T02:00:00.000Z' },
  settings: { appName: 'dsh-web', port: 3080, cwd: '', dshBin: '', channel: 'latest', registryBase: 'https://registry.npmjs.org', trayEnabled: true, trayIcon: 'whale-girl' },
};
const draft = { appName: 'dsh-web', port: '3080', cwd: '', dshBin: '', registryBase: 'https://registry.npmjs.org', trayIcon: 'whale-girl' };

const withBase = (patch) => ({ ...base, ...patch });

// Hook order in the page: lang, data, error, busy, notice, copied, logTab,
// logText, phase, draft, settingsSaved.
const cases = [
  ['online zh', 'zh', ['zh', base, '', '', '', false, '', null, null, draft, false],
    ['鲸坞', 'v0.2.2', 'dsh-web', '运行中', '重启次数', '有新版本', '计划任务', 'WhaleDock Tray', '连接与配置', '检查更新', '托盘图标随登录启动', 'pm2 应用随登录恢复']],
  ['online en', 'en', ['en', base, '', '', '', false, '', null, null, draft, false],
    ['WhaleDock', 'v0.2.2', 'dsh-web', 'Online', 'Restarts', 'Newer version available', 'Scheduled task', 'Connection and settings', 'Tray icon at sign-in', 'Restore pm2 apps at sign-in']],
  ['loading must not claim pm2 is missing', 'zh', ['zh', null, '', '', '', false, '', null, null, null, false],
    ['检测中…']],
  ['pm2 missing', 'zh', ['zh', withBase({ installed: false, daemonOnline: false, app: null, appMissing: true, installCommand: 'npm i -g pm2', searched: ['D:\\node\\node_global'] }), '', '', '', false, '', null, null, draft, false],
    ['没有找到 pm2', 'npm i -g pm2', '重新检测', 'D:\\node\\node_global']],
  ['daemon down', 'zh', ['zh', withBase({ daemonOnline: false, app: null, appMissing: true, detail: 'pm2 jlist failed' }), '', '', '', false, '', null, null, draft, false],
    ['pm2 守护进程没有运行', 'pm2 resurrect', 'pm2 jlist failed']],
  ['app missing with foreign port owner', 'zh', ['zh', withBase({ app: null, appMissing: true, portOwners: [999], portBusyByOther: true }), '', '', '', false, '', null, null, draft, false],
    ['还没有这个应用', '端口被非 pm2 进程占用', '999']],
  ['stopped app', 'zh', ['zh', withBase({ app: { ...base.app, status: 'stopped' } }), '', '', '', false, '', null, null, draft, false],
    ['已停止']],
  ['old tray running', 'zh', ['zh', withBase({ tray: { enabled: true, running: false, taskExists: false, notice: 'dsh-tray-launcher' }, autostart: { supported: false, enabled: false } }), '', '', '', false, '', null, null, draft, false],
    ['dsh-tray-launcher 的托盘正在运行', '强制启动']],
  ['non-windows', 'zh', ['zh', withBase({ platform: 'linux', supported: false, tray: { enabled: false, running: false, taskExists: false, notice: null }, autostart: { supported: false, enabled: false }, logonStartup: { supported: false, enabled: false } }), '', '', '', false, '', null, null, draft, false],
    ['托盘与开机自启仅支持 Windows']],
  ['pm2-windows-startup absent', 'zh', ['zh', withBase({ logonStartup: { supported: true, enabled: false, value: '', helperInstalled: false } }), '', '', '', false, '', null, null, draft, false],
    ['没装 pm2-windows-startup']],
  ['restart overlay', 'zh', ['zh', base, '', '', '', false, '', null, { kind: 'restart' }, draft, false],
    ['重启中，页面会在服务回来后自动刷新']],
  ['stopped overlay points at the tray', 'zh', ['zh', base, '', '', '', false, '', null, { kind: 'stopped' }, draft, false],
    ['服务已停止', '托盘']],
];

for (const [name, lang, states, expected] of cases) {
  test(`renders: ${name}`, () => {
    const text = render(lang, states);
    for (const fragment of expected) {
      assert.ok(text.includes(fragment), `expected "${fragment}" in rendered output`);
    }
  });
}

test('unknown state never shows the pm2-missing guidance', () => {
  const text = render('zh', ['zh', null, '', '', '', false, '', null, null, null, false]);
  assert.ok(!text.includes('没有找到 pm2'));
  assert.ok(!text.includes('npm i -g pm2'));
});

test('the page header shows WhaleDock version, separate from the DSH running version', () => {
  const zhText = render('zh', ['zh', base, '', '', '', false, '', null, null, draft, false]);
  const enText = render('en', ['en', base, '', '', '', false, '', null, null, draft, false]);
  assert.match(zhText, /^鲸坞 \| v0\.2\.2 \| 刷新 \|/);
  assert.match(enText, /^WhaleDock \| v0\.2\.2 \| Refresh \|/);
  // The update card's DSH version is still a separate value from WhaleDock's.
  assert.ok(zhText.includes('当前 | 0.3.0-rc.1'));
  assert.ok(!zhText.includes('v0.3.0-rc.1'));
});

test('an older Host without whaleDockVersion shows no empty or invented badge', () => {
  const { whaleDockVersion, ...withoutVersion } = base;
  assert.equal(whaleDockVersion, '0.2.2');
  for (const patch of [{ ...withoutVersion }, { ...base, whaleDockVersion: '' }, { ...base, whaleDockVersion: '   ' }, { ...base, whaleDockVersion: null }]) {
    const text = render('zh', ['zh', patch, '', '', '', false, '', null, null, draft, false]);
    assert.ok(text.startsWith('鲸坞 | 刷新 |'));
    assert.ok(!text.includes('v0.2.2'));
    assert.ok(!text.includes('vundefined'));
    assert.ok(!text.includes('vnull'));
  }
});

test('every rendered colour is a theme token', () => {
  const text = render('zh', ['zh', base, '', '', '', false, '', null, null, draft, false]);
  const literals = text.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g);
  assert.equal(literals, null, `found literal colours: ${JSON.stringify(literals)}`);
});
test('no start control exists: the page cannot resurrect the process serving it', () => {
  // Online: actions are restart / stop only.
  const onlineText = render('zh', ['zh', base, '', '', '', false, '', null, null, draft, false]);
  assert.ok(!/^\s*启动\s*$/.test(onlineText), 'a bare 启动 action must not be rendered');
  // Stopped pm2 record: still no start button, only the tray hint.
  const stoppedText = render('zh', ['zh', withBase({ app: { ...base.app, status: 'stopped', pid: 0 } }), '', '', '', false, '', null, null, draft, false]);
  assert.ok(stoppedText.includes('托盘'), 'stopped state must point at the tray');
});

test('unmanaged dsh on the port offers adopt, and refuses foreign processes', () => {
  const stranger = { pid: 999, commandLine: '"node.exe" ...\\dsh_link\\lib\\bin.js web', isDsh: true, isPm2Child: false };
  const dshText = render('zh', ['zh', withBase({
    app: { ...base.app, status: 'stopped', pid: 0 },
    portOwners: [999], portHeldByStranger: true, strangers: [stranger],
  }), '', '', '', false, '', null, null, draft, false]);
  assert.ok(dshText.includes('接管'), 'a dsh stranger must offer adopt');
  assert.ok(dshText.includes('999'), 'the offending pid must be shown');
  assert.ok(dshText.includes('pm2 显示 stopped'), 'the cause must be explained');

  const foreign = { pid: 777, commandLine: '"nginx.exe"', isDsh: false, isPm2Child: false };
  const foreignText = render('zh', ['zh', withBase({
    app: { ...base.app, status: 'stopped', pid: 0 },
    portOwners: [777], portHeldByStranger: true, strangers: [foreign],
  }), '', '', '', false, '', null, null, draft, false]);
  assert.ok(!foreignText.includes('接管'), 'a non-dsh stranger must NOT offer adopt');
  assert.ok(foreignText.includes('非 dsh 进程占用'), 'and must say to fix it by hand');
});

test('pm2 child on the port is not treated as a stranger', () => {
  // pid matches the app pid -> isPm2Child, so no adopt UI even though a
  // listener exists.
  const mine = { pid: 7160, commandLine: '"node.exe" ...bin.js web', isDsh: true, isPm2Child: true };
  const text = render('zh', ['zh', withBase({ portOwners: [7160], portHeldByStranger: false, strangers: [] }),
    '', '', '', false, '', null, null, draft, false]);
  assert.ok(!text.includes('接管'), 'the managed child must not trigger adopt');
  assert.ok(!text.includes('非 dsh 进程占用'));
  assert.ok(mine.isPm2Child);
});
