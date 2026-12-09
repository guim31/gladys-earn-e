#!/usr/bin/env node
// -----------------------------------------------------------------------------
// End-to-end check inside the Docker image, with the Gladys sandbox
// constraints: the whole integration (src/app.js) against the fake Gladys of
// the SDK, whose `udp-broadcast` capture is a REAL UDP socket on port 16121,
// like the core's (server/lib/external-integration/networkDiscovery). Run it
// next to tools/fake-earn-e.mjs on the same Docker bridge network; it prints
// what Gladys would receive and exits 0 when everything was seen.
//
//   docker run --rm --read-only --cap-drop ALL ... -v "$PWD/tools:/app/tools:ro" \
//     -v "$PWD/test:/app/test:ro" --entrypoint node <image> tools/sandbox-check.mjs
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { Store } from '../src/store.js';

const CAPTURE_SECONDS = 3;
const ROUNDS = Number(process.env.ROUNDS ?? 6);

// The core's passive capture: a socket open for the duration of the scan.
function capture(timeoutSeconds) {
  return new Promise((resolve) => {
    const results = [];
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    socket.on('message', (payload, remote) =>
      results.push({
        source_ip: remote.address,
        source_port: remote.port,
        payload_base64: payload.toString('base64'),
      }),
    );
    socket.on('error', (err) => console.error(`capture error: ${err.message}`));
    socket.bind(16121);
    setTimeout(() => {
      socket.close();
      resolve(results);
    }, timeoutSeconds * 1000);
  });
}

const gladys = createFakeGladys({ config: { language: 'fr', refresh_interval: '5' } });
gladys.scanNetwork = async (type, { timeoutSeconds } = {}) => {
  if (type !== 'udp-broadcast') {
    throw Object.assign(new Error('not declared'), { status: 403 });
  }
  return capture(Math.min(timeoutSeconds ?? 10, CAPTURE_SECONDS));
};

const app = registerHandlers(gladys, {
  store: new Store('/data'),
  timers: false,
  timings: { telegramWaitMs: 0 },
});
await gladys.connect();
await app.ready;

for (let round = 0; round < ROUNDS; round += 1) {
  await app.hub.captureOnce();
  if (round === 1) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
}
await app.hub.idle();

const devices = gladys.fake.discoveredDevices;
const states = gladys.fake.states;
const listen = await gladys.fake.action('listen', {});
const widget = await gladys.fake.widgetGet('live_power', { language: 'fr' });
console.log(
  JSON.stringify(
    {
      devices: devices.map((d) => ({ name: d.name, features: d.features.map((f) => f.name) })),
      states: states.length,
      lastPower: states.filter((s) => s.device_feature_external_id.endsWith('power-import')).at(-1),
      connection: gladys.fake.connectionStatus,
      listen: listen.success ? listen.data.message.fr : listen.error,
      widget: widget.success ? widget.data.content.components.map((c) => c.type) : widget.error,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    },
    null,
    2,
  ),
);
await app.stop();
const ok = devices.length > 0 && states.length > 0 && listen.success && widget.success;
process.exit(ok ? 0 : 1);
