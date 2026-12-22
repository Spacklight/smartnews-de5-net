export async function listArticles(request, env) {
  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const limit = parseInt(url.searchParams.get('limit') || '10', 10);
  const offset = (page - 1) * limit;

  const { results } = await env.DB.prepare(
    `SELECT id, title, slug, excerpt, cover_image, category, author, published_at, updated_at, status, meta_title, meta_description
     FROM articles
     WHERE status = 'published'
     ORDER BY published_at DESC
     LIMIT ? OFFSET ?`
  ).bind(limit, offset).all();

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) as total FROM articles WHERE status = 'published'`
  ).first();
  const total = countRow?.total || 0;

  return new Response(JSON.stringify({
    articles: results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit)
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function getArticleBySlug(request, env, slug) {
  const article = await env.DB.prepare(
    `SELECT * FROM articles WHERE slug = ? AND status = 'published'`
  ).bind(slug).first();

  if (!article) {
    return new Response(JSON.stringify({ error: 'Article not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({ article }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400'
    }
  });
}

export async function createOrUpdateArticle(request, env) {
  const body = await request.json();
  const {
    title, slug, excerpt, content, cover_image, category,
    author, status, meta_title, meta_description
  } = body;

  if (!title || !slug) {
    return new Response(JSON.stringify({ error: 'Title and slug are required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const now = new Date().toISOString();
  const origin = new URL(request.url).origin;

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": title,
    "image": cover_image || `${origin}/logo.png`,
    "datePublished": body.published_at || now,
    "dateModified": now,
    "author": { "@type": "Person", "name": author },
    "publisher": {
      "@type": "Organization",
      "name": "SmartNews",
      "logo": { "@type": "ImageObject", "url": `${origin}/logo.png` }
    },
    "description": meta_description || excerpt,
    "url": `${origin}/article/${slug}`
  });

  if (body.id) {
    await env.DB.prepare(
      `UPDATE articles SET
        title = ?, slug = ?, excerpt = ?, content = ?, cover_image = ?,
        category = ?, author = ?, updated_at = ?, status = ?,
        meta_title = ?, meta_description = ?, json_ld = ?
       WHERE id = ?`
    ).bind(
      title, slug, excerpt, content, cover_image,
      category, author, now, status,
      meta_title, meta_description, jsonLd, body.id
    ).run();

    return new Response(JSON.stringify({ success: true, id: body.id }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const { meta } = await env.DB.prepare(
    `INSERT INTO articles
      (title, slug, excerpt, content, cover_image, category, author,
       published_at, updated_at, status, meta_title, meta_description, json_ld)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    .bind(
      title, slug, excerpt, content, cover_image,
      category, author, now, now, status,
      meta_title, meta_description, jsonLd
    )
    .run();

  return new Response(JSON.stringify({ success: true, id: meta.last_row_id }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function deleteArticle(request, env, slug) {
  await env.DB.prepare(`DELETE FROM articles WHERE slug = ?`).bind(slug).run();
  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' }
  });
}