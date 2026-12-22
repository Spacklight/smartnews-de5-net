const API = '/api';

async function json(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  } catch {
    return iso;
  }
}

function readTime(text) {
  const wpm = 200;
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wpm)) + ' min read';
}

function articleCard(a) {
  return `
    <article class="card">
      <img src="${escapeHtml(a.cover_image || 'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=400&h=225&fit=crop')}" alt="${escapeHtml(a.title)}" loading="lazy" class="card-img">
      <div class="card-body">
        <span class="chip">${escapeHtml(a.category)}</span>
        <h3><a href="/article/${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></h3>
        <p>${escapeHtml(a.excerpt || '')}</p>
        <div class="card-meta">
          <span>${formatDate(a.published_at)}</span>
          <span>${readTime(a.content || a.excerpt)}</span>
        </div>
      </div>
    </article>`;
}

// ---------- Home ----------
async function initHome() {
  const grid = document.getElementById('articles-grid');
  const hero = document.getElementById('hero-article');
  const heroTitle = document.getElementById('hero-title');
  const heroExcerpt = document.getElementById('hero-excerpt');
  const heroLink = document.getElementById('hero-link');

  try {
    const data = await json('/articles?limit=9');
    const articles = data.articles || [];

    if (hero && articles[0]) {
      const a = articles[0];
      hero.innerHTML = `
        <img src="${escapeHtml(a.cover_image || 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=1200&h=630&fit=crop')}" alt="${escapeHtml(a.title)}" loading="lazy" class="hero-img">
      `;
      if (heroTitle) heroTitle.textContent = a.title;
      if (heroExcerpt) heroExcerpt.textContent = a.excerpt || '';
      if (heroLink) heroLink.href = `/article/${a.slug}`;
    }

    if (grid) {
      grid.innerHTML = articles.slice(1).map(articleCard).join('');
    }
  } catch (e) {
    console.error(e);
    if (grid) grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; color:var(--ink-secondary);">Unable to load articles.</p>';
  }
}

// ---------- Article ----------
async function initArticle() {
  const slug = window.location.pathname.split('/').filter(Boolean).pop();
  const container = document.getElementById('article-content');
  if (!container) return;

  try {
    const data = await json(`/articles/${slug}`);
    const a = data.article;

    if (a.meta_title) document.title = a.meta_title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && a.meta_description) metaDesc.setAttribute('content', a.meta_description);

    document.getElementById('article-category').textContent = a.category;
    document.getElementById('article-title').textContent = a.title;
    document.getElementById('article-author').textContent = a.author;
    document.getElementById('article-date').textContent = formatDate(a.published_at);
    document.getElementById('article-readtime').textContent = readTime(a.content);

    container.innerHTML = `
      <img src="${escapeHtml(a.cover_image || 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=1200&h=400&fit=crop')}" alt="${escapeHtml(a.title)}" class="article-hero" loading="lazy">
      <div class="article-body">${a.content || ''}</div>
    `;
  } catch (e) {
    console.error(e);
    container.innerHTML = '<p style="text-align:center; color:var(--ink-secondary);">Unable to load article.</p>';
  }
}

// ---------- Admin ----------
function cancelEditor() {
  document.getElementById('editor-section').classList.add('hidden');
  document.getElementById('admin-app').classList.remove('hidden');
}

async function initAdmin() {
  const loginForm = document.getElementById('login-form');
  const adminLogin = document.getElementById('admin-login');
  const adminApp = document.getElementById('admin-app');
  const logoutBtn = document.getElementById('logout-btn');
  const articlesTbody = document.getElementById('articles-tbody');
  const editorSection = document.getElementById('editor-section');
  const articleForm = document.getElementById('article-form');
  const newArticleBtn = document.getElementById('new-article-btn');

  async function loadArticles() {
    try {
      const data = await json('/articles?limit=100');
      articlesTbody.innerHTML = (data.articles || []).map(a => `
        <tr>
          <td>${escapeHtml(a.title)}</td>
          <td>${escapeHtml(a.status)}</td>
          <td>${escapeHtml(a.category)}</td>
          <td>${formatDate(a.updated_at)}</td>
          <td>
            <button class="btn" onclick="editArticle(${JSON.stringify(a).replace(/"/g, '&quot;)})">Edit</button>
            <button class="btn" onclick="deleteArticle('${escapeHtml(a.slug)}')" style="background:#dc2626; color:#fff;">Delete</button>
          </td>
        </tr>
      `).join('');
    } catch (e) {
      console.error(e);
    }
  }

  window.editArticle = (a) => {
    document.getElementById('article-id').value = a.id || '';
    document.getElementById('edit-title').value = a.title || '';
    document.getElementById('edit-slug').value = a.slug || '';
    document.getElementById('edit-excerpt').value = a.excerpt || '';
    document.getElementById('edit-cover').value = a.cover_image || '';
    document.getElementById('edit-category').value = a.category || '';
    document.getElementById('edit-author').value = a.author || '';
    document.getElementById('edit-content').value = a.content || '';
    document.getElementById('edit-status').value = a.status || 'published';
    editorSection.classList.remove('hidden');
    adminApp.classList.add('hidden');
  };

  window.deleteArticle = async (slug) => {
    if (!confirm('Delete this article?')) return;
    try {
      await json(`/articles/${slug}`, { method: 'DELETE' });
      loadArticles();
    } catch (err) {
      alert('Failed to delete article');
    }
  };

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = document.getElementById('admin-password').value;
      try {
        await json('/login', { method: 'POST', body: JSON.stringify({ password: pw }) });
        adminLogin.classList.add('hidden');
        adminApp.classList.remove('hidden');
        logoutBtn.style.display = 'inline-block';
        loadArticles();
      } catch (err) {
        alert('Invalid password');
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await json('/logout', { method: 'POST' });
      } catch {}
      adminLogin.classList.remove('hidden');
      adminApp.classList.add('hidden');
      logoutBtn.style.display = 'none';
    });
  }

  if (newArticleBtn) {
    newArticleBtn.addEventListener('click', () => {
      articleForm.reset();
      document.getElementById('article-id').value = '';
      document.getElementById('edit-status').value = 'published';
      editorSection.classList.remove('hidden');
      adminApp.classList.add('hidden');
    });
  }

  if (articleForm) {
    articleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('article-id').value;
      const body = {
        title: document.getElementById('edit-title').value,
        slug: document.getElementById('edit-slug').value,
        excerpt: document.getElementById('edit-excerpt').value,
        content: document.getElementById('edit-content').value,
        cover_image: document.getElementById('edit-cover').value,
        category: document.getElementById('edit-category').value,
        author: document.getElementById('edit-author').value,
        status: document.getElementById('edit-status').value
      };
      if (id) body.id = parseInt(id, 10);
      try {
        await json('/articles', { method: 'POST', body: JSON.stringify(body) });
        cancelEditor();
        loadArticles();
      } catch (err) {
        alert('Failed to save article');
      }
    });
  }
}

// ---------- Router ----------
const path = window.location.pathname;
if (path === '/' || path === '/index.html') {
  initHome();
} else if (path.startsWith('/article/')) {
  initArticle();
} else if (path === '/admin' || path === '/admin.html') {
  initAdmin();
}