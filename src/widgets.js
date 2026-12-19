// -----------------------------------------------------------------------------
// Dashboard widget: balance, consumption and Hour of Power slot at a glance.
// Contents are declarative (the core renders them); check them in the tests
// with `validateWidgetContent`.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  WIDGET_COLORS,
} from '@gladysassistant/integration-sdk';
import { buildDiscoveredDevices } from './devices/index.js';
import { getLatestSnapshot, refreshAccount } from './devices/account.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const STATUS_WIDGET = 'electric_kiwi_status';

// Key of the `button` action the content declares.
const ACTIONS = { REFRESH: 'refresh' };

const NOT_AVAILABLE = {
  en: 'Not available',
  fr: 'Indisponible',
  de: 'Nicht verfügbar',
  es: 'No disponible',
};

function featureExternalId(gladys, config, category) {
  const [device] = buildDiscoveredDevices(gladys, config);
  return device.features.find((feature) => feature.category === category).external_id;
}

export const WIDGETS = {
  [STATUS_WIDGET]: {
    async get(gladys, { config }) {
      logger.debug(`onWidgetGet <- ${STATUS_WIDGET}`);
      const snapshot = getLatestSnapshot();
      const slot =
        snapshot?.hopStart && snapshot?.hopEnd
          ? `${snapshot.hopStart} - ${snapshot.hopEnd}`
          : undefined;
      return {
        ttl_seconds: 300,
        components: [
          // Live tiles: they follow the published states.
          {
            type: 'value',
            label: { en: 'Balance', fr: 'Solde', de: 'Guthaben', es: 'Saldo' },
            icon: 'dollar-sign',
            device_feature: featureExternalId(gladys, config, DEVICE_FEATURE_CATEGORIES.CURRENCY),
          },
          {
            type: 'value',
            label: {
              en: 'Consumption today',
              fr: "Consommation aujourd'hui",
              de: 'Verbrauch heute',
              es: 'Consumo de hoy',
            },
            icon: 'zap',
            device_feature: featureExternalId(
              gladys,
              config,
              DEVICE_FEATURE_CATEGORIES.ENERGY_SENSOR,
            ),
          },
          {
            type: 'status',
            items: [
              {
                label: {
                  en: 'Hour of Power',
                  fr: 'Hour of Power',
                  de: 'Hour of Power',
                  es: 'Hour of Power',
                },
                icon: 'clock',
                value: slot ?? NOT_AVAILABLE,
                color: slot ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
              },
              {
                label: {
                  en: 'Next billing',
                  fr: 'Prochaine facture',
                  de: 'Nächste Abrechnung',
                  es: 'Próxima factura',
                },
                icon: 'calendar',
                value: snapshot?.nextBillingDate ? String(snapshot.nextBillingDate) : NOT_AVAILABLE,
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
          {
            type: 'button',
            label: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
            icon: 'refresh-cw',
            style: 'secondary',
            action: { key: ACTIONS.REFRESH },
          },
        ],
      };
    },

    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${STATUS_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await refreshAccount(gladys, config);
        return {
          en: 'Account refreshed.',
          fr: 'Compte actualisé.',
          de: 'Konto aktualisiert.',
          es: 'Cuenta actualizada.',
        };
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull the widgets now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
