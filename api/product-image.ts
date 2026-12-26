import {
  fetchLiveProductById,
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

const DEFAULT_OG_IMAGE_PATH = '/src/assets/images/hero_lighting_showroom_1796402374811.jpg';
const DATA_IMAGE_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;
const VALID_ID_RE = /^[a-zA-Z0-9_-]{2,64}$/;

function extractProductId(req: HttpReqLike, origin: string): string {
  const reqUrl = new URL(req.url || '/', origin);
  const rawParam = (
    reqUrl.searchParams.get('id') ||
    reqUrl.searchParams.get('file') ||
    ''
  ).trim();
  const pathMatch = reqUrl.pathname.match(/^\/product-image\/([^/?#]+)/);
  const raw = rawParam || (pathMatch ? decodeURIComponent(pathMatch[1]) : '');
  return raw.replace(/\.(jpg|jpeg|png|webp)$/i, '').trim();
}

export default async function handler(req: HttpReqLike, res: HttpResLike): Promise<void> {
  const origin = getOriginFromRequest(req);
  const fallbackUrl = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  const redirectTo = (target: string) => {
    res.statusCode = 302;
    res.setHeader('Location', target);
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.end('');
  };

  const productId = extractProductId(req, origin);
  if (!VALID_ID_RE.test(productId)) {
    redirectTo(fallbackUrl);
    return;
  }

  try {
    const { product } = await fetchLiveProductById(productId);
    const rawUrl = (product?.imageUrl || '').trim();
    if (!rawUrl) {
      redirectTo(fallbackUrl);
      return;
    }

    // Serve base64-encoded Firestore images as real binary HTTPS images for Facebook/WhatsApp crawlers
    const dataMatch = rawUrl.match(DATA_IMAGE_RE);
    if (dataMatch) {
      const mimeType = dataMatch[1];
      const base64Body = dataMatch[2].replace(/\s+/g, '');
      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length > 0 && buffer.length <= 2_000_000) {
        res.statusCode = 200;
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Length', buffer.length);
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(buffer);
        return;
      }
      redirectTo(fallbackUrl);
      return;
    }

    if (rawUrl.startsWith('/src/assets/images/') || rawUrl.startsWith('/uploads/')) {
      if (!rawUrl.includes('..')) {
        redirectTo(`${origin}${rawUrl}`);
        return;
      }
    }

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        redirectTo(parsed.href);
        return;
      }
    } catch {
      // fall through to default store image
    }

    redirectTo(fallbackUrl);
  } catch {
    redirectTo(fallbackUrl);
  }
}
