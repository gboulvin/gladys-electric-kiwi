// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module provides the defaults and normalizes the
// received object so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// MUST stay consistent with the `default` values of the manifest.
export const DEFAULT_CONFIG = {
  // Balance (NZD) under which the `balance_low` scene trigger fires.
  low_balance_threshold: 20,
  // Seconds between two reads of the account (one every 30 minutes).
  poll_frequency: 1800,
};

export function normalizeConfig(raw = {}) {
  const number = (value, fallback) => {
    const parsed = Number(value ?? fallback);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    client_id: String(raw.client_id ?? '').trim(),
    client_secret: String(raw.client_secret ?? '').trim(),
    refresh_token: String(raw.refresh_token ?? '').trim(),
    low_balance_threshold: number(raw.low_balance_threshold, DEFAULT_CONFIG.low_balance_threshold),
    poll_frequency: number(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
  };
}
