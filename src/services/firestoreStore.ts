import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  CategoryItem,
  MerchantStatus,
  Order,
  OrderItem,
  OrderStatus,
  PriceTier,
  Product,
  ProductPayload,
  PurchaseUnit,
  StoreContact,
  StoreContactPayload,
  UserProfile,
  UserRole,
} from '../types';
import {
  DEFAULT_STORE_CONTACTS,
  PURCHASE_UNIT_LABELS,
  clampDiscountPercent,
  normalizePhoneInput,
  resolveOrderItemUnit,
  resolveProductPricing,
  stripOrderItemUnitSuffix,
} from '../utils/format';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const SAFE_IMAGE_PATTERN = /^(https?:\/\/|\/src\/assets\/images\/|\/uploads\/).*/;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

export function isValidDocId(id: string): boolean {
  return id.length >= 2 && id.length <= 64 && ID_PATTERN.test(id);
}

export function isSafeImageUrl(url: string): boolean {
  if (!url || url.length < 5 || url.includes('..')) return false;
  if (url.startsWith('data:image/')) {
    return url.length <= 100_000 && SAFE_DATA_IMAGE_PATTERN.test(url);
  }
  return url.length <= 600 && SAFE_IMAGE_PATTERN.test(url);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function subscribeCategories(
  onData: (categories: CategoryItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CategoryItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : '',
          createdAt: timestampToIso(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export function subscribeProducts(
  onData: (products: Product[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'products';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Product[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          name: typeof data.name === 'string' ? data.name : '',
          sku: typeof data.sku === 'string' ? data.sku : '',
          category: typeof data.category === 'string' ? data.category : 'general',
          price: Number(data.price) || 0,
          customerDiscountPercent: clampDiscountPercent(data.customerDiscountPercent),
          merchantPrice:
            Number.isFinite(Number(data.merchantPrice)) && Number(data.merchantPrice) > 0
              ? Math.round(Number(data.merchantPrice) * 100) / 100
              : 0,
          merchantDiscountPercent: clampDiscountPercent(data.merchantDiscountPercent),
          stock: Math.max(0, Math.floor(Number(data.stock) || 0)),
          markedOutOfStock: Boolean(data.markedOutOfStock),
          specs: typeof data.specs === 'string' ? data.specs : '',
          warranty: typeof data.warranty === 'string' ? data.warranty : 'ضمان سنة',
          description: typeof data.description === 'string' ? data.description : '',
          imageUrl:
            typeof data.imageUrl === 'string'
              ? data.imageUrl
              : '/src/assets/images/product_pendant_lamp_1796402375461.jpg',
          featured: Boolean(data.featured),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

function mapOrderDoc(d: { id: string; data: () => Record<string, unknown> }): Order {
  const data = d.data();
  return {
    id: typeof data.id === 'string' ? data.id : d.id,
    orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : d.id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    priceTier:
      data.priceTier === 'merchant' || data.priceTier === 'customer'
        ? data.priceTier
        : undefined,
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    address: typeof data.address === 'string' ? data.address : '',
    city: typeof data.city === 'string' ? data.city : '',
    notes: typeof data.notes === 'string' ? data.notes : '',
    items: Array.isArray(data.items)
      ? (data.items as OrderItem[]).map((item) => ({
          ...item,
          unit: resolveOrderItemUnit(item),
        }))
      : [],
    subtotal: Number(data.subtotal) || 0,
    shippingFee: Number(data.shippingFee) || 60,
    total: Number(data.total) || 0,
    status: (data.status as OrderStatus) || 'pending',
    createdAt: timestampToIso(data.createdAt),
  };
}

export function subscribeOrders(
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Order[] = snapshot.docs.map((d) => mapOrderDoc(d));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export function subscribeUserOrders(
  uid: string,
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanUid = sanitizeText(uid, 64);
  if (!isValidDocId(cleanUid)) {
    onData([]);
    return () => {};
  }
  const path = 'orders';
  const q = query(
    collection(db, path),
    where('userId', '==', cleanUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Order[] = snapshot.docs
        .map((d) => mapOrderDoc(d))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export function subscribeContacts(
  onData: (contacts: StoreContact[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'contacts';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: StoreContact[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          label: typeof data.label === 'string' ? data.label : '',
          description: typeof data.description === 'string' ? data.description : '',
          phone: typeof data.phone === 'string' ? data.phone : '',
          enableCall: Boolean(data.enableCall),
          enableWhatsapp: Boolean(data.enableWhatsapp),
          showFloating: Boolean(data.showFloating),
          isPrimarySales: Boolean(data.isPrimarySales),
          sortOrder: Number.isFinite(Number(data.sortOrder))
            ? Math.max(0, Math.floor(Number(data.sortOrder)))
            : 0,
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      items.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export function subscribePublicSettings(
  onData: (settings: { contactsInitialized: boolean }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'settings/public';
  return onSnapshot(
    doc(db, 'settings', 'public'),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData({ contactsInitialized: false });
        return;
      }
      const data = snapshot.data();
      onData({
        contactsInitialized: Boolean(data?.contactsInitialized),
      });
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export async function createCategory(name: string): Promise<CategoryItem> {
  const cleanName = sanitizeText(name, 60);
  if (cleanName.length < 2) {
    throw new Error('اسم التصنيف يجب أن يكون حرفين على الأقل.');
  }
  const id = `cat-${crypto.randomUUID().slice(0, 8)}`;
  const path = `categories/${id}`;
  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      name: cleanName,
      createdAt: serverTimestamp(),
    });
    return { id, name: cleanName, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategoryDoc(
  categoryId: string,
  name: string
): Promise<void> {
  const id = sanitizeText(categoryId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف التصنيف غير صالح.');
  }
  const cleanName = sanitizeText(name, 60);
  if (cleanName.length < 2) {
    throw new Error('اسم التصنيف يجب أن يكون حرفين على الأقل.');
  }
  const path = `categories/${id}`;
  try {
    await updateDoc(doc(db, 'categories', id), {
      name: cleanName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryDoc(categoryId: string): Promise<void> {
  const id = sanitizeText(categoryId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف التصنيف غير صالح.');
  }
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function normalizeProductPayload(
  payload: ProductPayload,
  categories: CategoryItem[]
): ProductPayload {
  const name = sanitizeText(payload.name, 140);
  const sku =
    sanitizeText(payload.sku, 50) ||
    `AM-${Math.floor(1000 + Math.random() * 9000)}`;
  const rawCategory = sanitizeText(payload.category, 64);
  const category =
    categories.some((c) => c.id === rawCategory)
      ? rawCategory
      : categories[0]?.id ?? 'general';
  const price = Math.round(Number(payload.price) * 100) / 100;
  const customerDiscountPercent = clampDiscountPercent(payload.customerDiscountPercent);
  const rawMerchantPrice = Number(payload.merchantPrice);
  const merchantPrice =
    Number.isFinite(rawMerchantPrice) && rawMerchantPrice > 0
      ? Math.round(rawMerchantPrice * 100) / 100
      : 0;
  const merchantDiscountPercent = clampDiscountPercent(payload.merchantDiscountPercent);

  const stock = payload.markedOutOfStock
    ? 0
    : Math.max(0, Math.min(100000, Math.floor(Number(payload.stock) || 0)));
  const markedOutOfStock = Boolean(payload.markedOutOfStock) || stock === 0;
  const specs = sanitizeText(payload.specs, 160);
  const warranty = sanitizeText(payload.warranty, 80) || 'ضمان سنة';
  const description = sanitizeText(payload.description, 1000);
  const rawImg = sanitizeText(payload.imageUrl, 100_000);
  const imageUrl =
    rawImg || '/src/assets/images/product_pendant_lamp_1796402375461.jpg';

  if (name.length < 2) {
    throw new Error('اسم المنتج يجب أن يكون حرفين على الأقل.');
  }
  if (!isValidDocId(category)) {
    throw new Error('التصنيف المختار غير صالح.');
  }
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
    throw new Error('سعر العميل العادي يجب أن يكون رقماً موجباً صالحاً.');
  }
  if (merchantPrice > 1_000_000) {
    throw new Error('سعر التاجر يجب ألا يتجاوز ١,٠٠٠,٠٠٠ ج.م.');
  }
  if (!isSafeImageUrl(imageUrl)) {
    throw new Error('رابط الصورة غير صالح. استخدم رابط https://... أو صورة من الاستوديو.');
  }

  return {
    name,
    sku,
    category,
    price,
    customerDiscountPercent,
    merchantPrice,
    merchantDiscountPercent,
    stock,
    markedOutOfStock,
    specs,
    warranty,
    description,
    imageUrl,
    featured: Boolean(payload.featured),
  };
}

export async function createProductDoc(
  payload: ProductPayload,
  categories: CategoryItem[]
): Promise<Product> {
  const clean = normalizeProductPayload(payload, categories);
  const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
  const path = `products/${id}`;
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'products', id), {
      id,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ...clean,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductDoc(
  productId: string,
  payload: ProductPayload,
  categories: CategoryItem[],
  existingCreatedAt: string
): Promise<Product> {
  const id = sanitizeText(productId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف المنتج غير صالح.');
  }
  const clean = normalizeProductPayload(payload, categories);
  const path = `products/${id}`;
  try {
    await updateDoc(doc(db, 'products', id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ...clean,
      createdAt: existingCreatedAt,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductStockDoc(
  product: Product,
  stock: number,
  markedOutOfStock: boolean
): Promise<void> {
  const nextStock = markedOutOfStock
    ? 0
    : Math.max(0, Math.min(100000, Math.floor(stock)));
  const nextOut = markedOutOfStock || nextStock === 0;
  const path = `products/${product.id}`;
  try {
    await updateDoc(doc(db, 'products', product.id), {
      stock: nextStock,
      markedOutOfStock: nextOut,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  const id = sanitizeText(productId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف المنتج غير صالح.');
  }
  const path = `products/${id}`;
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllProductsBatch(products: Product[]): Promise<void> {
  if (products.length === 0) return;
  const path = 'products';
  try {
    const batch = writeBatch(db);
    for (const p of products) {
      if (isValidDocId(p.id)) {
        batch.delete(doc(db, 'products', p.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function applyBulkDiscountsBatch(
  products: Product[],
  discounts: {
    customerDiscountPercent?: number;
    merchantDiscountPercent?: number;
  }
): Promise<number> {
  const validProducts = products.filter((p) => isValidDocId(p.id));
  if (validProducts.length === 0) return 0;

  const hasCustomer = typeof discounts.customerDiscountPercent === 'number';
  const hasMerchant = typeof discounts.merchantDiscountPercent === 'number';
  if (!hasCustomer && !hasMerchant) return 0;

  const nextCustomer = hasCustomer
    ? clampDiscountPercent(discounts.customerDiscountPercent)
    : undefined;
  const nextMerchant = hasMerchant
    ? clampDiscountPercent(discounts.merchantDiscountPercent)
    : undefined;

  const path = 'products';
  try {
    let updated = 0;
    for (let i = 0; i < validProducts.length; i += 400) {
      const chunk = validProducts.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const p of chunk) {
        const updatePayload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (nextCustomer !== undefined) {
          updatePayload.customerDiscountPercent = nextCustomer;
        }
        if (nextMerchant !== undefined) {
          updatePayload.merchantDiscountPercent = nextMerchant;
        }
        batch.update(doc(db, 'products', p.id), updatePayload);
        updated += 1;
      }
      await batch.commit();
    }
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createOrderDoc(input: {
  userId?: string;
  priceTier?: PriceTier;
  isApprovedMerchant?: boolean;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  items: { product: Product; quantity: number; unit: PurchaseUnit }[];
}): Promise<Order> {
  const customerName = sanitizeText(input.customerName, 100);
  const phone = sanitizeText(input.phone, 30);
  const city = sanitizeText(input.city, 60);
  const address = sanitizeText(input.address, 240);
  const notes = sanitizeText(input.notes, 300);
  const cleanUserId = input.userId ? sanitizeText(input.userId, 64) : '';
  const safeUserId = isValidDocId(cleanUserId) ? cleanUserId : '';
  const priceTier: PriceTier =
    input.isApprovedMerchant && input.priceTier === 'merchant' ? 'merchant' : 'customer';

  const firestoreItems = input.items.slice(0, 30).map(({ product, quantity, unit }) => {
    const safeUnit: PurchaseUnit = unit === 'carton' ? 'carton' : 'piece';
    const unitSuffix = ` (${PURCHASE_UNIT_LABELS[safeUnit]})`;
    const baseName = stripOrderItemUnitSuffix(sanitizeText(product.name, 140));
    const maxBaseLen = 140 - unitSuffix.length;
    const truncatedName =
      baseName.length > maxBaseLen ? baseName.slice(0, maxBaseLen).trim() : baseName;
    const pricing = resolveProductPricing(product, Boolean(input.isApprovedMerchant));
    return {
      productId: sanitizeText(product.id, 64),
      name: `${truncatedName}${unitSuffix}`,
      sku: sanitizeText(product.sku, 50) || 'SKU',
      price: pricing.finalPrice,
      quantity: Math.max(1, Math.min(99, Math.floor(quantity))),
    };
  });

  if (firestoreItems.length === 0) {
    throw new Error('سلة المشتريات فارغة.');
  }

  const subtotal =
    Math.round(
      firestoreItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
    ) / 100;
  const shippingFee = 60;
  const total = subtotal + shippingFee;

  const id = `ord-${crypto.randomUUID().slice(0, 8)}`;
  const orderNumber = `AM-${Math.floor(10000 + Math.random() * 90000)}`;
  const path = `orders/${id}`;

  const returnItems: OrderItem[] = firestoreItems.map((item, idx) => ({
    ...item,
    unit: input.items[idx]?.unit === 'carton' ? 'carton' : 'piece',
  }));

  try {
    await setDoc(doc(db, 'orders', id), {
      id,
      orderNumber,
      userId: safeUserId,
      priceTier,
      customerName,
      phone,
      address,
      city,
      notes,
      items: firestoreItems,
      subtotal,
      shippingFee,
      total,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    return {
      id,
      orderNumber,
      userId: safeUserId || undefined,
      priceTier,
      customerName,
      phone,
      address,
      city,
      notes,
      items: returnItems,
      subtotal,
      shippingFee,
      total,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusDoc(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const id = sanitizeText(orderId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف الطلب غير صالح.');
  }
  const path = `orders/${id}`;
  try {
    await updateDoc(doc(db, 'orders', id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function importCatalogToFirestore(
  categories: CategoryItem[],
  products: Product[]
): Promise<{ importedCategories: number; importedProducts: number }> {
  const validCats: CategoryItem[] = [];
  for (const cat of categories) {
    const id = sanitizeText(cat.id, 64);
    const name = sanitizeText(cat.name, 60);
    if (isValidDocId(id) && name.length >= 2) {
      validCats.push({ id, name, createdAt: cat.createdAt });
    }
  }

  try {
    const catBatch = writeBatch(db);
    for (const cat of validCats) {
      catBatch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        createdAt: serverTimestamp(),
      });
    }
    if (validCats.length > 0) {
      await catBatch.commit();
    }

    const catIds = new Set(validCats.map((c) => c.id));
    const prodBatch = writeBatch(db);
    let prodCount = 0;

    for (const p of products) {
      const id = sanitizeText(p.id, 64);
      const name = sanitizeText(p.name, 140);
      const sku = sanitizeText(p.sku, 50) || 'AM-100';
      const category = catIds.has(p.category)
        ? p.category
        : validCats[0]?.id ?? 'general';
      const price = Math.round(Number(p.price) * 100) / 100;
      const stock = p.markedOutOfStock
        ? 0
        : Math.max(0, Math.min(100000, Math.floor(Number(p.stock) || 0)));
      const imageUrl = isSafeImageUrl(p.imageUrl)
        ? p.imageUrl
        : '/src/assets/images/product_pendant_lamp_1796402375461.jpg';

      if (!isValidDocId(id) || name.length < 2 || !Number.isFinite(price) || price <= 0) {
        continue;
      }

      prodBatch.set(doc(db, 'products', id), {
        id,
        name,
        sku,
        category,
        price,
        customerDiscountPercent: clampDiscountPercent(p.customerDiscountPercent),
        merchantPrice:
          Number.isFinite(Number(p.merchantPrice)) && Number(p.merchantPrice) > 0
            ? Math.round(Number(p.merchantPrice) * 100) / 100
            : 0,
        merchantDiscountPercent: clampDiscountPercent(p.merchantDiscountPercent),
        stock,
        markedOutOfStock: Boolean(p.markedOutOfStock) || stock === 0,
        specs: sanitizeText(p.specs, 160),
        warranty: sanitizeText(p.warranty, 80) || 'ضمان سنة',
        description: sanitizeText(p.description, 1000),
        imageUrl,
        featured: Boolean(p.featured),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      prodCount += 1;
    }

    if (prodCount > 0) {
      await prodBatch.commit();
    }

    return { importedCategories: validCats.length, importedProducts: prodCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

const PHONE_RULE_PATTERN = /^[0-9+()\s-]+$/;

function normalizeContactPayload(payload: StoreContactPayload): StoreContactPayload {
  const label = sanitizeText(payload.label, 60);
  const description = sanitizeText(payload.description, 180);
  const phone = normalizePhoneInput(payload.phone);
  const digits = phone.replace(/\D/g, '');
  const enableCall = Boolean(payload.enableCall);
  const enableWhatsapp = Boolean(payload.enableWhatsapp);
  const showFloating = Boolean(payload.showFloating);
  const isPrimarySales = Boolean(payload.isPrimarySales);
  const sortOrder = Math.max(0, Math.min(1000, Math.floor(Number(payload.sortOrder) || 0)));

  if (label.length < 2) {
    throw new Error('اسم القسم أو التسمية يجب أن يكون حرفين على الأقل.');
  }
  if (phone.length < 5 || digits.length < 5 || !PHONE_RULE_PATTERN.test(phone)) {
    throw new Error('يرجى إدخال رقم هاتف صحيح (٥ أرقام على الأقل).');
  }
  if (!enableCall && !enableWhatsapp) {
    throw new Error('يجب تفعيل خيار واحد على الأقل (الاتصال الهاتفي أو الواتساب).');
  }

  return {
    label,
    description,
    phone,
    enableCall,
    enableWhatsapp,
    showFloating,
    isPrimarySales,
    sortOrder,
  };
}

export async function createContactDoc(
  payload: StoreContactPayload,
  context: { existingContacts: StoreContact[]; contactsInitialized: boolean }
): Promise<StoreContact> {
  const clean = normalizeContactPayload(payload);
  const id = `cnt-${crypto.randomUUID().slice(0, 8)}`;
  const path = `contacts/${id}`;
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    const shouldSeedDefaults =
      !context.contactsInitialized && context.existingContacts.length === 0;

    if (shouldSeedDefaults) {
      for (const def of DEFAULT_STORE_CONTACTS) {
        batch.set(doc(db, 'contacts', def.id), {
          id: def.id,
          label: def.label,
          description: def.description,
          phone: def.phone,
          enableCall: def.enableCall,
          enableWhatsapp: def.enableWhatsapp,
          showFloating: def.showFloating,
          isPrimarySales: clean.isPrimarySales ? false : def.isPrimarySales,
          sortOrder: def.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (clean.isPrimarySales) {
      for (const existing of context.existingContacts) {
        if (existing.isPrimarySales) {
          batch.update(doc(db, 'contacts', existing.id), {
            isPrimarySales: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.set(doc(db, 'settings', 'public'), {
      contactsInitialized: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'contacts', id), {
      id,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      id,
      ...clean,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateContactDoc(
  contactId: string,
  payload: StoreContactPayload,
  context: { existingContacts: StoreContact[]; contactsInitialized: boolean }
): Promise<void> {
  const id = sanitizeText(contactId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف رقم التواصل غير صالح.');
  }
  const clean = normalizeContactPayload(payload);
  const path = `contacts/${id}`;

  try {
    const batch = writeBatch(db);
    const shouldSeedDefaults =
      !context.contactsInitialized && context.existingContacts.length === 0;

    if (shouldSeedDefaults) {
      let matched = false;
      for (const def of DEFAULT_STORE_CONTACTS) {
        if (def.id === id) {
          matched = true;
          batch.set(doc(db, 'contacts', id), {
            id,
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'contacts', def.id), {
            id: def.id,
            label: def.label,
            description: def.description,
            phone: def.phone,
            enableCall: def.enableCall,
            enableWhatsapp: def.enableWhatsapp,
            showFloating: def.showFloating,
            isPrimarySales: clean.isPrimarySales ? false : def.isPrimarySales,
            sortOrder: def.sortOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (!matched) {
        batch.set(doc(db, 'contacts', id), {
          id,
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      if (clean.isPrimarySales) {
        for (const existing of context.existingContacts) {
          if (existing.id !== id && existing.isPrimarySales) {
            batch.update(doc(db, 'contacts', existing.id), {
              isPrimarySales: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      batch.update(doc(db, 'contacts', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'settings', 'public'), {
      contactsInitialized: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteContactDoc(
  contactId: string,
  context: { existingContacts: StoreContact[]; contactsInitialized: boolean }
): Promise<void> {
  const id = sanitizeText(contactId, 64);
  if (!isValidDocId(id)) {
    throw new Error('معرّف رقم التواصل غير صالح.');
  }
  const path = `contacts/${id}`;

  try {
    const batch = writeBatch(db);
    const shouldSeedOthers =
      !context.contactsInitialized && context.existingContacts.length === 0;

    if (shouldSeedOthers) {
      for (const def of DEFAULT_STORE_CONTACTS) {
        if (def.id === id) continue;
        batch.set(doc(db, 'contacts', def.id), {
          id: def.id,
          label: def.label,
          description: def.description,
          phone: def.phone,
          enableCall: def.enableCall,
          enableWhatsapp: def.enableWhatsapp,
          showFloating: def.showFloating,
          isPrimarySales: def.isPrimarySales,
          sortOrder: def.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.delete(doc(db, 'contacts', id));
    }

    batch.set(doc(db, 'settings', 'public'), {
      contactsInitialized: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function restoreDefaultContactsBatch(
  existingContacts: StoreContact[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const defaultIds = new Set(DEFAULT_STORE_CONTACTS.map((d) => d.id));
    for (const existing of existingContacts) {
      if (!defaultIds.has(existing.id) && isValidDocId(existing.id)) {
        batch.delete(doc(db, 'contacts', existing.id));
      }
    }
    for (const def of DEFAULT_STORE_CONTACTS) {
      batch.set(doc(db, 'contacts', def.id), {
        id: def.id,
        label: def.label,
        description: def.description,
        phone: def.phone,
        enableCall: def.enableCall,
        enableWhatsapp: def.enableWhatsapp,
        showFloating: def.showFloating,
        isPrimarySales: def.isPrimarySales,
        sortOrder: def.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'settings', 'public'), {
      contactsInitialized: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'contacts');
  }
}

function mapUserProfileDoc(
  id: string,
  data: Record<string, unknown>
): UserProfile {
  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : 'عميل الأمانة',
    phone: typeof data.phone === 'string' ? data.phone : '',
    city: typeof data.city === 'string' ? data.city : '',
    address: typeof data.address === 'string' ? data.address : '',
    companyName: typeof data.companyName === 'string' ? data.companyName : '',
    role: data.role === 'merchant' ? 'merchant' : 'customer',
    requestedRole: data.requestedRole === 'merchant' ? 'merchant' : 'customer',
    merchantStatus:
      data.merchantStatus === 'pending' ||
      data.merchantStatus === 'approved' ||
      data.merchantStatus === 'rejected'
        ? data.merchantStatus
        : 'none',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanUid = sanitizeText(uid, 64);
  if (!isValidDocId(cleanUid)) {
    onData(null);
    return () => {};
  }
  const path = `users/${cleanUid}`;
  return onSnapshot(
    doc(db, 'users', cleanUid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(mapUserProfileDoc(snapshot.id, snapshot.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export async function ensureUserProfileOnAuth(input: {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  companyName?: string;
  requestedRole?: UserRole;
}): Promise<UserProfile> {
  const cleanUid = sanitizeText(input.uid, 64);
  if (!isValidDocId(cleanUid)) {
    throw new Error('معرّف المستخدم غير صالح.');
  }
  const path = `users/${cleanUid}`;
  const ref = doc(db, 'users', cleanUid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapUserProfileDoc(snap.id, snap.data() as Record<string, unknown>);
    }

    const email = sanitizeText(input.email, 120);
    const rawName = sanitizeText(input.displayName, 80);
    const displayName = rawName.length >= 2 ? rawName : 'عميل الأمانة';
    const phone = normalizePhoneInput(input.phone ?? '');
    const companyName = sanitizeText(input.companyName ?? '', 100);
    const requestedRole: UserRole =
      input.requestedRole === 'merchant' ? 'merchant' : 'customer';
    const merchantStatus: MerchantStatus =
      requestedRole === 'merchant' ? 'pending' : 'none';
    const nowIso = new Date().toISOString();

    await setDoc(ref, {
      uid: cleanUid,
      email,
      displayName,
      phone,
      city: '',
      address: '',
      companyName,
      role: 'customer',
      requestedRole,
      merchantStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: cleanUid,
      email,
      displayName,
      phone,
      city: '',
      address: '',
      companyName,
      role: 'customer',
      requestedRole,
      merchantStatus,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnUserProfile(
  uid: string,
  currentProfile: UserProfile,
  patch: {
    displayName?: string;
    phone?: string;
    city?: string;
    address?: string;
    companyName?: string;
    requestedRole?: UserRole;
  }
): Promise<void> {
  const cleanUid = sanitizeText(uid, 64);
  if (!isValidDocId(cleanUid)) {
    throw new Error('معرّف المستخدم غير صالح.');
  }

  const displayName = sanitizeText(
    patch.displayName ?? currentProfile.displayName,
    80
  );
  if (displayName.length < 2) {
    throw new Error('الاسم يجب أن يكون حرفين على الأقل.');
  }

  const phone = normalizePhoneInput(patch.phone ?? currentProfile.phone);
  if (phone && !PHONE_RULE_PATTERN.test(phone)) {
    throw new Error('صيغة رقم الهاتف غير صحيحة.');
  }

  const city = sanitizeText(patch.city ?? currentProfile.city, 60);
  const address = sanitizeText(patch.address ?? currentProfile.address, 240);
  const companyName = sanitizeText(
    patch.companyName ?? currentProfile.companyName,
    100
  );

  let requestedRole: UserRole = currentProfile.requestedRole;
  let merchantStatus: MerchantStatus = currentProfile.merchantStatus;

  if (patch.requestedRole && patch.requestedRole !== currentProfile.requestedRole) {
    if (patch.requestedRole === 'merchant' && currentProfile.role !== 'merchant') {
      requestedRole = 'merchant';
      merchantStatus = 'pending';
    } else if (
      patch.requestedRole === 'customer' &&
      currentProfile.role === 'customer'
    ) {
      requestedRole = 'customer';
      merchantStatus = 'none';
    }
  }

  const path = `users/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'users', cleanUid), {
      displayName,
      phone,
      city,
      address,
      companyName,
      requestedRole,
      merchantStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAllUsersForAdmin(
  onData: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'users';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapUserProfileDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const aPending = a.merchantStatus === 'pending' ? 0 : 1;
        const bPending = b.merchantStatus === 'pending' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged with structured context
      }
    }
  );
}

export async function adminUpdateUserRole(
  uid: string,
  role: UserRole,
  merchantStatus: MerchantStatus
): Promise<void> {
  const cleanUid = sanitizeText(uid, 64);
  if (!isValidDocId(cleanUid)) {
    throw new Error('معرّف الحساب غير صالح.');
  }
  const path = `users/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'users', cleanUid), {
      role,
      merchantStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}


