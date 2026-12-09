// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `live_power`.
//
// What the Gladys device boxes do not show: the grid exchange as one signed
// gauge (import to the right, export to the left), the energy of the day
// (computed from the indexes, see hub.today), the phases side by side, and
// whether the meter is still heard. Each block can be hidden in the settings.
//
// Budget (8 components, 2 texts): a gauge, two live tiles, two status lists.
// The tiles are bound to the features once the device exists, so they follow
// the states live; the rest is refreshed by the hub and by the TTL.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { deviceIds, deviceValues } from './devices.js';
import { PHASES } from './earne/protocol.js';
import { WIDGET_KEY } from './hub.js';
import { pick } from './texts.js';

const GAUGE_MIN_RANGE_W = 5000;

export const TEXT = {
  noMeter: {
    en: 'No EARN-E meter yet: add it from the Discovery tab of the integration.',
    fr: "Aucun compteur EARN-E pour l'instant : ajoutez-le depuis l'onglet Découverte de l'intégration.",
    de: 'Noch kein EARN-E-Zähler: Füge ihn über den Tab „Entdecken“ der Integration hinzu.',
    es: 'Todavía no hay ningún medidor EARN-E: añádalo desde la pestaña Descubrir de la integración.',
  },
  notMeter: {
    en: 'The device chosen in the settings is not an EARN-E meter.',
    fr: "L'appareil choisi dans les réglages n'est pas un compteur EARN-E.",
    de: 'Das in den Einstellungen gewählte Gerät ist kein EARN-E-Zähler.',
    es: 'El dispositivo elegido en la configuración no es un medidor EARN-E.',
  },
  grid: { en: 'Grid', fr: 'Réseau', de: 'Netz', es: 'Red' },
  imported: { en: 'Import', fr: 'Import', de: 'Bezug', es: 'Importación' },
  exported: { en: 'Export', fr: 'Export', de: 'Einspeisung', es: 'Exportación' },
  importedToday: {
    en: 'Imported today',
    fr: "Importé aujourd'hui",
    de: 'Heute bezogen',
    es: 'Importado hoy',
  },
  exportedToday: {
    en: 'Exported today',
    fr: "Exporté aujourd'hui",
    de: 'Heute eingespeist',
    es: 'Exportado hoy',
  },
  gasToday: { en: 'Gas today', fr: "Gaz aujourd'hui", de: 'Gas heute', es: 'Gas hoy' },
  heard: { en: 'heard', fr: 'entendu', de: 'empfangen', es: 'recibido' },
  silent: { en: 'silent', fr: 'muet', de: 'stumm', es: 'sin datos' },
  waiting: { en: 'waiting', fr: 'en attente', de: 'wartet', es: 'en espera' },
};

const t = (text, language) => pick(text, language);

const decimal = (value, digits, language) =>
  value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The meter of the widget: the one chosen, else the first one. */
function meterOf(hub, settings) {
  if (settings?.meter) {
    return { record: hub.resolveDevice(settings.meter), chosen: true };
  }
  return { record: hub.meters()[0] ?? null, chosen: false };
}

/**
 * The widget content.
 * @param {object} hub
 * @param {object} request `{ settings, language }`
 */
export function livePower(hub, { settings = {}, language = 'en' } = {}) {
  const { record, chosen } = meterOf(hub, settings);
  if (!record) {
    return {
      ttl_seconds: 60,
      components: [
        { type: 'text', variant: 'body', text: t(chosen ? TEXT.notMeter : TEXT.noMeter, language) },
      ],
    };
  }
  const values = deviceValues(record.values);
  const imported = values['power-import'] ?? null;
  const exported = values['power-export'] ?? null;
  const ids = deviceIds(hub.gladys, record.serial);
  const created = hub.isCreated(record);
  const live = record.reachable === true;
  const components = [];

  if (settings.show_gauge !== false && live && imported !== null && exported !== null) {
    const net = Math.round(imported - exported);
    const range = Math.max(GAUGE_MIN_RANGE_W, Math.ceil(Math.abs(net) / 1000) * 1000);
    components.push({
      type: 'gauge',
      label: t(TEXT.grid, language),
      value: net,
      // Signed: symmetric bounds, the needle stands up at 0 W.
      min: -range,
      max: range,
      unit: 'W',
      color: net < 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.WARNING,
    });
  }
  components.push(
    powerTile(
      TEXT.imported,
      'download',
      imported,
      created && ids.feature('power-import'),
      language,
    ),
    powerTile(TEXT.exported, 'upload', exported, created && ids.feature('power-export'), language),
  );

  const items = [];
  if (settings.show_today !== false) {
    const today = hub.today(record);
    const kwh = (value) => (value === null ? '-' : `${decimal(value, 2, language)} kWh`);
    items.push(
      {
        label: t(TEXT.importedToday, language),
        value: kwh(today?.imported ?? null),
        icon: 'download',
      },
      {
        label: t(TEXT.exportedToday, language),
        value: kwh(today?.exported ?? null),
        icon: 'upload',
      },
    );
    if (values.gas !== undefined) {
      const gas = today?.gas ?? null;
      items.push({
        label: t(TEXT.gasToday, language),
        value: gas === null ? '-' : `${decimal(gas, 2, language)} m³`,
        icon: 'wind',
      });
    }
  }
  items.push({
    label: hub.displayName(record).slice(0, 40),
    value: t(live ? TEXT.heard : record.reachable === false ? TEXT.silent : TEXT.waiting, language),
    color: live ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    icon: 'radio',
  });
  components.push({ type: 'status', items });

  if (settings.show_phases !== false && live) {
    const phases = PHASES.filter((phase) => values[`voltage-${phase}`] !== undefined).map(
      (phase) => {
        const parts = [`${decimal(values[`voltage-${phase}`], 1, language)} V`];
        if (values[`current-${phase}`] !== undefined) {
          parts.push(`${decimal(values[`current-${phase}`], 1, language)} A`);
        }
        return { label: phase.toUpperCase(), value: parts.join(' · '), icon: 'zap' };
      },
    );
    if (phases.length > 0) {
      components.push({ type: 'status', items: phases });
    }
  }
  return { ttl_seconds: 15, components };
}

function powerTile(label, icon, value, featureId, language) {
  // Bound to the feature once the device exists in Gladys: live.
  if (featureId) {
    return { type: 'value', label: t(label, language), icon, device_feature: featureId };
  }
  return { type: 'value', label: t(label, language), icon, value: value ?? '-', unit: 'W' };
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    get: (hub, request) => livePower(hub, request),
  },
};
