import type { PostCard as Card } from "@/lib/content";
import { Cover } from "./Cover";

export function PostCard({ post, headingLevel = 3 }: { post: Card; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <a className="card rv" href={`/blogs/${post.slug}`}>
      <Cover image={post.coverImage} alt={post.coverAlt} glyph={post.coverGlyph} categorySlug={post.category?.slug} categoryName={post.category?.name} />
      <div className="meta"><span className="mono">{post.category?.name ?? "Blog"} &middot; {post.readTime} min read</span></div>
      <H>{post.title}</H>
      {post.excerpt || post.deck ? <p>{post.excerpt || post.deck}</p> : null}
    </a>
  );
}
