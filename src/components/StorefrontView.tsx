import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Headphones,
  Lock,
  MessageCircle,
  MessageSquareWarning,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import type {
  CategoryItem,
  Product,
  ProductCategory,
  PurchaseUnit,
  StoreContact,
  UserProfile,
} from '../types';
import {
  getCategoryName,
  getPrimarySalesContact,
  getProductPagePath,
  isProductOutOfStock,
  toTelUrl,
  toWhatsappUrl,
} from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { ProductImage } from './ProductImage';

interface StorefrontViewProps {
  products: Product[];
  categories: CategoryItem[];
  contacts: StoreContact[];
  loading: boolean;
  activeCategory: ProductCategory | 'all';
  searchQuery: string;
  isApprovedMerchant: boolean;
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSearchChange: (query: string) => void;
  onCategoryChange: (category: ProductCategory | 'all') => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, unit: PurchaseUnit) => void;
  onOpenAdmin: () => void;
  onOpenAccount: () => void;
}

type AvailabilityFilter = 'all' | 'in-stock' | 'out-of-stock';

export function StorefrontView({
  products,
  categories,
  contacts,
  loading,
  activeCategory,
  searchQuery,
  isApprovedMerchant,
  userProfile,
  isSignedIn,
  onSearchChange,
  onCategoryChange,
  onSelectProduct,
  onAddToCart,
  onOpenAdmin,
  onOpenAccount,
}: StorefrontViewProps) {
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [unitSelections, setUnitSelections] = useState<Record<string, PurchaseUnit>>({});

  const getProductUnit = (productId: string): PurchaseUnit =>
    unitSelections[productId] ?? 'piece';

  const setProductUnit = (productId: string, unit: PurchaseUnit) => {
    setUnitSelections((prev) => ({ ...prev, [productId]: unit }));
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      const out = isProductOutOfStock(p);
      if (availability === 'in-stock' && out) return false;
      if (availability === 'out-of-stock' && !out) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.specs.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        getCategoryName(categories, p.category).toLowerCase().includes(q)
      );
    });
  }, [products, categories, activeCategory, availability, searchQuery]);

  const filterTabs: { key: ProductCategory | 'all'; label: string }[] = [
    { key: 'all', label: 'جميع الأقسام' },
    ...categories.map((cat) => ({ key: cat.id, label: cat.name })),
  ];

  const primarySales = getPrimarySalesContact(contacts);
  const primaryWhatsappUrl =
    primarySales && primarySales.enableWhatsapp ? toWhatsappUrl(primarySales.phone) : '';
  const primaryTelUrl =
    primarySales && primarySales.enableCall ? toTelUrl(primarySales.phone) : '';

  return (
    <main>
      {/* Section 1: Storefront Hero */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-8 pt-6 sm:pt-8 pb-10 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-8 items-stretch bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl overflow-hidden transition-colors">
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6 sm:gap-8">
            <div className="space-y-4 sm:space-y-5">
              <div className="pb-1">
                <BrandLogo variant="hero" />
              </div>

              <h1
                className="text-2xl sm:text-4xl lg:text-[42px] font-bold text-[#0F172A] dark:text-white leading-[1.25] max-w-xl"
                style={{ textWrap: 'balance' }}
              >
                تجهيزات كهربائية دقيقة وإضاءة حديثة تصنع فارق المساحة
              </h1>

              <p className="text-sm sm:text-base text-[#475569] dark:text-[#CBD5E1] leading-relaxed max-w-lg">
                مجموعة منتقاة من وحدات الإضاءة الموفرة، المفاتيح الذكية، ومعدات الفحص
                والتركيب المعتمدة للمنازل العصرية والمشاريع الهندسية.
              </p>
            </div>

            <div className="space-y-5">
              {/* Mobile-clean CTA stack / Desktop row (Sales Line) */}
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
                <a
                  href="#catalog"
                  className="inline-flex items-center justify-center h-11 px-6 bg-[#1E3A8A] dark:bg-[#2563EB] text-white text-sm font-semibold rounded-lg hover:bg-[#1D4ED8] transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  تصفح الكتالوج
                </a>
                {(primaryWhatsappUrl || primaryTelUrl) && primarySales && (
                  <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
                    {primaryWhatsappUrl && (
                      <a
                        href={primaryWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 h-11 px-4 bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] transition-colors duration-150 whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                        <span>واتساب المبيعات</span>
                      </a>
                    )}
                    {primaryTelUrl && (
                      <a
                        href={primaryTelUrl}
                        className="inline-flex items-center justify-center gap-1.5 h-11 px-4 bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 text-[#DC2626] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#DC2626]/40 text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 transition-colors duration-150 whitespace-nowrap shrink-0"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span className="font-mono tabular-nums">{primarySales.phone}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E3A8A] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                <span>ضمان فعلي حتى ٣ سنوات</span>
                <span aria-hidden="true">·</span>
                <span>مصاريف الشحن ثابتة ٦٠ ج.م</span>
                {primarySales && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>مبيعات مباشرة: {primarySales.phone}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[220px] sm:min-h-[340px] bg-[#E2E8F0] dark:bg-[#0B1E3D]">
            <ProductImage
              src="/src/assets/images/hero_lighting_showroom_1796402374811.jpg"
              alt="صالة عرض الإضاءة المعمارية الحديثة"
              priority
              width={1200}
              height={670}
              className="w-full h-full lg:absolute lg:inset-0 object-cover"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Catalog Toolbar & Product Collection Grid */}
      <section id="catalog" className="max-w-[1280px] mx-auto px-3 sm:px-8 py-6 sm:py-8">
        <div className="flex flex-col gap-5 mb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F2952] dark:text-white">
                الكتالوج المتاح
              </h2>
              <p className="text-sm text-[#475569] dark:text-[#BFDBFE] mt-1 tabular-nums">
                عرض {filteredProducts.length} من أصل {products.length} منتج
              </p>
            </div>

            {/* Search & Availability controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="ابحث بالاسم، الكود، أو المواصفات..."
                  className="w-full sm:w-72 h-11 pr-10 pl-3.5 text-sm text-[#0F172A] dark:text-white bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-white dark:bg-[#132B52] rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C]">
                {(
                  [
                    { key: 'all', label: 'الكل' },
                    { key: 'in-stock', label: 'متوفر' },
                    { key: 'out-of-stock', label: 'منتهي' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAvailability(item.key)}
                    className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      availability === item.key
                        ? item.key === 'out-of-stock'
                          ? 'bg-[#DC2626] text-white shadow-xs'
                          : 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-xs'
                        : 'text-[#475569] dark:text-[#DBEAFE] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Category filter buttons + Account Tier Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {filterTabs.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => onCategoryChange(cat.key)}
                  className={`h-10 px-4 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeCategory === cat.key
                      ? 'bg-[#DC2626] text-white border-[#DC2626]'
                      : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border-[#CBD5E1] dark:border-[#2B4C8C] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A] hover:text-[#1E3A8A] dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {isApprovedMerchant ? (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#86EFAC] dark:border-[#16A34A]/60 bg-[#F0FDF4] dark:bg-[#052E16]/70 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] cursor-pointer"
              >
                <BadgeCheck className="w-4 h-4 shrink-0" />
                <span>حساب تاجر معتمد مفعّل</span>
              </button>
            ) : userProfile?.merchantStatus === 'pending' ? (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#FDE68A] dark:border-[#D97706]/50 bg-[#FFFBEB] dark:bg-[#451A03]/50 text-xs font-semibold text-[#B45309] dark:text-[#FBBF24] cursor-pointer"
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>طلب حساب التاجر قيد المراجعة</span>
              </button>
            ) : !isSignedIn ? (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52] cursor-pointer"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>دخول التجار والعملاء</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5 lg:gap-6">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#E2E8F0] dark:bg-[#132B52]" />
                <div className="p-3 sm:p-5 space-y-2.5 sm:space-y-3">
                  <div className="h-3 w-16 sm:w-24 bg-[#E2E8F0] dark:bg-[#132B52] rounded" />
                  <div className="h-4 sm:h-5 w-3/4 bg-[#E2E8F0] dark:bg-[#132B52] rounded" />
                  <div className="h-3 sm:h-4 w-1/2 bg-[#E2E8F0] dark:bg-[#132B52] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl p-8 sm:p-12 text-center">
            <p className="text-lg font-semibold text-[#0F172A] dark:text-white mb-2">
              لا توجد منتجات مطابقة لبحثك
            </p>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] mb-6">
              جرّب تغيير التصنيف أو البحث، أو تواصل مع قسم المبيعات عبر الهاتف والواتساب.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onCategoryChange('all');
                  setAvailability('all');
                  onSearchChange('');
                }}
                className="w-full sm:w-auto h-11 px-5 text-sm font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] text-[#0F172A] dark:text-white rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] cursor-pointer"
              >
                عرض كل المنتجات
              </button>
              {primaryWhatsappUrl && (
                <a
                  href={primaryWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center h-11 px-5 text-sm font-semibold bg-[#1E3A8A] dark:bg-[#DC2626] text-white rounded-lg hover:bg-[#1D4ED8] dark:hover:bg-[#B91C1C]"
                >
                  تواصل مع المبيعات (واتساب)
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5 lg:gap-6">
            {filteredProducts.map((product) => {
              const outOfStock = isProductOutOfStock(product);
              const selectedUnit = getProductUnit(product.id);
              return (
                <article
                  key={product.id}
                  className="group bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden flex flex-col transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md"
                >
                  {/* 4:3 Image Backdrop — Crawlable product URL */}
                  <a
                    href={getProductPagePath(product.id)}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        onSelectProduct(product);
                      }
                    }}
                    className="relative block aspect-[4/3] w-full bg-[#E2E8F0] dark:bg-[#132B52] overflow-hidden text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
                  >
                    <ProductImage
                      src={product.imageUrl}
                      alt={`${product.name} — ${getCategoryName(categories, product.category)}`}
                      outOfStock={outOfStock}
                      width={800}
                      height={597}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </a>

                  {/* Clean Card Body */}
                  <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
                    <div className="space-y-1.5 sm:space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] sm:text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <a
                            href={`?category=${encodeURIComponent(product.category)}`}
                            onClick={(e) => {
                              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                                e.preventDefault();
                                onCategoryChange(product.category);
                              }
                            }}
                            className="text-[#1E3A8A] dark:text-[#60A5FA] font-medium hover:underline truncate"
                          >
                            {getCategoryName(categories, product.category)}
                          </a>
                          <span className="hidden sm:inline" aria-hidden="true">·</span>
                          <span className="hidden sm:inline font-mono tabular-nums">{product.sku}</span>
                        </div>
                        {outOfStock ? (
                          <span className="inline-flex items-center gap-0.5 sm:gap-1 font-bold text-[#DC2626] dark:text-[#F87171] whitespace-nowrap shrink-0">
                            <AlertCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            <span>منتهية</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 sm:gap-1 font-semibold text-[#1E3A8A] dark:text-[#93C5FD] whitespace-nowrap shrink-0 tabular-nums">
                            <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            <span>متوفر ({product.stock})</span>
                          </span>
                        )}
                      </div>

                      <a
                        href={getProductPagePath(product.id)}
                        onClick={(e) => {
                          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                            e.preventDefault();
                            onSelectProduct(product);
                          }
                        }}
                        className="block text-right w-full cursor-pointer"
                      >
                        <h3 className="text-[13px] sm:text-base font-bold text-[#0F172A] dark:text-white leading-snug group-hover:text-[#1E3A8A] dark:group-hover:text-[#93C5FD] transition-colors line-clamp-2">
                          {product.name}
                        </h3>
                      </a>

                      <p className="text-[11px] sm:text-xs text-[#475569] dark:text-[#CBD5E1] line-clamp-1">
                        {product.specs || product.warranty}
                      </p>
                    </div>

                    <div className="pt-2.5 sm:pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A] space-y-2.5">
                      {!outOfStock && (
                        <div
                          className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] dark:bg-[#132B52] rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C]"
                          role="group"
                          aria-label={`اختر وحدة الطلب لـ ${product.name}`}
                        >
                          <button
                            type="button"
                            onClick={() => setProductUnit(product.id, 'piece')}
                            className={`h-8 rounded-md text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              selectedUnit === 'piece'
                                ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-xs'
                                : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                            }`}
                          >
                            قطعة
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductUnit(product.id, 'carton')}
                            className={`h-8 rounded-md text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              selectedUnit === 'carton'
                                ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-xs'
                                : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                            }`}
                          >
                            كرتونة
                          </button>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-[11px] sm:text-xs font-semibold text-[#475569] dark:text-[#93C5FD]">
                          {outOfStock ? 'غير متاح حالياً' : 'السعر عند تأكيد الطلب'}
                        </span>

                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onAddToCart(product, selectedUnit)}
                          className={`w-full sm:w-auto h-9 sm:h-10 px-2.5 sm:px-4 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                            outOfStock
                              ? 'bg-[#E2E8F0] dark:bg-[#132B52] text-[#64748B] dark:text-[#94A3B8] cursor-not-allowed'
                              : 'bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer'
                          }`}
                        >
                          {outOfStock
                            ? 'الكمية منتهية'
                            : selectedUnit === 'carton'
                            ? 'أضف كرتونة'
                            : 'أضف للسلة'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Craftsmanship, Technical Standards & SEO/GEO Guide */}
      <section className="max-w-[1280px] mx-auto px-3 sm:px-8 pt-10 pb-6 content-auto space-y-6">
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2">
            <Sparkles className="w-5 h-5 text-[#DC2626] dark:text-[#F87171]" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
              إضاءة عالية النقاء CRI 95+
            </h3>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              وحدات LED معمارية خالية من الوميض بدرجات حرارة لونية دقيقة تحافظ على
              ألوان الأثاث والديكور الطبيعي.
            </p>
          </div>

          <div className="space-y-2">
            <Zap className="w-5 h-5 text-[#1E3A8A] dark:text-[#60A5FA]" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
              معدات كهربائية بمعايير أمان VDE
            </h3>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              أدوات فحص وربط معزولة ومختبرة للجهد العالي مع محركات بدون فحمات لعمر
              تشغيلي أطول في مواقع العمل.
            </p>
          </div>

          <div className="space-y-2">
            <ShieldCheck className="w-5 h-5 text-[#DC2626] dark:text-[#F87171]" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
              ضمان وتوصيل لجميع المحافظات
            </h3>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              ضمان معتمد حتى ٣ سنوات مع شحن ثابت ٦٠ ج.م والدفع عند الاستلام وفريق دعم مخصص لخدمتك.
            </p>
          </div>
        </div>

        {/* Semantic GEO & Egypt Coverage + FAQ block */}
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F2952] dark:text-white">
              توريد يومي للأدوات الكهربائية والإضاءة الحديثة في جميع محافظات مصر
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              يوفر متجر <strong>الأمانة للأدوات الكهربائية والإضاءة الحديثة</strong> تحديثاً يومياً
              لأحدث منتجات الكهرباء والإنارة المعمارية: لمبات ليد، سبوت لايت غاطس ومانع للتوهج،
              بروفايل ليد، تراك لايت، ثريات ونجف مودرن، كشافات خارجية مقاومة للعوامل الجوية،
              مفاتيح وأفياش كهرباء ومفاتيح لمس ذكية Wi-Fi، أسلاك وكابلات معتمدة، قواطع ولوحات
              توزيع، بالإضافة إلى العدد الكهربائية الاحترافية مثل الشنيور اللاسلكي وأجهزة قياس
              الملتيميتر.
            </p>
            <p className="text-xs sm:text-sm text-[#475569] dark:text-[#BFDBFE] leading-relaxed">
              <strong>نطاق التوصيل:</strong> القاهرة، الجيزة، الإسكندرية، الدلتا، مدن القناة،
              وصعيد مصر — شحن سريع وموحد ٦٠ ج.م مع إمكانية المعاينة والدفع عند الاستلام.
            </p>
            {categories.length > 0 && (
              <nav aria-label="روابط أقسام المتجر" className="pt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {categories.map((cat) => (
                  <a
                    key={cat.id}
                    href={`?category=${encodeURIComponent(cat.id)}`}
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        onCategoryChange(cat.id);
                      }
                    }}
                    className="font-semibold text-[#1E3A8A] dark:text-[#93C5FD] hover:text-[#DC2626] dark:hover:text-white underline underline-offset-4"
                  >
                    {cat.name}
                  </a>
                ))}
              </nav>
            )}
          </div>

          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-[#0F2952] dark:text-white">
              الأسئلة الشائعة عن الشراء والضمان
            </h2>
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A8A] border-t border-b border-[#E2E8F0] dark:border-[#1E3A8A]">
              <details className="py-3 group" open>
                <summary className="text-sm font-bold text-[#0F172A] dark:text-white cursor-pointer list-none flex items-center justify-between gap-2">
                  <span>كيف أطلب الأدوات الكهربائية أو الإضاءة من متجر الأمانة؟</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] group-open:hidden">+</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] hidden group-open:inline">−</span>
                </summary>
                <p className="mt-2 text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  أضف المنتجات المطلوبة إلى السلة وأرسل طلبك مباشرة
                  {primarySales ? (
                    <>
                      {' '}عبر واتساب المبيعات على <span className="font-mono">{primarySales.phone}</span>
                    </>
                  ) : (
                    ' من خلال نموذج تأكيد الطلب'
                  )}{' '}
                  أو اطلب التسعير الفوري للمشاريع والكميات.
                </p>
              </details>
              <details className="py-3 group">
                <summary className="text-sm font-bold text-[#0F172A] dark:text-white cursor-pointer list-none flex items-center justify-between gap-2">
                  <span>هل تتوفر عروض يومية ومنتجات كهربائية جديدة باستمرار؟</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] group-open:hidden">+</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] hidden group-open:inline">−</span>
                </summary>
                <p className="mt-2 text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  نعم، يتم تحديث الكتالوج يومياً بإضافة تشكيلات جديدة من الإضاءة الحديثة، الكشافات،
                  المفاتيح والأفياش، ومستلزمات التأسيس والتشطيب الكهربائي.
                </p>
              </details>
              <details className="py-3 group">
                <summary className="text-sm font-bold text-[#0F172A] dark:text-white cursor-pointer list-none flex items-center justify-between gap-2">
                  <span>ما هي مدة الضمان وتكلفة الشحن داخل مصر؟</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] group-open:hidden">+</span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] hidden group-open:inline">−</span>
                </summary>
                <p className="mt-2 text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  تتمتع المنتجات بضمان حقيقي من سنة إلى ٣ سنوات حسب الصنف، ومصاريف الشحن
                  ثابتة ٦٠ ج.م لجميع المحافظات مع الدفع عند الاستلام.
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Dedicated Support & Department Contacts */}
      {contacts.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-3 sm:px-8 pb-10 content-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {contacts.map((contact, idx) => {
              const waHref = contact.enableWhatsapp ? toWhatsappUrl(contact.phone) : '';
              const telHref = contact.enableCall ? toTelUrl(contact.phone) : '';
              const Icon =
                idx === 1 ? Headphones : idx === 2 ? MessageSquareWarning : Phone;

              return (
                <div
                  key={contact.id}
                  className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                    <Icon
                      className={`w-4 h-4 ${
                        idx === 1
                          ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                      }`}
                    />
                    <span>{contact.label}</span>
                  </div>
                  {contact.description && (
                    <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                      {contact.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                    {telHref ? (
                      <a
                        href={telHref}
                        className="font-mono tabular-nums text-base font-bold text-[#0F172A] dark:text-white hover:text-[#DC2626]"
                      >
                        {contact.phone}
                      </a>
                    ) : (
                      <span className="font-mono tabular-nums text-base font-bold text-[#0F172A] dark:text-white">
                        {contact.phone}
                      </span>
                    )}
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold ${
                          idx === 1
                            ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                            : idx >= 2
                            ? 'border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A]'
                            : 'bg-[#15803D] text-white hover:bg-[#166534]'
                        }`}
                      >
                        <MessageCircle
                          className={`w-3.5 h-3.5 ${
                            idx >= 2 ? 'text-[#15803D] dark:text-[#4ADE80]' : ''
                          }`}
                        />
                        <span>واتساب</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Footer with Dynamic Department Contacts, Social Links, Copyright & Developer Credit */}
      <footer className="border-t border-[#CBD5E1] dark:border-[#1E3A8A] bg-white dark:bg-[#0B1E3D] mt-4 pb-16 sm:pb-6 transition-colors">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-8 pt-7 pb-5 flex flex-col lg:flex-row items-center justify-between gap-5 text-xs text-[#475569] dark:text-[#CBD5E1]">
          <BrandLogo variant="footer" />

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5">
            {contacts.map((contact, idx) => {
              const telHref = contact.enableCall ? toTelUrl(contact.phone) : '';
              const waHref = contact.enableWhatsapp ? toWhatsappUrl(contact.phone) : '';
              const href = telHref || waHref;
              const Icon =
                idx === 1 ? Headphones : idx === 2 ? MessageSquareWarning : Phone;

              if (!href) return null;
              return (
                <a
                  key={contact.id}
                  href={href}
                  target={telHref ? undefined : '_blank'}
                  rel={telHref ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-1.5 text-[#0F172A] dark:text-white hover:text-[#DC2626] font-semibold"
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      idx === 1
                        ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                        : 'text-[#DC2626] dark:text-[#F87171]'
                    }`}
                  />
                  <span>{contact.label}:</span>
                  <span className="font-mono tabular-nums">{contact.phone}</span>
                </a>
              );
            })}

            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="إدارة المتجر"
              className="p-2 rounded-md text-[#94A3B8] opacity-25 hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Copyright & Developer Credit Bar */}
        <div className="border-t border-[#E2E8F0] dark:border-[#1E3A8A]/80">
          <div className="max-w-[1280px] mx-auto px-3 sm:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <p className="text-center sm:text-right">
              جميع حقوق هذا الموقع محفوظة © {new Date().getFullYear()} الأمانة للأدوات الكهربائية والإضاءة الحديثة
            </p>

            <p className="inline-flex items-center gap-1.5">
              <span>إنشاء</span>
              <a
                href={toWhatsappUrl('01021838479')}
                target="_blank"
                rel="noopener noreferrer"
                title="تواصل مع Ahmed hesham عبر واتساب"
                className="inline-flex items-center gap-1 font-bold text-[#1E3A8A] dark:text-[#60A5FA] hover:text-[#15803D] dark:hover:text-[#4ADE80] underline underline-offset-4 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                <span dir="ltr">Ahmed hesham</span>
              </a>
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
