// -----------------------------------------------------------------------------
// What the integration writes at the default level (LOG_LEVEL=info): the life
// cycle only. A normal run (captures, states, scene events) writes nothing; a
// failure that repeats at every capture is written once, then once when it
// heals.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METERS, createAll, createWorld, framesOf } from './helpers/world.js';

function captureLogs(t) {
  const lines = [];
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'info';
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  for (const name of ['log', 'info', 'warn', 'error']) {
    t.mock.method(console, name, (...args) => lines.push(args.join(' ')));
  }
  return lines;
}

test('a normal run writes nothing at the info level', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.three, { telegram: true }));
  await createAll(world);
  const lines = captureLogs(t);
  for (let i = 0; i < 20; i += 1) {
    await world.capture(
      framesOf(METERS.three, { telegram: i % 6 === 0, realtime: { power_delivered: i / 10 } }),
    );
  }
  assert.deepEqual(lines, []);
});

test('a refused capture is written once, and once when it works again', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const lines = captureLogs(t);
  const scan = world.gladys.scanNetwork.bind(world.gladys);
  world.gladys.scanNetwork = async () => {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  };
  for (let i = 0; i < 5; i += 1) {
    await world.hub.captureOnce();
  }
  world.gladys.scanNetwork = scan;
  await world.capture([]);
  await world.capture([]);
  assert.equal(lines.length, 2, lines.join('\n'));
  assert.match(lines[0], /cannot listen to the network/);
  assert.match(lines[1], /works again/);
  assert.ok(lines.every((line) => !/token/i.test(line)));
});
