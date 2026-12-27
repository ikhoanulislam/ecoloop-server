export const REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "REJECTED",
  "CANCELLED"
] as const;

export const PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED"
] as const;

export const PROCESSING_STATUSES = [
  "PENDING",
  "PROCESSED"
] as const;

export type RequestStatus = typeof REQUEST_STATUSES[number];

export const CUSTOMER_CANCELLABLE_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "SCHEDULED"
] as const;

const transitions: Record<RequestStatus, RequestStatus[]> = {
  REQUESTED: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["SCHEDULED", "REJECTED", "CANCELLED"],
  SCHEDULED: ["COLLECTED", "REJECTED", "CANCELLED"],
  COLLECTED: ["AWAITING_PAYMENT"],
  AWAITING_PAYMENT: ["PAID"],
  PAID: ["COMPLETED"],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: []
};

export function canTransition(
  current: RequestStatus,
  next: RequestStatus
): boolean {
  return transitions[current].includes(next);
}

export function calculateFee(
  items: { weight: number; pricePerKg: number }[]
): number {

  const total = items.reduce((sum, item) => {

    if (
      !Number.isFinite(item.weight) ||
      !Number.isFinite(item.pricePerKg) ||
      item.weight < 0 ||
      item.pricePerKg < 0
    ) {
      throw new Error("Invalid weight or price");
    }

    return sum + item.weight * item.pricePerKg;

  }, 0);

  return Math.round((total + Number.EPSILON) * 100) / 100;
}
