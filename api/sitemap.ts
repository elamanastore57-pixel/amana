import {
  fetchLiveCatalog,
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

function escapeXml(value: string): string {
  return value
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

export default async function handler(req: HttpReqLike, res: HttpResLike): Promise<void> {
  const origin = getOriginFromRequest(req);
  const today = new Date().toISOString().slice(0, 10);

  const { categories, products } = await fetchLiveCatalog();

  const urls: string[] = [];

  // Homepage
  urls.push(`  <url>
    <loc>${escapeXml(`${origin}/`)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

  // Category landing URLs
  for (const cat of categories) {
    const loc = `${origin}/?category=${encodeURIComponent(cat.id)}`;
    urls.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${toIsoDate(cat.createdAt, today)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.85</priority>
  </url>`);
  }

  // Individual product URLs (automatically includes daily new uploads)
  for (const prod of products) {
    const loc = `${origin}/?product=${encodeURIComponent(prod.id)}`;
    const imageTag =
      prod.imageUrl && prod.imageUrl.startsWith('http')
        ? `\n    <image:image>\n      <image:loc>${escapeXml(prod.imageUrl)}</image:loc>\n      <image:title>${escapeXml(prod.name)}</image:title>\n    </image:image>`
        : prod.imageUrl && prod.imageUrl.startsWith('/')
        ? `\n    <image:image>\n      <image:loc>${escapeXml(`${origin}${prod.imageUrl}`)}</image:loc>\n      <image:title>${escapeXml(prod.name)}</image:title>\n    </image:image>`
        : '';

    urls.push(`  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${toIsoDate(prod.updatedAt || prod.createdAt, today)}</lastmod>
    <changefreq>daily</changefreq>
    <priority>${prod.featured ? '0.9' : '0.8'}</priority>${imageTag}
  </url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join('\n')}
</urlset>
`;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.end(xml);
}
