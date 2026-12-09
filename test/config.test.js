import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig, parseAddress } from '../src/config.js';

test('the defaults are those of the manifest', () => {
  assert.deepEqual(normalizeConfig(DEFAULT_CONFIG), {
    address: null,
    invalidAddress: null,
    refreshSeconds: 10,
    offlineSeconds: 60,
    language: 'fr',
  });
  assert.deepEqual(normalizeConfig(undefined), normalizeConfig({}));
});

test('an address is an IPv4 address, written without leading zeros', () => {
  assert.equal(parseAddress(' 192.168.001.050 '), '192.168.1.50');
  assert.equal(parseAddress('192.168.1.256'), null);
  assert.equal(parseAddress('meter.local'), null);
  assert.equal(parseAddress(42), null);
  const config = normalizeConfig({ address: 'http://192.0.2.1' });
  assert.equal(config.address, null);
  assert.equal(config.invalidAddress, 'http://192.0.2.1');
  assert.equal(normalizeConfig({ address: '  ' }).invalidAddress, null);
});

test('values outside the lists fall back to the defaults', () => {
  const config = normalizeConfig({ refresh_interval: '7', offline_after: 'x', language: 'it' });
  assert.equal(config.refreshSeconds, 10);
  assert.equal(config.offlineSeconds, 60);
  assert.equal(config.language, 'fr');
  assert.equal(normalizeConfig({ refresh_interval: 30, offline_after: '300' }).offlineSeconds, 300);
});
