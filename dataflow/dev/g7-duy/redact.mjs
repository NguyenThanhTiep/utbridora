/** Redact before logging errors from browser/relay libraries; canaries only in unit tests. */
export function createRedactor(secrets = []) {
  const values = secrets.filter(value => typeof value === 'string' && value.length > 0);
  return value => {
    let result = String(value);
    for (const secret of values) result = result.replaceAll(secret, '[REDACTED]');
    return result.replace(/((?:cookie|set-cookie|authorization|x-csrf-token)["']?\s*[:=]\s*)[^\r\n]*/gi, '$1[REDACTED]')
      .replace(/SESSION=[^;\s"']+/gi, 'SESSION=[REDACTED]');
  };
}
