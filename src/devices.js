// -----------------------------------------------------------------------------
// Gladys devices: one per EARN-E dongle, keyed by its serial. The features
// follow what the meter reports (one or three phases, a gas meter or not),
// with the same categories as the HomeWizard P1 Meter integration, so the
// energy screens of Gladys treat both alike.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { PHASES, TARIFFS } from './earne/protocol.js';

export const DEVICE_TYPE = 'meter';

export const NAMES = {
  en: {
    'power-import': 'Power imported',
    'power-export': 'Power exported',
    'energy-import': 'Energy imported (total)',
    'energy-export': 'Energy exported (total)',
    'energy-import-t': 'Energy imported T{n}',
    'energy-export-t': 'Energy exported T{n}',
    'voltage-l': 'Voltage L{n}',
    'current-l': 'Current L{n}',
    gas: 'Gas',
    wifi: 'Wi-Fi signal',
  },
  fr: {
    'power-import': 'Puissance importée',
    'power-export': 'Puissance exportée',
    'energy-import': 'Index import (total)',
    'energy-export': 'Index export (total)',
    'energy-import-t': 'Index import T{n}',
    'energy-export-t': 'Index export T{n}',
    'voltage-l': 'Tension L{n}',
    'current-l': 'Courant L{n}',
    gas: 'Gaz',
    wifi: 'Signal Wi-Fi',
  },
  de: {
    'power-import': 'Bezugsleistung',
    'power-export': 'Einspeiseleistung',
    'energy-import': 'Zählerstand Bezug (gesamt)',
    'energy-export': 'Zählerstand Einspeisung (gesamt)',
    'energy-import-t': 'Zählerstand Bezug T{n}',
    'energy-export-t': 'Zählerstand Einspeisung T{n}',
    'voltage-l': 'Spannung L{n}',
    'current-l': 'Strom L{n}',
    gas: 'Gas',
    wifi: 'WLAN-Signal',
  },
  es: {
    'power-import': 'Potencia importada',
    'power-export': 'Potencia exportada',
    'energy-import': 'Índice importación (total)',
    'energy-export': 'Índice exportación (total)',
    'energy-import-t': 'Índice importación T{n}',
    'energy-export-t': 'Índice exportación T{n}',
    'voltage-l': 'Tensión L{n}',
    'current-l': 'Corriente L{n}',
    gas: 'Gas',
    wifi: 'Señal Wi-Fi',
  },
};

const INDEX_MAX = 1_000_000_000;
const POWER_MAX_W = 50_000;

// `slow`: published at most once a minute. Voltages and currents move at
// every frame and nothing needs them faster, while Gladys caps an
// integration at 300 states a minute.
const SPECS = {
  'power-import': {
    category: CATEGORIES.ENERGY_SENSOR,
    type: TYPES.ENERGY_SENSOR.POWER,
    unit: UNITS.WATT,
    min: 0,
    max: POWER_MAX_W,
    decimals: 0,
  },
  'power-export': {
    category: CATEGORIES.GRID_SENSOR,
    type: TYPES.GRID_SENSOR.OUTPUT_POWER,
    unit: UNITS.WATT,
    min: 0,
    max: POWER_MAX_W,
    decimals: 0,
  },
  'energy-import': {
    category: CATEGORIES.ENERGY_SENSOR,
    type: TYPES.ENERGY_SENSOR.INDEX,
    unit: UNITS.KILOWATT_HOUR,
    min: 0,
    max: INDEX_MAX,
    decimals: 3,
  },
  'energy-export': {
    category: CATEGORIES.GRID_SENSOR,
    type: TYPES.GRID_SENSOR.OUTPUT_INDEX,
    unit: UNITS.KILOWATT_HOUR,
    min: 0,
    max: INDEX_MAX,
    decimals: 3,
  },
  'energy-import-t': {
    category: CATEGORIES.GRID_SENSOR,
    type: TYPES.GRID_SENSOR.INPUT_INDEX,
    unit: UNITS.KILOWATT_HOUR,
    min: 0,
    max: INDEX_MAX,
    decimals: 3,
  },
  'energy-export-t': {
    category: CATEGORIES.GRID_SENSOR,
    type: TYPES.GRID_SENSOR.OUTPUT_INDEX,
    unit: UNITS.KILOWATT_HOUR,
    min: 0,
    max: INDEX_MAX,
    decimals: 3,
  },
  'voltage-l': {
    category: CATEGORIES.ENERGY_SENSOR,
    type: TYPES.ENERGY_SENSOR.VOLTAGE,
    unit: UNITS.VOLT,
    min: 0,
    max: 400,
    decimals: 1,
    slow: true,
  },
  'current-l': {
    category: CATEGORIES.ENERGY_SENSOR,
    type: TYPES.ENERGY_SENSOR.CURRENT,
    unit: UNITS.AMPERE,
    min: 0,
    max: 200,
    decimals: 2,
    slow: true,
  },
  gas: {
    category: CATEGORIES.VOLUME_SENSOR,
    type: TYPES.VOLUME_SENSOR.DECIMAL,
    unit: UNITS.CUBIC_METER,
    min: 0,
    max: INDEX_MAX,
    decimals: 3,
  },
  // A quality from 0 to 100, from the RSSI in dBm (no dBm unit in Gladys).
  wifi: {
    category: CATEGORIES.SIGNAL,
    type: 'integer',
    min: 0,
    max: 100,
    decimals: 0,
    slow: true,
    history: false,
  },
};

const baseOf = (key) => key.replace(/-(l|t)\d$/, (match, letter) => `-${letter}`);

export const specOf = (key) => SPECS[baseOf(key)];

export const isSlow = (key) => specOf(key)?.slow === true;

/** Name of a feature key in a language (`voltage-l2` -> "Tension L2"). */
export function featureName(key, language) {
  const names = NAMES[language] ?? NAMES.en;
  const match = key.match(/^(.*-(?:l|t))(\d)$/);
  if (match) {
    return names[match[1]].replace('{n}', match[2]);
  }
  return names[key];
}

// Every key, in display order.
export const ALL_KEYS = [
  'power-import',
  'power-export',
  'energy-import',
  'energy-export',
  ...TARIFFS.map((t) => `energy-import-t${t}`),
  ...TARIFFS.map((t) => `energy-export-t${t}`),
  ...PHASES.map((phase) => `voltage-${phase}`),
  ...PHASES.map((phase) => `current-${phase}`),
  'gas',
  'wifi',
];

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * The value of every feature key, from the merged frames of a meter.
 * @param {object} values merged `parsePacket().values`
 * @returns {Record<string, number>} only the keys with a value
 */
export function deviceValues(values = {}) {
  const out = {};
  const set = (key, value) => {
    const spec = specOf(key);
    if (spec && num(value) !== null) {
      out[key] = round(value, spec.decimals);
    }
  };
  // kW -> W; a negative value would be a meter bug: no direction to guess.
  const watts = (kw) => (num(kw) === null ? null : Math.max(kw, 0) * 1000);
  set('power-import', watts(values.power_delivered_kw));
  set('power-export', watts(values.power_returned_kw));
  const sum = (prefix) => {
    const parts = TARIFFS.map((t) => num(values[`${prefix}_t${t}`]));
    return parts.every((part) => part === null)
      ? null
      : parts.reduce((total, part) => total + (part ?? 0), 0);
  };
  set('energy-import', sum('energy_delivered'));
  set('energy-export', sum('energy_returned'));
  for (const t of TARIFFS) {
    set(`energy-import-t${t}`, values[`energy_delivered_t${t}`]);
    set(`energy-export-t${t}`, values[`energy_returned_t${t}`]);
  }
  for (const phase of PHASES) {
    set(`voltage-${phase}`, values[`voltage_${phase}`]);
    // The size of the current matters on a phase (the power gives the direction).
    const current = num(values[`current_${phase}`]);
    set(`current-${phase}`, current === null ? null : Math.abs(current));
  }
  set('gas', values.gas_delivered);
  const rssi = num(values.wifi_rssi);
  if (rssi !== null) {
    set('wifi', Math.min(Math.max(2 * (rssi + 100), 0), 100));
  }
  return out;
}

/**
 * The feature keys of a meter: every key it reported once stays (a value
 * missing from one frame must not make the structure flicker).
 * @param {string[]} known keys already published
 * @param {object} values merged frames
 */
export function featureKeys(known, values) {
  const present = new Set([...known, ...Object.keys(deviceValues(values))]);
  return ALL_KEYS.filter((key) => present.has(key));
}

export const deviceIds = (gladys, serial) => gladys.externalIds(DEVICE_TYPE, serial);

/** "EARN-E P1 5678": the brand and the end of the dongle serial. */
export function deviceName(record) {
  return `EARN-E P1 ${record.serial.slice(-4)}`;
}

/**
 * The Gladys device of a meter (discovery payload).
 * @param {object} gladys
 * @param {object} record hub record: serial, address, model, firmware, keys
 * @param {string} language
 */
export function buildDevice(gladys, record, language) {
  const ids = deviceIds(gladys, record.serial);
  const params = [
    { name: 'IP_ADDRESS', value: record.address },
    { name: 'SERIAL_NUMBER', value: record.serial },
  ];
  if (record.firmware) {
    params.push({ name: 'FIRMWARE', value: record.firmware });
  }
  return {
    name: deviceName(record),
    external_id: ids.device,
    model: record.model ?? 'P1 Meter',
    // The meter pushes its frames: nothing for the Gladys scheduler to poll.
    should_poll: false,
    params,
    features: record.keys.map((key) => {
      const spec = specOf(key);
      const feature = {
        name: featureName(key, language),
        external_id: ids.feature(key),
        category: spec.category,
        type: spec.type,
        min: spec.min,
        max: spec.max,
        read_only: true,
        has_feedback: false,
        keep_history: spec.history !== false,
      };
      if (spec.unit) {
        feature.unit = spec.unit;
      }
      return feature;
    }),
  };
}
