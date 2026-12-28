/**
 * Prints one JSON object per line to stdout.
 * @type {import('./Logger.js').LogTransport}
 */
const consoleTransport = {
  write(entry) {
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  },
  // Writing to stdout can be asynchronous; wait until everything has been handed over.
  close: () => new Promise((resolve) => {
    process.stdout.write('', () => resolve());
  }),
};

export default consoleTransport;
