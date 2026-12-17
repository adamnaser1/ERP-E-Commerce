import type { Role } from "@/lib/admin/session";

export type ERPModule =
  | "sales"
  | "pos"
  | "inventory"
  | "purchasing"
  | "finance"
  | "accounting"
  | "crm"
  | "team"
  | "settings"
  | "notifications";

export type ERPAction = "create" | "read" | "update" | "delete" | "export";

/**
 * Centralized Permission Matrix (Module × Action × Role).
 * Owner: Full access to all modules.
 * Admin: Full access except deleting the shop or transferring ownership.
 * Staff: Operational day-to-day access (orders, products read/update, customers).
 * Cashier: Point of sale, order creation, customer lookup, cash sessions. No accounting/settings.
 * Accountant: Read-only access to ledgers, reports, invoices, tax reports and exports. No catalog or store config mutations.
 */
export const PERMISSION_MATRIX: Record<
  ERPModule,
  Record<ERPAction, Role[]>
> = {
  sales: {
    create: ["owner", "admin", "staff", "cashier"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff", "cashier"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  pos: {
    create: ["owner", "admin", "staff", "cashier"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff", "cashier"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  inventory: {
    create: ["owner", "admin", "staff"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "staff", "accountant"],
  },
  purchasing: {
    create: ["owner", "admin", "staff"],
    read: ["owner", "admin", "staff", "accountant"],
    update: ["owner", "admin", "staff"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  finance: {
    create: ["owner", "admin"],
    read: ["owner", "admin", "accountant"],
    update: ["owner", "admin"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  accounting: {
    create: ["owner", "admin"],
    read: ["owner", "admin", "accountant"],
    update: ["owner", "admin"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  crm: {
    create: ["owner", "admin", "staff", "cashier"],
    read: ["owner", "admin", "staff", "cashier", "accountant"],
    update: ["owner", "admin", "staff", "cashier"],
    delete: ["owner", "admin"],
    export: ["owner", "admin", "accountant"],
  },
  team: {
    create: ["owner", "admin"],
    read: ["owner", "admin"],
    update: ["owner", "admin"],
    delete: ["owner"],
    export: ["owner", "admin"],
  },
  settings: {
    create: ["owner", "admin"],
    read: ["owner", "admin"],
    update: ["owner"],
    delete: ["owner"],
    export: ["owner", "admin"],
  },
  notifications: {
    create: ["owner", "admin"],
    read: ["owner", "admin"],
    update: ["owner", "admin"],
    delete: ["owner", "admin"],
    export: ["owner", "admin"],
  },
};

/**
 * Check if a role has permission for a specific module and action.
 */
export function can(role: Role, module: ERPModule, action: ERPAction): boolean {
  const allowed = PERMISSION_MATRIX[module]?.[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

/**
 * Server helper to enforce a module/action permission or throw notFound().
 */
export async function requirePermission(module: ERPModule, action: ERPAction) {
  const { requireAdmin } = await import("@/lib/admin/session");
  const allowedRoles = PERMISSION_MATRIX[module]?.[action] || [];
  return requireAdmin(allowedRoles);
}

