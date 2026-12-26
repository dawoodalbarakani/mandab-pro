const MAX_QUANTITY_MILLI = 999_999_999_000;

export function quantityToMilli(value: string): number {
  const normalized = value.trim();
  const match = /^(0|[1-9]\d{0,8})(?:\.(\d{1,3}))?$/.exec(normalized);
  if (!match) {
    throw new RangeError(
      'Quantity must be between 0 and 999999999 with at most three decimal places.',
    );
  }

  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(3, '0'));
  const milli = whole * 1000 + fraction;

  if (!Number.isSafeInteger(milli) || milli > MAX_QUANTITY_MILLI) {
    throw new RangeError('Quantity is outside the supported range.');
  }

  return milli;
}

export function milliToQuantity(value: number): string {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_QUANTITY_MILLI
  ) {
    throw new RangeError('Milli-quantity must be a supported non-negative integer.');
  }

  const whole = Math.floor(value / 1000);
  const fraction = String(value % 1000).padStart(3, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function assertPositiveMilliQuantity(value: number): number {
  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAX_QUANTITY_MILLI
  ) {
    throw new RangeError('Movement quantity must be a positive supported integer.');
  }
  return value;
}
