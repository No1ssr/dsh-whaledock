import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJlist, compareSemver } from '../bin/pm2ctl.mjs';

const sample = [
  {
    pid: 7160,
    name: 'dsh-web',
    monit: { cpu: 6.4, memory: 377528320 },
    pm2_env: {
      status: 'online',
      restart_time: 4,
      unstable_restarts: 1,
      pm_uptime: 1797384893868,
      pm_exec_path: 'D:\\node\\node_global\\node_modules\\@deepseek-ai\\dsh\\dsh_link\\lib\\bin.js',
      pm_cwd: 'D:\\Programs\\.workbuddy\\DSH',
      args: ['web', '--port', '3080', '--no-open'],
      pm_out_log_path: 'D:\\logs\\out.log',
      pm_err_log_path: 'D:\\logs\\err.log',
      autorestart: true,
      max_restarts: 10,
      env: { DSH_WEB_MANAGED: 'pm2', PATH: 'x' },
    },
  },
];

test('parseJlist maps the fields the page shows', () => {
  const [app] = parseJlist(JSON.stringify(sample));
  assert.equal(app.name, 'dsh-web');
  assert.equal(app.status, 'online');
  assert.equal(app.restarts, 4);
  assert.equal(app.memory, 377528320);
  assert.equal(app.script.endsWith('bin.js'), true);
  assert.equal(app.cwd, 'D:\\Programs\\.workbuddy\\DSH');
  assert.deepEqual(app.args, ['web', '--port', '3080', '--no-open']);
  assert.equal(app.errLog, 'D:\\logs\\err.log');
  assert.equal(app.env.DSH_WEB_MANAGED, 'pm2');
});

test('parseJlist tolerates banner text around the array', () => {
  const raw = `[PM2] Spawning PM2 daemon\n${JSON.stringify(sample)}\n`;
  assert.equal(parseJlist(raw).length, 1);
});

test('parseJlist treats empty output as no apps', () => {
  assert.deepEqual(parseJlist(''), []);
  assert.deepEqual(parseJlist('   \r\n'), []);
});

test('parseJlist refuses non-JSON output', () => {
  assert.throws(() => parseJlist('command not found'), /no JSON array/);
});

test('compareSemver orders release, prerelease and older versions', () => {
  assert.equal(compareSemver('0.3.0', '0.3.0'), 0);
  assert.equal(compareSemver('0.3.0', '0.3.0-rc.1'), 1);
  assert.equal(compareSemver('0.3.0-rc.2', '0.3.0-rc.1'), 1);
  assert.equal(compareSemver('0.3.0-rc.1', '0.3.0-rc.2'), -1);
  assert.equal(compareSemver('0.2.9', '0.3.0'), -1);
  assert.equal(compareSemver('0.3.1', '0.3.0'), 1);
  assert.equal(compareSemver('v0.3.0', '0.3.0'), 0);
  assert.equal(compareSemver('garbage', '0.3.0'), 0);
});