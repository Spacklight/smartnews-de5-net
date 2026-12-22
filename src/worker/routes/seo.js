export async function handleSitemap(request, env) {
  const { results } = await env.DB.prepare(
    `SELECT slug, updated_at FROM articles WHERE status = 'published' ORDER BY updated_at DESC`
  ).all();

  const baseUrl = new URL(request.url).origin;
  const now = new Date().toISOString();

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${now}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`;

  for (const row of results) {
    xml += `
  <url>
    <loc>${baseUrl}/article/${encodeURIComponent(row.slug)}</loc>
    <lastmod>${new Date(row.updated_at).toISOString()}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`;
  }

  xml += `</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400'
    }
  });
}

export async function handleRobots(request, env) {
  const baseUrl = new URL(request.url).origin;
  const txt = `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml`;

  return new Response(txt, {
    headers: {
      'Content-Type': 'text/plain',
      'Cache-Control': 'public, max-age=86400'
    }
  });
}