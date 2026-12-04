export const ROLES = ["owner", "admin", "receptionist", "doctor", "marketing", "editor", "reviewer", "writer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner", admin: "Admin", receptionist: "Receptionist", doctor: "Doctor", marketing: "Marketing",
  editor: "Editor", reviewer: "Reviewer", writer: "Writer",
};

const BLOG_WRITER = ["post.create", "post.edit_own", "post.submit", "media.upload"] as const;
const BLOG_EDITOR = [
  ...BLOG_WRITER, "post.edit_any", "post.review", "post.approve", "post.publish", "post.schedule", "post.unpublish",
  "post.delete", "taxonomy.manage", "authors.manage", "media.delete", "redirects.manage", "feedback.view",
] as const;
const CRM_ALL = [
  "crm.view", "patients.view", "patients.edit", "patients.clinical", "leads.view", "leads.edit", "inbox.use",
  "invoices.view", "invoices.edit", "invoices.void", "reports.view", "automations.manage", "webhooks.manage",
  "connectors.manage", "crm.settings",
] as const;

export type Action =
  | (typeof BLOG_EDITOR)[number] | (typeof CRM_ALL)[number]
  | "settings.manage" | "users.manage" | "audit.view";

const EVERYTHING: Action[] = [...BLOG_EDITOR, ...CRM_ALL, "settings.manage", "users.manage", "audit.view"];

const MATRIX: Record<Role, readonly Action[]> = {
  owner: EVERYTHING,
  admin: EVERYTHING,
  receptionist: ["crm.view", "patients.view", "patients.edit", "leads.view", "leads.edit", "inbox.use", "invoices.view", "invoices.edit"],
  doctor: ["crm.view", "patients.view", "patients.edit", "patients.clinical", "invoices.view"],
  marketing: ["crm.view", "leads.view", "leads.edit", "inbox.use", "reports.view", "automations.manage", ...BLOG_EDITOR],
  editor: [...BLOG_EDITOR, "audit.view"],
  reviewer: ["post.create", "post.edit_own", "post.submit", "post.review", "post.approve", "media.upload", "feedback.view"],
  writer: BLOG_WRITER,
};

export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(action) ?? false;
}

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
