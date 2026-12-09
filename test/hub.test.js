import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_MS, THRESHOLDS, evaluateExport } from '../src/triggers.js';
import {
  FRAMES,
  METERS,
  createAll,
  createWorld,
  datagram,
  deviceId,
  featureId,
  framesOf,
} from './helpers/world.js';

const both = (options) => [...framesOf(METERS.three, options), ...framesOf(METERS.single, options)];

test('a meter is offered once its first telegram is in, with what it reports', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(both());
  assert.deepEqual(world.fake.discoveredDevices, [], 'no telegram yet: incomplete structure');
  assert.equal(world.fake.connectionStatus.connected, true, 'heard, waiting for the telegram');

  await world.capture(both({ telegram: true }));
  const devices = world.fake.discoveredDevices;
  assert.equal(devices.length, 2);
  const [three, single] = devices;
  assert.equal(three.name, 'EARN-E P1 0001');
  assert.equal(three.external_id, deviceId(world.gladys, METERS.three.serial));
  assert.equal(three.should_poll, false);
  assert.equal(three.model, 'P1 Meter');
  assert.deepEqual(three.params, [
    { name: 'IP_ADDRESS', value: '192.0.2.10' },
    { name: 'SERIAL_NUMBER', value: METERS.three.serial },
    { name: 'FIRMWARE', value: '1.0.0' },
  ]);
  const keys = (device) => device.features.map((f) => f.external_id.split(':').pop());
  assert.deepEqual(keys(three), [
    'power-import',
    'power-export',
    'energy-import',
    'energy-export',
    'energy-import-t1',
    'energy-import-t2',
    'energy-export-t1',
    'energy-export-t2',
    'voltage-l1',
    'voltage-l2',
    'voltage-l3',
    'current-l1',
    'current-l2',
    'current-l3',
    'gas',
    'wifi',
  ]);
  assert.deepEqual(
    keys(single).filter((key) => /voltage|current|gas/.test(key)),
    ['voltage-l1', 'current-l1'],
    'single phase, no gas meter',
  );
});

test('a meter that never sends a telegram is offered after 90 s anyway', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.single));
  await world.capture(framesOf(METERS.single), { advanceMs: 60_000 });
  assert.equal(world.fake.discoveredDevices.length, 0);
  await world.capture(framesOf(METERS.single), { advanceMs: 31_000 });
  assert.equal(world.fake.discoveredDevices.length, 1);
});

test('states go out once the device exists, converted, and slow ones once a minute', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(both({ telegram: true }));
  assert.equal(world.fake.states.length, 0, 'nothing before the user adds the meter');

  await createAll(world);
  const id = (key) => featureId(world.gladys, METERS.three.serial, key);
  const state = (key) => world.fake.lastState(id(key));
  assert.equal(state('power-import'), 2500);
  assert.equal(state('power-export'), 0);
  assert.equal(state('energy-import'), 19134.69);
  assert.equal(state('energy-export'), 150);
  assert.equal(state('energy-import-t2'), 6789.012);
  assert.equal(state('voltage-l3'), 231.5);
  assert.equal(state('current-l1'), 10.87);
  assert.equal(state('gas'), 1234.567);
  assert.equal(state('wifi'), 70);
  assert.ok(
    world.fake.transports.some(
      (entry) =>
        entry.device_external_id === deviceId(world.gladys, METERS.three.serial) &&
        entry.transport === 'local',
    ),
  );

  const before = world.fake.states.length;
  await world.capture(
    framesOf(METERS.three, { realtime: { power_delivered: 1.2, voltage_l1: 228 } }),
  );
  assert.equal(state('power-import'), 1200);
  assert.equal(state('voltage-l1'), 230.1, 'a voltage waits a minute');
  assert.equal(world.fake.states.length, before + 1, 'only the power changed');
  await world.capture(framesOf(METERS.three, { realtime: { voltage_l1: 228 } }), {
    advanceMs: 60_000,
  });
  assert.equal(state('voltage-l1'), 228);
});

test('the frames of another address are ignored when an address is set', async (t) => {
  const world = await createWorld({ config: { language: 'en', address: ' 192.0.2.11 ' } });
  t.after(() => world.stop());
  await world.capture(both({ telegram: true }));
  assert.deepEqual(
    world.fake.discoveredDevices.map((device) => device.name),
    ['EARN-E P1 0002'],
  );
  assert.equal(world.fake.connectionStatus.connected, true);

  await world.fake.configUpdated({ language: 'en', address: '192.0.2.99' });
  await world.capture(both({ telegram: true }), { advanceMs: 120_000 });
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /aucune de l'adresse/);
});

test('an address that is not IPv4 is reported, and every meter is listened to', async (t) => {
  const world = await createWorld({ config: { language: 'en', address: '192.0.2.300' } });
  t.after(() => world.stop());
  await world.capture(both({ telegram: true }));
  assert.equal(world.fake.discoveredDevices.length, 2);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.en, /not a valid IPv4/);
});

test('a silent meter goes offline, then online, with its scene events', async (t) => {
  const world = await createWorld({ config: { language: 'en', offline_after: '30' } });
  t.after(() => world.stop());
  await world.capture(both({ telegram: true }));
  await createAll(world);
  const three = deviceId(world.gladys, METERS.three.serial);

  await world.capture(framesOf(METERS.single), { advanceMs: 20_000 });
  assert.deepEqual(world.fake.sceneEvents, []);
  await world.capture(framesOf(METERS.single), { advanceMs: 20_000 });
  assert.deepEqual(world.fake.sceneEvents, [{ key: 'meter_offline', data: { device: three } }]);
  assert.equal(world.fake.transports.at(-1).transport, 'unreachable');
  assert.equal(world.fake.connectionStatus.connected, true, 'the other meter is heard');

  await world.capture(framesOf(METERS.single), { advanceMs: 20_000 });
  assert.equal(world.fake.sceneEvents.length, 1, 'offline once');
  await world.capture(both());
  assert.deepEqual(world.fake.sceneEvents.at(-1), { key: 'meter_online', data: { device: three } });
  assert.equal(world.fake.transports.at(-1).transport, 'local');

  await world.capture([], { advanceMs: 40_000 });
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.de, /kein EARN-E-Zähler gehört/);
});

test('the solar surplus starts after 2 minutes above a step and stops 2 minutes below', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const exporting = (kw) => framesOf(METERS.single, { realtime: { power_returned: kw } });
  await world.capture(framesOf(METERS.single, { telegram: true, realtime: { power_returned: 0 } }));
  await createAll(world);
  const events = () => world.fake.sceneEvents.filter((event) => event.key.startsWith('export_'));

  await world.capture(exporting(1.2));
  await world.capture(exporting(1.2), { advanceMs: 60_000 });
  assert.deepEqual(events(), [], 'not held long enough');
  await world.capture(exporting(0.05), { advanceMs: 10_000 });
  await world.capture(exporting(1.2), { advanceMs: 10_000 });
  await world.capture(exporting(1.2), { advanceMs: 119_000 });
  assert.deepEqual(events(), [], 'the dip restarted the hold');
  await world.capture(exporting(1.2), { advanceMs: 1_000 });
  const device = deviceId(world.gladys, METERS.single.serial);
  assert.deepEqual(
    events().map((event) => event.data),
    [100, 250, 500, 1000].map((threshold) => ({ device, threshold, power: 1200 })),
  );
  assert.ok(events().every((event) => event.key === 'export_started'));

  // 960 W: within the margin of the 1 kW step, the surplus goes on.
  await world.capture(exporting(0.96), { advanceMs: 10_000 });
  await world.capture(exporting(0.96), { advanceMs: 130_000 });
  assert.equal(events().length, 4);
  await world.capture(exporting(0.8), { advanceMs: 10_000 });
  await world.capture(exporting(0.8), { advanceMs: 120_000 });
  assert.deepEqual(events().at(-1), {
    key: 'export_stopped',
    data: { device, threshold: 1000, power: 800 },
  });
});

test('the export ladder fires nothing on the first reading', () => {
  const first = evaluateExport(undefined, 6000, 0);
  assert.deepEqual(first.started, []);
  assert.ok(first.states.every((state) => state.active));
  assert.deepEqual(THRESHOLDS.length, first.states.length);
  const later = evaluateExport(first.states, 0, HOLD_MS);
  assert.deepEqual(later.stopped, [], 'the hold starts now');
  assert.deepEqual(evaluateExport(later.states, 0, 2 * HOLD_MS).stopped, THRESHOLDS);
});

test('the energy of the day comes from the first indexes of the day, and survives a restart', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.three, { telegram: true }));
  await createAll(world);
  const device = deviceId(world.gladys, METERS.three.serial);

  const telegram = (delivered1, returned1, gas) =>
    datagram(METERS.three.address, {
      ...FRAMES.threePhase.telegram,
      energy_delivered_tariff1: delivered1,
      energy_returned_tariff1: returned1,
      gas_delivered: gas,
    });
  await world.capture([telegram(12346.928, 100.5, 1235.067)], { advanceMs: 3_600_000 });
  let ack = await world.fake.sceneAction('get_energy_today', { device });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(ack.data.outputs, {
    imported_kwh: 1.25,
    exported_kwh: 0.5,
    gas_m3: 0.5,
    power_import_w: 2500,
    power_export_w: 0,
  });

  // A restart: the start of the day is read back from /data.
  await world.stop();
  const again = await createWorld({
    dataDir: world.dataDir,
    created: world.fake.discoveredDevices,
  });
  t.after(() => again.stop());
  again.clock.now = world.clock.now;
  assert.equal(again.fake.discoveredDevices.length, 1, 'offered again before any frame');
  await again.capture([telegram(12347.428, 100.5, 1235.067)]);
  ack = await again.fake.sceneAction('get_energy_today', { device });
  assert.equal(ack.data.outputs.imported_kwh, 1.75);

  // The next day starts from its own first index.
  await again.capture([telegram(12350, 101, 1236)], { advanceMs: 24 * 3_600_000 });
  ack = await again.fake.sceneAction('get_energy_today', { device });
  assert.equal(ack.data.outputs.imported_kwh, 0);
});

test('the scene action fails in red on an unknown device or before any index', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  let ack = await world.fake.sceneAction('get_energy_today', { device: 'earn-e:meter:nope' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /n'est pas un compteur EARN-E/);

  await world.capture(framesOf(METERS.single), { advanceMs: 100_000 });
  await world.capture(framesOf(METERS.single));
  await createAll(world);
  ack = await world.fake.sceneAction('get_energy_today', {
    device: deviceId(world.gladys, METERS.single.serial),
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.es, /ningún índice/);
});

test('the "Listen" action reports the meters heard, or fails in red', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  let ack = await world.fake.action('listen', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Aucun compteur EARN-E entendu en 0 s/);

  await world.capture(both({ telegram: true }));
  ack = await world.fake.action('listen', {});
  assert.equal(ack.success, true);
  assert.equal(
    ack.data.message.en,
    '2 EARN-E meter(s) heard: 0001 at 192.0.2.10 (P1 Meter, 1.0.0, three-phase, gas); ' +
      '0002 at 192.0.2.11 (P1 Meter, 1.0.0, single-phase).',
  );
});

test('a capture Gladys refuses is reported, then the recovery', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const scan = world.gladys.scanNetwork.bind(world.gladys);
  world.gladys.scanNetwork = async () => {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  };
  assert.equal(await world.hub.captureOnce(), false);
  assert.match(world.fake.connectionStatus.message.en, /refuses to listen on UDP port 16121/);
  const ack = await world.fake.action('listen', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Gladys refuse d'écouter/);

  world.gladys.scanNetwork = async () => {
    throw Object.assign(new Error('Not found'), { status: 404 });
  };
  await world.hub.captureOnce();
  assert.match(world.fake.connectionStatus.message.en, /update Gladys \(5\.2/);

  world.gladys.scanNetwork = async () => {
    throw Object.assign(new Error('Conflict'), { status: 409 });
  };
  assert.equal(await world.hub.captureOnce(), true, 'a capture in progress is not an error');

  world.gladys.scanNetwork = scan;
  await world.capture(both({ telegram: true }));
  assert.equal(world.fake.connectionStatus.connected, true);
  assert.deepEqual(world.fake.scans.at(-1), { type: 'udp-broadcast', timeout_seconds: 10 });
});

test('the capture loop paces itself when Gladys answers at once', async (t) => {
  const world = await createWorld({ config: { language: 'en', refresh_interval: '5' } });
  t.after(() => world.stop());
  const pauses = [];
  world.hub.sleep = async (ms) => {
    pauses.push(ms);
    if (pauses.length === 1) {
      world.gladys.scanNetwork = async () => {
        throw Object.assign(new Error('Forbidden'), { status: 403 });
      };
    } else {
      world.hub.stopped = true;
    }
  };
  await world.hub.runLoop();
  assert.deepEqual(pauses, [5000, 60_000]);
});

test('a new device in Gladys gets every state at once, and a reconnection resends them', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.three, { telegram: true }));
  await createAll(world);
  const count = world.fake.states.length;
  assert.equal(count, 16);
  await world.hub.resync({ ...world.hub.config });
  assert.equal(world.fake.states.length, 2 * count);
  assert.equal(world.fake.scanRequest !== undefined, true);
  await world.fake.scanRequest();
  assert.equal(world.fake.discoveredDevices.length, 1);
});

test('a failed start is tried again at the next connection', async (t) => {
  const world = await createWorld({ connect: false });
  t.after(() => world.stop());
  const publish = world.gladys.publishTransports.bind(world.gladys);
  let calls = 0;
  world.hub.start = new Proxy(world.hub.start, {
    apply(target, self, args) {
      calls += 1;
      if (calls === 1) {
        return Promise.reject(new Error('Gladys is booting'));
      }
      return Reflect.apply(target, self, args);
    },
  });
  await world.gladys.connect();
  await world.app.ready;
  assert.match(world.fake.connectionStatus.message.en, /Initialization failed/);
  world.gladys.emit('connected');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 2);
  world.gladys.publishTransports = publish;
});

test('an updated device gets every state again', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.three, { telegram: true }));
  await createAll(world);
  const count = world.fake.states.length;
  await world.fake.deviceUpdated(world.fake.discoveredDevices[0]);
  await world.hub.idle();
  assert.equal(world.fake.states.length, 2 * count);
});
