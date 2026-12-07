import {
  fetchLiveCatalog,
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return fallback;
  return new Date(parsed).toISOString().slice(0, 10);
}

function resolveValidImageUrl(rawUrl: string | undefined, origin: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.startsWith('//')) {
    const proto = origin.startsWith('http://') ? 'http:' : 'https:';
    candidate = `${proto}${candidate}`;
  } else if (candidate.startsWith('/')) {
    candidate = `${origin}${candidate}`;
  }

  if (!/^https?:\/\//i.test(candidate)) {
    return null;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    try {
      const parsed = new URL(encodeURI(candidate));
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      return parsed.href;
    } catch {
      return null;
    }
  }
}

export default async function handler(req: HttpReqLike, res: HttpResLike): Promise<void> {
  const origin = getOriginFromRequest(req);
  const today = new Date().toISOString().slice(0, 10);

  const sendXml = (xml: string) => {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.end(xml);
  };

  try {
    const { categories, products } = await fetchLiveCatalog();
    const urls: string[] = [];
    const seenLocs = new Set<string>();
    let hasImageTag = false;

    const homeLoc = `${origin}/`;
    seenLocs.add(homeLoc);
    urls.push(`  <url>
    <loc>${escapeXml(homeLoc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

    // Category landing URLs
    for (const cat of categories) {
      if (urls.length >= 45000) break;
      const loc = `${origin}/?category=${encodeURIComponent(cat.id)}`;
      if (seenLocs.has(loc)) continue;
      seenLocs.add(loc);
      urls.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${toIsoDate(cat.createdAt, today)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>`);
    }

    // Individual product URLs (automatically includes daily new uploads)
    for (const prod of products) {
      if (urls.length >= 45000) break;
      const loc = `${origin}/?product=${encodeURIComponent(prod.id)}`;
      if (seenLocs.has(loc)) continue;
      seenLocs.add(loc);

      const validImageUrl = resolveValidImageUrl(prod.imageUrl, origin);
      if (validImageUrl) {
        hasImageTag = true;
      }
      const imageTag = validImageUrl
        ? `\n    <image:image>\n      <image:loc>${escapeXml(validImageUrl)}</image:loc>\n    </image:image>`
        : '';

      urls.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${toIsoDate(prod.updatedAt || prod.createdAt, today)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>${prod.featured ? '0.9' : '0.8'}</priority>${imageTag}
  </url>`);
    }

    const urlsetOpen = hasImageTag
      ? `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`
      : `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
${urlsetOpen}
${urls.join('\n')}
</urlset>
`;

    sendXml(xml);
  } catch {
    const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(`${origin}/`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
    sendXml(fallbackXml);
  }
}
