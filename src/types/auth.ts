export const USER_ROLES = [
  "customer",
  "operator",
  "admin"
] as const;

export type UserRole = typeof USER_ROLES[number];

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export function isUserRole(value: unknown): value is UserRole {
  return USER_ROLES.includes(value as UserRole);
}
