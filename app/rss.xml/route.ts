export function GET(req: Request) {
  return Response.redirect(new URL("/blogs/rss.xml", req.url), 301);
}
