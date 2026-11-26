import { can, type Action, type Role } from "../permissions";

export type Actor = { role: Role; mfa: boolean };

export function publishDenial(s: Actor, action: "post.publish" | "post.schedule"): string | null {
  if (!can(s.role, action)) return "Your role cannot publish or schedule posts.";
  if (!s.mfa) return "Turn on two-step sign-in in Security before you publish or schedule.";
  return null;
}

export const BULK_OPS = { archive: "post.unpublish", draft: "post.edit_any", delete: "post.delete" } as const satisfies Record<string, Action>;
export type BulkOp = keyof typeof BULK_OPS;

export const REVIEW_CHECKLIST = [
  { id: "medical_accuracy", label: "Medical facts are accurate" },
  { id: "no_claims", label: "No cure or guarantee claims" },
  { id: "sources", label: "Sources are cited" },
  { id: "disclaimer", label: "Disclaimer fits the topic" },
  { id: "plain_language", label: "Plain, calm language" },
] as const;

export function checklistComplete(c: Record<string, boolean> | null | undefined) {
  return REVIEW_CHECKLIST.every((i) => c?.[i.id] === true);
}
