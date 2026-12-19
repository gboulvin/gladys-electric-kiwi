import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ElectricKiwiClient, buildSnapshot, findKey, intervalToTime } from '../src/electrickiwi.js';
import {
  BALANCE_LOW_TRIGGER,
  HOP_SLOT_CHANGED_TRIGGER,
  account,
  detectEvents,
  refreshAccount,
  resetAccountState,
} from '../src/devices/account.js';
import { DEVICE_BLUEPRINTS, buildDiscoveredDevices, createPoller } from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { STATUS_WIDGET, WIDGETS } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// A fake Electric Kiwi cloud: records every call, answers by route.
function fakeCloud({ balance = 42.5, start = 27, end = 29, failTokens = false } = {}) {
  const calls = [];
  const state = { balance, start, end };
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url);
    calls.push({ method: init.method ?? 'GET', pathname, body: init.body });
    if (pathname === '/oauth/token') {
      return failTokens
        ? json({}, 401)
        : json({ access_token: 'access-1', refresh_token: 'refresh-2', expires_in: 3600 });
    }
    if (pathname === '/session/') {
      return json({ data: { customer_number: 1234, connection: { id: 77 } } });
    }
    if (pathname.startsWith('/account-summary/')) {
      return json({
        data: { total_running_balance: state.balance, next_billing_date: '2026-01-15' },
      });
    }
    if (pathname.startsWith('/hop/') && init.method === 'POST') {
      state.start = JSON.parse(init.body).start;
      state.end = state.start + 2;
      return json({});
    }
    if (pathname.startsWith('/hop/')) {
      return json({ data: { start: { interval: state.start }, end: { interval: state.end } } });
    }
    if (pathname.startsWith('/consumption/')) {
      return json({ data: [{ consumption: 3.5 }, { consumption: 1.5 }] });
    }
    return json({}, 404);
  };
  return { calls, state, fetchImpl };
}

// Tests never write under /data.
process.env.DATA_DIR = await mkdtemp(path.join(tmpdir(), 'ek-data-'));

const credentials = { client_id: 'id', client_secret: 'secret', refresh_token: 'refresh-1' };

async function newClient(cloud) {
  const dir = await mkdtemp(path.join(tmpdir(), 'ek-'));
  const tokenFile = path.join(dir, 'token.json');
  return {
    client: new ElectricKiwiClient(credentials, { fetchImpl: cloud.fetchImpl, tokenFile }),
    tokenFile,
  };
}

// refreshAccount builds its own client from the config: route it to the fake.
function withFakeFetch(cloud) {
  const original = globalThis.fetch;
  globalThis.fetch = cloud.fetchImpl;
  return () => {
    globalThis.fetch = original;
    resetAccountState();
  };
}

const config = normalizeConfig({ ...credentials });

test('intervalToTime maps the half-hour intervals', () => {
  assert.equal(intervalToTime(1), '00:00');
  assert.equal(intervalToTime(2), '00:30');
  assert.equal(intervalToTime(48), '23:30');
  assert.equal(intervalToTime(49), undefined);
  assert.equal(findKey({ a: { b: 1 } }, ['b']), 1);
});

test('buildSnapshot tolerates missing fields', () => {
  const snapshot = buildSnapshot({ session: {}, summary: {}, hop: {}, consumption: undefined });
  assert.equal(snapshot.balance, undefined);
  assert.equal(snapshot.hopStart, undefined);
});

test('the client refreshes the token, stores the rotated one and reads the snapshot', async () => {
  const cloud = fakeCloud();
  const { client, tokenFile } = await newClient(cloud);
  const snapshot = await client.getSnapshot();
  assert.equal(snapshot.balance, 42.5);
  assert.equal(snapshot.consumption, 5);
  assert.equal(snapshot.hopStart, '13:00');
  assert.equal(snapshot.hopEnd, '14:00');
  assert.equal(cloud.calls.filter((c) => c.pathname === '/oauth/token').length, 1);
  const stored = JSON.parse(await readFile(tokenFile, 'utf8'));
  assert.equal(stored.refresh_token, 'refresh-2');
  assert.equal(stored.origin, 'refresh-1');
});

test('an authentication failure is reported without leaking secrets', async () => {
  const { client } = await newClient(fakeCloud({ failTokens: true }));
  await assert.rejects(client.getSnapshot(), (err) => {
    assert.match(err.message, /HTTP 401/);
    assert.ok(!err.message.includes('secret'));
    return true;
  });
});

test('setHopSlot posts the interval', async () => {
  const cloud = fakeCloud();
  const { client } = await newClient(cloud);
  await client.setHopSlot(5);
  const post = cloud.calls.find((c) => c.method === 'POST' && c.pathname.startsWith('/hop/'));
  assert.equal(post.pathname, '/hop/1234/77/');
  assert.deepEqual(JSON.parse(post.body), { start: 5 });
});

test('the account device carries the mandatory feature properties', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, config);
  for (const feature of device.features) {
    for (const key of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[key], undefined, `${feature.external_id}: ${key}`);
    }
  }
  assert.equal(DEVICE_BLUEPRINTS.length, 1);
});

test('publishing the discovered devices is accepted by the fake Gladys', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
});

test('a poll publishes the states, and the poller honours the interval', async () => {
  const cloud = fakeCloud();
  const restore = withFakeFetch(cloud);
  try {
    const gladys = createFakeGladys();
    const poll = createPoller();
    const device = { external_id: account.deviceExternalId(gladys) };
    assert.equal(await poll(gladys, device, config), true);
    assert.equal(await poll(gladys, device, config), false, 'not due yet');
    const published = new Map(
      gladys.fake.states.map((s) => [s.device_feature_external_id, s.state ?? s.text]),
    );
    assert.equal(published.size, 5);
    assert.ok([...published.values()].includes(42.5));
    assert.ok([...published.values()].includes('13:00'));
  } finally {
    restore();
  }
});

test('detectEvents: nothing on the first read, balance_low on the crossing only', () => {
  const base = { balance: 30, hopStart: '13:00', hopEnd: '14:00' };
  assert.deepEqual(detectEvents(undefined, base, 20), []);
  assert.deepEqual(detectEvents(base, base, 20), []);
  const low = detectEvents(base, { ...base, balance: 10 }, 20);
  assert.deepEqual(low, [{ key: BALANCE_LOW_TRIGGER, data: { balance: 10, threshold: 20 } }]);
  assert.deepEqual(detectEvents({ ...base, balance: 10 }, { ...base, balance: 5 }, 20), []);
  const moved = detectEvents(base, { ...base, hopStart: '14:00', hopEnd: '15:00' }, 20);
  assert.equal(moved[0].key, HOP_SLOT_CHANGED_TRIGGER);
  assert.deepEqual(moved[0].data, { start: '14:00', end: '15:00' });
});

test('the triggers are really emitted, with declared data only', async () => {
  const cloud = fakeCloud();
  const restore = withFakeFetch(cloud);
  try {
    const gladys = createFakeGladys();
    await refreshAccount(gladys, config);
    assert.equal(gladys.fake.sceneEvents.length, 0);
    cloud.state.balance = 5;
    cloud.state.start = 31;
    cloud.state.end = 33;
    await refreshAccount(gladys, config);
    assert.deepEqual(gladys.fake.sceneEvents.map((e) => e.key).sort(), [
      BALANCE_LOW_TRIGGER,
      HOP_SLOT_CHANGED_TRIGGER,
    ]);
  } finally {
    restore();
  }
});

test('scene actions: refresh_account returns outputs, set_hop_slot posts and validates', async () => {
  const cloud = fakeCloud();
  const restore = withFakeFetch(cloud);
  try {
    const gladys = createFakeGladys();
    assert.deepEqual(await SCENE_ACTIONS.refresh_account(gladys, { fields: {}, config }), {
      balance: 42.5,
      consumption: 5,
    });
    assert.deepEqual(await SCENE_ACTIONS.set_hop_slot(gladys, { fields: { slot: '5' }, config }), {
      slot: 5,
    });
    assert.ok(cloud.calls.some((c) => c.method === 'POST'));
    await assert.rejects(SCENE_ACTIONS.set_hop_slot(gladys, { fields: { slot: '99' }, config }));
  } finally {
    restore();
  }
});

test('the widget content is valid, its live tiles exist and its button works', async () => {
  const cloud = fakeCloud();
  const restore = withFakeFetch(cloud);
  try {
    const gladys = createFakeGladys();
    const widget = WIDGETS[STATUS_WIDGET];
    const empty = await widget.get(gladys, { settings: {}, language: 'en', config });
    assert.deepEqual(validateWidgetContent(empty), []);
    await widget.action(gladys, { actionKey: 'refresh', params: {}, settings: {}, config });
    const content = await widget.get(gladys, { settings: {}, language: 'en', config });
    assert.deepEqual(validateWidgetContent(content), []);
    const ids = new Set(
      buildDiscoveredDevices(gladys, config).flatMap((d) => d.features.map((f) => f.external_id)),
    );
    for (const tile of content.components.filter((c) => c.device_feature)) {
      assert.ok(ids.has(tile.device_feature));
    }
    await assert.rejects(widget.action(gladys, { actionKey: 'nope', config }));
  } finally {
    restore();
  }
});

test('the test_connection action answers in four languages', async () => {
  const restore = withFakeFetch(fakeCloud());
  try {
    const message = await account.actions.test_connection(createFakeGladys(), { config });
    assert.deepEqual(Object.keys(message), ['en', 'fr', 'de', 'es']);
  } finally {
    restore();
  }
});

test('normalizeConfig applies defaults and trims credentials', () => {
  const normalized = normalizeConfig({ client_id: ' a ', poll_frequency: '600' });
  assert.equal(normalized.client_id, 'a');
  assert.equal(normalized.poll_frequency, 600);
  assert.equal(normalized.low_balance_threshold, 20);
});
