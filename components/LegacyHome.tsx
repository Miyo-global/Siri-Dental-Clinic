import { readFileSync } from "node:fs";
import path from "node:path";
import Script from "next/script";
import "@/app/_legacy-home/home.css";

const dir = path.join(process.cwd(), "app/_legacy-home");
const body = readFileSync(path.join(dir, "body.html"), "utf8");
const js = readFileSync(path.join(dir, "home.js"), "utf8");

export function LegacyHome() {
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: body }} />
      <Script id="legacy-home" strategy="afterInteractive">{js}</Script>
    </>
  );
}
