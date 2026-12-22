import { createOrUpdateArticle, deleteArticle } from './articles.js';

async function notifyGoogleIndexing(slug, origin, env) {
  const token = env.GSC_BEARER_TOKEN;
  if (!token) return;

  await fetch(`https://indexing.googleapis.com/v3/urlNotifications:publish`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      url: `${origin}/article/${slug}`,
      type: 'URL_UPDATED'
    })
  });
}

function setSessionCookie(response) {
  response.headers.set('Set-Cookie', 'session=authenticated; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600');
}

function clearSessionCookie(response) {
  response.headers.set('Set-Cookie', 'session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
}

function isAuthenticated(request) {
  const cookie = request.headers.get('Cookie') || '';
  return cookie.includes('session=authenticated');
}

export async function handleAdmin(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const ADMIN_PASSWORD = env.ADMIN_PASSWORD || 'admin123';

  if (path === '/api/admin/login' && request.method === 'POST') {
    try {
      const { password } = await request.json();
      if (password === ADMIN_PASSWORD) {
        const res = new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
        setSessionCookie(res);
        return res;
      }
    } catch {}
    return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (path === '/api/admin/logout' && request.method === 'POST') {
    const res = new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' }
    });
    clearSessionCookie(res);
    return res;
  }

  if (!isAuthenticated(request)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (path === '/api/admin/articles' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT id, title, slug, status, category, published_at, updated_at FROM articles ORDER BY updated_at DESC`
    ).all();
    return new Response(JSON.stringify({ articles: results }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (path === '/api/admin/articles' && request.method === 'POST') {
    return createOrUpdateArticle(request, env);
  }

  const idMatch = path.match(/^\/api\/admin\/articles\/(\d+)$/);
  if (idMatch) {
    const id = idMatch[1];
    if (request.method === 'PUT') {
      return createOrUpdateArticle(request, env);
    }
    if (request.method === 'DELETE') {
      return deleteArticle(request, env, id);
    }
  }

  const publishMatch = path.match(/^\/api\/admin\/articles\/(\d+)\/publish$/);
  if (publishMatch && request.method === 'POST') {
    const id = publishMatch[1];
    const article = await env.DB.prepare(`SELECT * FROM articles WHERE id = ?`).bind(id).first();
    if (!article) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    await env.DB.prepare(
      `UPDATE articles SET status = 'published', updated_at = ? WHERE id = ?`
    ).bind(new Date().toISOString(), id).run();

    try {
      await notifyGoogleIndexing(article.slug, new URL(request.url).origin, env);
    } catch (e) {
      console.error('GSC notification failed', e);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' }
  });
}