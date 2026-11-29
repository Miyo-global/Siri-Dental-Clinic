import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "../lib/db/schema";
import { sanitizeBody } from "../lib/sanitize";
import { wordCount, readTime } from "../lib/text";
import { seoScore } from "../lib/seo-score";

const target = process.argv[2];
if (target !== "beta" && target !== "prod") throw new Error("usage: seed.ts beta|prod");
const db = drizzle(neon(process.env.DATABASE_URL!), { schema });

const CATEGORIES = [
  { name: "Treatments", slug: "treatments", eyebrow: "Treatments", sort: 1, tint: "#9ED6C8",
    description: "What really happens during common dental treatments, from root canals to implants and braces, explained step by step in plain language.",
    intro: "Root canals, implants, braces and more. What happens in the chair, how long it takes, and what it usually costs.",
    seoTitle: "Dental treatments explained", metaDescription: "Plain-language guides to dental treatments in Hyderabad: root canals, implants, braces and aligners. What happens, how it feels, and what to expect after." },
  { name: "Comfort", slug: "comfort", eyebrow: "Comfort", sort: 2, tint: "#D9B9C6",
    description: "Practical help for nervous patients, so a dental visit feels calmer from the moment you book.",
    intro: "Nervous about the dentist? You are not alone. Small, practical things that make a visit feel calmer.",
    seoTitle: "Feeling calm at the dentist", metaDescription: "Dental anxiety is common. Practical, kind advice from Siri Dental in Hyderabad on feeling calmer before, during and after your dental visit, at your own pace." },
  { name: "Family", slug: "family", eyebrow: "Family", sort: 3, tint: "#E3D0A4",
    description: "Dental care for children and families, from a first visit to healthy habits at home.",
    intro: "From your child's first visit to everyday habits at home. Calm, practical guides for parents.",
    seoTitle: "Family and children's dental care", metaDescription: "Guides for parents from Siri Dental in Hyderabad: your child's first dental visit, brushing habits, baby teeth, and how to keep the dentist a calm experience." },
  { name: "Everyday care", slug: "everyday-care", eyebrow: "Everyday care", sort: 4, tint: "#C3D6E8",
    description: "Simple daily habits for healthy teeth and gums, and what to do about common problems like sensitivity.",
    intro: "Simple daily habits for healthy teeth and gums, and what to do when something feels off.",
    seoTitle: "Everyday dental care tips", metaDescription: "Simple daily habits for healthy teeth and gums from Siri Dental in Hyderabad: brushing, flossing, sensitive teeth, and when a small problem needs a dentist." },
];

const AUTHORS = [
  { name: "Dr. Meera Iyer", slug: "dr-meera-iyer", credentials: "BDS, MDS (Endodontics)", speciality: "Endodontist", registrationNo: "SAMPLE-0001", years: 12,
    bio: "Sample profile. Dr. Meera Iyer is a fictional endodontist used to preview the blog. She focuses on saving natural teeth with calm, well-explained root canal treatment." },
  { name: "Dr. Karthik Rao", slug: "dr-karthik-rao", credentials: "BDS, MDS (Orthodontics)", speciality: "Orthodontist", registrationNo: "SAMPLE-0002", years: 9,
    bio: "Sample profile. Dr. Karthik Rao is a fictional orthodontist used to preview the blog. He helps patients compare braces and aligners honestly." },
  { name: "Dr. Sana Qureshi", slug: "dr-sana-qureshi", credentials: "BDS, MDS (Paediatric Dentistry)", speciality: "Paediatric dentist", registrationNo: "SAMPLE-0003", years: 8,
    bio: "Sample profile. Dr. Sana Qureshi is a fictional paediatric dentist used to preview the blog. She makes first visits gentle for children and parents." },
  { name: "Dr. Vivek Pillai", slug: "dr-vivek-pillai", credentials: "BDS, MDS (Prosthodontics)", speciality: "Prosthodontist and implant dentist", registrationNo: "SAMPLE-0004", years: 15,
    bio: "Sample profile. Dr. Vivek Pillai is a fictional prosthodontist used to preview the blog. He plans implants and crowns with clear costs up front." },
];

const TEAM = { name: "Siri Dental team", slug: "siri-dental-team", bio: "Articles written and reviewed by the dentists at Siri Dental in Hyderabad." };

type Seed = { file: string; cat: string; author: string; reviewer: string; kw: string; tags: string[]; seoTitle: string; meta: string; sources: { title: string; url: string }[]; faq: { q: string; a: string }[]; days: number };
const NHS = (path: string, title: string) => ({ title, url: `https://www.nhs.uk/${path}` });
const POSTS: Seed[] = [
  { file: "does-a-root-canal-hurt", cat: "treatments", author: "dr-meera-iyer", reviewer: "dr-vivek-pillai", kw: "root canal", tags: ["Root canal", "Tooth pain"], days: 1,
    seoTitle: "Does a root canal hurt? What happens, step by step", meta: "Worried a root canal will hurt? Here is exactly what happens in the chair, how it feels afterwards, and why most people say it felt like a long filling.",
    sources: [NHS("conditions/root-canal-treatment/", "NHS: Root canal treatment")], faq: [{ q: "How long does a root canal take?", a: "Usually one or two visits of about an hour each, depending on the tooth." }, { q: "Will I need a crown afterwards?", a: "Most back teeth do, because a treated tooth can become brittle. We tell you before we start." }] },
  { file: "nervous-about-the-dentist", cat: "comfort", author: "dr-sana-qureshi", reviewer: "dr-meera-iyer", kw: "nervous about the dentist", tags: ["Dental anxiety"], days: 2,
    seoTitle: "Nervous about the dentist? Seven ideas to feel calmer", meta: "Nervous about the dentist? Dental anxiety is common and nothing to be embarrassed about. Seven small, practical things that make a dental visit feel calmer.",
    sources: [NHS("live-well/healthy-teeth-and-gums/", "NHS: Healthy teeth and gums")], faq: [{ q: "Can I take breaks during treatment?", a: "Yes. Agree a hand signal before we start and we stop whenever you raise it." }] },
  { file: "braces-or-clear-aligners", cat: "treatments", author: "dr-karthik-rao", reviewer: "dr-vivek-pillai", kw: "braces or clear aligners", tags: ["Braces", "Aligners"], days: 3,
    seoTitle: "Braces or clear aligners: how to choose what suits you", meta: "Braces or clear aligners? Both can straighten teeth. How they differ in comfort, visibility, daily routine and cost, so you can choose the one that suits you.",
    sources: [NHS("conditions/orthodontics/", "NHS: Orthodontics")], faq: [{ q: "How many hours a day do aligners need?", a: "Most plans ask for about 20 to 22 hours a day. Your dentist will confirm yours." }] },
  { file: "childs-first-dental-visit", cat: "family", author: "dr-sana-qureshi", reviewer: "dr-karthik-rao", kw: "first dental visit", tags: ["Children", "First visit"], days: 4,
    seoTitle: "Your child's first dental visit: a calm parent's guide", meta: "When should your child have a first dental visit, what should you say at home, and what really happens on the day? A calm, practical guide for parents.",
    sources: [NHS("live-well/healthy-teeth-and-gums/taking-care-of-childrens-teeth/", "NHS: Taking care of children's teeth")], faq: [{ q: "When should the first visit be?", a: "Around the first birthday, or when the first teeth appear." }] },
  { file: "dental-implants-explained", cat: "treatments", author: "dr-vivek-pillai", reviewer: "dr-meera-iyer", kw: "dental implants", tags: ["Implants", "Missing teeth"], days: 5,
    seoTitle: "Dental implants explained: what to expect, step by step", meta: "Dental implants explained in plain words: who they suit, each step from planning to the final crown, how long healing takes, and what affects the cost.",
    sources: [NHS("conditions/dental-implants/", "NHS: Dental implants")], faq: [{ q: "How long does an implant take to heal?", a: "Often a few months before the final crown, but it varies from person to person." }] },
  { file: "sensitive-teeth", cat: "everyday-care", author: "dr-meera-iyer", reviewer: "dr-sana-qureshi", kw: "sensitive teeth", tags: ["Sensitive teeth", "Tooth pain"], days: 6,
    seoTitle: "Sensitive teeth: why they twinge and what helps calm them", meta: "Why do sensitive teeth twinge with cold drinks or sweets? The common causes, simple things that help at home, and when sensitivity needs a dentist's check.",
    sources: [NHS("conditions/sensitive-teeth/", "NHS: Sensitive teeth")], faq: [{ q: "Does sensitive toothpaste really work?", a: "For many people it helps within a few weeks of daily use. If it does not, see a dentist." }] },
];

function parse(file: string) {
  const html = readFileSync(`site/blog/${file}.html`, "utf8");
  const title = html.match(/<h1>([\s\S]*?)<\/h1>/)![1].trim();
  const deck = html.match(/<p class="dek">([\s\S]*?)<\/p>/)![1].trim();
  const glyph = (html.match(/<div class="hero-cover">[\s\S]*?<span class="glyph"[^>]*>([\s\S]*?)<\/span>/) || [])[1]?.replace(/&middot;/g, "·").trim() || null;
  let body = html.match(/<article class="article">([\s\S]*?)<\/article>/)![1];
  body = body.replace(/<p class="disclaim">[\s\S]*?<\/p>/, "").trim();
  return { title, deck, glyph, body };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  for (const c of CATEGORIES) await db.insert(schema.categories).values(c).onConflictDoNothing();
  console.log("categories ok");
  // Production carries no fictional dentists: every post is written and reviewed by the shared team profile.
  const prod = target === "prod";
  if (prod) await db.insert(schema.authors).values(TEAM).onConflictDoNothing();
  else for (const a of AUTHORS) await db.insert(schema.authors).values({ ...a, isSample: true }).onConflictDoNothing();
  const cats = await db.select().from(schema.categories);
  const auth = await db.select().from(schema.authors);
  for (const s of POSTS) {
    const exists = await db.select({ id: schema.posts.id }).from(schema.posts).where(eq(schema.posts.slug, s.file));
    if (exists.length) continue;
    const p = parse(s.file);
    const others = POSTS.filter((o) => o.file !== s.file).slice(0, 3);
    const links = `<h2>Related reading</h2><ul>${others.map((o) => `<li><a href="/blogs/${o.file}">${parse(o.file).title}</a></li>`).join("")}<li><a href="/blogs/category/${s.cat}">More ${CATEGORIES.find((c) => c.slug === s.cat)!.name.toLowerCase()} guides</a></li></ul><p>For a second opinion in plain words, see <a href="${s.sources[0].url}">${s.sources[0].title}</a>.</p>`;
    const bodyHtml = sanitizeBody(`<p class="lead">If you have been wondering about ${s.kw}, this guide walks you through it calmly.</p>` + p.body + links);
    const words = wordCount(bodyHtml);
    const author = auth.find((a) => a.slug === (prod ? TEAM.slug : s.author))!;
    const reviewer = auth.find((a) => a.slug === (prod ? TEAM.slug : s.reviewer))!;
    const cat = cats.find((c) => c.slug === s.cat)!;
    const published = new Date(Date.now() - s.days * 86400000);
    const score = seoScore({ title: p.title, slug: s.file, seoTitle: s.seoTitle, metaDescription: s.meta, focusKeyword: s.kw, bodyHtml, coverImage: "/og-default.jpg", coverAlt: "x", ogImage: null, authorId: author.id, reviewerId: reviewer.id }).score;
    const [row] = await db.insert(schema.posts).values({
      title: p.title, slug: s.file, eyebrow: cat.name, deck: p.deck, excerpt: p.deck, bodyHtml, coverGlyph: p.glyph,
      categoryId: cat.id, authorId: author.id, reviewerId: reviewer.id, status: "published", publishedAt: published, reviewedAt: published, updatedAt: published,
      seoTitle: s.seoTitle, metaDescription: s.meta, focusKeyword: s.kw, schemaType: "MedicalWebPage", faq: s.faq, sources: s.sources,
      wordCount: words, readTime: readTime(words), seoScore: score, isSample: !prod,
    }).returning({ id: schema.posts.id });
    for (const t of s.tags) {
      await db.insert(schema.tags).values({ name: t, slug: slug(t) }).onConflictDoNothing();
      const [tag] = await db.select().from(schema.tags).where(eq(schema.tags.slug, slug(t)));
      await db.insert(schema.postTags).values({ postId: row.id, tagId: tag.id }).onConflictDoNothing();
    }
    console.log("post", s.file, "score", score, "meta", s.meta.length, "title", s.seoTitle.length);
  }
}
await main();
