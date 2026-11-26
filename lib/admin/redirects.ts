export type RedirectRow = { id: number; from: string; to: string };
export type RedirectPlan = {
  upsert: { from: string; to: string } | null;
  retarget: { id: number; to: string }[];
  remove: number[];
};

export const blogPath = (slug: string) => `/blogs/${slug}`;

export function slugChangePlan(oldSlug: string, newSlug: string, existing: RedirectRow[]): RedirectPlan {
  if (!oldSlug || oldSlug === newSlug) return { upsert: null, retarget: [], remove: [] };
  const from = blogPath(oldSlug);
  const to = blogPath(newSlug);
  const remove = existing.filter((r) => r.from === to).map((r) => r.id);
  const retarget = existing
    .filter((r) => r.to === from && r.from !== to && r.from !== from)
    .map((r) => ({ id: r.id, to }));
  return { upsert: { from, to }, retarget, remove };
}

export function validRedirectPath(p: string) {
  return /^\/[^\s]*$/.test(p) && !p.startsWith("//");
}
