// -----------------------------------------------------------------------------
// Scene actions, declared in the manifest `scene_actions` and registered by
// index.js with `gladys.onSceneAction(key, ...)`. Throwing fails this action
// only. Never fire a scene event as a consequence of an action: a scene bound
// to it would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { getClient, refreshAccount } from './devices/account.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the account now instead of waiting for the next poll.
  async refresh_account(gladys, { config }) {
    logger.info('Scene action refresh_account');
    const { balance, consumption } = await refreshAccount(gladys, config);
    return { balance: balance ?? 0, consumption: consumption ?? 0 };
  },

  // Choose the Hour of Power slot: `slot` is the half-hour interval (1-48).
  async set_hop_slot(gladys, { fields, config }) {
    const slot = Number(fields.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > 48) {
      throw new Error(`Invalid Hour of Power slot: ${fields.slot}`);
    }
    logger.info(`Scene action set_hop_slot <- ${slot}`);
    await getClient(config).setHopSlot(slot);
    // Re-read so the states and the widget show the new slot at once. A
    // failure here must not hide that the slot was set.
    await refreshAccount(gladys, config).catch((err) => logger.warn(err.message));
    return { slot };
  },
};
