// -----------------------------------------------------------------------------
// Electric Kiwi cloud client (OAuth 2.0 + REST).
//
// Everything that talks to the outside world lives here, so the rest of the
// code (and the tests) only deal with a normalized snapshot. `fetch` is
// injectable: the tests never touch the network.
//
// The OAuth consent screen needs a browser, which a container does not have:
// the user obtains a refresh token once (see docs) and pastes it in the
// configuration. Electric Kiwi rotates it at each refresh, so the latest one
// is kept under /data, the only writable volume. It is never logged.
// -----------------------------------------------------------------------------

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'electric-kiwi' });

export const API_URL = 'https://api.electrickiwi.co.nz';
export const TOKEN_URL = 'https://welcome.electrickiwi.co.nz/oauth/token';

const REQUEST_TIMEOUT_MS = 15_000;
// Refresh a little before the real expiry.
const EXPIRY_MARGIN_MS = 60_000;

/** Half-hour interval number (1-48), as the Hour of Power API uses, to "HH:MM". */
export function intervalToTime(interval) {
  const index = Number(interval) - 1;
  if (!Number.isInteger(index) || index < 0 || index > 47) {
    return undefined;
  }
  const hours = String(Math.floor(index / 2)).padStart(2, '0');
  return `${hours}:${index % 2 === 0 ? '00' : '30'}`;
}

/** First value stored under one of `names`, searched depth-first. */
export function findKey(value, names) {
  if (value === null || typeof value !== 'object') {
    return undefined;
  }
  for (const name of names) {
    if (value[name] !== undefined && value[name] !== null && typeof value[name] !== 'object') {
      return value[name];
    }
  }
  for (const child of Object.values(value)) {
    const found = findKey(child, names);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

const toNumber = (value) => {
  const number = Number(value);
  return value === undefined || value === null || value === '' || !Number.isFinite(number)
    ? undefined
    : number;
};

// A slot comes either as an interval number or as a ready-to-display time.
const toTime = (value) =>
  value === undefined || value === null
    ? undefined
    : (intervalToTime(value) ?? (String(value).trim() || undefined));

// A slot bound is flat (`hop_start`) or nested (`start: { interval }`).
function slotBound(hop, side) {
  const flat = findKey(hop, [
    `${side}_interval`,
    `hop_${side}`,
    `${side}_time`,
    `interval_${side}`,
  ]);
  if (flat !== undefined) {
    return flat;
  }
  const nested = hop?.data?.[side] ?? hop?.[side];
  if (nested !== null && typeof nested === 'object') {
    return findKey(nested, ['interval', 'time', `${side}_time`, 'value']);
  }
  return nested;
}

/** Normalize the three API answers (tolerant: unknown fields are ignored). */
export function buildSnapshot({ session, summary, hop, consumption }) {
  return {
    customerNumber: findKey(session, ['customer_number', 'customerNumber']),
    connectionId: findKey(session, ['connection_id', 'connectionId', 'id']),
    balance: toNumber(
      findKey(summary, ['total_running_balance', 'running_balance', 'total_account_balance']),
    ),
    nextBillingDate: findKey(summary, ['next_billing_date', 'nextBillingDate']),
    hopStart: toTime(slotBound(hop, 'start')),
    hopEnd: toTime(slotBound(hop, 'end')),
    consumption: sumConsumption(consumption),
  };
}

function sumConsumption(payload) {
  const rows = payload?.data?.consumption ?? payload?.data;
  if (!Array.isArray(rows)) {
    const total = toNumber(findKey(payload, ['total_consumption', 'consumption', 'kwh']));
    return total;
  }
  const values = rows
    .map((row) => toNumber(findKey(row, ['consumption', 'kwh', 'total_consumption'])))
    .filter((value) => value !== undefined);
  return values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0);
}

export class ElectricKiwiClient {
  /**
   * @param {{ client_id: string, client_secret: string, refresh_token: string }} credentials
   * @param {{ fetchImpl?: typeof fetch, tokenFile?: string, now?: () => number }} [options]
   */
  constructor(credentials, options = {}) {
    this.credentials = credentials;
    this.fetch = options.fetchImpl ?? fetch;
    this.tokenFile =
      options.tokenFile ?? path.join(process.env.DATA_DIR ?? '/data', 'electric-kiwi-token.json');
    this.now = options.now ?? Date.now;
    this.accessToken = undefined;
    this.expiresAt = 0;
    this.refreshToken = undefined;
    this.refreshing = undefined;
    this.account = undefined;
  }

  // The stored token wins over the configured one, unless the user pasted a
  // new one since (it was issued for another `origin`).
  async loadRefreshToken() {
    if (this.refreshToken) {
      return this.refreshToken;
    }
    try {
      const stored = JSON.parse(await readFile(this.tokenFile, 'utf8'));
      if (stored.origin === this.credentials.refresh_token && stored.refresh_token) {
        this.refreshToken = stored.refresh_token;
        return this.refreshToken;
      }
    } catch {
      // No stored token yet.
    }
    this.refreshToken = this.credentials.refresh_token;
    return this.refreshToken;
  }

  async saveRefreshToken() {
    try {
      await mkdir(path.dirname(this.tokenFile), { recursive: true });
      await writeFile(
        this.tokenFile,
        JSON.stringify({
          origin: this.credentials.refresh_token,
          refresh_token: this.refreshToken,
        }),
        { mode: 0o600 },
      );
    } catch (err) {
      logger.warn(`Could not store the refreshed token: ${err.message}`);
    }
  }

  async getAccessToken() {
    if (this.accessToken && this.now() < this.expiresAt - EXPIRY_MARGIN_MS) {
      return this.accessToken;
    }
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  async refresh() {
    const { client_id: clientId, client_secret: clientSecret } = this.credentials;
    if (!clientId || !clientSecret || !this.credentials.refresh_token) {
      throw new Error('Electric Kiwi is not configured: client id, secret and refresh token');
    }
    const response = await this.fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: await this.loadRefreshToken(),
        client_id: clientId,
        client_secret: clientSecret,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Electric Kiwi authentication failed (HTTP ${response.status})`);
    }
    const body = await response.json();
    if (!body.access_token) {
      throw new Error('Electric Kiwi authentication returned no access token');
    }
    this.accessToken = body.access_token;
    this.expiresAt = this.now() + Number(body.expires_in ?? 3600) * 1000;
    if (body.refresh_token && body.refresh_token !== this.refreshToken) {
      this.refreshToken = body.refresh_token;
      await this.saveRefreshToken();
    }
    return this.accessToken;
  }

  async request(method, apiPath, body) {
    const response = await this.fetch(`${API_URL}${apiPath}`, {
      method,
      headers: {
        Authorization: `Bearer ${await this.getAccessToken()}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401) {
      // Token revoked or expired early: forget it, the next call refreshes.
      this.accessToken = undefined;
    }
    if (!response.ok) {
      throw new Error(`Electric Kiwi ${method} ${apiPath} failed (HTTP ${response.status})`);
    }
    return response.status === 204 ? {} : response.json();
  }

  /** Customer number and connection id, fetched once per client. */
  async getAccount() {
    if (!this.account) {
      const session = await this.request('GET', '/session/');
      const customerNumber = findKey(session, ['customer_number', 'customerNumber']);
      const connectionId = findKey(session, ['connection_id', 'connectionId', 'id']);
      if (customerNumber === undefined || connectionId === undefined) {
        throw new Error('Electric Kiwi session has no customer or connection');
      }
      this.account = { customerNumber, connectionId };
    }
    return this.account;
  }

  /** Read the account balance, the Hour of Power slot and today's consumption. */
  async getSnapshot() {
    const { customerNumber, connectionId } = await this.getAccount();
    const today = new Date().toISOString().slice(0, 10);
    const [summary, hop, consumption] = await Promise.all([
      this.request('GET', `/account-summary/${customerNumber}/`),
      this.request('GET', `/hop/${customerNumber}/${connectionId}/`),
      // Consumption is a bonus: its failure must not hide the rest.
      this.request(
        'GET',
        `/consumption/summary/${customerNumber}/${connectionId}/?start_date=${today}&end_date=${today}`,
      ).catch((err) => {
        logger.warn(err.message);
        return undefined;
      }),
    ]);
    return buildSnapshot({
      session: { customer_number: customerNumber, connection_id: connectionId },
      summary,
      hop,
      consumption,
    });
  }

  /** Choose the Hour of Power slot (half-hour interval number, 1-48). */
  async setHopSlot(interval) {
    const { customerNumber, connectionId } = await this.getAccount();
    await this.request('POST', `/hop/${customerNumber}/${connectionId}/`, {
      start: Number(interval),
    });
  }
}
