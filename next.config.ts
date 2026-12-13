import type { NextConfig } from "next";

const r2Hosts = ["pub-4e18e8c56be94477b7a62134d92afad8.r2.dev", "media.siridental.clinic"];

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://challenges.cloudflare.com" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  // Google Fonts only for the admin preview frame (a sandboxed srcdoc cannot load the self-hosted next/font files).
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: https://*.google-analytics.com https://www.googletagmanager.com ${r2Hosts.map((h) => `https://${h}`).join(" ")}`,
  "font-src 'self' https://fonts.gstatic.com",
  `connect-src 'self' https://*.r2.cloudflarestorage.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`,
  "media-src 'self' blob:", // the home hero video is buffered into a blob URL
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const config: NextConfig = {
  experimental: { authInterrupts: true }, // forbidden() gives permission pages a real 403
  poweredByHeader: false,
  trailingSlash: false,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: r2Hosts.map((hostname) => ({ protocol: "https" as const, hostname })),
  },
  async headers() {
    return [
      {
        // Public site only: CRM hosts get a per-request nonce CSP from proxy.ts.
        source: "/:path*",
        missing: [{ type: "host", value: "(adm|adm-[^.]+|crm)\\..+" }],
        headers: [{ key: "Content-Security-Policy", value: csp }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/blog", destination: "/blogs", permanent: true },
      { source: "/blog/index.html", destination: "/blogs", permanent: true },
      { source: "/blog/:slug.html", destination: "/blogs/:slug", permanent: true },
      { source: "/blog/:slug", destination: "/blogs/:slug", permanent: true },
      { source: "/index.html", destination: "/", permanent: true },
      // Single Miyapur clinic: chain branch list and doctor profiles are left out for now (temporary, reversible).
      { source: "/locations", destination: "/dentist-in-miyapur", permanent: false },
      { source: "/doctors", destination: "/", permanent: false },
      { source: "/feed", destination: "/blogs/rss.xml", permanent: true },
      { source: "/feed.xml", destination: "/blogs/rss.xml", permanent: true },
      { source: "/blogs/feed", destination: "/blogs/rss.xml", permanent: true },
    ];
  },
};

export default config;
