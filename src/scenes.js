// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// `get_energy_today`: the energy imported and exported since midnight, and the
// gas, computed from the indexes of the meter. Gladys has the indexes as
// features, not the energy of the day: a scene that sends "Today: 12.3 kWh
// imported, 8.1 kWh exported" at 9 pm needs this.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { deviceValues } from './devices.js';
import { ACTION_TEXT, ActionFailure } from './texts.js';

const logger = createLogger({ name: 'earn-e-scenes' });

export const SCENE_ACTIONS = {
  get_energy_today(hub, { fields }) {
    const record = hub.require(fields.device);
    const today = hub.today(record);
    if (!today || today.imported === null) {
      throw new ActionFailure(ACTION_TEXT.noIndex);
    }
    logger.info(`Scene action get_energy_today <- ${record.serial}`);
    const values = deviceValues(record.values);
    const live = record.reachable === true;
    const outputs = {
      imported_kwh: today.imported,
      exported_kwh: today.exported ?? 0,
      power_import_w: live ? (values['power-import'] ?? 0) : 0,
      power_export_w: live ? (values['power-export'] ?? 0) : 0,
    };
    if (today.gas !== null) {
      outputs.gas_m3 = today.gas;
    }
    return outputs;
  },
};
