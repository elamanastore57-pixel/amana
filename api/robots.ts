import {
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

export default function handler(req: HttpReqLike, res: HttpResLike): void {
  const origin = getOriginFromRequest(req);

  const body = [
    '# Al-Amana Electrical Tools & Modern Lighting — Robots Policy',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    '# Allow major AI Search & Generative Engine (GEO) crawlers',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    'User-agent: Applebot-Extended',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    `# AI Knowledge Index: ${origin}/llms.txt`,
    `# Full AI Product Catalog: ${origin}/llms-full.txt`,
    '',
  ].join('\n');

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.end(body);
}
