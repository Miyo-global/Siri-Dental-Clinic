import type { PostCard as Card } from "@/lib/content";
import { Cover } from "./Cover";

const shortDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function PostCard({ post, headingLevel = 3 }: { post: Card; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const date = post.publishedAt ? new Date(post.publishedAt) : null;
  return (
    <a className="card blog-card rv" href={`/blogs/${post.slug}`}>
      <Cover image={post.coverImage} alt={post.coverAlt} glyph={post.coverGlyph} categorySlug={post.category?.slug} categoryName={post.category?.name} />
      <div className="meta blog-card-meta">
        <span className="mono">{post.readTime} min read</span>
        {date ? <time className="mono" dateTime={date.toISOString().slice(0, 10)}>{shortDate(date)}</time> : null}
      </div>
      <H>{post.title}</H>
      {post.excerpt || post.deck ? <p>{post.excerpt || post.deck}</p> : null}
      <span className="more blog-card-more" aria-hidden="true">Read <i /></span>
    </a>
  );
}
