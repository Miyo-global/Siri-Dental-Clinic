import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { renderPdf } from "@/lib/crm/invoice-render";

const notFound = () => new Response("Not found.", { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow" } });

/** Public PDF for the patient, found by an unguessable token. Only issued, part paid or paid invoices. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`invshare:${ip}`, 30, 600))) {
    return new Response("Too many requests. Try again in a few minutes.", { status: 429, headers: { "Retry-After": "600", "X-Robots-Tag": "noindex" } });
  }
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return notFound();
  const { invoices } = schema;
  const [inv] = await db().select({ id: invoices.id, number: invoices.number, status: invoices.status }).from(invoices).where(eq(invoices.shareToken, token));
  if (!inv || !["issued", "partially_paid", "paid"].includes(inv.status)) return notFound();
  const pdf = await renderPdf(inv.id);
  return new Response(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${inv.number.replace(/[^A-Za-z0-9-]/g, "-")}.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
  } });
}
