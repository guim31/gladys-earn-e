// -----------------------------------------------------------------------------
// The EARN-E P1 protocol: JSON datagrams the dongle broadcasts on UDP port
// 16121 (documented by the earn-e-p1 library, MIT, Miggets7/earn-e-p1).
//
//   realtime, about every second: serial, power_delivered, power_returned (kW),
//     voltage_l1..l3 (V), current_l1..l3 (A) — l2/l3 on three-phase meters only
//   telegram, about every minute: serial, equipment_id, model, swVersion,
//     energy_delivered_tariff1/2, energy_returned_tariff1/2 (kWh),
//     gas_delivered (m³, with a gas meter only), wifiRSSI (dBm)
//
// Each packet type always carries every key the meter supports. This module
// only parses: no state, no I/O.
// -----------------------------------------------------------------------------

export const EARNE_PORT = 16121;

// Largest datagram accepted: a telegram is a few hundred bytes.
const MAX_BYTES = 4096;

export const PHASES = ['l1', 'l2', 'l3'];
export const TARIFFS = [1, 2];

/** A number sent as a number or as a numeric string, else null. */
export function toNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value)) {
    return Number(value);
  }
  return null;
}

const text = (value, max = 64) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value !== 'string') {
    return null;
  }
  // Printable characters only: the serial becomes an external id.
  const clean = value.replace(/[^\x20-\x7e]/g, '').trim();
  return clean ? clean.slice(0, max) : null;
};

/**
 * Decode one datagram. Returns null when it is not an EARN-E packet (another
 * program broadcasting on the same port, a truncated datagram...).
 * @param {Buffer|string} data
 * @returns {null|{ serial: string|null, kind: 'realtime'|'telegram'|'other',
 *   values: object, info: object }}
 */
export function parsePacket(data) {
  const raw = Buffer.isBuffer(data) ? data : Buffer.from(String(data ?? ''), 'utf8');
  if (raw.length === 0 || raw.length > MAX_BYTES) {
    return null;
  }
  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  // The keys the library identifies a packet by.
  if (!('serial' in payload) && !('power_delivered' in payload)) {
    return null;
  }
  const values = {};
  const set = (key, value) => {
    const number = toNumber(value);
    if (number !== null) {
      values[key] = number;
    }
  };
  set('power_delivered_kw', payload.power_delivered);
  set('power_returned_kw', payload.power_returned);
  for (const phase of PHASES) {
    set(`voltage_${phase}`, payload[`voltage_${phase}`]);
    set(`current_${phase}`, payload[`current_${phase}`]);
  }
  for (const tariff of TARIFFS) {
    set(`energy_delivered_t${tariff}`, payload[`energy_delivered_tariff${tariff}`]);
    set(`energy_returned_t${tariff}`, payload[`energy_returned_tariff${tariff}`]);
  }
  set('gas_delivered', payload.gas_delivered);
  set('wifi_rssi', payload.wifiRSSI);

  let kind = 'other';
  if ('energy_delivered_tariff1' in payload) {
    kind = 'telegram';
  } else if ('power_delivered' in payload) {
    kind = 'realtime';
  }
  return {
    serial: text(payload.serial),
    kind,
    values,
    info: {
      model: text(payload.model, 32),
      firmware: text(payload.swVersion, 32),
      equipmentId: text(payload.equipment_id),
    },
  };
}

/**
 * The raw results of `scanNetwork('udp-broadcast')`, decoded:
 * `[{ address, packet }]` in arrival order, non EARN-E datagrams dropped.
 * @param {unknown} results
 */
export function decodeCapture(results) {
  const packets = [];
  for (const result of Array.isArray(results) ? results : []) {
    if (typeof result?.source_ip !== 'string' || typeof result.payload_base64 !== 'string') {
      continue;
    }
    const packet = parsePacket(Buffer.from(result.payload_base64, 'base64'));
    if (packet) {
      packets.push({ address: result.source_ip.replace(/^::ffff:/, ''), packet });
    }
  }
  return packets;
}
