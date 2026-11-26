import { revalidatePath } from "next/cache";

export function revalidatePost(p: { slug: string; oldSlug?: string | null; categorySlug?: string | null; tagSlugs?: string[]; authorSlugs?: string[] }) {
  const paths = new Set<string>(["/", "/blogs", "/sitemap.xml", "/blogs/rss.xml", "/rss.xml", `/blogs/${p.slug}`]);
  if (p.oldSlug) paths.add(`/blogs/${p.oldSlug}`);
  if (p.categorySlug) paths.add(`/blogs/category/${p.categorySlug}`);
  p.tagSlugs?.forEach((t) => paths.add(`/blogs/tag/${t}`));
  p.authorSlugs?.forEach((a) => paths.add(`/blogs/author/${a}`));
  for (const path of paths) revalidatePath(path);
  revalidatePath("/blogs", "layout");
}
