# Electric Kiwi

Electric Kiwi account for Gladys Assistant: balance, consumption and Hour of Power slot. New Zealand only, cloud access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Electric Kiwi** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

The integration reads your account through the Electric Kiwi cloud API (New Zealand only). The consent screen needs a browser, so you do it once yourself:

1. Create an application on the Electric Kiwi developer portal and note its **client id** and **client secret**.
2. Run the OAuth authorization code flow once and keep the **refresh token** it returns.
3. In the **Configuration** tab, paste the three values, then click **Test the connection**.

Other settings: the **low balance threshold** (NZD) of the `balance_low` trigger and the **refresh interval** (5 minutes minimum, 30 minutes by default). Electric Kiwi renews the refresh token at each use: the integration keeps the latest one in its own storage. Paste a new one if access is revoked. Secrets are never written to the logs.

## Usage

A single **Electric Kiwi** device is created, with: balance (NZD), consumption today (kWh), start and end of the Hour of Power slot, and next billing date. Add it to your dashboards and scenes like any device.

## Scenes and dashboards

**Triggers**

- _Hour of Power slot changed_: variables `start` and `end`.
- _Balance low_: fires when the balance falls below the threshold; variables `balance` and `threshold`.

**Actions**

- _Refresh the account_: outputs `balance` and `consumption`.
- _Set the Hour of Power slot_: choose the start time (half-hour steps); output `slot`.

**Widget**: _Electric Kiwi_ shows the balance, today's consumption, the Hour of Power slot, the next billing date and a refresh button.

## Limits

The API routes and answers were written from the public Electric Kiwi API and could not be checked against a real account in the automated tests (no network). If a value stays empty, open an issue with the integration logs (without secrets).

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-electric-kiwi/issues).
