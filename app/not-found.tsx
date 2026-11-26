import { BlogShell } from "@/components/BlogShell";

export const metadata = { title: { absolute: "Page not found | Siri Dental, Hyderabad" }, robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <BlogShell>
      <div className="notfound">
        <div>
          <p className="eyebrow">404</p>
          <h1>This page has wandered off.</h1>
          <p>The link may be old, or the article may have moved. Take a breath. Everything else is right where you left it.</p>
          <div className="row"><a className="btn btn-primary" href="/blogs">Read the blog</a><a className="btn btn-ghost" href="/">Go home</a></div>
        </div>
      </div>
    </BlogShell>
  );
}
