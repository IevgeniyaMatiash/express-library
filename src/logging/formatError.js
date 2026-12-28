const MAX_CAUSES = 5;

/**
 * Describes an error and its causes. Only names, messages, codes and stacks are
 * included: Sequelize errors also carry the SQL parameters, which can hold
 * personal data and password hashes and must not end up in logs.
 *
 * @param {any} err
 * @returns {{ kind: string, message: string, stack: string }} Datadog's standard error attributes
 */
function formatError(err) {
  const stacks = [];
  for (let current = err; current && stacks.length < MAX_CAUSES; current = current.cause ?? current.parent) {
    const code = current.code ? ` [code: ${current.code}]` : '';
    stacks.push(`${current.stack ?? String(current)}${code}`);
  }
  return {
    kind: err?.name ?? typeof err,
    message: err?.message ?? String(err),
    stack: stacks.join('\nCaused by: '),
  };
}

export default formatError;
