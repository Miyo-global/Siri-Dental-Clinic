import type { PostCard as Card } from "@/lib/content";
import { PostCard } from "./PostCard";
import { Cover } from "./Cover";
import { BUSINESS } from "@/lib/site";

type Cat = { name: string; slug: string };

export function CategoryChips({ cats, current }: { cats: Cat[]; current?: string }) {
  return (
    <nav aria-label="Blog categories">
      <ul className="filters" style={{ listStyle: "none", padding: 0 }}>
        <li><a href="/blogs" aria-current={!current ? "page" : undefined}>All posts</a></li>
        {cats.map((c) => <li key={c.slug}><a href={`/blogs/category/${c.slug}`} aria-current={current === c.slug ? "page" : undefined}>{c.name}</a></li>)}
      </ul>
    </nav>
  );
}

export function SearchBox({ q }: { q?: string }) {
  return (
    <form className="search" role="search" action="/blogs/search" method="get">
      <label htmlFor="q" className="sr">Search the blog</label>
      <input id="q" name="q" type="search" defaultValue={q} placeholder="Search, for example: root canal" maxLength={80} />
      <button className="btn btn-ghost" type="submit">Search</button>
    </form>
  );
}

export function Featured({ post }: { post: Card }) {
  return (
    <a className="feature rv" href={`/blogs/${post.slug}`}>
      <Cover image={post.coverImage} alt={post.coverAlt} glyph={post.coverGlyph} categorySlug={post.category?.slug} categoryName={post.category?.name} priority sizes="(max-width: 960px) 100vw, 60vw" />
      <div>
        <span className="mono">Featured &middot; {post.readTime} min read</span>
        <h2>{post.title}</h2>
        {post.deck ? <p>{post.deck}</p> : null}
        <span className="more">Read the post <i /></span>
      </div>
    </a>
  );
}

export function PostGrid({ posts, heading }: { posts: Card[]; heading: string }) {
  return (
    <section aria-labelledby="grid-h">
      <h2 id="grid-h" className="sr">{heading}</h2>
      <div className="grid">{posts.map((p) => <PostCard key={p.id} post={p} />)}</div>
    </section>
  );
}

export function Pager({ page, pages, base }: { page: number; pages: number; base: string }) {
  if (pages <= 1) return null;
  const href = (n: number) => (n === 1 ? base : `${base}/page/${n}`);
  return (
    <nav className="pager" aria-label="Pagination">
      {page > 1 ? <a href={href(page - 1)} rel="prev">&larr;<span className="sr"> Previous page</span></a> : null}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <a key={n} href={href(n)} aria-current={n === page ? "page" : undefined}><span className="sr">Page </span>{n}</a>
      ))}
      {page < pages ? <a href={href(page + 1)} rel="next">&rarr;<span className="sr"> Next page</span></a> : null}
    </nav>
  );
}

export function TipsSignup() {
  return (
    <section className="tips" aria-labelledby="tips-h">
      <div className="box">
        <div>
          <p className="eyebrow">WhatsApp tips</p>
          <h2 id="tips-h">One calm dental tip a week, on WhatsApp.</h2>
          <p>Short, practical, and never salesy. Send us a message and we will add you.</p>
        </div>
        <div><a className="btn btn-ghost" href={`${BUSINESS.whatsapp}?text=${encodeURIComponent("Please add me to the Siri Dental weekly tips.")}`} rel="noopener noreferrer">Join on WhatsApp</a></div>
      </div>
    </section>
  );
}

export function CtaBand() {
  return (
    <section className="cta rv" aria-labelledby="cta-h">
      <div className="box">
        <svg viewBox="0 0 200 200" aria-hidden="true">{[20, 40, 60, 80, 98].map((r) => <circle key={r} cx="100" cy="100" r={r} />)}</svg>
        <div>
          <p className="eyebrow" style={{ color: "#9ED6C8" }}>Book a visit</p>
          <h2 id="cta-h">Questions about your own teeth?</h2>
          <p>Book a calm check-up. We look, we explain, and you hear the cost before anything starts.</p>
        </div>
        <div className="row">
          <a className="btn btn-primary" href={BUSINESS.whatsapp} rel="noopener noreferrer">Book a calm check-up</a>
          <a className="btn btn-ghost" href="/blogs">More answers</a>
        </div>
      </div>
    </section>
  );
}
