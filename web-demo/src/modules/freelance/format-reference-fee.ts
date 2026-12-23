const wholeFeeFormat = new Intl.NumberFormat('vi-VN');

/** The API sends a decimal string because the fee can exceed Number's precision. */
export function formatReferenceFee(fee: string): string {
  const [whole, fractional = ''] = fee.split('.');
  const fraction = fractional.replace(/0+$/, '');
  return wholeFeeFormat.format(BigInt(whole)) + (fraction ? ',' + fraction : '');
}
