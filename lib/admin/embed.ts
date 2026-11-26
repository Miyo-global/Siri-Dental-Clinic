export function videoEmbedUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else id = (/^\/(?:embed|shorts|live)\/([^/?]+)/.exec(u.pathname) || [])[1] ?? null;
  } else if (host === "vimeo.com" || host === "player.vimeo.com") {
    const v = (/\/(\d+)/.exec(u.pathname) || [])[1];
    return v ? `https://player.vimeo.com/video/${v}` : null;
  }
  return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}
