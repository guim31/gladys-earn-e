import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCapture, parsePacket, toNumber } from '../src/earne/protocol.js';
import { FRAMES, datagram } from './helpers/world.js';

test('a realtime frame gives the power, voltages and currents', () => {
  const packet = parsePacket(Buffer.from(JSON.stringify(FRAMES.threePhase.realtime)));
  assert.equal(packet.kind, 'realtime');
  assert.equal(packet.serial, 'E0099999999990001');
  assert.deepEqual(packet.values, {
    power_delivered_kw: 2.5,
    power_returned_kw: 0,
    voltage_l1: 230.1,
    voltage_l2: 229.8,
    voltage_l3: 231.5,
    current_l1: 10.87,
    current_l2: 8.2,
    current_l3: 4.35,
  });
});

test('a telegram gives the indexes, gas, Wi-Fi and the dongle details', () => {
  const packet = parsePacket(JSON.stringify(FRAMES.threePhase.telegram));
  assert.equal(packet.kind, 'telegram');
  assert.deepEqual(packet.values, {
    energy_delivered_t1: 12345.678,
    energy_returned_t1: 100,
    energy_delivered_t2: 6789.012,
    energy_returned_t2: 50,
    gas_delivered: 1234.567,
    wifi_rssi: -65,
  });
  assert.deepEqual(packet.info, {
    model: 'P1 Meter',
    firmware: '1.0.0',
    equipmentId: '4530303030303030303030303030303031',
  });
});

test('numbers sent as strings are read, anything else is not', () => {
  assert.equal(toNumber('0.123'), 0.123);
  assert.equal(toNumber(' 12 '), 12);
  assert.equal(toNumber('-65'), -65);
  assert.equal(toNumber('1e3'), null);
  assert.equal(toNumber(''), null);
  assert.equal(toNumber(Number.NaN), null);
  assert.equal(toNumber(null), null);
  const packet = parsePacket('{"serial":"S1","power_delivered":"1.5","voltage_l1":"x"}');
  assert.deepEqual(packet.values, { power_delivered_kw: 1.5 });
});

test('what is not an EARN-E frame is dropped', () => {
  assert.equal(parsePacket('not json'), null);
  assert.equal(parsePacket('[1,2]'), null);
  assert.equal(parsePacket('"text"'), null);
  assert.equal(parsePacket('{"foo":1}'), null);
  assert.equal(parsePacket(''), null);
  assert.equal(parsePacket(Buffer.alloc(5000, 32)), null);
  // Control characters never reach an external id.
  assert.equal(parsePacket('{"serial":"E00\\u0000123"}').serial, 'E00123');
});

test('a capture keeps the EARN-E frames of every source, in order', () => {
  const packets = decodeCapture([
    datagram('192.0.2.10', FRAMES.threePhase.realtime),
    datagram('192.0.2.20', 'hello'),
    { source_ip: '192.0.2.30' },
    datagram('::ffff:192.0.2.11', FRAMES.singlePhase.telegram),
  ]);
  assert.deepEqual(
    packets.map(({ address, packet }) => [address, packet.kind]),
    [
      ['192.0.2.10', 'realtime'],
      ['192.0.2.11', 'telegram'],
    ],
  );
  assert.deepEqual(decodeCapture(null), []);
});
