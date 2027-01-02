const wholeFeeFormat = new Intl.NumberFormat('vi-VN');

/** The API sends a decimal string because the fee can exceed Number's precision. */
export function formatReferenceFee(fee: string): string {
  const trimmed = fee.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return fee;
  const [, sign, whole, fractional = ''] = match;
  const fraction = fractional.replace(/0+$/, '');
  return sign + wholeFeeFormat.format(BigInt(whole)) + (fraction ? ',' + fraction : '');
}
