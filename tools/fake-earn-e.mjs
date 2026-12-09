#!/usr/bin/env node
// -----------------------------------------------------------------------------
// A simulated EARN-E dongle: broadcasts the frames of test/fixtures/frames.json
// on UDP port 16121, like the real one (realtime every second, telegram every
// minute), with a power that moves. To try the integration without the
// hardware, on a network where the Gladys core listens.
//
//   node tools/fake-earn-e.mjs [--meter threePhase|singlePhase]
//     [--target 255.255.255.255] [--port 16121] [--telegram-every 60]
//     [--count N]   stop after N realtime frames (default: never)
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    meter: { type: 'string', default: 'threePhase' },
    target: { type: 'string', default: '255.255.255.255' },
    port: { type: 'string', default: '16121' },
    'telegram-every': { type: 'string', default: '60' },
    count: { type: 'string', default: '0' },
  },
});

const frames = JSON.parse(
  readFileSync(new URL('../test/fixtures/frames.json', import.meta.url), 'utf8'),
)[args.meter];
if (!frames) {
  console.error(`Unknown meter ${args.meter}`);
  process.exit(2);
}

const socket = dgram.createSocket('udp4');
const port = Number(args.port);
const telegramEvery = Number(args['telegram-every']);
const count = Number(args.count);
let tick = 0;
const telegram = { ...frames.telegram };

const send = (payload) =>
  new Promise((resolve) => {
    socket.send(Buffer.from(JSON.stringify(payload)), port, args.target, (err) => {
      if (err) {
        console.error(`send failed: ${err.message}`);
      }
      resolve();
    });
  });

socket.bind(() => {
  socket.setBroadcast(true);
  console.log(`Fake EARN-E ${frames.realtime.serial} -> ${args.target}:${port}`);
  const timer = setInterval(async () => {
    tick += 1;
    // A power that goes up and down, through import and export.
    const net = Math.round(2000 * Math.sin(tick / 20)) / 1000;
    await send({
      ...frames.realtime,
      power_delivered: Math.max(net, 0),
      power_returned: Math.max(-net, 0),
    });
    if (tick === 1 || (telegramEvery > 0 && tick % telegramEvery === 0)) {
      telegram.energy_delivered_tariff1 =
        Math.round((telegram.energy_delivered_tariff1 + 0.01) * 1000) / 1000;
      await send(telegram);
    }
    if (count > 0 && tick >= count) {
      clearInterval(timer);
      socket.close();
    }
  }, 1000);
});
