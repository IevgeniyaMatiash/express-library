import consoleTransport from './consoleTransport.js';
import DatadogTransport from './DatadogTransport.js';
import Logger from './Logger.js';

/**
 * Logs to the console and, if an API key is given, also to Datadog.
 * @param {Omit<import('./DatadogTransport.js').DatadogOptions, 'apiKey'> & { apiKey?: string }} datadog
 * @returns {Logger}
 */
function createLogger({ apiKey, ...options }) {
  return new Logger([
    consoleTransport,
    ...(apiKey ? [new DatadogTransport({ apiKey, ...options })] : []),
  ]);
}

export { createLogger, DatadogTransport, Logger };
