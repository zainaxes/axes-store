const PLATFORM_LABELS = {
  android: 'Android',
  linux: 'Linux',
  windows: 'Windows',
  macos: 'macOS',
  ios: 'iOS',
  web: 'Web Tool',
};

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(bytes)) return 'N/A';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initTheme() {
  const saved = localStorage.getItem('axes_store_theme');
  if (saved === 'dark' || saved === 'light') {
    document.documentElement.setAttribute('data-theme', saved);
  }
  const btn = document.getElementById('themeToggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('axes_store_theme', next);
    });
  }
}

async function fetchCatalog() {
  const res = await fetch('/api/catalog');
  if (!res.ok) throw new Error('Failed to load catalog');
  return res.json();
}

function getPrimaryPlatform(app) {
  const keys = Object.keys(app.platforms || {});
  return keys.includes('android') ? 'android' : keys[0];
}

function renderHome(catalog) {
  const grid = document.getElementById('appGrid');
  const empty = document.getElementById('emptyState');
  const countEl = document.getElementById('resultCount');
  const featuredEl = document.getElementById('featuredSection');
  const searchInput = document.getElementById('searchInput');
  const chips = document.querySelectorAll('#platformChips .chip');

  let activePlatform = 'all';
  let searchQuery = '';

  const featuredApp = catalog.apps.find((a) => a.featured) || catalog.apps[0];
  if (featuredApp && featuredEl) {
    const primaryKey = getPrimaryPlatform(featuredApp);
    const primary = featuredApp.platforms[primaryKey];
    featuredEl.hidden = false;
    featuredEl.innerHTML = `
      <div class="featured-left">
        <img class="featured-icon" src="${escapeHtml(featuredApp.icon)}" alt="${escapeHtml(featuredApp.name)} icon" />
        <div>
          <div class="featured-eyebrow">Featured Release · ${escapeHtml(featuredApp.category)}</div>
          <h1>${escapeHtml(featuredApp.name)}</h1>
          <p>${escapeHtml(featuredApp.tagline)}</p>
        </div>
      </div>
      <div class="featured-actions">
        <a class="btn btn-primary" href="/app/${encodeURIComponent(featuredApp.slug)}">Open App Page</a>
        ${primary ? `<a class="btn btn-secondary" href="/api/download/${encodeURIComponent(featuredApp.slug)}/${encodeURIComponent(primaryKey)}">Download v${escapeHtml(primary.versionName)}</a>` : ''}
      </div>
    `;
  }

  function applyFilters() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = catalog.apps.filter((app) => {
      const platformKeys = Object.keys(app.platforms || {});
      const matchesPlatform = activePlatform === 'all' || platformKeys.includes(activePlatform);
      const matchesSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.tagline.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q);
      return matchesPlatform && matchesSearch;
    });

    countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'app' : 'apps'} available`;
    empty.hidden = filtered.length > 0;

    grid.innerHTML = filtered
      .map((app) => {
        const keys = Object.keys(app.platforms || {});
        const primaryKey = activePlatform !== 'all' && app.platforms[activePlatform]
          ? activePlatform
          : getPrimaryPlatform(app);
        const primary = app.platforms[primaryKey];

        return `
          <article class="app-card">
            <a href="/app/${encodeURIComponent(app.slug)}" class="app-card-head">
              <img class="app-icon" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)} icon" />
              <div>
                <h2 class="app-card-title">${escapeHtml(app.name)}</h2>
                <div class="app-card-meta">${escapeHtml(app.developer)} · ${escapeHtml(app.category)}</div>
              </div>
            </a>
            <p class="app-card-desc">${escapeHtml(app.tagline)}</p>
            <div class="badges">
              ${keys.map((k) => `<span class="badge">${escapeHtml(PLATFORM_LABELS[k] || k)}</span>`).join('')}
              ${primary ? `<span class="badge badge-ok">v${escapeHtml(primary.versionName)} · ${formatBytes(primary.sizeBytes)}</span>` : ''}
            </div>
            <div class="app-card-foot">
              <a class="btn btn-ghost btn-sm" href="/app/${encodeURIComponent(app.slug)}">View Details</a>
              ${primary ? `<a class="btn btn-primary btn-sm" href="/api/download/${encodeURIComponent(app.slug)}/${encodeURIComponent(primaryKey)}">Install</a>` : ''}
            </div>
          </article>
        `;
      })
      .join('');
  }

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      chips.forEach((c) => {
        c.classList.remove('active');
        c.setAttribute('aria-selected', 'false');
      });
      chip.classList.add('active');
      chip.setAttribute('aria-selected', 'true');
      activePlatform = chip.dataset.platform;
      applyFilters();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      applyFilters();
    });
  }

  applyFilters();
}

async function renderAppDetail() {
  const root = document.getElementById('appDetailRoot');
  const match = window.location.pathname.match(/^\/app\/([^/]+)\/?$/);
  const slug = match ? decodeURIComponent(match[1]) : new URLSearchParams(window.location.search).get('slug');

  if (!slug) {
    root.innerHTML = `<div class="empty-state"><h2>App not specified</h2><p><a href="/">Return to Axes Store</a></p></div>`;
    return;
  }

  const res = await fetch(`/api/apps/${encodeURIComponent(slug)}`);
  if (!res.ok) {
    root.innerHTML = `<div class="empty-state"><h2>App not found</h2><p>Could not find "${escapeHtml(slug)}".</p><p><a class="btn btn-primary btn-sm" href="/">Back to Store</a></p></div>`;
    return;
  }

  const app = await res.json();
  const platformKeys = Object.keys(app.platforms || {});
  let selectedPlatform = getPrimaryPlatform(app);

  function draw() {
    const release = app.platforms[selectedPlatform];
    const updateEndpoint = `${window.location.origin}/api/check-update?id=${encodeURIComponent(app.id)}&platform=${encodeURIComponent(selectedPlatform)}&versionCode=1`;

    root.innerHTML = `
      <a href="/" class="breadcrumb">← Back to Axes Store</a>

      <section class="detail-hero">
        <div class="detail-hero-left">
          <img class="detail-icon" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)} icon" />
          <div>
            <h1 class="detail-title">${escapeHtml(app.name)}</h1>
            <div class="detail-sub">${escapeHtml(app.developer)} · ${escapeHtml(app.category)} · <span class="mono">${escapeHtml(app.id)}</span></div>
            <div class="badges">
              ${platformKeys.map((k) => `<button type="button" class="chip ${k === selectedPlatform ? 'active' : ''}" data-select-platform="${escapeHtml(k)}">${escapeHtml(PLATFORM_LABELS[k] || k)}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="detail-cta">
          <a class="btn btn-primary" href="/api/download/${encodeURIComponent(app.slug)}/${encodeURIComponent(selectedPlatform)}">
            Download ${escapeHtml(release.label || PLATFORM_LABELS[selectedPlatform] || selectedPlatform)}
          </a>
          <span class="badge badge-ok">v${escapeHtml(release.versionName)} (build ${escapeHtml(String(release.versionCode))}) · ${formatBytes(release.sizeBytes)}</span>
        </div>
      </section>

      <section class="detail-stats">
        <div class="stat-box">
          <div class="stat-label">Latest Version</div>
          <div class="stat-val">v${escapeHtml(release.versionName)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">File Size</div>
          <div class="stat-val">${formatBytes(release.sizeBytes)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Compatibility</div>
          <div class="stat-val">${escapeHtml(release.minOs || 'Any')}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Released</div>
          <div class="stat-val">${escapeHtml(release.releasedAt || 'Recent')}</div>
        </div>
      </section>

      <div class="detail-grid">
        <div>
          <section class="panel">
            <h2>What's New</h2>
            <p>${escapeHtml(release.releaseNotes || 'Latest release available for download.')}</p>
          </section>

          <section class="panel">
            <h2>About this app</h2>
            <p>${escapeHtml(app.description || app.tagline)}</p>
            ${app.highlights?.length ? `<ul class="feature-list">${app.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>` : ''}
          </section>

          ${release.changelog?.length ? `
            <section class="panel">
              <h2>Version History</h2>
              ${release.changelog.map((c) => `
                <div class="changelog-item">
                  <div class="changelog-head">
                    <span>v${escapeHtml(c.versionName)} (build ${escapeHtml(String(c.versionCode))})</span>
                    <span class="mono">${escapeHtml(c.date)}</span>
                  </div>
                  <p>${escapeHtml(c.notes)}</p>
                </div>
              `).join('')}
            </section>
          ` : ''}
        </div>

        <aside>
          <section class="panel">
            <h2>App Info &amp; Verification</h2>
            <div class="kv-row"><span class="kv-key">Package ID</span><span class="mono">${escapeHtml(app.id)}</span></div>
            <div class="kv-row"><span class="kv-key">Developer</span><span>${escapeHtml(app.developer)}</span></div>
            <div class="kv-row"><span class="kv-key">Platform</span><span>${escapeHtml(PLATFORM_LABELS[selectedPlatform] || selectedPlatform)}</span></div>
            <div class="kv-row"><span class="kv-key">Version Code</span><span class="mono">${escapeHtml(String(release.versionCode))}</span></div>
            ${app.website ? `<div class="kv-row"><span class="kv-key">Website</span><a href="${escapeHtml(app.website)}" target="_blank" rel="noopener">${escapeHtml(app.website.replace(/^https?:\/\//, ''))}</a></div>` : ''}
            ${release.sha256 ? `
              <div style="margin-top:14px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="stat-label">SHA-256 Checksum</span>
                  <button type="button" class="btn btn-ghost btn-sm" id="copyShaBtn">Copy</button>
                </div>
                <div class="hash-box" id="shaValue">${escapeHtml(release.sha256)}</div>
              </div>
            ` : ''}
          </section>

          <section class="panel">
            <h2>Remote Update API</h2>
            <p>Apps check this endpoint for Play Store-style updates:</p>
            <div class="hash-box">${escapeHtml(updateEndpoint)}</div>
          </section>
        </aside>
      </div>
    `;

    root.querySelectorAll('[data-select-platform]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPlatform = btn.dataset.selectPlatform;
        draw();
      });
    });

    const copyBtn = document.getElementById('copyShaBtn');
    if (copyBtn && release.sha256) {
      copyBtn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(release.sha256);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
      });
    }
  }

  draw();
}

initTheme();

if (document.getElementById('appGrid')) {
  fetchCatalog().then(renderHome).catch((err) => {
    document.getElementById('resultCount').textContent = err.message;
  });
} else if (document.getElementById('appDetailRoot')) {
  renderAppDetail().catch((err) => {
    document.getElementById('appDetailRoot').innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  });
}
