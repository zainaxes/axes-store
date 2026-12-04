const PLATFORM_LABELS = {
  android: 'Android',
  linux: 'Linux',
  windows: 'Windows',
  macos: 'macOS',
  ios: 'iOS',
  web: 'Web',
};

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(bytes)) return '';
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
  const btn = document.getElementById('themeToggle');
  const apply = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    if (btn) btn.textContent = theme === 'dark' ? 'Light' : 'Dark';
  };
  const saved = localStorage.getItem('axes_store_theme');
  if (saved === 'dark' || saved === 'light') apply(saved);

  if (btn) {
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      localStorage.setItem('axes_store_theme', next);
    });
  }
}

async function fetchCatalog() {
  const res = await fetch('/api/catalog');
  if (!res.ok) throw new Error('Could not load apps.');
  return res.json();
}

function getPrimaryPlatform(app) {
  const keys = Object.keys(app.platforms || {});
  return keys.includes('android') ? 'android' : keys[0];
}

function renderHome(catalog) {
  const list = document.getElementById('appGrid');
  const empty = document.getElementById('emptyState');
  const countEl = document.getElementById('resultCount');
  const searchInput = document.getElementById('searchInput');
  const chips = document.querySelectorAll('#platformChips .chip');

  let activePlatform = 'all';
  let searchQuery = '';

  function applyFilters() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = catalog.apps.filter((app) => {
      const keys = Object.keys(app.platforms || {});
      const matchesPlatform = activePlatform === 'all' || keys.includes(activePlatform);
      const matchesSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.tagline.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q);
      return matchesPlatform && matchesSearch;
    });

    countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'app' : 'apps'}`;
    empty.hidden = filtered.length > 0;

    list.innerHTML = filtered
      .map((app) => {
        const keys = Object.keys(app.platforms || {});
        const pKey = activePlatform !== 'all' && app.platforms[activePlatform]
          ? activePlatform
          : getPrimaryPlatform(app);
        const rel = app.platforms[pKey];
        const platformNames = keys.map((k) => PLATFORM_LABELS[k] || k).join(', ');
        const sizeText = rel?.sizeBytes ? ` · ${formatBytes(rel.sizeBytes)}` : '';

        return `
          <div class="app-row">
            <a href="/app/${encodeURIComponent(app.slug)}" class="app-row-link">
              <img class="app-icon" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)}" />
              <div class="app-row-info">
                <h2 class="app-row-title">${escapeHtml(app.name)}</h2>
                <p class="app-row-desc">${escapeHtml(app.tagline)}</p>
                <div class="app-row-meta">${escapeHtml(platformNames)}${rel ? ` · v${escapeHtml(rel.versionName)}${sizeText}` : ''}</div>
              </div>
            </a>
            <div class="app-row-actions">
              ${rel ? `<a class="btn btn-primary btn-sm" href="/api/download/${encodeURIComponent(app.slug)}/${encodeURIComponent(pKey)}">Download</a>` : ''}
            </div>
          </div>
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
    root.innerHTML = `<div class="empty-state">App not found. <a href="/">Back to store</a></div>`;
    return;
  }

  const res = await fetch(`/api/apps/${encodeURIComponent(slug)}`);
  if (!res.ok) {
    root.innerHTML = `<div class="empty-state">App not found. <a href="/">Back to store</a></div>`;
    return;
  }

  const app = await res.json();
  const platformKeys = Object.keys(app.platforms || {});
  let selectedPlatform = getPrimaryPlatform(app);

  function draw() {
    const rel = app.platforms[selectedPlatform];
    const sizeStr = formatBytes(rel.sizeBytes);

    root.innerHTML = `
      <a href="/" class="back-link">All Apps</a>

      <section class="detail-header">
        <div class="detail-header-left">
          <img class="detail-icon" src="${escapeHtml(app.icon)}" alt="${escapeHtml(app.name)}" />
          <div>
            <h1 class="detail-title">${escapeHtml(app.name)}</h1>
            <p class="detail-sub">${escapeHtml(app.developer)} · ${escapeHtml(app.category)}</p>
            ${platformKeys.length > 1 ? `
              <div class="platform-tabs">
                ${platformKeys.map((k) => `<button type="button" class="chip ${k === selectedPlatform ? 'active' : ''}" data-select-platform="${escapeHtml(k)}">${escapeHtml(PLATFORM_LABELS[k] || k)}</button>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="detail-download">
          <a class="btn btn-primary" href="/api/download/${encodeURIComponent(app.slug)}/${encodeURIComponent(selectedPlatform)}">
            Download ${escapeHtml(rel.label || PLATFORM_LABELS[selectedPlatform] || '')}${sizeStr ? ` (${sizeStr})` : ''}
          </a>
          <span class="detail-download-meta">Version ${escapeHtml(rel.versionName)} · ${escapeHtml(rel.minOs || '')}</span>
        </div>
      </section>

      <div class="detail-body">
        <div>
          <section class="detail-section">
            <h2>About</h2>
            <p>${escapeHtml(app.description || app.tagline)}</p>
            ${app.highlights?.length ? `<ul class="feature-list">${app.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>` : ''}
          </section>

          ${rel.releaseNotes ? `
            <section class="detail-section">
              <h2>What's new in ${escapeHtml(rel.versionName)}</h2>
              <p>${escapeHtml(rel.releaseNotes)}</p>
            </section>
          ` : ''}
        </div>

        <aside>
          <section class="detail-section">
            <h2>Details</h2>
            <div class="info-list">
              <div class="info-row"><span class="info-key">Version</span><span>${escapeHtml(rel.versionName)} (${escapeHtml(String(rel.versionCode))})</span></div>
              ${sizeStr ? `<div class="info-row"><span class="info-key">Size</span><span>${sizeStr}</span></div>` : ''}
              ${rel.minOs ? `<div class="info-row"><span class="info-key">Requires</span><span>${escapeHtml(rel.minOs)}</span></div>` : ''}
              ${rel.releasedAt ? `<div class="info-row"><span class="info-key">Updated</span><span>${escapeHtml(rel.releasedAt)}</span></div>` : ''}
              <div class="info-row"><span class="info-key">Package</span><span class="mono">${escapeHtml(app.id)}</span></div>
              ${app.website ? `<div class="info-row"><span class="info-key">Website</span><a href="${escapeHtml(app.website)}" target="_blank" rel="noopener">${escapeHtml(app.website.replace(/^https?:\/\//, ''))}</a></div>` : ''}
            </div>
            ${rel.sha256 ? `
              <div class="sha-wrap">
                <div class="sha-head">
                  <span>SHA-256</span>
                  <button type="button" class="icon-btn" id="copyShaBtn" style="height:26px;padding:0 8px;font-size:12px;">Copy</button>
                </div>
                <div class="sha-code">${escapeHtml(rel.sha256)}</div>
              </div>
            ` : ''}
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
    if (copyBtn && rel.sha256) {
      copyBtn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(rel.sha256);
        copyBtn.textContent = 'Copied';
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
