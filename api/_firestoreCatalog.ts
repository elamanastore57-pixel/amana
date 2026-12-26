// Live Firestore REST helper for Vercel serverless SEO & GEO endpoints
// Uses public read access already enabled by firestore.rules for categories & products.

export const PROJECT_ID = 'alamana-2f459';
export const DATABASE_ID = 'ai-studio-69fc1ea4-03ba-4116-8792-0058ca0c022c';
export const FIREBASE_WEB_API_KEY = [
  'AIzaSyAcoWVjP8',
  'hq621UECFNyltq',
  'SrRp40E_yq0',
].join('');

export interface CatalogCategory {
  id: string;
  name: string;
  createdAt: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  markedOutOfStock: boolean;
  specs: string;
  warranty: string;
  description: string;
  imageUrl: string;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogContact {
  id: string;
  label: string;
  description: string;
  phone: string;
  enableCall: boolean;
  enableWhatsapp: boolean;
  showFloating: boolean;
  isPrimarySales: boolean;
  sortOrder: number;
}

export const DEFAULT_CATALOG_CONTACTS: CatalogContact[] = [
  {
    id: 'contact-sales',
    label: 'المبيعات والطلبات الفورية',
    description: 'للاستفسار عن الأسعار، وتجهيز الطلبيات والمشاريع.',
    phone: '01063464342',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: true,
    isPrimarySales: true,
    sortOrder: 0,
  },
  {
    id: 'contact-support',
    label: 'خدمة العملاء ومتابعة الطلبات',
    description: 'لمتابعة الشحن، وتأكيد وصول الطلبات، وتعديلات السلة.',
    phone: '01021838479',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: false,
    isPrimarySales: false,
    sortOrder: 1,
  },
  {
    id: 'contact-complaints',
    label: 'الشكاوى والاستفسارات الفنية',
    description: 'للدعم الفني، والضمان، والاستبدال، والشكاوى.',
    phone: '01098454444',
    enableCall: true,
    enableWhatsapp: true,
    showFloating: false,
    isPrimarySales: false,
    sortOrder: 2,
  },
];

export interface HttpReqLike {
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
}

export interface HttpResLike {
  statusCode: number;
  setHeader: (name: string, value: string | number) => void;
  end: (body?: string | Buffer | Uint8Array) => void;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FirestoreDocEntry {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
  createTime?: string;
}

interface FirestoreRunQueryEntry {
  document?: FirestoreDocEntry;
}

function readString(fields: Record<string, FirestoreValue>, key: string): string {
  const val = fields[key]?.stringValue;
  return typeof val === 'string' ? val.trim() : '';
}

function readNumber(fields: Record<string, FirestoreValue>, key: string, fallback = 0): number {
  const entry = fields[key];
  if (!entry) return fallback;
  if (typeof entry.doubleValue === 'number' && Number.isFinite(entry.doubleValue)) {
    return entry.doubleValue;
  }
  if (typeof entry.integerValue === 'string') {
    const parsed = Number(entry.integerValue);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function readBoolean(fields: Record<string, FirestoreValue>, key: string, fallback = false): boolean {
  const val = fields[key]?.booleanValue;
  return typeof val === 'boolean' ? val : fallback;
}

export function getOriginFromRequest(req: HttpReqLike): string {
  const headers = req.headers ?? {};
  const rawProto = headers['x-forwarded-proto'];
  const rawHost = headers['x-forwarded-host'] ?? headers.host;
  const host =
    (Array.isArray(rawHost) ? rawHost[0] : rawHost)?.split(',')[0]?.trim() ||
    'amana-wheat-phi.vercel.app';
  const defaultProto =
    host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
  const proto =
    (Array.isArray(rawProto) ? rawProto[0] : rawProto)?.split(',')[0]?.trim() || defaultProto;
  const safeProto = proto === 'http' || proto === 'https' ? proto : defaultProto;
  return `${safeProto}://${host}`;
}

async function runCollectionQuery(
  collectionId: 'categories' | 'products' | 'contacts',
  limit = 1000
): Promise<{ ok: boolean; entries: FirestoreRunQueryEntry[] }> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:runQuery?key=${FIREBASE_WEB_API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit,
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, entries: [] };
    const data = (await res.json()) as FirestoreRunQueryEntry[];
    return { ok: true, entries: Array.isArray(data) ? data : [] };
  } catch {
    return { ok: false, entries: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublicSettingsInitialized(): Promise<{ ok: boolean; initialized: boolean }> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/settings/public?key=${FIREBASE_WEB_API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
    });
    if (res.status === 404) {
      return { ok: true, initialized: false };
    }
    if (!res.ok) {
      return { ok: false, initialized: false };
    }
    const doc = (await res.json()) as FirestoreDocEntry;
    const initialized = readBoolean(doc.fields ?? {}, 'contactsInitialized', false);
    return { ok: true, initialized };
  } catch {
    return { ok: false, initialized: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveCatalog(): Promise<{
  categories: CatalogCategory[];
  products: CatalogProduct[];
  contacts: CatalogContact[];
}> {
  const [catRes, prodRes, contactRes, settingsRes] = await Promise.all([
    runCollectionQuery('categories', 200),
    runCollectionQuery('products', 1000),
    runCollectionQuery('contacts', 100),
    fetchPublicSettingsInitialized(),
  ]);

  const categories: CatalogCategory[] = [];
  for (const entry of catRes.entries) {
    const doc = entry.document;
    if (!doc?.name || !doc.fields) continue;
    const id = doc.name.split('/').pop() || '';
    const name = readString(doc.fields, 'name');
    if (!id || !name) continue;
    categories.push({
      id,
      name,
      createdAt: readString(doc.fields, 'createdAt') || doc.createTime || new Date().toISOString(),
    });
  }

  const products: CatalogProduct[] = [];
  for (const entry of prodRes.entries) {
    const doc = entry.document;
    if (!doc?.name || !doc.fields) continue;
    const id = doc.name.split('/').pop() || '';
    const name = readString(doc.fields, 'name');
    if (!id || !name) continue;
    const stock = Math.max(0, Math.floor(readNumber(doc.fields, 'stock', 0)));
    const markedOut = readBoolean(doc.fields, 'markedOutOfStock', false);
    products.push({
      id,
      name,
      sku: readString(doc.fields, 'sku') || id,
      category: readString(doc.fields, 'category') || 'general',
      price: readNumber(doc.fields, 'price', 0),
      stock,
      markedOutOfStock: markedOut || stock <= 0,
      specs: readString(doc.fields, 'specs'),
      warranty: readString(doc.fields, 'warranty') || 'ضمان معتمد',
      description: readString(doc.fields, 'description'),
      imageUrl: readString(doc.fields, 'imageUrl'),
      featured: readBoolean(doc.fields, 'featured', false),
      createdAt: readString(doc.fields, 'createdAt') || doc.createTime || new Date().toISOString(),
      updatedAt: readString(doc.fields, 'updatedAt') || doc.updateTime || new Date().toISOString(),
    });
  }

  products.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const parsedContacts: CatalogContact[] = [];
  for (const entry of contactRes.entries) {
    const doc = entry.document;
    if (!doc?.name || !doc.fields) continue;
    const id = doc.name.split('/').pop() || '';
    const label = readString(doc.fields, 'label');
    const phone = readString(doc.fields, 'phone');
    if (!id || !label || !phone) continue;
    parsedContacts.push({
      id,
      label,
      description: readString(doc.fields, 'description'),
      phone,
      enableCall: readBoolean(doc.fields, 'enableCall', true),
      enableWhatsapp: readBoolean(doc.fields, 'enableWhatsapp', true),
      showFloating: readBoolean(doc.fields, 'showFloating', false),
      isPrimarySales: readBoolean(doc.fields, 'isPrimarySales', false),
      sortOrder: Math.max(0, Math.floor(readNumber(doc.fields, 'sortOrder', 0))),
    });
  }

  parsedContacts.sort((a, b) => a.sortOrder - b.sortOrder);

  const contacts =
    !contactRes.ok || (!settingsRes.initialized && parsedContacts.length === 0)
      ? DEFAULT_CATALOG_CONTACTS
      : parsedContacts;

  return { categories, products, contacts };
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{2,64}$/;

export async function fetchLiveProductById(productId: string): Promise<{
  product: CatalogProduct | null;
  categoryName: string;
}> {
  if (!VALID_DOC_ID_RE.test(productId)) {
    return { product: null, categoryName: 'أدوات كهربائية وإضاءة' };
  }

  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `${base}/products/${encodeURIComponent(productId)}?key=${FIREBASE_WEB_API_KEY}`,
      { method: 'GET', signal: controller.signal }
    );
    if (!res.ok) {
      return { product: null, categoryName: 'أدوات كهربائية وإضاءة' };
    }
    const doc = (await res.json()) as FirestoreDocEntry;
    if (!doc?.fields) {
      return { product: null, categoryName: 'أدوات كهربائية وإضاءة' };
    }
    const name = readString(doc.fields, 'name');
    if (!name) {
      return { product: null, categoryName: 'أدوات كهربائية وإضاءة' };
    }
    const stock = Math.max(0, Math.floor(readNumber(doc.fields, 'stock', 0)));
    const markedOut = readBoolean(doc.fields, 'markedOutOfStock', false);
    const categoryId = readString(doc.fields, 'category') || 'general';
    const product: CatalogProduct = {
      id: productId,
      name,
      sku: readString(doc.fields, 'sku') || productId,
      category: categoryId,
      price: readNumber(doc.fields, 'price', 0),
      stock,
      markedOutOfStock: markedOut || stock <= 0,
      specs: readString(doc.fields, 'specs'),
      warranty: readString(doc.fields, 'warranty') || 'ضمان معتمد',
      description: readString(doc.fields, 'description'),
      imageUrl: readString(doc.fields, 'imageUrl'),
      featured: readBoolean(doc.fields, 'featured', false),
      createdAt: readString(doc.fields, 'createdAt') || doc.createTime || new Date().toISOString(),
      updatedAt: readString(doc.fields, 'updatedAt') || doc.updateTime || new Date().toISOString(),
    };

    let categoryName = 'أدوات كهربائية وإضاءة';
    if (VALID_DOC_ID_RE.test(categoryId)) {
      try {
        const catRes = await fetch(
          `${base}/categories/${encodeURIComponent(categoryId)}?key=${FIREBASE_WEB_API_KEY}`,
          { method: 'GET', signal: controller.signal }
        );
        if (catRes.ok) {
          const catDoc = (await catRes.json()) as FirestoreDocEntry;
          const resolvedName = readString(catDoc.fields ?? {}, 'name');
          if (resolvedName) categoryName = resolvedName;
        }
      } catch {
        // fallback category name
      }
    }

    return { product, categoryName };
  } catch {
    return { product: null, categoryName: 'أدوات كهربائية وإضاءة' };
  } finally {
    clearTimeout(timer);
  }
}

