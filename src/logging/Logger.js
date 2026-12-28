import formatError from './formatError.js';

/** @typedef {'info' | 'warn' | 'error'} Level */
/** @typedef {{ timestamp: string, level: Level, message: string, [attribute: string]: unknown }} LogEntry */
/**
 * @typedef {object} LogTransport
 * @property {(entry: LogEntry) => void} write - must not throw or block
 * @property {() => Promise<void>} [close] - delivers what is still pending
 */

/** Writes structured log entries to every transport (console, Datadog, ...). */
class Logger {
  /** @type {LogTransport[]} */
  #transports;

  /** @param {LogTransport[]} transports */
  constructor(transports) {
    this.#transports = transports;
  }

  /**
   * @param {Level} level
   * @param {string} message
   * @param {Record<string, unknown>} [attributes]
   */
  log(level, message, attributes = {}) {
    const entry = { timestamp: new Date().toISOString(), level, message, ...attributes };
    for (const transport of this.#transports) {
      transport.write(entry);
    }
  }

  /** @param {string} message @param {Record<string, unknown>} [attributes] */
  info(message, attributes) {
    this.log('info', message, attributes);
  }

  /**
   * @param {string} message
   * @param {unknown} err
   * @param {Record<string, unknown>} [attributes]
   */
  error(message, err, attributes) {
    this.log('error', message, { ...attributes, error: formatError(err) });
  }

  /** Call before the process exits, so that buffered entries are not lost. */
  async close() {
    await Promise.all(this.#transports.map((transport) => transport.close?.()));
  }
}

export default Logger;
