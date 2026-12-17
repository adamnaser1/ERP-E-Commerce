# ERP & E-Commerce Permission Matrix

This document defines the Role-Based Access Control (RBAC) security model across all modules.

## Roles

1. **Owner (`owner`)**: Full authority over all aspects of the shop, team management, billing, domain settings, fiscal setup, and shop deletion.
2. **Admin (`admin`)**: Operational leadership. Can manage products, orders, customers, finances, POS, and staff. Cannot delete the shop or transfer ownership.
3. **Staff (`staff`)**: Operational store clerk. Processes orders, updates products/inventory, assists customers.
4. **Cashier (`cashier`)**: In-store sales & POS operator. Can initiate POS sales, open/close cash sessions, look up customers. Cannot modify catalog prices, view fiscal profit/accounting, or alter store settings.
5. **Accountant (`accountant`)**: Read-only fiscal auditor. Access to reports, invoices, tax calculations, audit logs, and data exports. Cannot mutate products, orders, or operational data.

---

## Permission Matrix by Module

| Module | Create | Read | Update | Delete | Export |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Sales (Orders & Quotes)** | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin`, `staff`, `cashier`, `accountant` | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **POS (Cash Register)** | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin`, `staff`, `cashier`, `accountant` | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **Stock & Inventory** | `owner`, `admin`, `staff` | `owner`, `admin`, `staff`, `cashier`, `accountant` | `owner`, `admin`, `staff` | `owner`, `admin` | `owner`, `admin`, `staff`, `accountant` |
| **Purchasing (Suppliers & POs)** | `owner`, `admin`, `staff` | `owner`, `admin`, `staff`, `accountant` | `owner`, `admin`, `staff` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **Finance (Expenses & Treasury)** | `owner`, `admin` | `owner`, `admin`, `accountant` | `owner`, `admin` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **Accounting & Invoicing** | `owner`, `admin` | `owner`, `admin`, `accountant` | `owner`, `admin` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **CRM & Customers** | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin`, `staff`, `cashier`, `accountant` | `owner`, `admin`, `staff`, `cashier` | `owner`, `admin` | `owner`, `admin`, `accountant` |
| **Team Management** | `owner`, `admin` | `owner`, `admin` | `owner`, `admin` | `owner` | `owner`, `admin` |
| **Store Settings & Fiscal** | `owner`, `admin` | `owner`, `admin` | `owner` | `owner` | `owner`, `admin` |
| **Notifications & Outbox** | `owner`, `admin` | `owner`, `admin` | `owner`, `admin` | `owner`, `admin` | `owner`, `admin` |

---

## Enforcement Architecture

1. **Database Layer (RLS)**: Enforced via `public.is_member(tenant_id, allowed_roles[])` on all tenant-isolated tables.
2. **Server Actions & Pages**: Guarded at the entry point using `requireAdmin(allowedRoles)` and `requirePermission(module, action)`.
3. **UI Layer**: `AdminSidebar` dynamically renders only navigation links permitted for the authenticated user's role and enabled tenant features.

