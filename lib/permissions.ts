export type Role = "writer" | "reviewer" | "editor" | "admin";

export type Action =
  | "post.create" | "post.edit_own" | "post.edit_any" | "post.submit" | "post.review"
  | "post.approve" | "post.publish" | "post.schedule" | "post.unpublish" | "post.delete"
  | "taxonomy.manage" | "authors.manage" | "media.upload" | "media.delete"
  | "redirects.manage" | "settings.manage" | "users.manage" | "audit.view" | "feedback.view";

const MATRIX: Record<Role, Action[]> = {
  writer: ["post.create", "post.edit_own", "post.submit", "media.upload"],
  reviewer: ["post.create", "post.edit_own", "post.submit", "post.review", "post.approve", "media.upload", "feedback.view"],
  editor: [
    "post.create", "post.edit_own", "post.edit_any", "post.submit", "post.review", "post.approve",
    "post.publish", "post.schedule", "post.unpublish", "post.delete", "taxonomy.manage",
    "authors.manage", "media.upload", "media.delete", "redirects.manage", "audit.view", "feedback.view",
  ],
  admin: [
    "post.create", "post.edit_own", "post.edit_any", "post.submit", "post.review", "post.approve",
    "post.publish", "post.schedule", "post.unpublish", "post.delete", "taxonomy.manage",
    "authors.manage", "media.upload", "media.delete", "redirects.manage", "settings.manage",
    "users.manage", "audit.view", "feedback.view",
  ],
};

export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(action) ?? false;
}

export function canEditPost(role: Role, userId: string, createdBy: string | null): boolean {
  return can(role, "post.edit_any") || (can(role, "post.edit_own") && createdBy === userId);
}

export class PermissionError extends Error {
  constructor(action: string) { super(`Permission denied: ${action}`); this.name = "PermissionError"; }
}

export function assertCan(role: Role | null | undefined, action: Action) {
  if (!can(role, action)) throw new PermissionError(action);
}
