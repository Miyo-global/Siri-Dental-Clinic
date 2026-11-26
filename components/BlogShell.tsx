import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { Enhance } from "./Enhance";

export function BlogShell({ children, progress, bodyClass }: { children: React.ReactNode; progress?: boolean; bodyClass?: string }) {
  return (
    <div className={bodyClass}>
      <SiteHeader current="blog" />
      {progress ? <div className="progress" aria-hidden="true" /> : null}
      <main id="main" tabIndex={-1}>{children}</main>
      <SiteFooter />
      <Enhance />
    </div>
  );
}
