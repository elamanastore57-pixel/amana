import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Database,
  Edit3,
  FolderPlus,
  KeyRound,
  LogOut,
  MessageCircle,
  Minus,
  Percent,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../firebase';
import { auth, googleProvider, signInWithPopup, signOut } from '../firebaseAuth';
import {
  adminUpdateUserRole,
  applyBulkDiscountsBatch,
  clearAllProductsBatch,
  createCategory,
  createContactDoc,
  deleteCategoryDoc,
  deleteContactDoc,
  deleteProductDoc,
  importCatalogToFirestore,
  restoreDefaultContactsBatch,
  subscribeAllUsersForAdmin,
  subscribeOrders,
  updateCategoryDoc,
  updateContactDoc,
  updateOrderStatusDoc,
  updateProductStockDoc,
} from '../services/firestoreStore';
import {
  ORDER_STATUS_LABELS,
  type CategoryItem,
  type MerchantStatus,
  type Order,
  type OrderStatus,
  type Product,
  type StoreContact,
  type StoreContactPayload,
  type UserProfile,
  type UserRole,
} from '../types';
import {
  clampDiscountPercent,
  formatOrderItemLabel,
  formatPrice,
  getCategoryName,
  isProductOutOfStock,
  resolveProductPricing,
} from '../utils/format';
import { FacebookSharePanel } from './FacebookSharePanel';
import { ProductFormModal } from './ProductFormModal';
import { ProductImage } from './ProductImage';

interface AdminDashboardProps {
  products: Product[];
  categories: CategoryItem[];
  contacts: StoreContact[];
  rawFirestoreContacts: StoreContact[];
  contactsInitialized: boolean;
  authReady: boolean;
  isAdminAuthenticated: boolean;
  adminEmail: string | null;
  onBackToStore: () => void;
}

const DEFAULT_STARTER_CATEGORIES: CategoryItem[] = [
  { id: 'modern-lighting', name: 'إضاءة حديثة', createdAt: new Date().toISOString() },
  { id: 'electrical-tools', name: 'أدوات كهربائية', createdAt: new Date().toISOString() },
  { id: 'smart-switches', name: 'مفاتيح وأفياش ذكية', createdAt: new Date().toISOString() },
  { id: 'outdoor-lighting', name: 'إضاءة خارجية', createdAt: new Date().toISOString() },
];

const DEFAULT_STARTER_PRODUCTS: Product[] = [
  {
    id: 'prod-led-ring-01',
    name: 'ثريا حلقات LED معمارية نحاس مطفي',
    sku: 'AM-LGT-101',
    category: 'modern-lighting',
    price: 4850,
    stock: 9,
    markedOutOfStock: false,
    specs: '60W · 3000K إضاءة دافئة · CRI 95',
    warranty: 'ضمان ٣ سنوات',
    description:
      'ثريا معلقة ثلاثية الحلقات بتصميم هندسي متداخل من الألمنيوم المؤكسد والنحاس المصقول، مزودة بشرائح LED موفرة للطاقة.',
    imageUrl: '/src/assets/images/product_pendant_lamp_1796402375461.jpg',
    featured: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-drill-18v-03',
    name: 'شنيور لاسلكي احترافي بدون فحمات 18V',
    sku: 'AM-TLS-308',
    category: 'electrical-tools',
    price: 6200,
    stock: 6,
    markedOutOfStock: false,
    specs: '18V Brushless · عزم 65 نيوتن·متر · بطاريتان',
    warranty: 'ضمان سنتين صيانة',
    description:
      'مثقاب ومفك صدمات بموتور بدون فحمات عالي الكفاءة مع بطاريتين ليثيوم وشاحن سريع وحقيبة صلبة.',
    imageUrl: '/src/assets/images/product_cordless_drill_1796402375844.jpg',
    featured: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function AdminDashboard({
  products,
  categories,
  contacts,
  rawFirestoreContacts,
  contactsInitialized,
  authReady,
  isAdminAuthenticated,
  adminEmail,
  onBackToStore,
}: AdminDashboardProps) {
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'inventory' | 'categories' | 'contacts' | 'orders' | 'users' | 'facebook'
  >('inventory');
  const [facebookProductId, setFacebookProductId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in-stock' | 'out-of-stock'>('all');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');

  // Bulk discounts panel state
  const [bulkCustomerDiscount, setBulkCustomerDiscount] = useState('');
  const [bulkMerchantDiscount, setBulkMerchantDiscount] = useState('');
  const [bulkDiscountBusy, setBulkDiscountBusy] = useState(false);

  // Dynamic category creation, renaming & deletion state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(
    null
  );

  // Dynamic contact numbers & floating watermark management state
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactLabel, setContactLabel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactDescription, setContactDescription] = useState('');
  const [contactEnableCall, setContactEnableCall] = useState(true);
  const [contactEnableWhatsapp, setContactEnableWhatsapp] = useState(true);
  const [contactShowFloating, setContactShowFloating] = useState(true);
  const [contactIsPrimarySales, setContactIsPrimarySales] = useState(false);
  const [contactBusy, setContactBusy] = useState(false);
  const [confirmDeleteContactId, setConfirmDeleteContactId] = useState<string | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Registered customers & merchants management state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userFilter, setUserFilter] = useState<
    'all' | 'pending' | 'merchants' | 'customers'
  >('all');
  const [userBusyUid, setUserBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !isAdminAuthenticated || activeTab !== 'orders') return;
    setOrdersLoading(true);
    const unsub = subscribeOrders(
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
        setActionMessage('تعذر تحميل الطلبات من قاعدة البيانات.');
      }
    );
    return () => unsub();
  }, [authReady, isAdminAuthenticated, activeTab]);

  useEffect(() => {
    if (!authReady || !isAdminAuthenticated) return;
    setUsersLoading(true);
    const unsub = subscribeAllUsersForAdmin(
      (list) => {
        setUsers(list);
        setUsersLoading(false);
      },
      () => {
        setUsersLoading(false);
      }
    );
    return () => unsub();
  }, [authReady, isAdminAuthenticated]);

  const stats = useMemo(() => {
    const outCount = products.filter((p) => isProductOutOfStock(p)).length;
    const inStockCount = products.length - outCount;
    return {
      total: products.length,
      inStock: inStockCount,
      outOfStock: outCount,
      categoriesCount: categories.length,
    };
  }, [products, categories]);

  const pendingMerchantsCount = useMemo(
    () => users.filter((u) => u.merchantStatus === 'pending').length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter === 'pending') return u.merchantStatus === 'pending';
      if (userFilter === 'merchants') {
        return u.role === 'merchant' && u.merchantStatus === 'approved';
      }
      if (userFilter === 'customers') return u.role === 'customer';
      return true;
    });
  }, [users, userFilter]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const out = isProductOutOfStock(p);
      if (stockFilter === 'in-stock' && out) return false;
      if (stockFilter === 'out-of-stock' && !out) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        getCategoryName(categories, p.category).toLowerCase().includes(q)
      );
    });
  }, [products, categories, searchQuery, stockFilter]);

  const handleApplyBulkDiscounts = async (e: FormEvent) => {
    e.preventDefault();
    if (products.length === 0) return;
    const hasCust = bulkCustomerDiscount.trim() !== '';
    const hasMerch = bulkMerchantDiscount.trim() !== '';
    if (!hasCust && !hasMerch) {
      setActionMessage('اكتب نسبة خصم واحدة على الأقل (للعملاء أو للتجار) لتطبيقها.');
      return;
    }

    setBulkDiscountBusy(true);
    setActionMessage('');
    try {
      const count = await applyBulkDiscountsBatch(products, {
        customerDiscountPercent: hasCust
          ? clampDiscountPercent(bulkCustomerDiscount)
          : undefined,
        merchantDiscountPercent: hasMerch
          ? clampDiscountPercent(bulkMerchantDiscount)
          : undefined,
      });
      setActionMessage(`تم تحديث نسب الخصم على ${count} منتج في المتجر بنجاح.`);
      setBulkCustomerDiscount('');
      setBulkMerchantDiscount('');
    } catch {
      setActionMessage('تعذر تطبيق الخصم الجماعي. تأكد من صلاحيات قواعد Firestore.');
    } finally {
      setBulkDiscountBusy(false);
    }
  };

  const handleUpdateUserTier = async (
    user: UserProfile,
    role: UserRole,
    merchantStatus: MerchantStatus,
    successText: string
  ) => {
    setUserBusyUid(user.uid);
    setActionMessage('');
    try {
      await adminUpdateUserRole(user.uid, role, merchantStatus);
      setActionMessage(successText);
    } catch {
      setActionMessage('تعذر تحديث حالة الحساب. تأكد من نشر قواعد Firestore المحدثة.');
    } finally {
      setUserBusyUid(null);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user.email ?? '';
      if (!cred.user.emailVerified || email !== ADMIN_EMAIL) {
        await signOut(auth);
        setAuthError(
          `عذراً، هذا الحساب (${email || 'غير معروف'}) غير مصرح له بإدارة المتجر. يرجى الدخول بحساب المدير المعتمد (${ADMIN_EMAIL}).`
        );
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل الإتمام.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `هذا الدومين (${host}) غير مضاف في Authorized domains داخل Authentication → Settings في مشروع Firebase (alamana-2f459).`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'تسجيل الدخول عبر Google غير مفعّل بعد في Firebase (Authentication → Sign-in method → Google).'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'المتصفح حجب نافذة تسجيل الدخول المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مرة أخرى.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('تعذر الاتصال بخدمة تسجيل الدخول. تأكد من الإنترنت وحاول مرة أخرى.');
      } else {
        setAuthError(
          `تعذر تسجيل الدخول عبر جوجل${code ? ` (${code})` : ''}، يرجى المحاولة مرة أخرى.`
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogout = async () => {
    await signOut(auth);
  };

  const handleQuickStockUpdate = async (
    product: Product,
    payload: { stock?: number; markedOutOfStock?: boolean }
  ) => {
    setBusyId(product.id);
    setActionMessage('');
    try {
      const nextOut =
        typeof payload.markedOutOfStock === 'boolean'
          ? payload.markedOutOfStock
          : (payload.stock ?? product.stock) === 0;
      const nextStock =
        typeof payload.stock === 'number'
          ? payload.stock
          : nextOut
          ? 0
          : product.stock === 0
          ? 5
          : product.stock;

      await updateProductStockDoc(product, nextStock, nextOut);
    } catch {
      setActionMessage('حدث خطأ أثناء تحديث المخزون.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setBusyId(productId);
    setActionMessage('');
    try {
      await deleteProductDoc(productId);
      setConfirmDeleteId(null);
      setActionMessage('تم حذف المنتج من قاعدة البيانات.');
    } catch {
      setActionMessage('حدث خطأ أثناء حذف المنتج.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAllProducts = async () => {
    setClearingAll(true);
    setActionMessage('');
    try {
      await clearAllProductsBatch(products);
      setConfirmClearAll(false);
      setActionMessage('تم حذف جميع المنتجات الحالية. يمكنك الآن إضافة منتجاتك الحقيقية.');
    } catch {
      setActionMessage('حدث خطأ أثناء تفريغ المنتجات.');
    } finally {
      setClearingAll(false);
    }
  };

  const handleImportPreviousOrStarterCatalog = async () => {
    setImporting(true);
    setActionMessage('');
    try {
      let sourceCategories = DEFAULT_STARTER_CATEGORIES;
      let sourceProducts = DEFAULT_STARTER_PRODUCTS;

      try {
        const res = await fetch('/api/products', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.categories) && data.categories.length > 0) {
            sourceCategories = data.categories;
          }
          if (Array.isArray(data.products) && data.products.length > 0) {
            sourceProducts = data.products;
          }
        }
      } catch {
        // Static hosting fallback uses default starter catalog
      }

      const result = await importCatalogToFirestore(sourceCategories, sourceProducts);
      setActionMessage(
        `تم نقل ${result.importedCategories} تصنيف و ${result.importedProducts} منتج إلى قاعدة بيانات Firebase بنجاح.`
      );
    } catch {
      setActionMessage('تعذر استيراد البيانات إلى قاعدة البيانات السحابية.');
    } finally {
      setImporting(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setActionMessage('اسم التصنيف يجب أن يكون حرفين على الأقل.');
      return;
    }
    if (categories.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setActionMessage('هذا التصنيف موجود بالفعل.');
      return;
    }
    setCategoryBusy(true);
    setActionMessage('');
    try {
      const cat = await createCategory(trimmed);
      setNewCategoryName('');
      setActionMessage(`تمت إضافة تصنيف "${cat.name}" في قاعدة البيانات.`);
    } catch (err) {
      setActionMessage(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'تعذر إضافة التصنيف.'
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleSaveCategoryName = async (categoryId: string) => {
    const trimmed = editingCategoryName.trim();
    if (trimmed.length < 2) {
      setActionMessage('اسم التصنيف يجب أن يكون حرفين على الأقل.');
      return;
    }
    if (
      categories.some(
        (c) => c.id !== categoryId && c.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setActionMessage('يوجد تصنيف آخر بنفس الاسم بالفعل.');
      return;
    }
    setCategoryBusy(true);
    setActionMessage('');
    try {
      await updateCategoryDoc(categoryId, trimmed);
      setEditingCategoryId(null);
      setEditingCategoryName('');
      setActionMessage(`تم تعديل اسم التصنيف إلى "${trimmed}" بنجاح.`);
    } catch (err) {
      setActionMessage(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'تعذر تعديل اسم التصنيف.'
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    setCategoryBusy(true);
    setActionMessage('');
    try {
      await deleteCategoryDoc(categoryId);
      setConfirmDeleteCategoryId(null);
      if (editingCategoryId === categoryId) {
        setEditingCategoryId(null);
        setEditingCategoryName('');
      }
      setActionMessage('تم حذف التصنيف من المتجر.');
    } catch {
      setActionMessage('حدث خطأ أثناء حذف التصنيف.');
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await updateOrderStatusDoc(orderId, status);
    } catch {
      setActionMessage('تعذر تحديث حالة الطلب.');
    }
  };

  const resetContactForm = () => {
    setEditingContactId(null);
    setContactLabel('');
    setContactPhone('');
    setContactDescription('');
    setContactEnableCall(true);
    setContactEnableWhatsapp(true);
    setContactShowFloating(true);
    setContactIsPrimarySales(false);
  };

  const startEditingContact = (contact: StoreContact) => {
    setEditingContactId(contact.id);
    setContactLabel(contact.label);
    setContactPhone(contact.phone);
    setContactDescription(contact.description);
    setContactEnableCall(contact.enableCall);
    setContactEnableWhatsapp(contact.enableWhatsapp);
    setContactShowFloating(contact.showFloating);
    setContactIsPrimarySales(contact.isPrimarySales);
    setActionMessage('');
  };

  const formatContactError = (err: unknown, fallback: string): string => {
    if (err instanceof Error) {
      if (err.message.includes('permission-denied') || err.message.includes('Missing or insufficient permissions')) {
        return 'صلاحيات Firestore لقسم الأرقام غير محدثة بعد. حدّث ملف firestore.rules في لوحة Firebase.';
      }
      if (!err.message.startsWith('{')) {
        return err.message;
      }
    }
    return fallback;
  };

  const handleSaveContact = async (e: FormEvent) => {
    e.preventDefault();
    setContactBusy(true);
    setActionMessage('');
    const context = {
      existingContacts: rawFirestoreContacts,
      contactsInitialized,
    };

    try {
      if (editingContactId) {
        const existing = contacts.find((c) => c.id === editingContactId);
        const payload: StoreContactPayload = {
          label: contactLabel,
          description: contactDescription,
          phone: contactPhone,
          enableCall: contactEnableCall,
          enableWhatsapp: contactEnableWhatsapp,
          showFloating: contactShowFloating,
          isPrimarySales: contactIsPrimarySales,
          sortOrder: existing ? existing.sortOrder : contacts.length,
        };
        await updateContactDoc(editingContactId, payload, context);
        setActionMessage(`تم تحديث رقم "${contactLabel.trim()}" بنجاح على الموقع والعلامات المائية.`);
      } else {
        const payload: StoreContactPayload = {
          label: contactLabel,
          description: contactDescription,
          phone: contactPhone,
          enableCall: contactEnableCall,
          enableWhatsapp: contactEnableWhatsapp,
          showFloating: contactShowFloating,
          isPrimarySales: contactIsPrimarySales || contacts.length === 0,
          sortOrder: contacts.reduce((max, c) => Math.max(max, c.sortOrder), -1) + 1,
        };
        await createContactDoc(payload, context);
        setActionMessage(`تمت إضافة رقم "${contactLabel.trim()}" وظهوره فوراً على الموقع.`);
      }
      resetContactForm();
    } catch (err) {
      setActionMessage(formatContactError(err, 'تعذر حفظ رقم التواصل.'));
    } finally {
      setContactBusy(false);
    }
  };

  const handleQuickUpdateContact = async (
    contact: StoreContact,
    patch: Partial<StoreContactPayload>,
    successMsg: string
  ) => {
    setContactBusy(true);
    setActionMessage('');
    try {
      await updateContactDoc(
        contact.id,
        {
          label: contact.label,
          description: contact.description,
          phone: contact.phone,
          enableCall: patch.enableCall ?? contact.enableCall,
          enableWhatsapp: patch.enableWhatsapp ?? contact.enableWhatsapp,
          showFloating: patch.showFloating ?? contact.showFloating,
          isPrimarySales: patch.isPrimarySales ?? contact.isPrimarySales,
          sortOrder: contact.sortOrder,
        },
        {
          existingContacts: rawFirestoreContacts,
          contactsInitialized,
        }
      );
      setActionMessage(successMsg);
    } catch (err) {
      setActionMessage(formatContactError(err, 'تعذر تحديث إعدادات الرقم.'));
    } finally {
      setContactBusy(false);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    setContactBusy(true);
    setActionMessage('');
    try {
      await deleteContactDoc(contactId, {
        existingContacts: rawFirestoreContacts,
        contactsInitialized,
      });
      if (editingContactId === contactId) {
        resetContactForm();
      }
      setConfirmDeleteContactId(null);
      setActionMessage('تم حذف الرقم من الموقع ومن العلامات المائية فوراً.');
    } catch (err) {
      setActionMessage(formatContactError(err, 'تعذر حذف الرقم.'));
    } finally {
      setContactBusy(false);
    }
  };

  const handleRestoreDefaultContacts = async () => {
    setContactBusy(true);
    setActionMessage('');
    try {
      await restoreDefaultContactsBatch(rawFirestoreContacts);
      resetContactForm();
      setConfirmDeleteContactId(null);
      setActionMessage('تمت استعادة أرقام التواصل الافتراضية بنجاح.');
    } catch (err) {
      setActionMessage(formatContactError(err, 'تعذر استعادة الأرقام الافتراضية.'));
    } finally {
      setContactBusy(false);
    }
  };

  // Auth Gate — verified Google Admin Sign-In required on every entry
  if (!authReady || !isAdminAuthenticated) {
    return (
      <main className="max-w-[1280px] mx-auto px-3 sm:px-8 py-12 sm:py-14 pb-24">
        <div className="max-w-md mx-auto bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="space-y-2">
            <KeyRound className="w-7 h-7 text-[#DC2626] dark:text-[#FCA5A5]" strokeWidth={1.75} />
            <h1 className="text-xl font-bold text-[#1E3A8A] dark:text-white">
              دخول إدارة المتجر (Firebase)
            </h1>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
              سجّل الدخول بحساب Google المعتمد للمالك في كل مرة لإدارة المنتجات والتصنيفات والطلبات بأمان تام.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#450A0A]/60 border border-[#FECACA] dark:border-[#DC2626]/50 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={!authReady || authBusy}
            onClick={handleGoogleLogin}
            className="w-full h-12 px-6 bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer transition-colors"
          >
            {authBusy
              ? 'جاري التحقق عبر Google...'
              : 'تسجيل الدخول بحساب مدير المتجر (Google)'}
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full h-10 text-center text-xs font-semibold text-[#475569] dark:text-[#93C5FD] hover:text-[#1E3A8A] dark:hover:text-white cursor-pointer"
          >
            العودة إلى واجهة المتجر
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1280px] mx-auto px-3 sm:px-8 py-6 sm:py-8 pb-24 space-y-6 sm:space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2952] dark:text-white">
            لوحة إدارة المنتجات والتصنيفات
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#BFDBFE] mt-1">
            متصل بقاعدة بيانات Firebase السحابية ({adminEmail}) — كل تعديل يظهر فوراً لجميع الزوار.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setFormModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 sm:px-5 bg-[#DC2626] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>إضافة منتج</span>
          </button>

          <div className="grid grid-cols-2 sm:flex gap-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center justify-center h-11 px-3.5 bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#2B4C8C] text-[#1E3A8A] dark:text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#132B52] whitespace-nowrap shrink-0 cursor-pointer"
            >
              المتجر
            </button>

            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center justify-center gap-1.5 h-11 px-3.5 bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#2B4C8C] text-[#475569] dark:text-[#CBD5E1] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty cloud database helper banner */}
      {products.length === 0 && categories.length === 0 && (
        <div className="bg-white dark:bg-[#0F2444] border border-[#93C5FD] dark:border-[#2B4C8C] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#1E3A8A] dark:text-[#93C5FD] font-bold text-sm">
              <Database className="w-4 h-4 text-[#DC2626] dark:text-[#FCA5A5]" />
              <span>قاعدة البيانات السحابية جاهزة وفارغة</span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
              يمكنك البدء مباشرة بإضافة تصنيفاتك ومنتجاتك الحقيقية، أو استيراد البيانات السابقة إلى السحابة بضغطة واحدة.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={handleImportPreviousOrStarterCatalog}
            className="h-10 px-4 bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {importing ? 'جاري الاستيراد...' : 'استيراد البيانات السابقة إلى السحابة'}
          </button>
        </div>
      )}

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">إجمالي المنتجات</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {stats.total}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">متوفرة للبيع</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-[#93C5FD] mt-1">
            {stats.inStock}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">الكمية منتهية</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] dark:text-[#FCA5A5] mt-1">
            {stats.outOfStock}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 sm:p-5">
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">التصنيفات النشطة</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1">
            {stats.categoriesCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-[#CBD5E1] dark:border-[#3B82F6]/30 pb-3">
        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-[#DC2626] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#1E3A8A] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            المنتجات ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'categories'
                ? 'bg-[#DC2626] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#1E3A8A] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            التصنيفات ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contacts')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'contacts'
                ? 'bg-[#DC2626] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#1E3A8A] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            أرقام التواصل ({contacts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-[#DC2626] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#1E3A8A] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            الطلبات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'users'
                ? 'bg-[#DC2626] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#0F172A] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#1E3A8A] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>التجار والحسابات ({users.length})</span>
            {pendingMerchantsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#FDE047] text-[#0F172A] text-[10px] font-bold">
                {pendingMerchantsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('facebook')}
            className={`h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'facebook'
                ? 'bg-[#1877F2] text-white'
                : 'bg-white dark:bg-[#0F2444] text-[#1877F2] dark:text-[#60A5FA] border border-[#1877F2]/40 hover:bg-[#EFF6FF] dark:hover:bg-[#132B52]'
            }`}
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>مشاركة فيسبوك</span>
          </button>
        </div>

        {actionMessage && (
          <p className="text-xs font-semibold text-[#1E3A8A] dark:text-[#FDE047]">{actionMessage}</p>
        )}
      </div>

      {activeTab === 'inventory' ? (
        <div className="space-y-4">
          {/* Search, Stock Filter & Clear Products */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في المنتجات أو الأكواد..."
                  className="w-full sm:w-80 h-11 pr-10 pl-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-white dark:bg-[#0F2444] rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C]">
                {(
                  [
                    { key: 'all', label: 'الكل' },
                    { key: 'in-stock', label: 'متوفر' },
                    { key: 'out-of-stock', label: 'منتهية' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStockFilter(tab.key)}
                    className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      stockFilter === tab.key
                        ? tab.key === 'out-of-stock'
                          ? 'bg-[#DC2626] text-white shadow-xs'
                          : 'bg-[#1E3A8A] dark:bg-white text-white dark:text-[#0F2952] shadow-xs'
                        : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#1E3A8A] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {products.length > 0 && (
              <div>
                {confirmClearAll ? (
                  <div className="inline-flex items-center gap-2 bg-white dark:bg-[#0F2444] border border-[#FECACA] dark:border-[#DC2626]/50 rounded-lg px-3 py-1.5">
                    <span className="text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                      حذف كل المنتجات ({products.length})؟
                    </span>
                    <button
                      type="button"
                      disabled={clearingAll}
                      onClick={handleClearAllProducts}
                      className="h-8 px-3 text-xs font-semibold bg-[#DC2626] text-white rounded-md hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                    >
                      {clearingAll ? 'جاري الحذف...' : 'نعم، احذف الكل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="h-8 px-3 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-md hover:bg-[#F8FAFC] dark:hover:bg-[#1E3A8A] cursor-pointer"
                    >
                      تراجع
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="h-10 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-white dark:bg-[#0F2444] border border-[#FECACA] dark:border-[#DC2626]/50 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف جميع المنتجات</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {products.length > 0 && (
            <form
              onSubmit={handleApplyBulkDiscounts}
              className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                <Percent className="w-4 h-4 text-[#DC2626] dark:text-[#FCA5A5] shrink-0" />
                <span>خصم سريع على جميع المنتجات ({products.length}):</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 lg:max-w-2xl">
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="0.5"
                  value={bulkCustomerDiscount}
                  onChange={(e) => setBulkCustomerDiscount(e.target.value)}
                  placeholder="خصم العادي % (مثال: 10)"
                  className="h-10 px-3 text-xs font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                />
                <input
                  type="number"
                  min="0"
                  max="95"
                  step="0.5"
                  value={bulkMerchantDiscount}
                  onChange={(e) => setBulkMerchantDiscount(e.target.value)}
                  placeholder="خصم التجار % (مثال: 20)"
                  className="h-10 px-3 text-xs font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                />
                <button
                  type="submit"
                  disabled={bulkDiscountBusy}
                  className="h-10 px-4 bg-[#1E3A8A] text-white text-xs font-bold rounded-lg hover:bg-[#DC2626] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {bulkDiscountBusy ? 'جاري التطبيق...' : 'تطبيق الخصم للكل'}
                </button>
              </div>
            </form>
          )}

          {filteredProducts.length === 0 ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#0F172A] dark:text-white">
                لا توجد منتجات في هذا العرض
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setFormModalOpen(true);
                }}
                className="inline-flex items-center gap-2 h-11 px-5 bg-[#DC2626] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة منتج الآن</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Inventory Cards */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredProducts.map((product) => {
                  const outOfStock = isProductOutOfStock(product);
                  const isBusy = busyId === product.id;
                  const isConfirmingDelete = confirmDeleteId === product.id;

                  return (
                    <div
                      key={product.id}
                      className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-4 space-y-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-14 rounded-lg overflow-hidden bg-[#E2E8F0] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#1E3A8A] shrink-0">
                          <ProductImage
                            src={product.imageUrl}
                            alt={product.name}
                            outOfStock={outOfStock}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            <span>{getCategoryName(categories, product.category)}</span>
                            <span className="font-mono tabular-nums">{product.sku}</span>
                          </div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mt-0.5 line-clamp-2">
                            {product.name}
                          </h3>
                          <div className="flex items-start justify-between gap-2 mt-1.5">
                            <div className="space-y-0.5 text-xs">
                              <div className="font-mono tabular-nums font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                                عادي:{' '}
                                {formatPrice(resolveProductPricing(product, false).finalPrice)}
                                {(product.customerDiscountPercent ?? 0) > 0 && (
                                  <span className="mr-1 text-[10px] text-[#DC2626] dark:text-[#FCA5A5]">
                                    (-{product.customerDiscountPercent}%)
                                  </span>
                                )}
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                تاجر:{' '}
                                {formatPrice(resolveProductPricing(product, true).finalPrice)}
                                {(product.merchantDiscountPercent ?? 0) > 0 && (
                                  <span className="mr-1 text-[10px]">
                                    (-{product.merchantDiscountPercent}%)
                                  </span>
                                )}
                              </div>
                            </div>
                            {outOfStock ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>الكمية منتهية</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>متوفر ({product.stock})</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                        <div className="inline-flex items-center border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]">
                          <button
                            type="button"
                            disabled={isBusy || product.stock <= 0}
                            onClick={() =>
                              handleQuickStockUpdate(product, {
                                stock: Math.max(0, product.stock - 1),
                              })
                            }
                            className="w-10 h-10 flex items-center justify-center text-[#0F172A] dark:text-white disabled:opacity-40"
                            aria-label="تقليل الكمية"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-10 text-center text-xs font-mono tabular-nums font-bold text-[#0F172A] dark:text-white">
                            {product.stock}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleQuickStockUpdate(product, {
                                stock: product.stock + 1,
                              })
                            }
                            className="w-10 h-10 flex items-center justify-center text-[#0F172A] dark:text-white disabled:opacity-40"
                            aria-label="زيادة الكمية"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleQuickStockUpdate(product, {
                              markedOutOfStock: !outOfStock,
                            })
                          }
                          className={`h-10 px-3.5 text-xs font-semibold rounded-lg border ${
                            outOfStock
                              ? 'border-[#1E3A8A]/30 dark:border-[#3B82F6]/40 text-[#1E3A8A] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#132B52]'
                              : 'border-[#DC2626]/30 dark:border-[#DC2626]/40 text-[#DC2626] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50'
                          }`}
                        >
                          {outOfStock ? 'إعادة التوفر' : 'تحديد منتهي الكمية'}
                        </button>
                      </div>

                      {isConfirmingDelete ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteProduct(product.id)}
                            className="h-10 text-xs font-semibold bg-[#DC2626] text-white rounded-lg"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-10 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg"
                          >
                            تراجع
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFacebookProductId(product.id);
                              setActiveTab('facebook');
                            }}
                            className="h-10 inline-flex items-center justify-center gap-1 text-xs font-semibold border border-[#1877F2]/40 bg-[#EFF6FF] dark:bg-[#132B52] text-[#1877F2] dark:text-[#60A5FA] rounded-lg"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>فيسبوك</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(product);
                              setFormModalOpen(true);
                            }}
                            className="h-10 inline-flex items-center justify-center gap-1 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] rounded-lg"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(product.id)}
                            className="h-10 inline-flex items-center justify-center gap-1 text-xs font-semibold border border-[#FECACA] dark:border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/50 text-[#DC2626] dark:text-[#FCA5A5] rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Inventory Table */}
              <div className="hidden md:block bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="border-b border-[#CBD5E1] dark:border-[#1E3A8A] bg-[#F8FAFC] dark:bg-[#132B52] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        <th className="py-3.5 px-4">المنتج</th>
                        <th className="py-3.5 px-4">القسم</th>
                        <th className="py-3.5 px-4">السعر</th>
                        <th className="py-3.5 px-4">الكمية والحالة</th>
                        <th className="py-3.5 px-4">إجراءات سريعة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A8A] text-sm">
                      {filteredProducts.map((product) => {
                        const outOfStock = isProductOutOfStock(product);
                        const isBusy = busyId === product.id;
                        const isConfirmingDelete = confirmDeleteId === product.id;

                        return (
                          <tr
                            key={product.id}
                            className="hover:bg-[#F8FAFC] dark:hover:bg-[#132B52]/70 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3 min-w-[220px]">
                                <div className="w-14 h-12 rounded-lg overflow-hidden bg-[#E2E8F0] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#1E3A8A] shrink-0">
                                  <ProductImage
                                    src={product.imageUrl}
                                    alt={product.name}
                                    outOfStock={outOfStock}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#0F172A] dark:text-white line-clamp-1">
                                    {product.name}
                                  </p>
                                  <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                                    {product.sku}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 text-xs text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
                              {getCategoryName(categories, product.category)}
                            </td>

                            <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                              <div className="space-y-0.5 text-xs">
                                <div className="font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                                  عادي: {formatPrice(resolveProductPricing(product, false).finalPrice)}
                                  {(product.customerDiscountPercent ?? 0) > 0 && (
                                    <span className="mr-1 text-[11px] text-[#DC2626] dark:text-[#FCA5A5]">
                                      (خصم {product.customerDiscountPercent}%)
                                    </span>
                                  )}
                                </div>
                                <div className="font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                  تاجر: {formatPrice(resolveProductPricing(product, true).finalPrice)}
                                  {(product.merchantDiscountPercent ?? 0) > 0 && (
                                    <span className="mr-1 text-[11px]">
                                      (خصم {product.merchantDiscountPercent}%)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-3">
                                <div className="inline-flex items-center border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]">
                                  <button
                                    type="button"
                                    disabled={isBusy || product.stock <= 0}
                                    onClick={() =>
                                      handleQuickStockUpdate(product, {
                                        stock: Math.max(0, product.stock - 1),
                                      })
                                    }
                                    className="p-1.5 text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                    aria-label="تقليل الكمية"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-9 text-center text-xs font-mono tabular-nums font-bold text-[#0F172A] dark:text-white">
                                    {product.stock}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleQuickStockUpdate(product, {
                                        stock: product.stock + 1,
                                      })
                                    }
                                    className="p-1.5 text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] disabled:opacity-40 cursor-pointer"
                                    aria-label="زيادة الكمية"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {outOfStock ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    <span>الكمية منتهية</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>متوفر</span>
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-2">
                                  <span className="text-xs text-[#DC2626] dark:text-[#FCA5A5] font-semibold">
                                    تأكيد الحذف؟
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteProduct(product.id)}
                                    className="px-2.5 py-1.5 text-xs font-semibold bg-[#DC2626] text-white rounded-md hover:bg-[#B91C1C] cursor-pointer"
                                  >
                                    نعم، احذف
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-md hover:bg-[#F8FAFC] dark:hover:bg-[#1E3A8A] cursor-pointer"
                                  >
                                    تراجع
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleQuickStockUpdate(product, {
                                        markedOutOfStock: !outOfStock,
                                      })
                                    }
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                                      outOfStock
                                        ? 'border-[#1E3A8A]/30 dark:border-[#3B82F6]/40 text-[#1E3A8A] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#132B52] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]'
                                        : 'border-[#DC2626]/30 dark:border-[#DC2626]/40 text-[#DC2626] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50'
                                    }`}
                                  >
                                    {outOfStock ? 'إعادة التوفر' : 'تحديد منتهي الكمية'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFacebookProductId(product.id);
                                      setActiveTab('facebook');
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#1877F2]/40 bg-[#EFF6FF] dark:bg-[#132B52] text-[#1877F2] dark:text-[#60A5FA] rounded-md hover:bg-[#1877F2] hover:text-white transition-colors cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>فيسبوك</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingProduct(product);
                                      setFormModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] rounded-md hover:bg-[#F8FAFC] dark:hover:bg-[#1E3A8A] cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>تعديل</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(product.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#FECACA] dark:border-[#DC2626]/40 bg-white dark:bg-[#450A0A]/40 text-[#DC2626] dark:text-[#FCA5A5] rounded-md hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>حذف</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : activeTab === 'categories' ? (
        <div className="space-y-6">
          {/* Add Category Card */}
          <form
            onSubmit={handleAddCategory}
            className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                إضافة تصنيف جديد للمتجر
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="مثال: كابلات وأسلاك كهربائية، لوحات توزيع، شرائط ليد..."
                className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
              />
            </div>
            <button
              type="submit"
              disabled={categoryBusy}
              className="h-11 px-6 bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg hover:bg-[#DC2626] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              <span>{categoryBusy ? 'جاري الإضافة...' : 'إضافة التصنيف'}</span>
            </button>
          </form>

          {/* Categories List */}
          {categories.length === 0 ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              لا توجد تصنيفات مضافة حالياً. أضف تصنيفك الأول من النموذج أعلاه.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => {
                const count = products.filter((p) => p.category === cat.id).length;
                const isConfirming = confirmDeleteCategoryId === cat.id;
                const isEditing = editingCategoryId === cat.id;

                return (
                  <div
                    key={cat.id}
                    className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSaveCategoryName(cat.id);
                        }}
                        className="space-y-3"
                      >
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                            تعديل اسم الصنف
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={60}
                            autoFocus
                            value={editingCategoryName}
                            onChange={(e) => setEditingCategoryName(e.target.value)}
                            className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#1E3A8A] dark:border-[#60A5FA] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="submit"
                            disabled={categoryBusy}
                            className="h-9 text-xs font-semibold bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white rounded-lg disabled:opacity-60 cursor-pointer"
                          >
                            {categoryBusy ? 'جاري الحفظ...' : 'حفظ التعديل'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryId(null);
                              setEditingCategoryName('');
                            }}
                            className="h-9 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">{cat.name}</h3>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1 tabular-nums">
                            عدد المنتجات المرتبطة: {count}
                          </p>
                        </div>

                        {isConfirming ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={categoryBusy}
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="h-10 text-xs font-semibold bg-[#DC2626] text-white rounded-lg cursor-pointer"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCategoryId(null)}
                              className="h-10 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg cursor-pointer"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryId(cat.id);
                                setEditingCategoryName(cat.name);
                                setConfirmDeleteCategoryId(null);
                                setActionMessage('');
                              }}
                              className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل الاسم</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCategoryId(cat.id)}
                              className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#FECACA] dark:border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/50 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف التصنيف</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'contacts' ? (
        <div className="space-y-6">
          {/* Add / Edit Contact Form */}
          <form
            onSubmit={handleSaveContact}
            className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F2952] dark:text-white">
                  {editingContactId ? 'تعديل رقم التواصل' : 'إضافة رقم تواصل جديد للموقع والعلامات المائية'}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  يمكنك إضافة أو حذف أي رقم في أي وقت، والتحكم في ظهوره داخل الأزرار العائمة (العلامات المائية) أو استقبال طلبات السلة.
                </p>
              </div>
              <button
                type="button"
                disabled={contactBusy}
                onClick={handleRestoreDefaultContacts}
                className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الأرقام الافتراضية</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  اسم القسم أو التسمية *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={contactLabel}
                  onChange={(e) => setContactLabel(e.target.value)}
                  placeholder="مثال: المبيعات والطلبات / فرع القاهرة"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  رقم الهاتف / الواتساب *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="مثال: 01063464342"
                  className="w-full h-11 px-3.5 text-sm font-mono text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                  وصف مختصر (اختياري)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={contactDescription}
                  onChange={(e) => setContactDescription(e.target.value)}
                  placeholder="مثال: لاستقبال الطلبات والاستفسارات الفورية"
                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A] dark:focus:border-[#93C5FD]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] cursor-pointer text-xs font-semibold text-[#0F172A] dark:text-white">
                <input
                  type="checkbox"
                  checked={contactEnableCall}
                  onChange={(e) => setContactEnableCall(e.target.checked)}
                  className="w-4 h-4 accent-[#1E3A8A]"
                />
                <span>تفعيل الاتصال الهاتفي</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] cursor-pointer text-xs font-semibold text-[#0F172A] dark:text-white">
                <input
                  type="checkbox"
                  checked={contactEnableWhatsapp}
                  onChange={(e) => setContactEnableWhatsapp(e.target.checked)}
                  className="w-4 h-4 accent-[#15803D]"
                />
                <span>تفعيل زر الواتساب</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] cursor-pointer text-xs font-semibold text-[#0F172A] dark:text-white">
                <input
                  type="checkbox"
                  checked={contactShowFloating}
                  onChange={(e) => setContactShowFloating(e.target.checked)}
                  className="w-4 h-4 accent-[#DC2626]"
                />
                <span>إظهار في العلامات المائية (العائمة)</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] cursor-pointer text-xs font-semibold text-[#0F172A] dark:text-white">
                <input
                  type="checkbox"
                  checked={contactIsPrimarySales}
                  onChange={(e) => setContactIsPrimarySales(e.target.checked)}
                  className="w-4 h-4 accent-[#1E3A8A]"
                />
                <span>الرقم الرئيسي لطلبات السلة</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              {editingContactId && (
                <button
                  type="button"
                  onClick={resetContactForm}
                  className="h-11 px-5 border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white text-sm font-semibold rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#1E3A8A] cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
              <button
                type="submit"
                disabled={contactBusy}
                className="h-11 px-6 bg-[#DC2626] text-white text-sm font-semibold rounded-lg hover:bg-[#B91C1C] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {contactBusy
                    ? 'جاري الحفظ...'
                    : editingContactId
                    ? 'حفظ تعديلات الرقم'
                    : 'إضافة الرقم للموقع'}
                </span>
              </button>
            </div>
          </form>

          {/* Contacts List */}
          {contacts.length === 0 ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#0F172A] dark:text-white">
                لا توجد أرقام معروضة حالياً على الموقع أو العلامات المائية
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                تم إخفاء وحذف جميع الأرقام. يمكنك إضافة أي رقم جديد من النموذج أعلاه أو استعادة الأرقام الافتراضية.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {contacts.map((contact) => {
                const isConfirming = confirmDeleteContactId === contact.id;
                return (
                  <div
                    key={contact.id}
                    className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                            {contact.label}
                          </h3>
                          <p className="font-mono tabular-nums text-lg font-bold text-[#1E3A8A] dark:text-[#93C5FD] mt-0.5">
                            {contact.phone}
                          </p>
                        </div>

                        {contact.isPrimarySales && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#EFF6FF] dark:bg-[#132B52] border border-[#BFDBFE] dark:border-[#2B4C8C] text-[11px] font-bold text-[#1E3A8A] dark:text-[#93C5FD] whitespace-nowrap">
                            <Star className="w-3 h-3 fill-current" />
                            <span>رقم السلة الرئيسي</span>
                          </span>
                        )}
                      </div>

                      {contact.description && (
                        <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                          {contact.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border ${
                            contact.enableCall
                              ? 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white'
                              : 'border-[#E2E8F0] dark:border-[#1E3A8A] text-[#94A3B8] line-through'
                          }`}
                        >
                          <Phone className="w-3 h-3" />
                          <span>اتصال</span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border ${
                            contact.enableWhatsapp
                              ? 'border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#14532D]/40 text-[#15803D] dark:text-[#4ADE80]'
                              : 'border-[#E2E8F0] dark:border-[#1E3A8A] text-[#94A3B8] line-through'
                          }`}
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>واتساب</span>
                        </span>

                        <button
                          type="button"
                          disabled={contactBusy}
                          onClick={() =>
                            handleQuickUpdateContact(
                              contact,
                              { showFloating: !contact.showFloating },
                              !contact.showFloating
                                ? `تم إظهار "${contact.label}" في العلامات المائية العائمة.`
                                : `تم إخفاء "${contact.label}" من العلامات المائية العائمة.`
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer transition-colors ${
                            contact.showFloating
                              ? 'border-[#FECACA] dark:border-[#DC2626]/50 bg-[#FEF2F2] dark:bg-[#7F1D1D]/40 text-[#DC2626] dark:text-[#FCA5A5]'
                              : 'border-[#E2E8F0] dark:border-[#2B4C8C] bg-white dark:bg-[#0B1E3D] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>
                            {contact.showFloating ? 'ظاهر بالعلامة المائية' : 'إظهار بالعلامة المائية'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                      {!contact.isPrimarySales && (
                        <button
                          type="button"
                          disabled={contactBusy}
                          onClick={() =>
                            handleQuickUpdateContact(
                              contact,
                              { isPrimarySales: true },
                              `تم تعيين "${contact.label}" كرقم السلة والطلبات الرئيسي.`
                            )
                          }
                          className="w-full h-9 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
                        >
                          تعيين كرقم المبيعات الرئيسي للسلة
                        </button>
                      )}

                      {isConfirming ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={contactBusy}
                            onClick={() => handleDeleteContact(contact.id)}
                            className="h-10 text-xs font-semibold bg-[#DC2626] text-white rounded-lg cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteContactId(null)}
                            className="h-10 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg cursor-pointer"
                          >
                            تراجع
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => startEditingContact(contact)}
                            className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A] rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteContactId(contact.id)}
                            className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#FECACA] dark:border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/50 text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الرقم</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'orders' ? (
        <div className="space-y-4">
          {ordersLoading ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              جاري تحميل الطلبات...
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-12 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              لا توجد طلبات مسجلة حتى الآن. عند إتمام أي عميل لطلب من السلة سيظهر هنا تلقائياً.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#0F172A] dark:text-white font-semibold">{order.customerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{order.phone}</span>
                      {order.priceTier && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              order.priceTier === 'merchant'
                                ? 'bg-[#DCFCE7] dark:bg-[#14532D] text-[#15803D] dark:text-[#86EFAC]'
                                : 'bg-[#EFF6FF] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD]'
                            }`}
                          >
                            {order.priceTier === 'merchant' ? 'سعر التاجر' : 'عميل عادي'}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[#334155] dark:text-[#CBD5E1]">
                      {order.city} — {order.address}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {order.items.map((i) => formatOrderItemLabel(i)).join(' · ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                    <span className="text-base font-bold font-mono tabular-nums text-[#DC2626] dark:text-[#FCA5A5]">
                      {formatPrice(order.total)}
                    </span>
                    <select
                      value={order.status}
                      onChange={(e) =>
                        handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      className="h-10 px-3 text-xs font-semibold text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                    >
                      {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'users' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F2952] dark:text-white">
                إدارة حسابات العملاء واعتماد التجار
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                التاجر المعتمد يرى أسعار وخصومات التجار تلقائياً بعد تسجيل الدخول.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-white dark:bg-[#0F2444] rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C]">
              {(
                [
                  { key: 'all', label: `الكل (${users.length})` },
                  { key: 'pending', label: `طلبات معلقة (${pendingMerchantsCount})` },
                  { key: 'merchants', label: 'تجار معتمدون' },
                  { key: 'customers', label: 'عملاء عاديون' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setUserFilter(tab.key)}
                  className={`h-9 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    userFilter === tab.key
                      ? 'bg-[#1E3A8A] dark:bg-[#DC2626] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {usersLoading ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-8 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              جاري تحميل الحسابات...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] rounded-xl p-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">
              لا توجد حسابات مطابقة لهذا الفلتر حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredUsers.map((u) => {
                const isApproved = u.role === 'merchant' && u.merchantStatus === 'approved';
                const isPending = u.merchantStatus === 'pending';
                const isBusy = userBusyUid === u.uid;

                return (
                  <div
                    key={u.uid}
                    className={`bg-white dark:bg-[#0F2444] border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                      isPending
                        ? 'border-[#F59E0B] dark:border-[#D97706]'
                        : 'border-[#CBD5E1] dark:border-[#1E3A8A]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                            {isApproved && (
                              <Briefcase className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                            )}
                            <span>{u.displayName}</span>
                          </h3>
                          {u.email && (
                            <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                              {u.email}
                            </p>
                          )}
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold shrink-0 ${
                            isApproved
                              ? 'bg-[#DCFCE7] dark:bg-[#14532D] text-[#15803D] dark:text-[#86EFAC]'
                              : isPending
                              ? 'bg-[#FEF3C7] dark:bg-[#451A03] text-[#B45309] dark:text-[#FBBF24]'
                              : u.merchantStatus === 'rejected'
                              ? 'bg-[#FEE2E2] dark:bg-[#450A0A] text-[#DC2626] dark:text-[#FCA5A5]'
                              : 'bg-[#EFF6FF] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD]'
                          }`}
                        >
                          {isApproved
                            ? 'تاجر معتمد'
                            : isPending
                            ? 'طلب تاجر معلق'
                            : u.merchantStatus === 'rejected'
                            ? 'مرفوض (عميل عادي)'
                            : 'عميل عادي'}
                        </span>
                      </div>

                      <div className="text-xs text-[#475569] dark:text-[#CBD5E1] space-y-1">
                        {u.companyName && <p>النشاط التجاري: {u.companyName}</p>}
                        {u.phone && <p className="font-mono">الهاتف: {u.phone}</p>}
                        {(u.city || u.address) && (
                          <p>
                            العنوان: {[u.city, u.address].filter(Boolean).join(' — ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                      {!isApproved ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateUserTier(
                              u,
                              'merchant',
                              'approved',
                              `تم اعتماد "${u.displayName}" كتاجر وتفعيل أسعار التجار له.`
                            )
                          }
                          className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-bold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] disabled:opacity-60 cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>اعتماد كتاجر</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateUserTier(
                              u,
                              'customer',
                              'none',
                              `تم تحويل حساب "${u.displayName}" إلى عميل عادي.`
                            )
                          }
                          className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white rounded-lg cursor-pointer"
                        >
                          <span>تحويل لعميل عادي</span>
                        </button>
                      )}

                      {isPending && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateUserTier(
                              u,
                              'customer',
                              'rejected',
                              `تم رفض طلب التاجر لحساب "${u.displayName}" وبقاؤه عميل عادي.`
                            )
                          }
                          className="h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold border border-[#FECACA] dark:border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/50 text-[#DC2626] dark:text-[#FCA5A5] rounded-lg cursor-pointer"
                        >
                          <UserX className="w-4 h-4" />
                          <span>رفض الطلب</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <FacebookSharePanel
          products={products}
          categories={categories}
          contacts={contacts}
          initialProductId={facebookProductId}
        />
      )}

      {formModalOpen && (
        <ProductFormModal
          key={editingProduct?.id ?? 'new-product'}
          open={formModalOpen}
          editingProduct={editingProduct}
          categories={categories}
          onClose={() => {
            setFormModalOpen(false);
            setEditingProduct(null);
          }}
          onSaved={(savedProduct, isEdit) => {
            setActionMessage(
              isEdit
                ? `تم تحديث "${savedProduct.name}" في قاعدة بيانات Firebase وظهوره فوراً بالمتجر.`
                : `تم حفظ "${savedProduct.name}" في قاعدة بيانات Firebase وظهوره فوراً لجميع الزوار.`
            );
            setFormModalOpen(false);
            setEditingProduct(null);
          }}
        />
      )}
    </main>
  );
}
