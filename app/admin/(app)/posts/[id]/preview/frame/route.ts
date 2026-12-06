import { getStaff } from "@/lib/auth";
import { previewHtml } from "../load";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getStaff();
  if (!s) return new Response("Please sign in.", { status: 401 });
  const doc = await previewHtml(s, (await params).id);
  if (!doc) return new Response("Not found", { status: 404 });
  return new Response(doc.html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store",
      // Post HTML is author-written: run it in an opaque origin so a script slipped into a draft cannot act as the reviewer.
      "Content-Security-Policy": "sandbox allow-popups; frame-ancestors 'self'" },
  });
}
