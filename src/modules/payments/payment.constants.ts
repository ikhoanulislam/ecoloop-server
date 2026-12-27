export const PAYMENT_ATTEMPT_STATUSES = [
  "CREATING",
  "PENDING",
  "PAID",
  "FAILED",
  "EXPIRED"
] as const;

export type PaymentAttemptStatus =
  typeof PAYMENT_ATTEMPT_STATUSES[number];

export const ACTIVE_PAYMENT_STATUSES = [
  "CREATING",
  "PENDING"
] as const;

export function toMinorUnits(amount: number): number {

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Invalid payment amount");
  }

  const minor = Math.round(amount * 100);

  if (!Number.isSafeInteger(minor)) {
    throw new Error("Payment amount exceeds safe limits");
  }

  if (Math.abs(amount - minor / 100) > 0.0000001) {
    throw new Error("Invalid currency precision");
  }

  return minor;
}

export function fromMinorUnits(amount: number): number {

  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error("Invalid minor-unit amount");
  }

  return amount / 100;
}
