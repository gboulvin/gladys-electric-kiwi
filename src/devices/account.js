// -----------------------------------------------------------------------------
// Device type: ELECTRIC KIWI ACCOUNT
// One read-only device per account: balance, today's consumption, the Hour of
// Power slot and the next billing date, refreshed by polling. It also fires
// the `hop_slot_changed` and `balance_low` scene triggers.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { ElectricKiwiClient } from '../electrickiwi.js';

const DEVICE_TYPE = 'account';
const logger = createLogger({ name: DEVICE_TYPE });

// One account per integration: this id is the stable platform id of the
// device (the customer number is only known once connected, and a user
// changing account would otherwise orphan the history).
const PLATFORM_DEVICE_ID = 'electric-kiwi-account';

export const FEATURE = {
  BALANCE: 'balance',
  CONSUMPTION: 'consumption_today',
  HOP_START: 'hop_start',
  HOP_END: 'hop_end',
  NEXT_BILLING: 'next_billing_date',
};

// Scene trigger keys, as declared in the manifest. Keys are forever.
export const HOP_SLOT_CHANGED_TRIGGER = 'hop_slot_changed';
export const BALANCE_LOW_TRIGGER = 'balance_low';

let client;
let clientKey;
let latest;

/** The client for the configured credentials (rebuilt when they change). */
export function getClient(config) {
  const key = [config.client_id, config.client_secret, config.refresh_token].join('\u0000');
  if (!client || key !== clientKey) {
    client = new ElectricKiwiClient(config);
    clientKey = key;
    latest = undefined;
  }
  return client;
}

/** The last snapshot read from the cloud, if any. */
export function getLatestSnapshot() {
  return latest;
}

export function resetAccountState() {
  client = undefined;
  clientKey = undefined;
  latest = undefined;
}

/**
 * Scene events to fire between two snapshots. Nothing on the first read: a
 * restart is not a change. `balance_low` fires on the crossing only.
 */
export function detectEvents(previous, next, threshold) {
  const events = [];
  if (!previous) {
    return events;
  }
  if (
    next.hopStart !== undefined &&
    (previous.hopStart !== next.hopStart || previous.hopEnd !== next.hopEnd)
  ) {
    events.push({
      key: HOP_SLOT_CHANGED_TRIGGER,
      data: { start: next.hopStart, end: next.hopEnd ?? '' },
    });
  }
  if (
    next.balance !== undefined &&
    previous.balance !== undefined &&
    previous.balance >= threshold &&
    next.balance < threshold
  ) {
    events.push({ key: BALANCE_LOW_TRIGGER, data: { balance: next.balance, threshold } });
  }
  return events;
}

/** Read the account, publish the states and fire the scene events. */
export async function refreshAccount(gladys, config) {
  const snapshot = await getClient(config).getSnapshot();
  const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
  const values = {
    [FEATURE.BALANCE]: snapshot.balance,
    [FEATURE.CONSUMPTION]: snapshot.consumption,
    [FEATURE.HOP_START]: snapshot.hopStart,
    [FEATURE.HOP_END]: snapshot.hopEnd,
    [FEATURE.NEXT_BILLING]: snapshot.nextBillingDate,
  };
  const states = Object.entries(values)
    .filter(([, state]) => state !== undefined)
    .map(([feature, state]) => ({
      device_feature_external_id: ids.feature(feature),
      // A text feature carries `text`, a numeric one `state`.
      ...(typeof state === 'number' ? { state } : { text: String(state) }),
    }));
  if (states.length > 0) {
    await gladys.publishStates(states);
  }
  const events = detectEvents(latest, snapshot, config.low_balance_threshold);
  latest = snapshot;
  for (const { key, data } of events) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.error(`Scene event ${key} failed`, err);
    }
  }
  return snapshot;
}

const textFeature = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.TEXT,
  type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
  min: 0,
  max: 0,
  read_only: true,
  has_feedback: false,
  keep_history: false,
});

export const account = {
  key: DEVICE_TYPE,
  sceneTriggers: [HOP_SLOT_CHANGED_TRIGGER, BALANCE_LOW_TRIGGER],

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID).device;
  },

  buildDevice(gladys) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
    return {
      name: 'Electric Kiwi',
      external_id: ids.device,
      // Gladys polls at most once a minute: the user's own interval is applied
      // by the poll dispatcher (createPoller in ./index.js).
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        {
          name: 'Balance',
          external_id: ids.feature(FEATURE.BALANCE),
          category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
          type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
          unit: DEVICE_FEATURE_UNITS.DOLLAR,
          min: -100000,
          max: 100000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Consumption today',
          external_id: ids.feature(FEATURE.CONSUMPTION),
          category: DEVICE_FEATURE_CATEGORIES.ENERGY_SENSOR,
          type: DEVICE_FEATURE_TYPES.ENERGY_SENSOR.DAILY_CONSUMPTION,
          unit: DEVICE_FEATURE_UNITS.KILOWATT_HOUR,
          min: 0,
          max: 100000,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        textFeature(ids, FEATURE.HOP_START, 'Hour of Power start'),
        textFeature(ids, FEATURE.HOP_END, 'Hour of Power end'),
        textFeature(ids, FEATURE.NEXT_BILLING, 'Next billing date'),
      ],
    };
  },

  // Manifest action `test_connection`: a live read, shown under the button.
  actions: {
    async test_connection(gladys, { config }) {
      logger.info('Action test_connection');
      const { balance } = await refreshAccount(gladys, config);
      const shown = balance === undefined ? '?' : balance.toFixed(2);
      return {
        en: `Electric Kiwi connection OK: balance ${shown} NZD.`,
        fr: `Connexion Electric Kiwi OK : solde ${shown} NZD.`,
        de: `Electric Kiwi-Verbindung OK: Guthaben ${shown} NZD.`,
        es: `Conexión con Electric Kiwi correcta: saldo ${shown} NZD.`,
      };
    },
  },

  async onPoll(gladys, config) {
    logger.info('Polling the Electric Kiwi account...');
    await refreshAccount(gladys, config);
  },
};
