// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Seconds of each capture by the Gladys core: the pace of the power values.
export const REFRESH_INTERVALS = [5, 10, 15, 30];

// Seconds without any frame before a meter counts as offline.
export const OFFLINE_DELAYS = [30, 60, 120, 300];

export const DEFAULT_CONFIG = {
  address: '',
  refresh_interval: '10',
  offline_after: '60',
  language: 'fr',
};

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * An IPv4 address as the core reports it (no leading zeros), or null.
 * @param {unknown} raw
 */
export function parseAddress(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const match = raw.trim().match(IPV4);
  if (!match || !match.slice(1).every((part) => Number(part) <= 255)) {
    return null;
  }
  return match.slice(1).map(Number).join('.');
}

const pickNumber = (raw, allowed, fallback) => {
  const value = Number(raw ?? fallback);
  return allowed.includes(value) ? value : Number(fallback);
};

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 * @returns {{ address: string|null, invalidAddress: string|null,
 *   refreshSeconds: number, offlineSeconds: number, language: string }}
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const text = typeof source.address === 'string' ? source.address.trim() : '';
  const address = parseAddress(text);
  const refreshSeconds = pickNumber(
    source.refresh_interval,
    REFRESH_INTERVALS,
    DEFAULT_CONFIG.refresh_interval,
  );
  return {
    address,
    // Kept to tell the user, never used as a filter: a typo must not silence
    // every meter.
    invalidAddress: text && !address ? text.slice(0, 64) : null,
    refreshSeconds,
    offlineSeconds: Math.max(
      pickNumber(source.offline_after, OFFLINE_DELAYS, DEFAULT_CONFIG.offline_after),
      // Silence is judged capture by capture: three of them at least, so
      // one frame lost at the edge of a capture is not an outage.
      3 * refreshSeconds,
    ),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
