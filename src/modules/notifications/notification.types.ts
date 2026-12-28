export const NOTIFICATION_TYPES = [

  "REQUEST_CREATED",
  "REQUEST_APPROVED",
  "OPERATOR_ASSIGNED",
  "REQUEST_REJECTED",
  "REQUEST_CANCELLED",
  "COLLECTION_SCHEDULED",
  "WASTE_COLLECTED",
  "PAYMENT_REQUIRED",
  "PAYMENT_VERIFIED",
  "RECYCLING_COMPLETED",
  "SYSTEM",

] as const;

export type NotificationType =
  typeof NOTIFICATION_TYPES[number];

export const NOTIFICATION_ROLES = [

  "customer",
  "operator",
  "admin",

] as const;

export type NotificationRole =
  typeof NOTIFICATION_ROLES[number];

export const NOTIFICATION_PRIORITIES = [

  "normal",
  "high",

] as const;

export type NotificationPriority =
  typeof NOTIFICATION_PRIORITIES[number];
