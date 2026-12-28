import os from 'node:os';

/** @typedef {import('./Logger.js').LogEntry} LogEntry */
/**
 * @typedef {object} DatadogOptions
 * @property {string} apiKey
 * @property {string} site - e.g. datadoghq.com or datadoghq.eu
 * @property {string} service
 * @property {string} [env]
 * @property {string} [url] - overrides the intake address derived from `site`
 * @property {number} [flushIntervalMs]
 */

const BATCH_SIZE = 100;
/** While Datadog is unreachable only the newest entries are kept, so memory use stays bounded. */
const MAX_PENDING = 1000;
const REQUEST_TIMEOUT_MS = 5000;

/**
 * Sends log entries to the Datadog HTTP intake in batches, in the background:
 * requests never wait for Datadog, and its failures never affect them.
 * https://docs.datadoghq.com/api/latest/logs/send-logs/
 */
class DatadogTransport {
  /** @type {LogEntry[]} */
  #pending = [];

  /** @type {Promise<void> | undefined} */
  #flushing;

  /** Reports an outage once, not on every attempt. */
  #failing = false;

  #apiKey;

  #url;

  #common;

  #timer;

  /** @param {DatadogOptions} options */
  constructor({ apiKey, site, service, env, url = undefined, flushIntervalMs = 2000 }) {
    this.#apiKey = apiKey;
    this.#url = url ?? `https://http-intake.logs.${site}/api/v2/logs`;
    this.#common = {
      ddsource: 'nodejs', service, hostname: os.hostname(), ...(env && { ddtags: `env:${env}` }),
    };
    this.#timer = setInterval(() => this.flush(), flushIntervalMs);
    this.#timer.unref();
  }

  /** @param {LogEntry} entry */
  write(entry) {
    this.#pending.push(entry);
    if (this.#pending.length > MAX_PENDING) {
      this.#pending.shift();
    }
  }

  /** @returns {Promise<void>} never rejects */
  flush() {
    this.#flushing ??= this.#sendPending().finally(() => {
      this.#flushing = undefined;
    });
    return this.#flushing;
  }

  async close() {
    clearInterval(this.#timer);
    await this.#flushing;
    await this.flush();
  }

  async #sendPending() {
    while (this.#pending.length > 0) {
      const batch = this.#pending.splice(0, BATCH_SIZE);
      const failure = await this.#send(batch);
      if (!failure) {
        this.#failing = false;
        continue;
      }
      if (!this.#failing) {
        this.#failing = true;
        console.error(`Sending logs to Datadog failed: ${failure.reason}`);
      }
      if (failure.retryable) {
        this.#pending = [...batch, ...this.#pending].slice(-MAX_PENDING);
        return; // the next flush tries again
      }
    }
  }

  /**
   * @param {LogEntry[]} batch
   * @returns {Promise<{ reason: string, retryable: boolean } | undefined>} undefined on success
   */
  async #send(batch) {
    try {
      const res = await fetch(this.#url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'DD-API-KEY': this.#apiKey },
        body: JSON.stringify(batch.map((entry) => ({ ...entry, ...this.#common }))),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      await res.body?.cancel();
      if (res.ok) {
        return undefined;
      }
      // Resending a request that Datadog refused (e.g. 403, wrong API key) would never succeed.
      return { reason: `HTTP ${res.status}`, retryable: res.status >= 500 || [408, 429].includes(res.status) };
    } catch (err) {
      return { reason: err.cause?.code ?? err.message, retryable: true };
    }
  }
}

export default DatadogTransport;
