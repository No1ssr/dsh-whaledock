import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

// apply() writes its state under DSH_HOME. Keep every run away from the real
// profile and set the variable before importing the module that snapshots it.
const sandboxHome = fs.mkdtempSync(path.join(os.tmpdir(), 'whaledock-route-test-'));
process.env.DSH_HOME = sandboxHome;
const { apply, inject, routeRejection, PLUGIN_VERSION } = await import('../index.js');

after(() => fs.rmSync(sandboxHome, { recursive: true, force: true }));

function request({ method = 'GET', url = '/api/whaledock/status', headers = {}, body = '' } = {}) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  Object.assign(req, { method, url, headers });
  return req;
}

function response() {
  const out = { status: 0, headers: {}, body: '', headersSent: false, ended: false };
  return {
    out,
    writeHead(status, headers = {}) {
      out.status = status;
      out.headers = headers;
      out.headersSent = true;
      return this;
    },
    end(body) {
      if (body !== undefined && body !== null) out.body += String(body);
      out.ended = true;
    },
  };
}

/** Capture what the plugin registers into the host without starting its timers. */
function register(connection) {
  const routes = new Map();
  const disposers = [];
  const ctx = {
    get(service) {
      return service === 'connection' ? connection : undefined;
    },
    webServer: {
      register(route) {
        assert.equal(routes.has(route.path), false, `duplicate route ${route.path}`);
        routes.set(route.path, route);
        return () => routes.delete(route.path);
      },
    },
    effect(effect) {
      const dispose = effect();
      disposers.push(dispose);
      return dispose;
    },
  };
  apply(ctx, { trayEnabled: false, updateCheckOnLoad: false });
  return { routes, dispose: () => disposers.forEach((fn) => fn?.()) };
}

const LIVE_PEER = { id: 'peer', principal: { kind: 'owner' }, signal: new AbortController().signal };
const DSH_03_CONNECTION = { admit() {} };

test('the Host reports the WhaleDock version from the loaded package manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(PLUGIN_VERSION, manifest.version);
  assert.match(PLUGIN_VERSION, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
});

test('every WhaleDock route is exact and explicitly registered with auth: required', () => {
  assert.deepEqual(inject, ['webServer', 'connection']);
  const { routes, dispose } = register(DSH_03_CONNECTION);
  const expected = [
    '/api/whaledock/status',
    '/api/whaledock/pm2/install-check',
    '/api/whaledock/app/adopt',
    '/api/whaledock/app/stop',
    '/api/whaledock/app/restart',
    '/api/whaledock/logs',
    '/api/whaledock/autostart',
    '/api/whaledock/update',
    '/api/whaledock/tray/start',
    '/api/whaledock/tray/stop',
    '/api/whaledock/config',
  ];
  assert.deepEqual([...routes.keys()].sort(), expected.sort());
  for (const route of routes.values()) {
    assert.equal(route.kind, 'exact', route.path);
    assert.equal(route.auth, 'required', `${route.path} must opt into DSH route admission`);
  }
  dispose();
  assert.equal(routes.size, 0, 'effect disposers unregister every route');
});

test('DSH 0.3+ defers to WebServer admission and refuses a call with no admitted Peer', async () => {
  let admitCalls = 0;
  const connection = { admit() { admitCalls += 1; return { peer: { id: 'spoofed' } }; } };
  assert.equal(routeRejection(connection, request(), LIVE_PEER), undefined);
  assert.equal(routeRejection(connection, request()), 401);
  assert.equal(routeRejection(connection, request(), { signal: AbortSignal.abort() }), 401);
  assert.equal(admitCalls, 0, 'the handler does not repeat or replace host admission');

  const { routes, dispose } = register(connection);
  const res = response();
  await routes.get('/api/whaledock/status').handler(request(), res);
  assert.equal(res.out.status, 401);
  assert.equal(res.out.body, 'unauthorized');
  assert.equal(res.out.headers['cache-control'], 'no-store');
  assert.equal(admitCalls, 0, 'no business logic may run without the Peer passed by WebServer');
  dispose();
});

test('the handler guard fails closed when the host publishes neither admission primitive', async () => {
  for (const connection of [undefined, null, {}, { admit: 'not-a-function' }]) {
    assert.equal(routeRejection(connection, request(), LIVE_PEER), 503);
  }
  const { routes, dispose } = register({});
  const res = response();
  await routes.get('/api/whaledock/status').handler(request(), res, LIVE_PEER);
  assert.equal(res.out.status, 503);
  assert.equal(res.out.body, 'authentication unavailable');
  assert.equal(res.out.headers['cache-control'], 'no-store');
  dispose();
});

test('legacy connection.requestRejection is still honoured, and its failures stay closed', () => {
  const req = request();
  const seen = [];
  let answer;
  const legacy = { requestRejection(request) { seen.push(request); return answer; } };
  answer = undefined;
  assert.equal(routeRejection(legacy, req), undefined);
  assert.equal(seen[0], req);
  for (const status of [401, 403, 503]) {
    answer = status;
    assert.equal(routeRejection(legacy, req), status);
  }
  for (const odd of [null, true, false, 0, 'nope']) {
    answer = odd;
    assert.equal(routeRejection(legacy, req), 403, 'any defined answer other than a valid status refuses');
  }
  assert.equal(routeRejection({ requestRejection() { throw new Error('boom'); } }, req), 503);
});

test('an explicitly admitted Peer reaches the handler, which still requires same-origin JSON writes', async () => {
  const { routes, dispose } = register(DSH_03_CONNECTION);
  const config = routes.get('/api/whaledock/config');

  const ok = response();
  await config.handler(request({
    method: 'POST',
    url: '/api/whaledock/config',
    headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'content-type': 'application/json' },
    body: '{}',
  }), ok, LIVE_PEER);
  assert.equal(ok.out.status, 400);
  assert.equal(JSON.parse(ok.out.body).error, 'no known configuration keys in the body');

  const crossOrigin = response();
  await config.handler(request({
    method: 'POST',
    headers: { host: '127.0.0.1:3080', origin: 'http://evil.example', 'content-type': 'application/json' },
    body: '{}',
  }), crossOrigin, LIVE_PEER);
  assert.equal(crossOrigin.out.status, 403);
  assert.equal(JSON.parse(crossOrigin.out.body).error, 'cross-origin request rejected');

  const form = response();
  await config.handler(request({
    method: 'POST',
    headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'content-type': 'text/plain' },
    body: '{}',
  }), form, LIVE_PEER);
  assert.equal(form.out.status, 400);
  assert.equal(JSON.parse(form.out.body).error, 'content-type must be application/json');

  dispose();
});
