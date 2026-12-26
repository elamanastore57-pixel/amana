import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Share2,
} from 'lucide-react';
import type { CategoryItem, Product, StoreContact } from '../types';
import {
  DEFAULT_FACEBOOK_PAGE_URL,
  buildFacebookSharerUrl,
  buildProductFacebookCaption,
  formatPrice,
  getCategoryName,
  getPrimarySalesContact,
  getProductAbsoluteUrl,
  getProductImageShareUrl,
  getProductPagePath,
  isProductOutOfStock,
  resolveProductPricing,
} from '../utils/format';
import { ProductImage } from './ProductImage';

interface FacebookSharePanelProps {
  products: Product[];
  categories: CategoryItem[];
  contacts: StoreContact[];
  initialProductId?: string | null;
}

const FB_PAGE_STORAGE_KEY = 'alamana-facebook-page-url';
const FB_SHARED_LOG_KEY = 'alamana-facebook-shared-products';

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22C18.34 21.24 22 17.08 22 12.06Z" />
    </svg>
  );
}

function loadSavedFacebookUrl(): string {
  try {
    const saved = window.localStorage.getItem(FB_PAGE_STORAGE_KEY)?.trim();
    if (saved && (saved.startsWith('https://') || saved.startsWith('http://'))) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_FACEBOOK_PAGE_URL;
}

function loadSharedHistory(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(FB_SHARED_LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function FacebookSharePanel({
  products,
  categories,
  contacts,
  initialProductId,
}: FacebookSharePanelProps) {
  const [fbPageUrl, setFbPageUrl] = useState<string>(loadSavedFacebookUrl);
  const [fbPageSaved, setFbPageSaved] = useState(false);
  const [fbPageError, setFbPageError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    if (initialProductId && products.some((p) => p.id === initialProductId)) {
      return initialProductId;
    }
    return products[0]?.id ?? '';
  });

  const [includePriceInPost, setIncludePriceInPost] = useState(false);
  const [caption, setCaption] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharedHistory, setSharedHistory] = useState<Record<string, string>>(loadSharedHistory);
  const [statusNote, setStatusNote] = useState('');

  useEffect(() => {
    if (initialProductId && products.some((p) => p.id === initialProductId)) {
      setSelectedProductId(initialProductId);
    }
  }, [initialProductId, products]);

  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    } else if (
      selectedProductId &&
      products.length > 0 &&
      !products.some((p) => p.id === selectedProductId)
    ) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  const primaryPhone = getPrimarySalesContact(contacts)?.phone || '';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        getCategoryName(categories, p.category).toLowerCase().includes(q)
      );
    });
  }, [products, categories, searchQuery, categoryFilter]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const buildCaptionFor = (product: Product, withPrice: boolean): string => {
    const catName = getCategoryName(categories, product.category);
    const shareUrl = getProductAbsoluteUrl(product.id);
    const base = buildProductFacebookCaption(product, catName, shareUrl, primaryPhone);
    if (!withPrice) return base;
    const priceText = formatPrice(resolveProductPricing(product, false).finalPrice);
    return base.replace(
      'السعر يُحدّد عند تأكيد الطلب — شحن لجميع محافظات مصر مع الدفع عند الاستلام.',
      `السعر: ${priceText} — شحن لجميع محافظات مصر مع الدفع عند الاستلام.`
    );
  };

  useEffect(() => {
    if (!selectedProduct) {
      setCaption('');
      return;
    }
    setCaption(buildCaptionFor(selectedProduct, includePriceInPost));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProduct?.id, includePriceInPost, primaryPhone]);

  const markAsShared = (productId: string) => {
    const now = new Date().toISOString();
    setSharedHistory((prev) => {
      const next = { ...prev, [productId]: now };
      try {
        window.localStorage.setItem(FB_SHARED_LOG_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const copyText = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
      } catch {
        return false;
      }
    }
  };

  const handleSaveFbPage = () => {
    const trimmed = fbPageUrl.trim();
    if (!trimmed) {
      setFbPageError('يرجى إدخال رابط صفحتك على فيسبوك.');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('invalid');
      }
    } catch {
      setFbPageError('يرجى إدخال رابط صحيح يبدأ بـ https://');
      return;
    }
    setFbPageError('');
    try {
      window.localStorage.setItem(FB_PAGE_STORAGE_KEY, trimmed);
    } catch {
      // ignore
    }
    setFbPageSaved(true);
    setStatusNote('تم حفظ رابط صفحتك على فيسبوك.');
    setTimeout(() => setFbPageSaved(false), 2500);
  };

  const handleCopyCaption = async () => {
    if (!caption.trim()) return;
    const ok = await copyText(caption);
    if (ok) {
      setCopiedCaption(true);
      setStatusNote('تم نسخ نص المنشور جاهزاً للصق في صفحتك على فيسبوك.');
      setTimeout(() => setCopiedCaption(false), 2400);
    }
  };

  const handleCopyLink = async (productId: string) => {
    const ok = await copyText(getProductAbsoluteUrl(productId));
    if (ok) {
      setCopiedLink(true);
      setStatusNote('تم نسخ رابط صفحة المنتج.');
      setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const shareUrl = selectedProduct ? getProductAbsoluteUrl(selectedProduct.id) : '';
  const imageShareUrl = selectedProduct ? getProductImageShareUrl(selectedProduct) : '';
  const facebookSharerHref = selectedProduct
    ? buildFacebookSharerUrl(shareUrl, caption.slice(0, 500))
    : fbPageUrl;
  const facebookDebuggerHref = selectedProduct
    ? `https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(shareUrl)}`
    : '';

  const handleDownloadProductImage = async (product: Product) => {
    const safeBase = (product.sku || product.id).replace(/[^a-zA-Z0-9_-]/g, '-');
    const triggerDownload = (href: string, filename: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    const raw = (product.imageUrl || '').trim();
    const dataMatch = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,/i);
    if (dataMatch) {
      const ext =
        dataMatch[1].toLowerCase() === 'image/png'
          ? 'png'
          : dataMatch[1].toLowerCase() === 'image/webp'
          ? 'webp'
          : 'jpg';
      triggerDownload(raw, `${safeBase}.${ext}`);
      setStatusNote('تم تحميل صورة المنتج بجودتها الأصلية — يمكنك إرفاقها مباشرة في منشور فيسبوك.');
      return;
    }

    const downloadTarget = getProductImageShareUrl(product);
    const ext = downloadTarget.includes('.png')
      ? 'png'
      : downloadTarget.includes('.webp')
      ? 'webp'
      : 'jpg';
    try {
      const res = await fetch(downloadTarget);
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerDownload(blobUrl, `${safeBase}.${ext}`);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      setStatusNote('تم تحميل صورة المنتج بنجاح.');
    } catch {
      triggerDownload(downloadTarget, `${safeBase}.${ext}`);
      setStatusNote('تم فتح رابط صورة المنتج للتحميل.');
    }
  };

  const hostLabel = (() => {
    try {
      return new URL(shareUrl || window.location.href).host;
    } catch {
      return 'amana-wheat-phi.vercel.app';
    }
  })();

  const formatShortDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('ar-EG', {
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Facebook Page URL Configuration */}
      <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1877F2] text-white flex items-center justify-center shrink-0">
              <FacebookIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                المشاركة على فيسبوك
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
                اختر أي منتج لتجهيز منشور جاهز برابط صفحته الكاملة ومشاركته مباشرة على صفحتك أو جروبات فيسبوك.
              </p>
            </div>
          </div>

          <a
            href={fbPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-4 h-4" />
            <span>فتح صفحتي على فيسبوك</span>
          </a>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
          <div className="flex-1">
            <label
              htmlFor="fb-page-url-input"
              className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5"
            >
              رابط صفحتك على فيسبوك
            </label>
            <input
              id="fb-page-url-input"
              type="url"
              dir="ltr"
              value={fbPageUrl}
              onChange={(e) => {
                setFbPageUrl(e.target.value);
                setFbPageError('');
              }}
              placeholder="https://www.facebook.com/yourpage"
              className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-xs sm:text-sm text-[#0F172A] dark:text-white focus:outline-none focus:border-[#1877F2]"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveFbPage}
            className="h-10 px-4 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#EFF6FF] dark:bg-[#132B52] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A] text-xs font-bold text-[#1E3A8A] dark:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {fbPageSaved ? (
              <>
                <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                <span>تم الحفظ</span>
              </>
            ) : (
              <span>حفظ الرابط</span>
            )}
          </button>
        </div>

        {fbPageError && (
          <p className="text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">{fbPageError}</p>
        )}
        {statusNote && !fbPageError && (
          <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">{statusNote}</p>
        )}
      </div>

      {/* Main Split: Products Selector & Composer/Preview */}
      {products.length === 0 ? (
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-10 text-center text-sm text-[#475569] dark:text-[#CBD5E1]">
          لا توجد منتجات حالياً. أضف منتجاتك أولاً ثم شاركها مباشرة على فيسبوك.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Product Selector Column */}
          <div className="lg:col-span-5 bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] dark:border-[#1E3A8A] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  اختر المنتج ({filteredProducts.length})
                </h3>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  تمت مشاركة {Object.keys(sharedHistory).length}
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم المنتج أو الكود..."
                  className="w-full h-9 pr-9 pl-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:border-[#1877F2]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="تصفية حسب التصنيف"
                className="w-full h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:border-[#1877F2]"
              >
                <option value="all">كل التصنيفات</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#1E3A8A]">
              {filteredProducts.map((product) => {
                const isSelected = product.id === selectedProduct?.id;
                const sharedAt = sharedHistory[product.id];
                const out = isProductOutOfStock(product);
                return (
                  <div
                    key={product.id}
                    className={`flex items-center gap-3 p-3 transition-colors ${
                      isSelected
                        ? 'bg-[#EFF6FF] dark:bg-[#132B52]'
                        : 'hover:bg-[#F8FAFC] dark:hover:bg-[#132B52]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedProductId(product.id)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer"
                    >
                      <div className="w-14 h-11 rounded-lg overflow-hidden bg-[#E2E8F0] dark:bg-[#0B1D3A] shrink-0 border border-[#CBD5E1] dark:border-[#2B4C8C]">
                        <ProductImage
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                          {getCategoryName(categories, product.category)} · {product.sku}
                          {out ? ' · منتهي' : ''}
                        </p>
                        {sharedAt && (
                          <p className="text-[10px] font-semibold text-[#1877F2] dark:text-[#60A5FA] mt-0.5">
                            تمت المشاركة {formatShortDate(sharedAt)}
                          </p>
                        )}
                      </div>
                    </button>

                    <a
                      href={buildFacebookSharerUrl(
                        getProductAbsoluteUrl(product.id),
                        `${product.name} — الأمانة للأدوات الكهربائية والإضاءة الحديثة`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markAsShared(product.id)}
                      title="مشاركة سريعة على فيسبوك"
                      className="w-9 h-9 rounded-lg bg-[#1877F2]/10 hover:bg-[#1877F2] text-[#1877F2] hover:text-white flex items-center justify-center shrink-0 transition-colors"
                    >
                      <FacebookIcon className="w-4 h-4" />
                    </a>
                  </div>
                );
              })}

              {filteredProducts.length === 0 && (
                <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  لا توجد منتجات مطابقة للبحث.
                </div>
              )}
            </div>
          </div>

          {/* Composer & Live Facebook Preview Column */}
          {selectedProduct && (
            <div className="lg:col-span-7 space-y-5">
              {/* Post Composer */}
              <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                      تجهيز منشور: {selectedProduct.name}
                    </h3>
                    <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5" dir="ltr">
                      {shareUrl}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCaption(buildCaptionFor(selectedProduct, includePriceInPost))
                    }
                    className="h-8 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#132B52] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>إعادة توليد النص</span>
                  </button>
                </div>

                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#DCFCE7] dark:bg-[#052E16]/60 border border-[#16A34A]/35 text-xs text-[#166534] dark:text-[#86EFAC]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold">
                      صورة هذا المنتج المرفوعة على الموقع تظهر تلقائياً في معاينة رابط فيسبوك.
                    </p>
                    <p className="text-[11px] opacity-90 break-all" dir="ltr">
                      {imageShareUrl}
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePriceInPost}
                    onChange={(e) => setIncludePriceInPost(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1877F2]"
                  />
                  <span>تضمين السعر داخل نص المنشور (اختياري — الأسعار تظل مخفية على الموقع)</span>
                </label>

                <textarea
                  rows={8}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  aria-label="نص منشور فيسبوك"
                  className="w-full p-3.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-xs sm:text-sm leading-relaxed text-[#0F172A] dark:text-white focus:outline-none focus:border-[#1877F2]"
                />

                {/* Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={facebookSharerHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      markAsShared(selectedProduct.id);
                      void copyText(caption);
                      setStatusNote('تم نسخ نص المنشور وفتح نافذة المشاركة على فيسبوك.');
                    }}
                    className="h-11 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>مشاركة على فيسبوك الآن</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="h-11 px-4 rounded-xl border border-[#1877F2]/40 bg-[#EFF6FF] dark:bg-[#132B52] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A] text-[#1E3A8A] dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                        <span>تم نسخ المنشور</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ نص المنشور</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyLink(selectedProduct.id)}
                    className="h-10 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                        <span>تم نسخ رابط المنتج</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ رابط صفحة المنتج</span>
                      </>
                    )}
                  </button>

                  <a
                    href={getProductPagePath(selectedProduct.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>معاينة صفحة المنتج الكاملة</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDownloadProductImage(selectedProduct)}
                    className="h-10 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل صورة المنتج</span>
                  </button>

                  {facebookDebuggerHref && (
                    <a
                      href={facebookDebuggerHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] text-xs font-semibold text-[#1877F2] dark:text-[#60A5FA] inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>تحديث معاينة الصورة بفيسبوك</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Facebook Feed Card Preview */}
              <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-[#1E3A8A] bg-[#F8FAFC] dark:bg-[#132B52] flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  <span>معاينة شكل الرابط على فيسبوك</span>
                  <span className="text-[11px] font-mono" dir="ltr">Open Graph</span>
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center text-xs font-bold shrink-0">
                      أ
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                        الأمانة للأدوات الكهربائية والإضاءة الحديثة
                      </p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        الآن · عام
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#334155] dark:text-[#E2E8F0] whitespace-pre-line line-clamp-4">
                    {caption}
                  </p>

                  <div className="rounded-lg overflow-hidden border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F1F5F9] dark:bg-[#132B52]">
                    <div className="aspect-[16/9] w-full bg-[#E2E8F0] dark:bg-[#0B1D3A] overflow-hidden">
                      <ProductImage
                        src={selectedProduct.imageUrl}
                        alt={selectedProduct.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]" dir="ltr">
                        {hostLabel}
                      </p>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white line-clamp-1">
                        {selectedProduct.name} — {getCategoryName(categories, selectedProduct.category)}
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#CBD5E1] line-clamp-2">
                        {selectedProduct.description ||
                          selectedProduct.specs ||
                          'متاح بالقطعة والكرتونة — شحن لجميع محافظات مصر.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
