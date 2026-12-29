export type DepreciationMethod = "straight_line" | "declining_balance";

export interface MonthlyDepreciationInput {
  depreciableBasis: number;
  residualValue: number;
  openingBookValue: number;
  accumulatedDepreciation: number;
  usefulLifeYears: number;
  method: DepreciationMethod;
  ratePercent?: number;
  scale: number;
}

export interface MonthlyDepreciationResult {
  depreciationAmount: number;
  closingBookValue: number;
  accumulatedDepreciation: number;
}

/**
 * Calculates one monthly depreciation charge using the existing MANDAB policy:
 * a positive policy rate takes precedence; otherwise useful life determines the rate.
 * Monetary rounding intentionally matches the current SQLite posting implementation.
 */
export function calculateMonthlyDepreciation(
  input: MonthlyDepreciationInput,
): MonthlyDepreciationResult {
  const {
    depreciableBasis,
    residualValue,
    openingBookValue,
    accumulatedDepreciation,
    usefulLifeYears,
    method,
    ratePercent,
    scale,
  } = input;

  if (
    !Number.isFinite(depreciableBasis) ||
    !Number.isFinite(residualValue) ||
    !Number.isFinite(openingBookValue) ||
    !Number.isFinite(accumulatedDepreciation) ||
    !Number.isFinite(usefulLifeYears) ||
    usefulLifeYears <= 0 ||
    !Number.isInteger(scale) ||
    scale < 1
  ) {
    throw new RangeError("Invalid depreciation inputs.");
  }

  if (method !== "straight_line" && method !== "declining_balance") {
    throw new RangeError(`Unsupported depreciation method: ${String(method)}.`);
  }

  const monthlyRate = ratePercent !== undefined && ratePercent > 0
    ? ratePercent / 100 / 12
    : 1 / (usefulLifeYears * 12);
  const rawAmount = method === "declining_balance"
    ? openingBookValue * monthlyRate
    : (depreciableBasis - residualValue) / (usefulLifeYears * 12);
  const cap = Math.min(
    openingBookValue - residualValue,
    Math.max(0, depreciableBasis - residualValue - accumulatedDepreciation),
  );
  const roundMoney = (value: number) =>
    Math.round((value + Number.EPSILON) * scale) / scale;
  const depreciationAmount = roundMoney(Math.min(rawAmount, cap));

  if (!Number.isFinite(depreciationAmount) || depreciationAmount < 0) {
    throw new RangeError("Calculated depreciation is invalid.");
  }

  return {
    depreciationAmount,
    closingBookValue: roundMoney(openingBookValue - depreciationAmount),
    accumulatedDepreciation: roundMoney(accumulatedDepreciation + depreciationAmount),
  };
}
