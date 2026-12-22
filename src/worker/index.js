import { listArticles, getArticleBySlug, createOrUpdateArticle, deleteArticle } from './routes/articles.js';
import { handleSitemap, handleRobots } from './routes/seo.js';

async function requireAuth(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.match(/(?:^|;\s*)session=([^;]+)/)?.[1];
  return token === env.SESSION_TOKEN;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Public SEO endpoints
    if (path === '/sitemap.xml') return handleSitemap(request, env);
    if (path === '/robots.txt') return handleRobots(request, env);

    // API routes
    if (path.startsWith('/api/')) {
      const apiPath = path.replace(/^\/api/, '');

      // Login
      if (apiPath === '/login' && request.method === 'POST') {
        const { password } = await request.json().catch(() => ({}));
        if (password && password === env.ADMIN_PASSWORD) {
          const sessionToken = env.SESSION_TOKEN || 'smartnews-session';
          const res = new Response(JSON.stringify({ ok: true }), {
            headers: { 'Content-Type': 'application/json' }
          });
          res.headers.set('Set-Cookie', `session=${sessionToken}; HttpOnly; Path=/; SameSite=Strict; Max-Age=3600`);
          return res;
        }
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      // Logout
      if (apiPath === '/logout' && request.method === 'POST') {
        const res = new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
        res.headers.set('Set-Cookie', 'session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0');
        return res;
      }

      // Require auth for all non-GET article mutations
      if ((apiPath === '/articles' || apiPath.startsWith('/articles/')) && request.method !== 'GET') {
        if (!(await requireAuth(request, env))) {
          return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }

      // List articles
      if (apiPath === '/articles' && request.method === 'GET') {
        return listArticles(request, env);
      }

      // Create article
      if (apiPath === '/articles' && request.method === 'POST') {
        return createOrUpdateArticle(request, env);
      }

      // Single article routes
      const slugMatch = apiPath.match(/^\/articles\/(.+)$/);
      if (slugMatch) {
        const slug = decodeURIComponent(slugMatch[1]);
        if (request.method === 'GET') {
          return getArticleBySlug(request, env, slug);
        }
        if (request.method === 'DELETE') {
          return deleteArticle(request, env, slug);
        }
        if (request.method === 'PUT' || request.method === 'PATCH') {
          return createOrUpdateArticle(request, env);
        }
      }
    }

    return new Response('Not Found', { status: 404 });
  }
};