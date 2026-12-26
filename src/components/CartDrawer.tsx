import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { createOrderDoc } from '../services/firestoreStore';
import type {
  CartItem,
  Order,
  Product,
  PurchaseUnit,
  StoreContact,
  UserProfile,
} from '../types';
import {
  PURCHASE_UNIT_LABELS,
  formatOrderItemLabel,
  isProductOutOfStock,
  toWhatsappUrl,
} from '../utils/format';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  open: boolean;
  initialStep?: 'cart' | 'checkout';
  items: CartItem[];
  products: Product[];
  primaryContact: StoreContact | null;
  isSignedIn: boolean;
  isApprovedMerchant: boolean;
  userProfile: UserProfile | null;
  onClose: () => void;
  onRequestLoginForCheckout: () => void;
  onUpdateQty: (productId: string, unit: PurchaseUnit, nextQty: number) => void;
  onChangeUnit: (productId: string, fromUnit: PurchaseUnit, toUnit: PurchaseUnit) => void;
  onRemoveItem: (productId: string, unit: PurchaseUnit) => void;
  onClearCart: () => void;
}

function normalizeArabicDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function CartQuantityInput({
  value,
  max,
  disabled,
  productName,
  onCommit,
}: {
  value: number;
  max: number;
  disabled?: boolean;
  productName: string;
  onCommit: (nextQty: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitDraft = () => {
    const cleaned = normalizeArabicDigits(draft).replace(/\D/g, '');
    if (!cleaned) {
      setDraft(String(value));
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(Math.max(1, max), parsed);
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      disabled={disabled}
      value={draft}
      aria-label={`كمية ${productName}`}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const digitsOnly = normalizeArabicDigits(e.target.value).replace(/\D/g, '');
        if (!digitsOnly) {
          setDraft('');
          return;
        }
        const parsed = parseInt(digitsOnly, 10);
        if (!Number.isFinite(parsed)) return;
        if (parsed === 0) {
          setDraft('');
          return;
        }
        const clamped = Math.min(Math.max(1, max), parsed);
        setDraft(String(clamped));
        if (clamped !== value) {
          onCommit(clamped);
        }
      }}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitDraft();
          e.currentTarget.blur();
        }
      }}
      className="w-12 h-9 text-center text-xs font-mono tabular-nums font-bold text-[#0F172A] dark:text-white bg-transparent border-x border-[#CBD5E1] dark:border-[#2B4C8C] focus:outline-none focus:bg-white dark:focus:bg-[#0F2444] disabled:opacity-50"
    />
  );
}

function buildCartWhatsappMessage(
  resolvedItems: { product: Product; quantity: number; unit: PurchaseUnit }[],
  isApprovedMerchant: boolean
): string {
  const lines = [
    `السلام عليكم — طلب تسعير وشراء${isApprovedMerchant ? ' (تاجر)' : ''} من متجر الأمانة للأدوات الكهربائية والإضاءة الحديثة:`,
    '',
    ...resolvedItems.map(
      ({ product, quantity, unit }, i) =>
        `${i + 1}. ${product.name} (${product.sku}) — ${quantity} ${PURCHASE_UNIT_LABELS[unit]}`
    ),
    '',
    'برجاء تأكيد الأسعار والتوافر وموعد التوصيل.',
  ];
  return lines.join('\n');
}

function buildConfirmedOrderWhatsappMessage(order: Order): string {
  const lines = [
    `طلب جديد رقم: ${order.orderNumber}${order.priceTier === 'merchant' ? ' (حساب تاجر)' : ''} — متجر الأمانة للأدوات الكهربائية والإضاءة الحديثة`,
    '',
    `العميل: ${order.customerName}`,
    `الهاتف: ${order.phone}`,
    `العنوان: ${order.city} — ${order.address}`,
    ...(order.notes ? [`ملاحظات: ${order.notes}`] : []),
    '',
    'المنتجات المطلوبة:',
    ...order.items.map(
      (item, i) => `${i + 1}. ${formatOrderItemLabel(item)} (${item.sku})`
    ),
    '',
    'برجاء تأكيد الأسعار النهائية وموعد الشحن.',
  ];
  return lines.join('\n');
}

function openExternalLink(url: string): void {
  try {
    if (window.self === window.top) {
      window.location.assign(url);
      return;
    }
  } catch {
    // Fall back to anchor click inside restricted iframes
  }
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function CartDrawer({
  open,
  initialStep = 'cart',
  items,
  products,
  primaryContact,
  isSignedIn,
  isApprovedMerchant,
  userProfile,
  onClose,
  onRequestLoginForCheckout,
  onUpdateQty,
  onChangeUnit,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>(initialStep);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setCopied(false);
      if (step !== 'confirmed') {
        setStep(initialStep === 'checkout' && isSignedIn ? 'checkout' : 'cart');
      }
      if (userProfile) {
        setCustomerName((prev) => prev || userProfile.displayName || '');
        setPhone((prev) => prev || userProfile.phone || '');
        setCity((prev) => prev || userProfile.city || '');
        setAddress((prev) => prev || userProfile.address || '');
      }
    }
  }, [open, initialStep, isSignedIn, userProfile]);

  if (!open) return null;

  const activeWhatsappPhone =
    primaryContact && primaryContact.enableWhatsapp ? primaryContact.phone : '';

  const resolvedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      return { ...item, product };
    })
    .filter(
      (
        x
      ): x is {
        productId: string;
        quantity: number;
        unit: PurchaseUnit;
        product: Product;
      } => x !== null
    );

  const totalUnitsCount = resolvedItems.reduce((sum, item) => sum + item.quantity, 0);

  const instantWhatsappUrl = activeWhatsappPhone
    ? resolvedItems.length > 0
      ? toWhatsappUrl(
          activeWhatsappPhone,
          buildCartWhatsappMessage(resolvedItems, isApprovedMerchant)
        )
      : toWhatsappUrl(activeWhatsappPhone)
    : '';

  const confirmedWhatsappText = confirmedOrder
    ? buildConfirmedOrderWhatsappMessage(confirmedOrder)
    : '';
  const confirmedWhatsappUrl =
    confirmedOrder && activeWhatsappPhone
      ? toWhatsappUrl(activeWhatsappPhone, confirmedWhatsappText)
      : '';

  const resetAndClose = () => {
    setErrorMsg('');
    setCopied(false);
    setStep('cart');
    setConfirmedOrder(null);
    onClose();
  };

  const handleCopyOrder = async () => {
    if (!confirmedWhatsappText) return;
    try {
      await navigator.clipboard.writeText(confirmedWhatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleProceedToCheckout = () => {
    setErrorMsg('');
    if (!isSignedIn) {
      onRequestLoginForCheckout();
      return;
    }
    setStep('checkout');
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isSignedIn) {
      onRequestLoginForCheckout();
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = normalizeArabicDigits(phone.trim());
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const cleanCity = city.trim();
    const cleanAddress = address.trim();

    if (cleanName.length < 2) {
      setErrorMsg('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (phoneDigits.length < 7) {
      setErrorMsg('يرجى إدخال رقم هاتف صحيح للتواصل (٧ أرقام على الأقل).');
      return;
    }
    if (cleanCity.length < 2) {
      setErrorMsg('يرجى إدخال المحافظة أو المدينة.');
      return;
    }
    if (cleanAddress.length < 3) {
      setErrorMsg('يرجى إدخال العنوان التفصيلي للتوصيل.');
      return;
    }
    if (resolvedItems.length === 0) {
      setErrorMsg('سلة المشتريات فارغة.');
      return;
    }

    setSubmitting(true);
    try {
      const savedOrder = await createOrderDoc({
        userId: userProfile?.uid,
        priceTier: isApprovedMerchant ? 'merchant' : 'customer',
        isApprovedMerchant,
        customerName: cleanName,
        phone: cleanPhone,
        city: cleanCity,
        address: cleanAddress,
        notes: notes.trim(),
        items: resolvedItems.map((item) => ({
          product: item.product,
          quantity: item.quantity,
          unit: item.unit,
        })),
      });

      const waUrl = activeWhatsappPhone
        ? toWhatsappUrl(activeWhatsappPhone, buildConfirmedOrderWhatsappMessage(savedOrder))
        : '';

      setConfirmedOrder(savedOrder);
      onClearCart();
      setCustomerName('');
      setPhone('');
      setCity('');
      setAddress('');
      setNotes('');
      setStep('confirmed');

      if (waUrl) {
        setTimeout(() => {
          openExternalLink(waUrl);
        }, 120);
      }
    } catch {
      setErrorMsg('تعذر حفظ الطلب في قاعدة البيانات، يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="سلة التسوق"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0F2444] h-full flex flex-col border-r border-[#CBD5E1] dark:border-[#1E3A8A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#CBD5E1] dark:border-[#1E3A8A] flex items-center justify-between shrink-0">
          <h2 className="text-lg font-bold text-[#1E3A8A] dark:text-white">
            {step === 'cart'
              ? 'سلة المشتريات'
              : step === 'checkout'
              ? 'بيانات التوصيل وتأكيد الطلب'
              : 'تم تأكيد الطلب بنجاح'}
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            className="w-10 h-10 flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="إغلاق السلة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        {step === 'confirmed' && confirmedOrder ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="p-5 rounded-xl bg-[#EFF6FF] dark:bg-[#132B52] border border-[#BFDBFE] dark:border-[#2B4C8C]">
              <div className="flex items-center gap-2 text-[#1E3A8A] dark:text-[#93C5FD] font-bold mb-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {confirmedWhatsappUrl
                    ? 'تم تسجيل طلبك — اضغط الزر الأخضر لإرساله على واتساب'
                    : 'تم تسجيل طلبك بنجاح وسيتم التواصل معك'}
                </span>
              </div>
              <p className="text-sm text-[#334155] dark:text-[#CBD5E1]">
                رقم الطلب:{' '}
                <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                  {confirmedOrder.orderNumber}
                </span>
              </p>
              {confirmedWhatsappUrl && (
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1">
                  سيقوم فريق المبيعات بتأكيد الأسعار النهائية وموعد الشحن معك فوراً.
                </p>
              )}
            </div>

            {confirmedWhatsappUrl && (
              <a
                href={confirmedWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 px-5 bg-[#15803D] text-white rounded-xl text-sm font-bold hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 shadow-sm"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>إرسال الطلب الآن إلى واتساب المبيعات ({activeWhatsappPhone})</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleCopyOrder}
              className="w-full h-10 px-4 border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#334155] dark:text-[#E2E8F0] rounded-lg text-xs font-semibold hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? 'تم نسخ تفاصيل الطلب' : 'نسخ نص الطلب'}</span>
            </button>

            <div className="border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 space-y-3 bg-white dark:bg-[#132B52]/60">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">ملخص الطلب</h3>
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A8A]">
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.unit || idx}`}
                    className="py-2.5 flex items-center justify-between text-sm gap-3"
                  >
                    <p className="font-medium text-[#0F172A] dark:text-white">
                      {formatOrderItemLabel(item)}
                    </p>
                    <span className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      {item.sku}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A] text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                سيتم إبلاغك بالأسعار والإجمالي النهائي فور مراجعة الطلب مع فريق المبيعات.
              </div>
            </div>

            <button
              type="button"
              onClick={resetAndClose}
              className="w-full h-11 px-6 bg-[#1E3A8A] text-white rounded-lg text-sm font-semibold hover:bg-[#1D4ED8] cursor-pointer"
            >
              متابعة التسوق
            </button>
          </div>
        ) : resolvedItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <ShoppingBag className="w-10 h-10 text-[#94A3B8] mb-3" strokeWidth={1.5} />
            <p className="text-base font-semibold text-[#0F172A] dark:text-white mb-1">
              سلة المشتريات فارغة
            </p>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              تصفح وحدات الإضاءة والأدوات الكهربائية واختر بالقطعة أو الكرتونة.
            </p>
          </div>
        ) : step === 'cart' ? (
          <>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A8A]">
                {resolvedItems.map(({ product, quantity, unit }) => {
                  const out = isProductOutOfStock(product);
                  const maxQty =
                    unit === 'carton'
                      ? 99
                      : Math.max(1, Math.min(99, product.stock));
                  return (
                    <div key={`${product.id}-${unit}`} className="py-4 flex gap-4">
                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#E2E8F0] dark:bg-[#132B52] shrink-0 border border-[#CBD5E1] dark:border-[#1E3A8A]">
                        <ProductImage
                          src={product.imageUrl}
                          alt={product.name}
                          outOfStock={out}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white line-clamp-2">
                            {product.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id, unit)}
                            className="text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-1 cursor-pointer"
                            aria-label={`حذف ${product.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <div className="inline-grid grid-cols-2 gap-0.5 p-0.5 bg-[#F1F5F9] dark:bg-[#132B52] rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C]">
                            <button
                              type="button"
                              onClick={() => onChangeUnit(product.id, unit, 'piece')}
                              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                unit === 'piece'
                                  ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952]'
                                  : 'text-[#475569] dark:text-[#CBD5E1]'
                              }`}
                            >
                              قطعة
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeUnit(product.id, unit, 'carton')}
                              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                unit === 'carton'
                                  ? 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952]'
                                  : 'text-[#475569] dark:text-[#CBD5E1]'
                              }`}
                            >
                              كرتونة
                            </button>
                          </div>
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono">
                            {product.sku}
                          </span>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] overflow-hidden">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(product.id, unit, quantity - 1)}
                              className="w-9 h-9 flex items-center justify-center text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] cursor-pointer"
                              aria-label="إنقاص الكمية"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <CartQuantityInput
                              value={quantity}
                              max={maxQty}
                              disabled={out}
                              productName={product.name}
                              onCommit={(nextQty) => onUpdateQty(product.id, unit, nextQty)}
                            />
                            <button
                              type="button"
                              disabled={out || quantity >= maxQty}
                              onClick={() => onUpdateQty(product.id, unit, quantity + 1)}
                              className="w-9 h-9 flex items-center justify-center text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              aria-label="زيادة الكمية"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD] tabular-nums">
                            {quantity} {PURCHASE_UNIT_LABELS[unit]}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-5 sm:p-6 border-t border-[#CBD5E1] dark:border-[#1E3A8A] bg-[#F8FAFC] dark:bg-[#0B1E3D] space-y-3 shrink-0">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[#475569] dark:text-[#CBD5E1]">
                  <span>عدد الأصناف</span>
                  <span className="font-mono tabular-nums font-bold">
                    {resolvedItems.length} ({totalUnitsCount} وحدة)
                  </span>
                </div>
                <div className="flex justify-between text-[#1E3A8A] dark:text-[#93C5FD] font-semibold">
                  <span>الأسعار والإجمالي</span>
                  <span>يُحدّد عند تأكيد الطلب</span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="w-full h-11 px-5 bg-[#DC2626] text-white rounded-lg text-sm font-bold hover:bg-[#B91C1C] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {!isSignedIn && <Lock className="w-4 h-4 shrink-0" />}
                  <span>
                    {!isSignedIn
                      ? 'تسجيل الدخول لإتمام الطلب'
                      : instantWhatsappUrl
                      ? 'تأكيد الطلب وإرساله على واتساب'
                      : 'إتمام وتأكيد الطلب'}
                  </span>
                </button>
                {instantWhatsappUrl && (
                  <a
                    href={instantWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-11 px-5 bg-[#15803D] text-white rounded-lg text-sm font-semibold hover:bg-[#166534] transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>طلب تسعير سريع عبر واتساب المبيعات</span>
                  </a>
                )}
              </div>
            </div>
          </>
        ) : (
          <form
            noValidate
            onSubmit={handleCheckoutSubmit}
            className="flex-1 flex flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#450A0A]/60 border border-[#FECACA] dark:border-[#DC2626]/50 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  الاسم الكامل *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="مثال: أحمد محمود"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  رقم الهاتف للتواصل *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="010XXXXXXXX"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] font-mono border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  المحافظة / المدينة *
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="مثال: القاهرة — مدينة نصر"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  العنوان التفصيلي *
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="اسم الشارع، رقم العقار، الدور..."
                  className="w-full px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  ملاحظات إضافية (اختياري)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ميعاد مناسب للتسليم أو تفاصيل التركيب"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div className="p-3.5 rounded-lg bg-[#EFF6FF] dark:bg-[#132B52] border border-[#DBEAFE] dark:border-[#2B4C8C] text-xs text-[#1E3A8A] dark:text-[#BFDBFE]">
                عند الضغط على تأكيد وإرسال، يتم حفظ الطلب وإرسال الأصناف (بالقطعة أو الكرتونة) لواتساب المبيعات لتأكيد الأسعار والشحن.
              </div>
            </div>

            <div className="p-5 sm:p-6 border-t border-[#CBD5E1] dark:border-[#1E3A8A] bg-[#F8FAFC] dark:bg-[#0B1E3D] space-y-3 shrink-0">
              <div className="flex justify-between text-sm font-bold text-[#0F172A] dark:text-white">
                <span>إجمالي الأصناف المطلوبة</span>
                <span className="font-mono tabular-nums text-[#1E3A8A] dark:text-[#93C5FD]">
                  {resolvedItems.length} صنف ({totalUnitsCount} وحدة)
                </span>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setStep('cart');
                  }}
                  className="h-11 px-4 border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg text-sm font-semibold hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] cursor-pointer"
                >
                  رجوع
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 px-4 bg-[#15803D] text-white rounded-lg text-sm font-bold hover:bg-[#166534] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{submitting ? 'جاري التأكيد...' : 'تأكيد وإرسال للواتساب'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
