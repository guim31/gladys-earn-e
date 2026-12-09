import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { METERS, createAll, createWorld, deviceId, framesOf } from './helpers/world.js';

const widget = async (world, settings = {}, language = 'en') => {
  const ack = await world.fake.widgetGet('live_power', { settings, language });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  const content = ack.data.content;
  validateWidgetContent(content);
  assert.ok(content.components.length <= 8);
  assert.ok(content.components.filter((c) => c.type === 'text').length <= 2);
  return content;
};

test('without a meter, the widget says where to add one', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  const content = await widget(world, {}, 'fr');
  assert.match(content.components[0].text, /onglet Découverte/);
  const chosen = await widget(world, { meter: 'earn-e:meter:other' });
  assert.match(chosen.components[0].text, /not an EARN-E meter/);
});

test('the widget shows the grid, the day, the phases and the meter', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.three, { telegram: true }));
  await createAll(world);
  const device = world.fake.discoveredDevices[0];
  await world.fake.deviceUpdated({ ...device, name: 'Compteur maison' });

  const content = await widget(world, {}, 'fr');
  const [gauge, imported, exported, status, phases] = content.components;
  assert.deepEqual(
    { type: gauge.type, value: gauge.value, min: gauge.min, max: gauge.max },
    { type: 'gauge', value: 2500, min: -5000, max: 5000 },
  );
  // Bound to the features of the device: live.
  const features = device.features.map((feature) => feature.external_id);
  for (const tile of [imported, exported]) {
    assert.ok(features.includes(tile.device_feature), tile.device_feature);
  }
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ["Importé aujourd'hui", '0,00 kWh'],
      ["Exporté aujourd'hui", '0,00 kWh'],
      ["Gaz aujourd'hui", '0,00 m³'],
      ['Compteur maison', 'entendu'],
    ],
  );
  assert.deepEqual(
    phases.items.map((item) => item.value),
    ['230,1 V · 10,9 A', '229,8 V · 8,2 A', '231,5 V · 4,4 A'],
  );

  const minimal = await widget(world, {
    meter: deviceId(world.gladys, METERS.three.serial),
    show_gauge: false,
    show_today: false,
    show_phases: false,
  });
  assert.deepEqual(
    minimal.components.map((component) => component.type),
    ['value', 'value', 'status'],
  );
  assert.equal(minimal.components[2].items.length, 1, 'the meter status only');
});

test('a silent meter shows in red, without gauge nor phases', async (t) => {
  const world = await createWorld({ config: { language: 'en', offline_after: '30' } });
  t.after(() => world.stop());
  await world.capture(framesOf(METERS.single, { telegram: true }));
  await world.capture([], { advanceMs: 40_000 });
  const content = await widget(world, {}, 'de');
  assert.deepEqual(
    content.components.map((component) => component.type),
    ['value', 'value', 'status'],
  );
  const meter = content.components[2].items.at(-1);
  assert.deepEqual([meter.label, meter.value, meter.color], ['EARN-E P1 0002', 'stumm', 'danger']);
  assert.equal(content.components[0].value, 0, 'not created: a plain value');
});
