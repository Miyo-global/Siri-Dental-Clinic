export const ROLES = ["owner", "admin", "manager", "receptionist", "doctor", "assistant", "marketing", "support", "patient", "editor", "reviewer", "writer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Super admin", admin: "Admin", manager: "Manager", receptionist: "Receptionist", doctor: "Doctor", assistant: "Assistant",
  marketing: "Marketing", support: "Support", patient: "Patient",
  // Old blog roles, merged into Marketing (Tarun, 2026-12-13). Kept so existing accounts keep working.
  editor: "Marketing", reviewer: "Marketing", writer: "Marketing",
};

/** Roles that can be given to people. The old blog roles are folded into Marketing. */
export const ASSIGNABLE_ROLES = ROLES.filter((r) => r !== "editor" && r !== "reviewer" && r !== "writer");

const BLOG_WRITER = ["post.create", "post.edit_own", "post.submit", "media.upload"] as const;
const BLOG_EDITOR = [
  ...BLOG_WRITER, "post.edit_any", "post.review", "post.approve", "post.publish", "post.schedule", "post.unpublish",
  "post.delete", "taxonomy.manage", "authors.manage", "media.delete", "redirects.manage", "feedback.view",
] as const;
const CRM_ALL = [
  "crm.view", "patients.view", "patients.edit", "patients.clinical", "leads.view", "leads.edit", "inbox.use",
  "invoices.view", "invoices.edit", "invoices.void", "reports.view", "automations.manage", "webhooks.manage",
  "connectors.manage", "crm.settings", "patients.all", "campaigns.manage", "appointments.view", "appointments.edit",
] as const;

export type Action =
  | (typeof BLOG_EDITOR)[number] | (typeof CRM_ALL)[number]
  | "settings.manage" | "users.manage" | "audit.view" | "post.custom_html";

// post.custom_html (raw HTML/CSS/JS blocks in posts) belongs to owner and admin only.
const EVERYTHING: Action[] = [...BLOG_EDITOR, ...CRM_ALL, "settings.manage", "users.manage", "audit.view", "post.custom_html"];

const MARKETING: readonly Action[] = ["crm.view", "leads.view", "leads.edit", "inbox.use", "reports.view", "automations.manage", "campaigns.manage", ...BLOG_EDITOR];

const MATRIX: Record<Role, readonly Action[]> = {
  owner: EVERYTHING,
  admin: EVERYTHING,
  // Manager runs the clinic day to day: no clinical notes, no integrations.
  manager: ["crm.view", "appointments.view", "appointments.edit", "patients.view", "patients.edit", "patients.all", "leads.view", "leads.edit", "inbox.use", "invoices.view",
    "invoices.edit", "invoices.void", "reports.view", "automations.manage", "campaigns.manage", "crm.settings", "users.manage", "audit.view"],
  // Receptionist: every patient, never clinical notes.
  receptionist: ["crm.view", "appointments.view", "appointments.edit", "patients.view", "patients.edit", "patients.all", "leads.view", "leads.edit", "inbox.use", "invoices.view", "invoices.edit"],
  // Doctor: clinical access, own patients and own appointments only (no patients.all).
  doctor: ["crm.view", "appointments.view", "appointments.edit", "patients.view", "patients.edit", "patients.clinical", "invoices.view"],
  // Assistant: chairside help in their branches (check in, seat, finish), no clinical notes.
  assistant: ["crm.view", "patients.view", "appointments.view", "appointments.edit"],
  // Marketing: leads and campaigns, no clinical data and no patient records.
  marketing: MARKETING,
  // Vendor support: read only, every page view is written to the audit log.
  support: ["crm.view", "leads.view", "reports.view", "invoices.view", "audit.view"],
  // Patient portal is a shell for now.
  patient: [],
  // Merged into Marketing: same powers.
  editor: MARKETING,
  reviewer: MARKETING,
  writer: MARKETING,
};

export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(action) ?? false;
}

/** Roles whose every page view is written to the audit log. */
export const AUDIT_EVERY_VIEW: readonly Role[] = ["support"];

/** True when the role has any blog studio power, so the blog menu should show. */
export const usesBlog = (role: Role) => can(role, "post.create");

export function canEditPost(role: Role, userId: string, createdBy: string | null): boolean {
  return can(role, "post.edit_any") || (can(role, "post.edit_own") && createdBy === userId);
}

export class PermissionError extends Error {
  constructor(action: string) { super(`Permission denied: ${action}`); this.name = "PermissionError"; }
}

export function assertCan(role: Role | null | undefined, action: Action) {
  if (!can(role, action)) throw new PermissionError(action);
}

/**
 * Staff hierarchy: one Owner (super admin), any number of Admins, then Manager, then everyone else.
 * You may only act on people strictly below you, and only hand out roles strictly below you.
 * Nobody can hand out Owner; there is exactly one, created by first-run setup.
 */
export const rank = (r: Role | null | undefined) => (r === "owner" ? 3 : r === "admin" ? 2 : r === "manager" ? 1 : 0);
export const canManage = (actor: Role, target: Role) => rank(actor) > rank(target);
export const canAssign = (actor: Role, role: Role) => role !== "owner" && rank(actor) > rank(role);
