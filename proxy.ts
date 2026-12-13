import { NextResponse, type NextRequest } from "next/server";
import { isLiveInComingSoon, SITE_MODE } from "./lib/site";

const NOINDEX = "noindex, nofollow";

/**
 * The CRM gets a strict, per-request nonce CSP: no inline script runs unless Next or our layout
 * stamped it with the nonce. Styles stay 'unsafe-inline' (component libraries set inline styles).
 * The public site keeps the static CSP from next.config.ts.
 */
function adminCsp(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://pub-4e18e8c56be94477b7a62134d92afad8.r2.dev https://media.siridental.clinic",
    "font-src 'self' https://fonts.gstatic.com",
    "connect-src 'self' https://*.r2.cloudflarestorage.com",
    "media-src 'self' blob:",
    "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function isAdminHost(host: string) {
  return host.startsWith("adm.") || host.startsWith("adm-") || host.startsWith("crm.");
}

async function lookupRedirect(req: NextRequest, path: string) {
  if (!path.startsWith("/blogs/") || !process.env.DATABASE_URL) return null;
  try {
    const { findRedirect } = await import("./lib/content");
    return await findRedirect(path);
  } catch { return null; }
}

function basicAuthOk(req: NextRequest) {
  const cred = process.env.BETA_BASIC_AUTH;
  if (!cred) return true;
  const h = req.headers.get("authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  try { return atob(h.slice(6)) === cred; } catch { return false; }
}

export async function proxy(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase();
  const { pathname } = req.nextUrl;

  const isApi = pathname.startsWith("/api/");

  if (isAdminHost(host)) {
    let res: NextResponse;
    // The admin layout reads this to log page views for roles that must be audited.
    const fwd = new Headers(req.headers);
    const nonce = btoa(crypto.randomUUID());
    const csp = adminCsp(nonce);
    fwd.set("x-nonce", nonce);
    fwd.set("Content-Security-Policy", csp);
    fwd.set("x-adm-path", (pathname.startsWith("/admin") ? pathname : `/admin${pathname === "/" ? "" : pathname}`) + req.nextUrl.search);
    if (pathname === "/robots.txt" || pathname === "/manifest.webmanifest" || isApi || pathname.startsWith("/admin") || pathname.startsWith("/_next")) {
      res = NextResponse.next({ request: { headers: fwd } });
    } else {
      const url = req.nextUrl.clone();
      url.pathname = `/admin${pathname === "/" ? "" : pathname}`;
      res = NextResponse.rewrite(url, { request: { headers: fwd } });
    }
    res.headers.set("X-Robots-Tag", NOINDEX);
    res.headers.set("Content-Security-Policy", csp);
    return res;
  }

  if (SITE_MODE === "beta") {
    if (!isApi && !basicAuthOk(req)) {
      return new NextResponse("Authentication required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Siri Dental beta"', "X-Robots-Tag": NOINDEX } });
    }
    const r = await lookupRedirect(req, pathname);
    const res = r ? NextResponse.redirect(new URL(r.to, req.url), r.code) : NextResponse.next();
    res.headers.set("X-Robots-Tag", NOINDEX);
    return res;
  }

  if (pathname.startsWith("/admin") || pathname === "/seo-check") {
    return NextResponse.rewrite(new URL("/not-found-page", req.url), { status: 404 });
  }
  if (SITE_MODE === "coming_soon" && !isLiveInComingSoon(pathname)) {
    return NextResponse.redirect(new URL("/", req.url), 302);
  }
  const r = await lookupRedirect(req, pathname);
  if (r) return NextResponse.redirect(new URL(r.to, req.url), r.code);
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|assets/|favicon.ico|icon.svg|apple-icon.png|og-default.jpg|logo).*)"],
};
