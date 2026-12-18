export const SITE = "https://www.pickgympt.kr";
export const PUBLIC_PATHS = ["/", "/pricing"] as const;
export type PublicPath = (typeof PUBLIC_PATHS)[number];

export function isLiveHost(host: string) {
  return host === "www.pickgympt.kr" || host === "pickgympt.kr";
}

export function searchFile(url: URL) {
  const live = isLiveHost(url.hostname);
  if (url.pathname === "/robots.txt") {
    // Crawlers must be able to see noindex on previews and private routes.
    const sitemap = live ? `Sitemap: ${SITE}/sitemap.xml\n` : "";
    return new Response(`User-agent: *\nAllow: /\n${sitemap}`);
  }
  if (url.pathname === "/sitemap.xml") {
    if (!live) return new Response(null, { status: 404 });
    const entries = PUBLIC_PATHS.map((path) => `<url><loc>${SITE}${path}</loc></url>`);
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>`,
      { headers: { "Content-Type": "application/xml; charset=utf-8" } },
    );
  }
}
