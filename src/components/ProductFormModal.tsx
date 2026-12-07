import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import {
  createProductDoc,
  isSafeImageUrl,
  updateProductDoc,
} from '../services/firestoreStore';
import type {
  CategoryItem,
  Product,
  ProductCategory,
  ProductPayload,
} from '../types';
import { clampDiscountPercent, formatPrice, PRESET_IMAGES } from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  categories: CategoryItem[];
  onClose: () => void;
  onSaved: (product: Product, isEdit: boolean) => void;
}

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const [name, setName] = useState(editingProduct?.name ?? '');
  const [sku, setSku] = useState(editingProduct?.sku ?? '');
  const [category, setCategory] = useState<ProductCategory>(
    editingProduct?.category && categories.some((c) => c.id === editingProduct.category)
      ? editingProduct.category
      : categories[0]?.id ?? 'general'
  );
  const [price, setPrice] = useState(
    editingProduct ? String(editingProduct.price) : ''
  );
  const [customerDiscountPercent, setCustomerDiscountPercent] = useState(
    editingProduct ? String(editingProduct.customerDiscountPercent ?? 0) : '0'
  );
  const [merchantPrice, setMerchantPrice] = useState(
    editingProduct && editingProduct.merchantPrice && editingProduct.merchantPrice > 0
      ? String(editingProduct.merchantPrice)
      : ''
  );
  const [merchantDiscountPercent, setMerchantDiscountPercent] = useState(
    editingProduct ? String(editingProduct.merchantDiscountPercent ?? 0) : '0'
  );
  const [stock, setStock] = useState(
    editingProduct ? String(editingProduct.stock) : '10'
  );
  const [markedOutOfStock, setMarkedOutOfStock] = useState(
    editingProduct ? editingProduct.markedOutOfStock || editingProduct.stock === 0 : false
  );
  const [specs, setSpecs] = useState(editingProduct?.specs ?? '');
  const [warranty, setWarranty] = useState(editingProduct?.warranty ?? 'ضمان سنتين');
  const [description, setDescription] = useState(editingProduct?.description ?? '');
  const [imageUrl, setImageUrl] = useState(
    editingProduct?.imageUrl ?? PRESET_IMAGES[0].url
  );
  const [featured, setFeatured] = useState(editingProduct?.featured ?? true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const compressImageToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ملف الصورة غير صالح.'));
        img.onload = () => {
          const maxDimensions = [640, 480, 360];
          const qualities = [0.76, 0.6, 0.45];
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('المتصفح لا يدعم ضغط الصور.'));
            return;
          }

          for (const maxDim of maxDimensions) {
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const width = Math.max(1, Math.round(img.width * scale));
            const height = Math.max(1, Math.round(img.height * scale));
            canvas.width = width;
            canvas.height = height;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);

            for (const q of qualities) {
              const webpUrl = canvas.toDataURL('image/webp', q);
              const candidate = webpUrl.startsWith('data:image/webp;base64,')
                ? webpUrl
                : canvas.toDataURL('image/jpeg', q);
              if (candidate.length <= 92_000) {
                resolve(candidate);
                return;
              }
            }
          }

          reject(new Error('حجم الصورة كبير جداً بعد الضغط، اختر صورة أصغر أو الصق رابط https://.'));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const mime = (file.type || '').toLowerCase();
    const hasImageExtension = /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name || '');
    if (!mime.startsWith('image/') && !hasImageExtension) {
      setErrorMsg('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WEBP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('حجم الصورة يجب ألا يتجاوز ١٥ ميجابايت.');
      return;
    }

    setErrorMsg('');
    setUploading(true);
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setImageUrl(compressedDataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تجهيز الصورة، يرجى المحاولة بصورة أخرى أو لصق رابط مباشر.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsedPrice = Number(price);
    const parsedCustomerDiscount = clampDiscountPercent(customerDiscountPercent);
    const parsedMerchantPrice = merchantPrice.trim() ? Number(merchantPrice) : 0;
    const parsedMerchantDiscount = clampDiscountPercent(merchantDiscountPercent);
    const parsedStock = markedOutOfStock ? 0 : Math.max(0, Math.floor(Number(stock) || 0));
    const trimmedName = name.trim();
    const trimmedImageUrl = imageUrl.trim();

    if (trimmedName.length < 2 || trimmedName.length > 140) {
      setErrorMsg('اسم المنتج يجب أن يكون بين حرفين و١٤٠ حرفاً.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 1_000_000) {
      setErrorMsg('يرجى إدخال سعر صحيح أكبر من صفر للعميل العادي.');
      return;
    }
    if (
      !Number.isFinite(parsedMerchantPrice) ||
      parsedMerchantPrice < 0 ||
      parsedMerchantPrice > 1_000_000
    ) {
      setErrorMsg('سعر التاجر يجب أن يكون صفراً أو رقماً موجباً حتى ١,٠٠٠,٠٠٠ ج.م.');
      return;
    }
    if (trimmedImageUrl && !isSafeImageUrl(trimmedImageUrl)) {
      setErrorMsg('رابط الصورة يجب أن يبدأ بـ https:// أو يكون من صور المعرض.');
      return;
    }

    const payload: ProductPayload = {
      name: trimmedName,
      sku: sku.trim().slice(0, 50),
      category,
      price: parsedPrice,
      customerDiscountPercent: parsedCustomerDiscount,
      merchantPrice: parsedMerchantPrice,
      merchantDiscountPercent: parsedMerchantDiscount,
      stock: parsedStock,
      markedOutOfStock: markedOutOfStock || parsedStock === 0,
      specs: specs.trim().slice(0, 160),
      warranty: warranty.trim().slice(0, 80) || 'ضمان سنة',
      description: description.trim().slice(0, 1000),
      imageUrl: trimmedImageUrl || PRESET_IMAGES[0].url,
      featured,
    };

    setSaving(true);
    try {
      const isEdit = Boolean(editingProduct);
      const saved = isEdit
        ? await updateProductDoc(
            editingProduct!.id,
            payload,
            categories,
            editingProduct!.createdAt
          )
        : await createProductDoc(payload, categories);
      onSaved(saved, isEdit);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'تعذر حفظ المنتج في قاعدة البيانات. تأكد من صلاحية حساب المدير.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#0F2444] rounded-2xl border border-[#CBD5E1] dark:border-[#1E3A8A] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#CBD5E1] dark:border-[#1E3A8A] flex items-center justify-between">
          <h2 id="product-form-title" className="text-lg font-bold text-[#1E3A8A] dark:text-white">
            {editingProduct ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد للمتجر'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#450A0A]/60 border border-[#FECACA] dark:border-[#DC2626]/50 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                اسم المنتج *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: كشاف ليد موجه 30 وات"
                className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                التصنيف *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              >
                {categories.length === 0 ? (
                  <option value="general">عام</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                كود المنتج (SKU)
              </label>
              <input
                type="text"
                maxLength={50}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="يُنشأ تلقائياً إذا تُرك فارغاً"
                className="w-full h-11 px-3.5 text-sm font-mono text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                سعر العميل العادي (ج.م) *
              </label>
              <input
                type="number"
                required
                min="1"
                max="1000000"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="1250"
                className="w-full h-11 px-3.5 text-sm font-mono tabular-nums text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                الكمية المتوفرة بالمخزون *
              </label>
              <input
                type="number"
                required
                min="0"
                max="100000"
                step="1"
                disabled={markedOutOfStock}
                value={markedOutOfStock ? '0' : stock}
                onChange={(e) => {
                  const val = e.target.value;
                  setStock(val);
                  if (Number(val) === 0) setMarkedOutOfStock(true);
                }}
                className="w-full h-11 px-3.5 text-sm font-mono tabular-nums text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] disabled:opacity-50 focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>
          </div>

          {/* Tiered Customer & Merchant Pricing & Discounts Box */}
          <div className="p-4 rounded-xl border border-[#BFDBFE] dark:border-[#2B4C8C] bg-[#EFF6FF]/60 dark:bg-[#132B52]/70 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                تسعير وخصومات العميل العادي والتاجر
              </h3>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                اترك سعر التاجر فارغاً ليستخدم السعر العادي مع خصم التاجر
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  خصم العميل العادي (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="0.5"
                  value={customerDiscountPercent}
                  onChange={(e) => setCustomerDiscountPercent(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-white dark:bg-[#0F2444]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  سعر التاجر الخاص (ج.م)
                </label>
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={merchantPrice}
                  onChange={(e) => setMerchantPrice(e.target.value)}
                  placeholder="اختياري (مثال: 1050)"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-white dark:bg-[#0F2444]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  خصم التاجر (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="0.5"
                  value={merchantDiscountPercent}
                  onChange={(e) => setMerchantDiscountPercent(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-white dark:bg-[#0F2444]"
                />
              </div>
            </div>

            {Number(price) > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#DBEAFE] dark:border-[#1E3A8A] text-xs">
                {(() => {
                  const retailBase = Math.max(0, Number(price) || 0);
                  const custDisc = clampDiscountPercent(customerDiscountPercent);
                  const custFinal =
                    Math.round(retailBase * (1 - custDisc / 100) * 100) / 100;
                  const merchBase =
                    Number(merchantPrice) > 0 ? Number(merchantPrice) : retailBase;
                  const merchDisc = clampDiscountPercent(merchantDiscountPercent);
                  const merchFinal =
                    Math.round(merchBase * (1 - merchDisc / 100) * 100) / 100;

                  return (
                    <>
                      <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] flex items-center justify-between">
                        <span className="text-[#475569] dark:text-[#CBD5E1]">
                          صافي العميل العادي:
                        </span>
                        <span className="font-mono font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                          {formatPrice(custFinal)}
                        </span>
                      </div>
                      <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F2444] border border-[#86EFAC] dark:border-[#16A34A]/50 flex items-center justify-between">
                        <span className="text-[#15803D] dark:text-[#86EFAC] font-semibold">
                          صافي التاجر المعتمد:
                        </span>
                        <span className="font-mono font-bold text-[#15803D] dark:text-[#4ADE80]">
                          {formatPrice(merchFinal)}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] cursor-pointer">
            <input
              type="checkbox"
              checked={markedOutOfStock}
              onChange={(e) => {
                const checked = e.target.checked;
                setMarkedOutOfStock(checked);
                if (!checked && Number(stock) === 0) {
                  setStock('5');
                }
              }}
              className="w-4 h-4 accent-[#DC2626]"
            />
            <div>
              <span className="text-sm font-semibold text-[#0F172A] dark:text-white block">
                تحديد المنتج كـ «الكمية منتهية»
              </span>
              <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                عند التفعيل سيظهر المنتج للعملاء بعبارة «الكمية منتهية» ولن يمكن إضافته للسلة.
              </span>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                المواصفات الفنية (القدرة / الجهد / اللون)
              </label>
              <input
                type="text"
                maxLength={160}
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="مثال: 24W · 3000K · IP65"
                className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                الضمان
              </label>
              <input
                type="text"
                maxLength={80}
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                placeholder="ضمان سنتين"
                className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              وصف المنتج
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اكتب تفاصيل الخامات والاستخدامات..."
              className="w-full px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
              صورة المنتج (رفع من جهازك أو رابط https:// أو من المعرض)
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
              <div className="sm:col-span-4 aspect-[4/3] rounded-lg overflow-hidden border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#E2E8F0] dark:bg-[#132B52]">
                <ProductImage
                  src={imageUrl}
                  alt={name || 'معاينة المنتج'}
                  outOfStock={markedOutOfStock}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="sm:col-span-8 space-y-3">
                {imageUrl.startsWith('data:image/') ? (
                  <div className="flex items-center justify-between gap-2 h-10 px-3 rounded-lg border border-[#86EFAC] dark:border-[#16A34A]/60 bg-[#F0FDF4] dark:bg-[#052E16]/60 text-xs font-semibold text-[#15803D] dark:text-[#86EFAC]">
                    <span>تم رفع وتجهيز الصورة من جهازك بنجاح</span>
                    <button
                      type="button"
                      onClick={() => setImageUrl(PRESET_IMAGES[0].url)}
                      className="text-[11px] underline text-[#DC2626] dark:text-[#FCA5A5] cursor-pointer"
                    >
                      إزالة
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    maxLength={600}
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="الصق رابط صورة مباشر https://..."
                    className="w-full h-10 px-3 text-xs font-mono text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                  />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] text-[11px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#FCA5A5]" />
                    <span>{uploading ? 'جاري تجهيز الصورة...' : 'رفع صورة من الجهاز'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                    أو اختر من صور الاستوديو الجاهزة:
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setImageUrl(preset.url)}
                        title={preset.label}
                        className={`aspect-square rounded-md overflow-hidden border-2 cursor-pointer ${
                          imageUrl === preset.url
                            ? 'border-[#DC2626]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="w-4 h-4 accent-[#1E3A8A]"
            />
            <span>تمييز المنتج في أعلى الكتالوج</span>
          </label>

          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#1E3A8A] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 text-sm font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E3A8A] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="h-11 px-6 text-sm font-semibold bg-[#1E3A8A] text-white rounded-lg hover:bg-[#DC2626] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving
                ? 'جاري الحفظ...'
                : editingProduct
                ? 'حفظ التعديلات'
                : 'إضافة المنتج للمتجر'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
