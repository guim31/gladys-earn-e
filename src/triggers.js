// -----------------------------------------------------------------------------
// Scene triggers.
//
//   meter_offline / meter_online: no frame from a meter for the configured
//     delay, then a frame again. Gladys itself cannot see that: a meter that
//     goes silent simply stops updating its features.
//   export_started / export_stopped: the power sent to the grid stays above a
//     step for HOLD_MS (solar surplus), then back below it for HOLD_MS. The
//     scene filters of Gladys only compare for equality, so the container
//     follows a fixed ladder of steps and fires the step as `threshold`; the
//     hold and the margin keep a passing cloud from starting and stopping a
//     water heater every minute, which a plain threshold on the feature does.
//
// Nothing fires on the first reading of a meter (a house already exporting
// when the integration starts is a state, not a crossing).
// -----------------------------------------------------------------------------

export const TRIGGERS = {
  OFFLINE: 'meter_offline',
  ONLINE: 'meter_online',
  EXPORT_STARTED: 'export_started',
  EXPORT_STOPPED: 'export_stopped',
};

// The steps offered in the scene editor (W).
export const THRESHOLDS = [100, 250, 500, 1000, 1500, 2000, 3000, 5000];
export const HOLD_MS = 2 * 60 * 1000;
// Back below the step by 10 % of it, 50 W at least, before the stop counts.
const margin = (threshold) => Math.max(threshold * 0.1, 50);

/**
 * Follow the exported power through the ladder.
 * @param {Array|undefined} states per step `{ threshold, active, since }`;
 *   undefined on the first reading (or after the meter was offline)
 * @param {number} value exported power now (W)
 * @param {number} now ms
 * @returns {{ states: Array, started: number[], stopped: number[] }}
 */
export function evaluateExport(states, value, now) {
  if (!states) {
    return {
      states: THRESHOLDS.map((threshold) => ({
        threshold,
        active: value > threshold,
        since: null,
      })),
      started: [],
      stopped: [],
    };
  }
  const started = [];
  const stopped = [];
  const next = states.map((state) => {
    const { threshold } = state;
    const leaving = state.active ? value <= threshold - margin(threshold) : value > threshold;
    if (!leaving) {
      return { ...state, since: null };
    }
    const since = state.since ?? now;
    if (now - since < HOLD_MS) {
      return { ...state, since };
    }
    (state.active ? stopped : started).push(threshold);
    return { threshold, active: !state.active, since: null };
  });
  return { states: next, started, stopped };
}
