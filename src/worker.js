import catalog from './catalog.json' with { type: 'json' };

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(data, status = 200, cacheSeconds = 60) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${cacheSeconds}`,
      ...CORS_HEADERS,
    },
  });
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findApp(identifier) {
  if (!identifier) return null;
  const key = identifier.toLowerCase();
  return catalog.apps.find(
    (app) => app.slug.toLowerCase() === key || app.id.toLowerCase() === key
  ) || null;
}

export function handleCheckUpdate(url) {
  const id = url.searchParams.get('id') || url.searchParams.get('slug');
  const platform = (url.searchParams.get('platform') || 'android').toLowerCase();
  const currentVersionRaw = url.searchParams.get('versionCode');

  if (!id) {
    return jsonResponse({ error: 'Missing required query parameter: id or slug' }, 400, 0);
  }

  const app = findApp(id);
  if (!app) {
    return jsonResponse({ error: `App not found: ${id}` }, 404, 30);
  }

  const release = app.platforms?.[platform];
  if (!release) {
    return jsonResponse(
      { error: `Platform '${platform}' not available for ${app.name}` },
      404,
      30
    );
  }

  const currentVersionCode = currentVersionRaw !== null ? Number(currentVersionRaw) : 0;
  if (Number.isNaN(currentVersionCode) || currentVersionCode < 0) {
    return jsonResponse({ error: 'Invalid versionCode parameter' }, 400, 0);
  }

  const latestVersionCode = Number(release.versionCode || 0);
  const minSupported = Number(release.minSupportedVersionCode || 0);

  return jsonResponse(
    {
      id: app.id,
      slug: app.slug,
      name: app.name,
      platform,
      currentVersionCode,
      latestVersionCode,
      latestVersionName: release.versionName,
      updateAvailable: latestVersionCode > currentVersionCode,
      forceUpdate: currentVersionCode > 0 && currentVersionCode < minSupported,
      minSupportedVersionCode: minSupported,
      sizeBytes: release.sizeBytes || null,
      sha256: release.sha256 || null,
      downloadUrl: release.downloadUrl,
      releaseNotes: release.releaseNotes || '',
      releasedAt: release.releasedAt || null,
    },
    200,
    60
  );
}

async function serveAppPage(request, env, slug) {
  const app = findApp(slug);
  let assetResponse = await env.ASSETS.fetch(new Request(new URL('/app', request.url)));
  if (!assetResponse.ok) {
    assetResponse = await env.ASSETS.fetch(new Request(new URL('/app.html', request.url)));
  }

  if (!assetResponse.ok) {
    return assetResponse;
  }

  if (!app) {
    return new Response(assetResponse.body, {
      status: 404,
      headers: assetResponse.headers,
    });
  }

  let html = await assetResponse.text();
  const title = `${escapeHtml(app.name)} — Axes Store`;
  const desc = escapeHtml(app.tagline);
  const icon = escapeHtml(app.icon);
  const pageUrl = escapeHtml(request.url);

  html = html
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta name="description" content=".*?"\s*\/?>/,
      `<meta name="description" content="${desc}" />`
    )
    .replace(
      '</head>',
      `  <meta property="og:title" content="${title}" />\n  <meta property="og:description" content="${desc}" />\n  <meta property="og:image" content="${icon}" />\n  <meta property="og:url" content="${pageUrl}" />\n</head>`
    );

  const headers = new Headers(assetResponse.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=60');
  return new Response(html, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        store: catalog.store.name,
        appCount: catalog.apps.length,
      });
    }

    if (pathname === '/api/catalog' || pathname === '/catalog.json') {
      return jsonResponse(catalog, 200, 60);
    }

    if (pathname === '/api/check-update') {
      return handleCheckUpdate(url);
    }

    const appApiMatch = pathname.match(/^\/api\/apps\/([^/]+)\/?$/);
    if (appApiMatch) {
      const app = findApp(decodeURIComponent(appApiMatch[1]));
      if (!app) {
        return jsonResponse({ error: 'App not found' }, 404, 30);
      }
      return jsonResponse(app, 200, 60);
    }

    const downloadMatch = pathname.match(/^\/api\/download\/([^/]+)(?:\/([^/]+))?\/?$/);
    if (downloadMatch) {
      const slug = decodeURIComponent(downloadMatch[1]);
      const platform = (downloadMatch[2] || 'android').toLowerCase();
      const app = findApp(slug);
      const release = app?.platforms?.[platform];
      if (!release?.downloadUrl) {
        return jsonResponse({ error: 'Download not found' }, 404, 30);
      }
      return Response.redirect(release.downloadUrl, 302);
    }

    const appPageMatch = pathname.match(/^\/app\/([^/]+)\/?$/);
    if (appPageMatch) {
      return serveAppPage(request, env, decodeURIComponent(appPageMatch[1]));
    }

    return env.ASSETS.fetch(request);
  },
};
