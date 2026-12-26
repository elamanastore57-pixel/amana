import type { CategoryItem, OrderItem, Product, PurchaseUnit, StoreContact } from '../types';

export const STORE_CONTACTS = {
  sales: {
    label: 'المبيعات والطلبات',
    phone: '01063464342',
    whatsappUrl: 'https://wa.me/201063464342',
    whatsappNumber: '201063464342',
  },
  customerService: {
    label: 'خدمة العملاء',
    phone: '01021838479',
    whatsappUrl: 'https://wa.me/201021838479',
  },
  complaints: {
    label: 'الشكاوى والاستفسارات',
    phone: '01098454444',
    whatsappUrl: 'https://wa.me/201098454444',
  },
} as const;

export const DEFAULT_STORE_CONTACTS: StoreContact[] = [
  {
    id: 'contact-sales',
    label: 'المبيعات والطلبات',
    description: 'لاستقبال الطلبات، عروض الأسعار، وتأكيد الشحن الفوري.',
    phone: '01063464342',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: true,
    isPrimarySales: true,
    sortOrder: 0,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 'contact-support',
    label: 'خدمة العملاء',
    description: 'لمتابعة حالة الطلبات، مواعيد التسليم، وخدمات ما بعد البيع.',
    phone: '01021838479',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: false,
    isPrimarySales: false,
    sortOrder: 1,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  },
  {
    id: 'contact-complaints',
    label: 'الشكاوى والاستفسارات',
    description: 'لاستقبال الملاحظات، الاستفسارات الفنية، والشكاوى على مدار اليوم.',
    phone: '01098454444',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: false,
    isPrimarySales: false,
    sortOrder: 2,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  },
];

export function normalizePhoneInput(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\d+()\s-]/g, '')
    .trim()
    .slice(0, 24);
}

export function toWhatsappNumber(phone: string): string {
  let digits = normalizePhoneInput(phone).replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (/^0\d{9,10}$/.test(digits)) {
    digits = `2${digits}`;
  }
  return digits;
}

export function toWhatsappUrl(phone: string, text?: string): string {
  const num = toWhatsappNumber(phone);
  if (!num) return '';
  if (text && text.trim()) {
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/${num}`;
}

export function toTelUrl(phone: string): string {
  const clean = normalizePhoneInput(phone).replace(/[\s()-]/g, '');
  return clean ? `tel:${clean}` : '';
}

export function getPrimarySalesContact(contacts: StoreContact[]): StoreContact | null {
  if (contacts.length === 0) return null;
  return (
    contacts.find((c) => c.isPrimarySales && (c.enableWhatsapp || c.enableCall)) ??
    contacts.find((c) => c.isPrimarySales) ??
    contacts.find((c) => c.enableWhatsapp) ??
    contacts[0] ??
    null
  );
}

export function getCategoryName(
  categories: CategoryItem[],
  categoryId: string
): string {
  const found = categories.find((c) => c.id === categoryId);
  return found ? found.name : 'عام';
}

export function formatPrice(amount: number): string {
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(amount)} ج.م`;
}

export const DEFAULT_FACEBOOK_PAGE_URL =
  'https://www.facebook.com/profile.php?id=61596847936262&locale=ar_AR';

export const STORE_CANONICAL_ORIGIN = 'https://amana-wheat-phi.vercel.app';

export function getProductPagePath(productId: string): string {
  return `/product/${encodeURIComponent(productId)}`;
}

export function getProductAbsoluteUrl(productId: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${getProductPagePath(productId)}`;
  }
  return `${STORE_CANONICAL_ORIGIN}${getProductPagePath(productId)}`;
}

export function getProductImageShareUrl(
  product: Pick<Product, 'id' | 'imageUrl' | 'updatedAt'>,
  originOverride?: string
): string {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : STORE_CANONICAL_ORIGIN);
  const raw = (product.imageUrl || '').trim();
  if (!raw || raw.startsWith('blob:')) {
    return `${origin}/src/assets/images/hero_lighting_showroom_1796402374811.jpg`;
  }
  const dataMatch = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,/i);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const stamp = product.updatedAt ? Date.parse(product.updatedAt) : 0;
    const version = Number.isFinite(stamp) && stamp > 0 ? `?v=${Math.floor(stamp / 1000)}` : '';
    return `${origin}/product-image/${encodeURIComponent(product.id)}.${ext}${version}`;
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw;
  }
  if (raw.startsWith('/')) {
    return `${origin}${raw}`;
  }
  return `${origin}/src/assets/images/hero_lighting_showroom_1796402374811.jpg`;
}

export function buildFacebookSharerUrl(shareUrl: string, quote?: string): string {
  const params = new URLSearchParams({ u: shareUrl });
  if (quote && quote.trim()) {
    params.set('quote', quote.trim());
  }
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}

export function buildProductFacebookCaption(
  product: Product,
  categoryName: string,
  shareUrl: string,
  primaryPhone?: string
): string {
  const outOfStock = isProductOutOfStock(product);
  const lines = [
    `${product.name}`,
    '',
    `القسم: ${categoryName}`,
    `كود الصنف: ${product.sku}`,
    ...(product.specs ? [`المواصفات: ${product.specs}`] : []),
    `التوفر: ${outOfStock ? 'الكمية منتهية حالياً' : 'متوفر للشحن الفوري'}`,
    `وحدات الطلب: متاح بالقطعة أو الكرتونة`,
    ...(product.warranty ? [`الضمان: ${product.warranty}`] : []),
    '',
    ...(product.description ? [product.description, ''] : []),
    'السعر يُحدّد عند تأكيد الطلب — شحن لجميع محافظات مصر مع الدفع عند الاستلام.',
    ...(primaryPhone ? [`للطلب والاستفسار واتساب/هاتف: ${primaryPhone}`] : []),
    '',
    `تصفح صفحة المنتج الكاملة واطلب الآن:`,
    shareUrl,
    '',
    '#الأمانة_للأدوات_الكهربائية #إضاءة_حديثة #أدوات_كهربائية #مصر',
  ];
  return lines.join('\n');
}

export const PURCHASE_UNIT_LABELS: Record<PurchaseUnit, string> = {
  piece: 'قطعة',
  carton: 'كرتونة',
};

export function resolveOrderItemUnit(item: Pick<OrderItem, 'name' | 'unit'>): PurchaseUnit {
  if (item.unit === 'carton' || item.unit === 'piece') return item.unit;
  if (/\(كرتونة\)\s*$/.test(item.name)) return 'carton';
  return 'piece';
}

export function stripOrderItemUnitSuffix(name: string): string {
  return name.replace(/\s*\((قطعة|كرتونة)\)\s*$/, '').trim();
}

export function formatOrderItemLabel(
  item: Pick<OrderItem, 'name' | 'quantity' | 'unit'>
): string {
  const unit = resolveOrderItemUnit(item);
  const cleanName = stripOrderItemUnitSuffix(item.name);
  return `${cleanName} (${item.quantity} ${PURCHASE_UNIT_LABELS[unit]})`;
}

export function clampDiscountPercent(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(95, Math.round(num * 100) / 100);
}

export interface ResolvedProductPricing {
  basePrice: number;
  discountPercent: number;
  finalPrice: number;
  hasDiscount: boolean;
  isMerchantTier: boolean;
}

export function resolveProductPricing(
  product: Product,
  isApprovedMerchant: boolean
): ResolvedProductPricing {
  const retailBase = Math.max(0.01, Math.round(Number(product.price) * 100) / 100 || 0.01);
  const rawMerchantPrice = Number(product.merchantPrice);
  const hasCustomMerchantPrice =
    Number.isFinite(rawMerchantPrice) && rawMerchantPrice > 0;

  const basePrice =
    isApprovedMerchant && hasCustomMerchantPrice
      ? Math.round(rawMerchantPrice * 100) / 100
      : retailBase;

  const discountPercent = isApprovedMerchant
    ? clampDiscountPercent(product.merchantDiscountPercent)
    : clampDiscountPercent(product.customerDiscountPercent);

  const finalPrice =
    discountPercent > 0
      ? Math.max(
          0.01,
          Math.round(basePrice * (1 - discountPercent / 100) * 100) / 100
        )
      : basePrice;

  return {
    basePrice,
    discountPercent,
    finalPrice,
    hasDiscount: discountPercent > 0 && finalPrice < basePrice,
    isMerchantTier: isApprovedMerchant,
  };
}

export function isProductOutOfStock(product: Product): boolean {
  return product.markedOutOfStock || product.stock <= 0;
}

const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeDisplayUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) {
    return url.length <= 100_000 && SAFE_DATA_IMAGE_PATTERN.test(url);
  }
  if (url.startsWith('/src/assets/images/') || url.startsWith('/uploads/')) {
    return url.length <= 600 && !url.includes('..');
  }
  try {
    const parsed = new URL(url);
    return url.length <= 600 && (parsed.protocol === 'https:' || parsed.protocol === 'http:');
  } catch {
    return false;
  }
}

export const PRESET_IMAGES: { label: string; url: string }[] = [
  {
    label: 'ثريا حلقات نحاس',
    url: '/src/assets/images/product_pendant_lamp_1796402375461.jpg',
  },
  {
    label: 'طقم سبوت لايت',
    url: '/src/assets/images/product_spotlight_set_1796402374931.jpg',
  },
  {
    label: 'شنيور لاسلكي 18V',
    url: '/src/assets/images/product_cordless_drill_1796402375844.jpg',
  },
  {
    label: 'ملتيميتر ومفكات',
    url: '/src/assets/images/product_digital_multimeter_1796402375277.jpg',
  },
  {
    label: 'مفتاح لمس ذكي',
    url: '/src/assets/images/product_smart_switch_1796402376149.jpg',
  },
  {
    label: 'إضاءة خطية معلقة',
    url: '/src/assets/images/hero_lighting_showroom_1796402374811.jpg',
  },
];
