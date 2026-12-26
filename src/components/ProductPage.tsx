import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  ChevronLeft,
  Copy,
  Maximize2,
  MessageCircle,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type { CategoryItem, Product, PurchaseUnit, StoreContact } from '../types';
import {
  PURCHASE_UNIT_LABELS,
  buildFacebookSharerUrl,
  getCategoryName,
  getProductAbsoluteUrl,
  getProductPagePath,
  isProductOutOfStock,
  toWhatsappUrl,
} from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductPageProps {
  product: Product;
  allProducts: Product[];
  categories: CategoryItem[];
  primaryContact: StoreContact | null;
  inCartPieceQty: number;
  inCartCartonQty: number;
  isApprovedMerchant: boolean;
  onBackToStore: () => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, unit: PurchaseUnit) => void;
  onBuyNow: (product: Product, quantity: number, unit: PurchaseUnit) => void;
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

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

export function ProductPage({
  product,
  allProducts,
  categories,
  primaryContact,
  inCartPieceQty,
  inCartCartonQty,
  isApprovedMerchant,
  onBackToStore,
  onSelectCategory,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
}: ProductPageProps) {
  const [unit, setUnit] = useState<PurchaseUnit>('piece');
  const [qty, setQty] = useState(1);
  const [qtyDraft, setQtyDraft] = useState('1');
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setUnit('piece');
    setQty(1);
    setQtyDraft('1');
    setCopiedLink(false);
    setLightboxOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

  const outOfStock = isProductOutOfStock(product);
  const categoryName = getCategoryName(categories, product.category);
  const shareUrl = getProductAbsoluteUrl(product.id);
  const facebookHref = buildFacebookSharerUrl(
    shareUrl,
    `${product.name} — متاح بالقطعة أو الكرتونة لدى الأمانة للأدوات الكهربائية والإضاءة الحديثة`
  );
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `${product.name} — الأمانة للأدوات الكهربائية والإضاءة الحديثة\n${shareUrl}`
  )}`;

  const maxAddable =
    unit === 'carton'
      ? Math.max(0, 99 - inCartCartonQty)
      : Math.max(0, Math.min(99, product.stock) - inCartPieceQty);

  const whatsappInquiryHref =
    primaryContact && primaryContact.enableWhatsapp
      ? toWhatsappUrl(
          primaryContact.phone,
          `السلام عليكم، أستفسر عن سعر وتفاصيل: ${product.name} (${product.sku}) — وحدة الطلب: ${PURCHASE_UNIT_LABELS[unit]}\n${shareUrl}`
        )
      : '';

  const relatedProducts = (() => {
    const sameCategory = allProducts.filter(
      (p) => p.id !== product.id && p.category === product.category
    );
    if (sameCategory.length >= 4) return sameCategory.slice(0, 4);
    const others = allProducts.filter(
      (p) => p.id !== product.id && p.category !== product.category
    );
    return [...sameCategory, ...others].slice(0, 4);
  })();

  const handleSelectUnit = (nextUnit: PurchaseUnit) => {
    setUnit(nextUnit);
    const nextMax =
      nextUnit === 'carton'
        ? Math.max(1, 99 - inCartCartonQty)
        : Math.max(1, Math.min(99, product.stock) - inCartPieceQty);
    const nextQty = Math.min(qty, nextMax);
    setQty(nextQty);
    setQtyDraft(String(nextQty));
  };

  const handleAdd = () => {
    if (outOfStock || maxAddable <= 0) return;
    const finalQty = Math.max(1, Math.min(qty, maxAddable));
    onAddToCart(product, finalQty, unit);
  };

  const handleInstantBuy = () => {
    if (outOfStock || maxAddable <= 0) return;
    const finalQty = Math.max(1, Math.min(qty, maxAddable));
    onBuyNow(product, finalQty, unit);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  return (
    <main className="max-w-[1280px] mx-auto px-3 sm:px-8 pt-5 pb-28 lg:pb-16">
      {/* Top navigation & Breadcrumbs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-[#CBD5E1] dark:border-[#1E3A8A]">
        <nav
          aria-label="مسار الصفحة"
          className="flex items-center flex-wrap gap-1.5 text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8]"
        >
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onBackToStore();
              }
            }}
            className="hover:text-[#1E3A8A] dark:hover:text-white transition-colors"
          >
            الرئيسية
          </a>
          <ChevronLeft className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
          <a
            href={`/?category=${encodeURIComponent(product.category)}`}
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onSelectCategory(product.category);
              }
            }}
            className="hover:text-[#1E3A8A] dark:hover:text-white transition-colors"
          >
            {categoryName}
          </a>
          <ChevronLeft className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
          <span className="font-semibold text-[#0F172A] dark:text-white truncate max-w-[220px] sm:max-w-[380px]">
            {product.name}
          </span>
        </nav>

        <button
          type="button"
          onClick={onBackToStore}
          className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] text-xs font-semibold text-[#0F172A] dark:text-white hover:bg-[#EFF6FF] dark:hover:bg-[#132B52] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة للمتجر</span>
        </button>
      </div>

      {/* Main 2-column Product Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Visual Gallery Column (Sticky on Desktop) */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-[#E2E8F0] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#1E3A8A] aspect-[4/3] group">
            <ProductImage
              src={product.imageUrl}
              alt={`${product.name} — ${categoryName}`}
              outOfStock={outOfStock}
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="تكبير صورة المنتج"
              className="absolute bottom-3 left-3 h-9 px-3 rounded-lg bg-[#0F172A]/75 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm opacity-90 hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>تكبير الصورة</span>
            </button>
          </div>

          {/* Share Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#CBD5E1] dark:border-[#1E3A8A]">
            <span className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              مشاركة صفحة المنتج:
            </span>
            <div className="flex items-center gap-2">
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <FacebookIcon className="w-3.5 h-3.5" />
                <span>فيسبوك</span>
              </a>
              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52] text-[#0F172A] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#4ADE80]" />
                <span>واتساب</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52] text-[#0F172A] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الرابط</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Contiguous Purchase & Specification Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center flex-wrap gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                {categoryName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">كود: {product.sku}</span>
              {product.warranty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.warranty}</span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-bold text-[#0F172A] dark:text-white leading-snug [text-wrap:balance]">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-sm sm:text-base font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                السعر يُحدّد عند تأكيد الطلب
              </span>

              {isApprovedMerchant && (
                <>
                  <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                  <span className="text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                    حساب تاجر معتمد
                  </span>
                </>
              )}

              <span aria-hidden="true" className="text-[#94A3B8]">·</span>

              {outOfStock ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#DC2626] dark:text-[#F87171]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>الكمية منتهية</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D] dark:text-[#4ADE80]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="tabular-nums">متوفر ({product.stock})</span>
                </span>
              )}
            </div>
          </div>

          {/* Purchase Panel */}
          <div className="rounded-2xl bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] p-5 sm:p-6 space-y-5">
            {!outOfStock && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                    اختر وحدة الشراء
                  </span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    متاح للطلب بالقطعة أو الكرتونة
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1F5F9] dark:bg-[#132B52] rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C]">
                  <button
                    type="button"
                    onClick={() => handleSelectUnit('piece')}
                    className={`h-11 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      unit === 'piece'
                        ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-sm'
                        : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>قطعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectUnit('carton')}
                    className={`h-11 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      unit === 'carton'
                        ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-sm'
                        : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    <Box className="w-4 h-4 shrink-0" />
                    <span>كرتونة</span>
                  </button>
                </div>
              </div>
            )}

            {!outOfStock && maxAddable > 0 && (
              <div className="flex items-center justify-between gap-4 pt-1">
                <div>
                  <span className="block text-sm font-bold text-[#0F172A] dark:text-white">
                    {unit === 'carton' ? 'عدد الكراتين المطلوبة' : 'عدد القطع المطلوبة'}
                  </span>
                  {(inCartPieceQty > 0 || inCartCartonQty > 0) && (
                    <span className="block text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5 tabular-nums">
                      موجود حالياً بالسلة:{' '}
                      {[
                        inCartPieceQty > 0 ? `${inCartPieceQty} قطعة` : '',
                        inCartCartonQty > 0 ? `${inCartCartonQty} كرتونة` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, qty - 1);
                      setQty(next);
                      setQtyDraft(String(next));
                    }}
                    className="w-11 h-11 flex items-center justify-center text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] cursor-pointer"
                    aria-label="تقليل الكمية"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={qtyDraft}
                    aria-label="الكمية المطلوبة"
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const digitsOnly = normalizeDigits(e.target.value).replace(/\D/g, '');
                      if (!digitsOnly) {
                        setQtyDraft('');
                        return;
                      }
                      const parsed = parseInt(digitsOnly, 10);
                      if (!Number.isFinite(parsed) || parsed === 0) {
                        setQtyDraft('');
                        return;
                      }
                      const clamped = Math.min(maxAddable, parsed);
                      setQty(clamped);
                      setQtyDraft(String(clamped));
                    }}
                    onBlur={() => {
                      const clamped = Math.max(1, Math.min(maxAddable, qty));
                      setQty(clamped);
                      setQtyDraft(String(clamped));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-14 h-11 text-center text-sm font-mono tabular-nums font-bold text-[#0F172A] dark:text-white bg-transparent border-x border-[#CBD5E1] dark:border-[#2B4C8C] focus:outline-none focus:bg-white dark:focus:bg-[#0F2444]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(maxAddable, qty + 1);
                      setQty(next);
                      setQtyDraft(String(next));
                    }}
                    className="w-11 h-11 flex items-center justify-center text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] cursor-pointer"
                    aria-label="زيادة الكمية"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={outOfStock || maxAddable <= 0}
                onClick={handleInstantBuy}
                className={`h-12 px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                  outOfStock || maxAddable <= 0
                    ? 'bg-[#E2E8F0] dark:bg-[#132B52] text-[#64748B] dark:text-[#94A3B8] cursor-not-allowed'
                    : 'bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{outOfStock ? 'الكمية منتهية' : 'اطلب الآن'}</span>
              </button>

              <button
                type="button"
                disabled={outOfStock || maxAddable <= 0}
                onClick={handleAdd}
                className={`h-12 px-5 rounded-xl text-sm font-bold border transition-colors ${
                  outOfStock || maxAddable <= 0
                    ? 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#64748B] dark:text-[#94A3B8] cursor-not-allowed'
                    : 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#EFF6FF] dark:bg-[#132B52] text-[#1E3A8A] dark:text-white hover:bg-[#1E3A8A] hover:text-white cursor-pointer'
                }`}
              >
                {maxAddable <= 0 && !outOfStock
                  ? 'وصلت للحد الأقصى'
                  : `أضف للسلة (${PURCHASE_UNIT_LABELS[unit]})`}
              </button>
            </div>

            {whatsappInquiryHref && primaryContact && (
              <a
                href={whatsappInquiryHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-white flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#16A34A] dark:text-[#4ADE80]" />
                <span>استفسار عن السعر والتوافر عبر واتساب ({primaryContact.phone})</span>
              </a>
            )}
          </div>

          {/* Store assurances */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-4 border-y border-[#CBD5E1] dark:border-[#1E3A8A] text-xs text-[#334155] dark:text-[#E2E8F0]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0F172A] dark:text-white">{product.warranty || 'ضمان معتمد'}</p>
                <p className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">منتجات أصلية ومعتمدة</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0F172A] dark:text-white">شحن لكل المحافظات</p>
                <p className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">توصيل سريع وآمن</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Wallet className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0F172A] dark:text-white">الدفع عند الاستلام</p>
                <p className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">معاينة قبل السداد</p>
              </div>
            </div>
          </div>

          {/* Description & Specs */}
          <div className="space-y-5">
            <section className="space-y-2">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white">
                وصف المنتج
              </h2>
              <p className="text-sm sm:text-[15px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                {product.description ||
                  'منتج معتمد للاستخدام السكني والتجاري بجودة تصنيع عالية وأداء موثوق، متاح للطلب بالقطعة أو الكرتونة مع خدمة التوصيل لجميع محافظات مصر.'}
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white">
                المواصفات الفنية
              </h2>
              <dl className="divide-y divide-[#CBD5E1] dark:divide-[#1E3A8A] border-y border-[#CBD5E1] dark:border-[#1E3A8A] text-sm">
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">القسم</dt>
                  <dd className="col-span-2 font-semibold text-[#0F172A] dark:text-white">{categoryName}</dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">كود الصنف (SKU)</dt>
                  <dd className="col-span-2 font-mono tabular-nums font-semibold text-[#0F172A] dark:text-white">
                    {product.sku}
                  </dd>
                </div>
                {product.specs && (
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">التفاصيل الفنية</dt>
                    <dd className="col-span-2 font-medium text-[#0F172A] dark:text-white">{product.specs}</dd>
                  </div>
                )}
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">الضمان</dt>
                  <dd className="col-span-2 font-medium text-[#0F172A] dark:text-white">
                    {product.warranty || 'ضمان معتمد'}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">وحدات التوريد</dt>
                  <dd className="col-span-2 font-medium text-[#0F172A] dark:text-white">
                    قطعة · كرتونة
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">حالة التوفر</dt>
                  <dd
                    className={`col-span-2 font-bold ${
                      outOfStock
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : 'text-[#15803D] dark:text-[#4ADE80]'
                    }`}
                  >
                    {outOfStock ? 'الكمية منتهية حالياً' : `متوفر (${product.stock})`}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 pt-10 border-t border-[#CBD5E1] dark:border-[#1E3A8A]">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white">
              منتجات أخرى قد تهمك
            </h2>
            <button
              type="button"
              onClick={() => onSelectCategory(product.category)}
              className="text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              تصفح كل منتجات {categoryName}
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {relatedProducts.map((rel) => {
              const relOut = isProductOutOfStock(rel);
              return (
                <a
                  key={rel.id}
                  href={getProductPagePath(rel.id)}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onSelectProduct(rel);
                    }
                  }}
                  className="group bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden flex flex-col transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="aspect-[4/3] w-full bg-[#E2E8F0] dark:bg-[#132B52] overflow-hidden">
                    <ProductImage
                      src={rel.imageUrl}
                      alt={rel.name}
                      outOfStock={relOut}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {getCategoryName(categories, rel.category)}
                      </p>
                      <h3 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-white line-clamp-2 group-hover:text-[#1E3A8A] dark:group-hover:text-[#93C5FD] transition-colors">
                        {rel.name}
                      </h3>
                    </div>
                    <p className="text-[11px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                      عرض صفحة المنتج
                    </p>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Sticky Compact Mobile Bottom Action Bar */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 dark:bg-[#0B1D3A]/95 backdrop-blur-md border-t border-[#CBD5E1] dark:border-[#1E3A8A] px-3 py-2.5">
        <div className="flex items-center gap-2">
          {!outOfStock && (
            <button
              type="button"
              onClick={() => handleSelectUnit(unit === 'piece' ? 'carton' : 'piece')}
              className="h-11 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F1F5F9] dark:bg-[#132B52] text-xs font-bold text-[#0F172A] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {PURCHASE_UNIT_LABELS[unit]} ⇄
            </button>
          )}
          <button
            type="button"
            disabled={outOfStock || maxAddable <= 0}
            onClick={handleInstantBuy}
            className={`flex-1 h-11 px-4 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 ${
              outOfStock || maxAddable <= 0
                ? 'bg-[#E2E8F0] dark:bg-[#132B52] text-[#64748B] dark:text-[#94A3B8] cursor-not-allowed'
                : 'bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>{outOfStock ? 'الكمية منتهية' : `اطلب الآن (${qty} ${PURCHASE_UNIT_LABELS[unit]})`}</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#020617]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={product.name}
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="إغلاق الصورة"
            className="absolute top-4 left-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <div
            className="max-w-4xl max-h-[85vh] w-full rounded-xl overflow-hidden bg-[#0F2444]"
            onClick={(e) => e.stopPropagation()}
          >
            <ProductImage
              src={product.imageUrl}
              alt={product.name}
              className="w-full h-full max-h-[85vh] object-contain"
            />
          </div>
        </div>
      )}
    </main>
  );
}
