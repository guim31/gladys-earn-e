// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, frames of fake EARN-E dongles
// served as the raw results of the core's `udp-broadcast` capture, a manual
// clock and a temporary /data, with the integration wired on top through
// registerHandlers. No timer runs: the tests run the captures with
// `world.capture(...)`.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { Store } from '../../src/store.js';

process.env.LOG_LEVEL ??= 'silent';
// The day boundaries of the tests do not depend on the machine's time zone.
process.env.TZ = 'UTC';

export const FRAMES = JSON.parse(
  readFileSync(new URL('../fixtures/frames.json', import.meta.url), 'utf8'),
);

export const METERS = {
  three: { address: '192.0.2.10', serial: FRAMES.threePhase.realtime.serial },
  single: { address: '192.0.2.11', serial: FRAMES.singlePhase.realtime.serial },
};

/** One datagram as the core returns it. */
export function datagram(address, payload) {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return {
    source_ip: address,
    source_port: 16121,
    payload_base64: Buffer.from(text).toString('base64'),
  };
}

/** The frames of a meter: realtime, and the telegram when asked. */
export function framesOf(meter, { telegram = false, realtime = {} } = {}) {
  const fixture = meter === METERS.three ? FRAMES.threePhase : FRAMES.singlePhase;
  const frames = [datagram(meter.address, { ...fixture.realtime, ...realtime })];
  if (telegram) {
    frames.push(datagram(meter.address, fixture.telegram));
  }
  return frames;
}

// Noon UTC: the same local date in every time zone the CI may run in.
export const T0 = Date.UTC(2026, 11, 9, 12, 0, 0);

export async function createWorld({
  config = { language: 'en' },
  created = [],
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-earn-e-')),
  timings = {},
  connect = true,
} = {}) {
  const gladys = createFakeGladys({ config, devices: created });
  const clock = { now: T0 };
  const app = registerHandlers(gladys, {
    store: new Store(dataDir),
    timers: false,
    timings: { searchMs: 50, searchStepMs: 5, ...timings },
    now: () => clock.now,
  });
  const world = { gladys, fake: gladys.fake, app, hub: app.hub, dataDir, clock };
  /** Advance the clock, then one capture returning these datagrams. */
  world.capture = async (results, { advanceMs = 10_000 } = {}) => {
    clock.now += advanceMs;
    gladys.fake.scanResults['udp-broadcast'] = results;
    await app.hub.captureOnce();
    await app.hub.idle();
  };
  world.stop = () => app.stop();
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return world;
}

/** Add every discovered device in Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
  await world.hub.idle();
}

export const deviceId = (gladys, serial) => gladys.externalIds('meter', serial).device;
export const featureId = (gladys, serial, key) => gladys.externalIds('meter', serial).feature(key);
