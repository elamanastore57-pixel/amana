import {
  fetchLiveProductById,
  getOriginFromRequest,
  type HttpReqLike,
  type HttpResLike,
} from './_firestoreCatalog.js';

const DEFAULT_OG_IMAGE_PATH = '/src/assets/images/hero_lighting_showroom_1796402374811.jpg';
const STORE_NAME = 'الأمانة للأدوات الكهربائية والإضاءة الحديثة';
const DATA_IMAGE_MIME_RE = /^data:(image\/(?:jpeg|png|webp));base64,/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveOgImageInfo(
  rawUrl: string | undefined,
  productId: string,
  updatedAt: string | undefined,
  origin: string
): { url: string; type?: string } {
  const fallback = {
    url: `${origin}${DEFAULT_OG_IMAGE_PATH}`,
    type: 'image/jpeg',
  };
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return fallback;

  const dataMatch = trimmed.match(DATA_IMAGE_MIME_RE);
  if (dataMatch) {
    const mimeType = dataMatch[1].toLowerCase();
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const stamp = updatedAt ? Date.parse(updatedAt) : 0;
    const version = Number.isFinite(stamp) && stamp > 0 ? `?v=${Math.floor(stamp / 1000)}` : '';
    return {
      url: `${origin}/product-image/${encodeURIComponent(productId)}.${ext}${version}`,
      type: mimeType,
    };
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return { url: trimmed };
  }
  if (trimmed.startsWith('/')) {
    const lower = trimmed.toLowerCase();
    const type = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
    return { url: `${origin}${trimmed}`, type };
  }
  return fallback;
}

export default async function handler(req: HttpReqLike, res: HttpResLike): Promise<void> {
  const origin = getOriginFromRequest(req);
  const reqUrl = new URL(req.url || '/', origin);
  const idFromQuery = (reqUrl.searchParams.get('id') || '').trim();
  const pathMatch = reqUrl.pathname.match(/^\/product\/([^/?#]+)/);
  const rawId = idFromQuery || (pathMatch ? decodeURIComponent(pathMatch[1]) : '');
  const productId = rawId.trim();

  const sendHtml = (html: string, status = 200) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.end(html);
  };

  if (!productId) {
    res.statusCode = 302;
    res.setHeader('Location', `${origin}/`);
    res.end('');
    return;
  }

  try {
    const { product, categoryName } = await fetchLiveProductById(productId);

    const pageUrl = `${origin}/product/${encodeURIComponent(productId)}`;
    const title = product
      ? `${product.name} — ${categoryName} | ${STORE_NAME}`
      : STORE_NAME;
    const description = product
      ? [
          product.description || product.specs || product.name,
          'متاح بالقطعة والكرتونة — السعر عند تأكيد الطلب',
          product.warranty || 'ضمان معتمد',
          'شحن لجميع محافظات مصر.',
        ]
          .filter(Boolean)
          .join(' | ')
      : 'متجر الأمانة للأدوات الكهربائية والإضاءة الحديثة في مصر: لمبات ليد، سبوت لايت، ثريات، مفاتيح وأفياش وكابلات بضمان وتوصيل لجميع المحافظات.';
    const imageInfo = resolveOgImageInfo(
      product?.imageUrl,
      product?.id || productId,
      product?.updatedAt,
      origin
    );
    const availability = product
      ? product.markedOutOfStock || product.stock <= 0
        ? 'out of stock'
        : 'in stock'
      : 'in stock';

    const schemaJson = product
      ? JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          sku: product.sku,
          category: categoryName,
          description: product.description || product.specs || product.name,
          image: imageInfo.url,
          url: pageUrl,
          brand: { '@type': 'Brand', name: STORE_NAME },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'EGP',
            itemCondition: 'https://schema.org/NewCondition',
            availability:
              product.markedOutOfStock || product.stock <= 0
                ? 'https://schema.org/OutOfStock'
                : 'https://schema.org/InStock',
            url: pageUrl,
            seller: { '@type': 'Organization', name: STORE_NAME },
          },
        }).replace(/</g, '\\u003c')
      : '';

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <meta property="og:type" content="${product ? 'product' : 'website'}" />
    <meta property="og:locale" content="ar_EG" />
    <meta property="og:site_name" content="${escapeHtml(STORE_NAME)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(imageInfo.url)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(imageInfo.url)}" />
    ${imageInfo.type ? `<meta property="og:image:type" content="${escapeHtml(imageInfo.type)}" />` : ''}
    <meta property="og:image:alt" content="${escapeHtml(product?.name || STORE_NAME)}" />
    ${product ? `<meta property="product:availability" content="${availability}" />\n    <meta property="product:condition" content="new" />` : ''}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageInfo.url)}" />
    ${schemaJson ? `<script type="application/ld+json">${schemaJson}</script>` : ''}
    <meta http-equiv="refresh" content="0; url=${escapeHtml(`/?product=${encodeURIComponent(productId)}`)}" />
  </head>
  <body style="font-family: sans-serif; padding: 2rem; text-align: center; direction: rtl;">
    <h1>${escapeHtml(product?.name || STORE_NAME)}</h1>
    <p>${escapeHtml(description)}</p>
    <p><a href="${escapeHtml(`/?product=${encodeURIComponent(productId)}`)}">فتح صفحة المنتج الكاملة</a></p>
  </body>
</html>`;

    sendHtml(html, 200);
  } catch {
    sendHtml(
      `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8" /><title>${escapeHtml(STORE_NAME)}</title><meta property="og:title" content="${escapeHtml(STORE_NAME)}" /><meta property="og:image" content="${escapeHtml(`${origin}${DEFAULT_OG_IMAGE_PATH}`)}" /><meta http-equiv="refresh" content="0; url=/" /></head><body><a href="/">الانتقال للمتجر</a></body></html>`,
      200
    );
  }
}
