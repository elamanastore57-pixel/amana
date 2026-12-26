import { Suspense, lazy, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { FloatingContactButtons } from './components/FloatingContactButtons';
import { Header, type ActiveView, type ThemeMode } from './components/Header';
import { StorefrontView } from './components/StorefrontView';
import { ADMIN_EMAIL } from './firebase';
import {
  ensureUserProfileOnAuth,
  subscribeCategories,
  subscribeContacts,
  subscribeProducts,
  subscribePublicSettings,
  subscribeUserProfile,
} from './services/firestoreStore';
import type {
  CartItem,
  CategoryItem,
  Product,
  ProductCategory,
  PurchaseUnit,
  StoreContact,
  UserProfile,
} from './types';
import {
  DEFAULT_STORE_CONTACTS,
  PURCHASE_UNIT_LABELS,
  getCategoryName,
  getPrimarySalesContact,
  getProductImageShareUrl,
  getProductPagePath,
  isProductOutOfStock,
} from './utils/format';

const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const ProductPage = lazy(() =>
  import('./components/ProductPage').then((m) => ({
    default: m.ProductPage,
  }))
);

interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

const DEFAULT_SEO_TITLE =
  'الأمانة للأدوات الكهربائية والإضاءة الحديثة | تسوق أونلاين في مصر';
const DEFAULT_SEO_DESCRIPTION =
  'متجر الأمانة للأدوات الكهربائية والإضاءة الحديثة في مصر: لمبات ليد، سبوت لايت، ثريات، مفاتيح وأفياش، كابلات وشنيور لاسلكي بضمان وتوصيل لجميع المحافظات.';
const DEFAULT_OG_IMAGE_PATH = '/src/assets/images/hero_lighting_showroom_1796402374811.jpg';

function setMetaContent(selector: string, attrName: 'name' | 'property', attrVal: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  el.content = content;
}

function buildProductSchema(
  p: Product,
  categories: CategoryItem[],
  origin: string
): Record<string, unknown> {
  const productUrl = `${origin}${getProductPagePath(p.id)}`;
  return {
    '@type': 'Product',
    name: p.name,
    sku: p.sku,
    category: getCategoryName(categories, p.category),
    description: p.description || p.specs || `${p.name} من الأمانة للأدوات الكهربائية والإضاءة الحديثة`,
    image: getProductImageShareUrl(p, origin),
    url: productUrl,
    brand: {
      '@type': 'Brand',
      name: 'الأمانة للأدوات الكهربائية والإضاءة الحديثة',
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'EGP',
      itemCondition: 'https://schema.org/NewCondition',
      availability: isProductOutOfStock(p)
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
      url: productUrl,
      seller: {
        '@type': 'Organization',
        name: 'الأمانة للأدوات الكهربائية والإضاءة الحديثة',
      },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: {
          '@type': 'MonetaryAmount',
          value: 60,
          currency: 'EGP',
        },
        shippingDestination: {
          '@type': 'DefinedRegion',
          addressCountry: 'EG',
        },
      },
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'EG',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 14,
      },
    },
  };
}

function readUrlState(): {
  category: ProductCategory | 'all';
  productId: string | null;
  query: string;
} {
  try {
    const pathMatch = window.location.pathname.match(/^\/product\/([^/?#]+)\/?$/);
    const params = new URLSearchParams(window.location.search);
    const pathProductId = pathMatch ? decodeURIComponent(pathMatch[1]).trim() : '';
    const queryProductId = params.get('product')?.trim() || '';
    return {
      category: (params.get('category') || 'all').trim() || 'all',
      productId: pathProductId || queryProductId || null,
      query: params.get('q') || '',
    };
  } catch {
    return { category: 'all', productId: null, query: '' };
  }
}

export default function App() {
  const initialUrl = readUrlState();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [firestoreContacts, setFirestoreContacts] = useState<StoreContact[]>([]);
  const [contactsInitialized, setContactsInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>('store');
  const [activeCategory, setActiveCategory] = useState<ProductCategory | 'all'>(initialUrl.category);
  const [searchQuery, setSearchQuery] = useState(initialUrl.query);
  const [pendingProductId, setPendingProductId] = useState<string | null>(initialUrl.productId);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMounted, setAccountMounted] = useState(false);
  const [accountLoginReason, setAccountLoginReason] = useState<'account' | 'checkout'>('account');
  const [resumeCheckoutAfterAuth, setResumeCheckoutAfterAuth] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUserSummary | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('alamana-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });

  const [toastMessage, setToastMessage] = useState('');

  // Sync Day/Night class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('alamana-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Restore Firebase Auth session (customers, merchants & admin) asynchronously
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | undefined;

    void import('./firebaseAuth').then(({ auth, onAuthStateChanged }) => {
      if (!active) return;
      unsubAuth = onAuthStateChanged(auth, (user) => {
        if (user) {
          setCurrentUser({
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            emailVerified: user.emailVerified,
          });
          if (user.email !== ADMIN_EMAIL) {
            void ensureUserProfileOnAuth({
              uid: user.uid,
              email: user.email || '',
              displayName:
                user.displayName || user.email?.split('@')[0] || 'عميل الأمانة',
            }).catch(() => {});
          }
        } else {
          setCurrentUser(null);
          setUserProfile(null);
        }
        setAuthReady(true);
      });
    });

    return () => {
      active = false;
      if (unsubAuth) unsubAuth();
    };
  }, []);

  // Subscribe to signed-in user's profile (role & merchant approval status)
  useEffect(() => {
    if (!currentUser?.uid) {
      setUserProfile(null);
      return;
    }
    const unsub = subscribeUserProfile(
      currentUser.uid,
      (profile) => {
        setUserProfile(profile);
      },
      () => {
        // Ignore until /users rule is published
      }
    );
    return () => unsub();
  }, [currentUser?.uid]);

  // Subscribe to real-time Firestore catalog (cached locally for instant repeat loads)
  useEffect(() => {
    let productsLoaded = false;
    let categoriesLoaded = false;

    const finishLoading = () => {
      if (productsLoaded && categoriesLoaded) {
        setLoading(false);
      }
    };

    const unsubCategories = subscribeCategories(
      (nextCategories) => {
        setCategories(nextCategories);
        categoriesLoaded = true;
        finishLoading();
        setActiveCategory((prev) =>
          prev !== 'all' && !nextCategories.some((c) => c.id === prev) ? 'all' : prev
        );
      },
      () => {
        categoriesLoaded = true;
        finishLoading();
      }
    );

    const unsubProducts = subscribeProducts(
      (nextProducts) => {
        setProducts(nextProducts);
        productsLoaded = true;
        finishLoading();
        setSelectedProduct((prevSelected) =>
          prevSelected
            ? nextProducts.find((p) => p.id === prevSelected.id) ?? null
            : prevSelected
        );
        setCart((prev) =>
          prev
            .map((item) => {
              const prod = nextProducts.find((p) => p.id === item.productId);
              if (!prod || isProductOutOfStock(prod)) return null;
              const maxQty =
                item.unit === 'carton'
                  ? 99
                  : Math.max(1, Math.min(99, prod.stock));
              return {
                ...item,
                quantity: Math.min(item.quantity, maxQty),
              };
            })
            .filter((x): x is CartItem => x !== null)
        );
      },
      () => {
        productsLoaded = true;
        finishLoading();
      }
    );

    const unsubContacts = subscribeContacts(
      (nextContacts) => {
        setFirestoreContacts(nextContacts);
      },
      () => {
        // Keep fallback defaults until Firestore rules/connection are available
      }
    );

    const unsubSettings = subscribePublicSettings(
      (settings) => {
        setContactsInitialized(settings.contactsInitialized);
      },
      () => {
        // Ignore until /settings/public rule is published
      }
    );

    return () => {
      unsubCategories();
      unsubProducts();
      unsubContacts();
      unsubSettings();
    };
  }, []);

  // Resolve deep-linked /product/:id or ?product=<id> once products load & keep popstate synced
  useEffect(() => {
    if (!pendingProductId || loading) return;
    const match = products.find((p) => p.id === pendingProductId);
    if (match) {
      setSelectedProduct(match);
      try {
        const targetPath = getProductPagePath(match.id);
        if (window.location.pathname !== targetPath || window.location.search.includes('product=')) {
          window.history.replaceState(null, '', targetPath);
        }
      } catch {
        // ignore URL errors
      }
    }
    setPendingProductId(null);
  }, [pendingProductId, products, loading]);

  useEffect(() => {
    const onPopState = () => {
      const next = readUrlState();
      setActiveCategory(next.category);
      setSearchQuery(next.query);
      if (next.productId) {
        const match = products.find((p) => p.id === next.productId) ?? null;
        setSelectedProduct(match);
        if (!match) setPendingProductId(next.productId);
      } else {
        setSelectedProduct(null);
        setPendingProductId(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products]);

  const syncUrlParams = (
    next: { category?: ProductCategory | 'all'; productId?: string | null; query?: string },
    push = false
  ) => {
    if (activeView === 'admin') return;
    try {
      const cat = next.category !== undefined ? next.category : activeCategory;
      const prod = next.productId !== undefined ? next.productId : selectedProduct?.id ?? null;
      const q = next.query !== undefined ? next.query : searchQuery;

      let nextRelative: string;
      if (prod) {
        nextRelative = getProductPagePath(prod);
      } else {
        const params = new URLSearchParams();
        if (cat && cat !== 'all') params.set('category', cat);
        if (q.trim()) params.set('q', q.trim());
        const qs = params.toString();
        nextRelative = qs ? `/?${qs}` : '/';
      }

      const currentRelative = `${window.location.pathname}${window.location.search}`;
      if (nextRelative !== currentRelative) {
        if (push) {
          window.history.pushState(null, '', nextRelative);
        } else {
          window.history.replaceState(null, '', nextRelative);
        }
      }
    } catch {
      // ignore URL errors
    }
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Dynamic SEO title, description, OpenGraph, canonical URL + live Catalog/Product JSON-LD (GEO/SEO)
  useEffect(() => {
    const origin = window.location.origin;
    const activeCatName =
      activeCategory !== 'all' ? getCategoryName(categories, activeCategory) : '';

    let canonicalUrl = `${origin}/`;
    let pageTitle = DEFAULT_SEO_TITLE;
    let pageDescription = DEFAULT_SEO_DESCRIPTION;
    let pageImage = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

    if (selectedProduct) {
      const catName = getCategoryName(categories, selectedProduct.category);
      canonicalUrl = `${origin}${getProductPagePath(selectedProduct.id)}`;
      pageTitle = `${selectedProduct.name} — ${catName} | الأمانة للأدوات الكهربائية`;
      pageDescription = `${
        selectedProduct.description || selectedProduct.specs || selectedProduct.name
      } — متاح بالقطعة والكرتونة (${
        selectedProduct.warranty || 'ضمان معتمد'
      }) مع الشحن لجميع محافظات مصر.`;
      pageImage = getProductImageShareUrl(selectedProduct, origin);
    } else if (activeCategory !== 'all' && activeCatName) {
      canonicalUrl = `${origin}/?category=${encodeURIComponent(activeCategory)}`;
      pageTitle = `${activeCatName} | الأمانة للأدوات الكهربائية والإضاءة الحديثة`;
      pageDescription = `تسوق أحدث منتجات قسم ${activeCatName} من الأمانة للأدوات الكهربائية والإضاءة الحديثة في مصر بضمان معتمد وتوصيل لجميع المحافظات.`;
    }

    document.title = pageTitle;

    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    setMetaContent('meta[name="description"]', 'name', 'description', pageDescription);
    setMetaContent('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMetaContent('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    setMetaContent('meta[property="og:description"]', 'property', 'og:description', pageDescription);
    setMetaContent('meta[property="og:image"]', 'property', 'og:image', pageImage);
    setMetaContent('meta[name="twitter:title"]', 'name', 'twitter:title', pageTitle);
    setMetaContent('meta[name="twitter:description"]', 'name', 'twitter:description', pageDescription);
    setMetaContent('meta[name="twitter:image"]', 'name', 'twitter:image', pageImage);

    const ldId = 'dynamic-catalog-jsonld';
    let script = document.getElementById(ldId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = ldId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const breadcrumbItems: Record<string, unknown>[] = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'الرئيسية',
        item: `${origin}/`,
      },
    ];
    if (selectedProduct) {
      const prodCatName = getCategoryName(categories, selectedProduct.category);
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 2,
        name: prodCatName,
        item: `${origin}/?category=${encodeURIComponent(selectedProduct.category)}`,
      });
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 3,
        name: selectedProduct.name,
        item: `${origin}${getProductPagePath(selectedProduct.id)}`,
      });
    } else if (activeCategory !== 'all' && activeCatName) {
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: 2,
        name: activeCatName,
        item: `${origin}/?category=${encodeURIComponent(activeCategory)}`,
      });
    }

    const graph: Record<string, unknown>[] = [
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
      {
        '@type': 'ItemList',
        name:
          activeCategory !== 'all' && activeCatName
            ? `كتالوج ${activeCatName} — الأمانة للأدوات الكهربائية والإضاءة الحديثة`
            : 'كتالوج الأمانة للأدوات الكهربائية والإضاءة الحديثة',
        numberOfItems: products.length,
        itemListElement: products.slice(0, 100).map((p, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: buildProductSchema(p, categories, origin),
        })),
      },
    ];

    if (selectedProduct) {
      graph.unshift(buildProductSchema(selectedProduct, categories, origin));
    }

    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': graph,
    });
  }, [products, categories, selectedProduct, activeCategory]);

  const showToast = (msg: string) => setToastMessage(msg);

  const isAdminAuthenticated = Boolean(
    currentUser &&
      currentUser.emailVerified &&
      currentUser.email === ADMIN_EMAIL
  );

  const isApprovedMerchant = Boolean(
    currentUser &&
      userProfile &&
      userProfile.role === 'merchant' &&
      userProfile.merchantStatus === 'approved'
  );

  const signOutIfLoaded = () => {
    void import('./firebaseAuth').then(({ auth, signOut }) => {
      if (auth.currentUser) {
        void signOut(auth);
      }
    });
  };

  const openAdminRequireLogin = () => {
    // Sign out on every entry so admin authentication is always required fresh
    setCurrentUser(null);
    setUserProfile(null);
    signOutIfLoaded();
    setActiveView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitAdminToStore = (cat: ProductCategory | 'all' = 'all') => {
    if (activeView === 'admin' && isAdminAuthenticated) {
      setCurrentUser(null);
      setUserProfile(null);
      signOutIfLoaded();
    }
    setActiveView('store');
    setActiveCategory(cat);
    setSelectedProduct(null);
    syncUrlParams({ category: cat, productId: null }, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isShopperSignedIn = Boolean(currentUser);

  const openAccountModal = (reason: 'account' | 'checkout' = 'account') => {
    setAccountLoginReason(reason);
    setAccountMounted(true);
    setAccountOpen(true);
  };

  const handleRequestLoginForCheckout = () => {
    setCartOpen(false);
    setResumeCheckoutAfterAuth(true);
    openAccountModal('checkout');
  };

  const handleAuthSuccessForCheckout = () => {
    setAccountOpen(false);
    if (resumeCheckoutAfterAuth) {
      setResumeCheckoutAfterAuth(false);
      setCartInitialStep('checkout');
      setCartOpen(true);
    }
  };

  const handleAddToCart = (
    product: Product,
    quantity = 1,
    unit: PurchaseUnit = 'piece'
  ) => {
    if (isProductOutOfStock(product)) {
      showToast('عذراً، هذا المنتج نفدت كميته حالياً.');
      return;
    }
    const maxQty =
      unit === 'carton' ? 99 : Math.max(1, Math.min(99, product.stock));
    setCart((prev) => {
      const existing = prev.find(
        (item) => item.productId === product.id && item.unit === unit
      );
      if (existing) {
        const nextQty = Math.min(maxQty, existing.quantity + quantity);
        if (nextQty === existing.quantity) {
          showToast('وصلت للحد الأقصى المتاح.');
          return prev;
        }
        showToast(
          `تمت إضافة "${product.name}" (${PURCHASE_UNIT_LABELS[unit]}) إلى السلة.`
        );
        return prev.map((item) =>
          item.productId === product.id && item.unit === unit
            ? { ...item, quantity: nextQty }
            : item
        );
      }
      showToast(
        `تمت إضافة "${product.name}" (${PURCHASE_UNIT_LABELS[unit]}) إلى السلة.`
      );
      return [
        ...prev,
        {
          productId: product.id,
          unit,
          quantity: Math.max(1, Math.min(maxQty, quantity)),
        },
      ];
    });
  };

  const handleBuyNow = (
    product: Product,
    quantity = 1,
    unit: PurchaseUnit = 'piece'
  ) => {
    if (isProductOutOfStock(product)) {
      showToast('عذراً، هذا المنتج نفدت كميته حالياً.');
      return;
    }
    handleAddToCart(product, quantity, unit);
    if (isShopperSignedIn) {
      setCartInitialStep('checkout');
      setCartOpen(true);
    } else {
      setResumeCheckoutAfterAuth(true);
      openAccountModal('checkout');
    }
  };

  const handleUpdateCartQty = (
    productId: string,
    unit: PurchaseUnit,
    nextQty: number
  ) => {
    if (nextQty <= 0) {
      setCart((prev) =>
        prev.filter((item) => !(item.productId === productId && item.unit === unit))
      );
      return;
    }
    const product = products.find((p) => p.id === productId);
    const maxStock =
      unit === 'carton'
        ? 99
        : product
        ? Math.max(1, Math.min(99, product.stock))
        : Math.min(99, nextQty);
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId && item.unit === unit
          ? { ...item, quantity: Math.min(maxStock, nextQty) }
          : item
      )
    );
  };

  const handleChangeCartUnit = (
    productId: string,
    fromUnit: PurchaseUnit,
    toUnit: PurchaseUnit
  ) => {
    if (fromUnit === toUnit) return;
    const product = products.find((p) => p.id === productId);
    const maxTarget =
      toUnit === 'carton'
        ? 99
        : product
        ? Math.max(1, Math.min(99, product.stock))
        : 99;

    setCart((prev) => {
      const source = prev.find(
        (item) => item.productId === productId && item.unit === fromUnit
      );
      if (!source) return prev;
      const target = prev.find(
        (item) => item.productId === productId && item.unit === toUnit
      );
      if (target) {
        return prev
          .filter((item) => !(item.productId === productId && item.unit === fromUnit))
          .map((item) =>
            item.productId === productId && item.unit === toUnit
              ? { ...item, quantity: Math.min(maxTarget, item.quantity + source.quantity) }
              : item
          );
      }
      return prev.map((item) =>
        item.productId === productId && item.unit === fromUnit
          ? {
              ...item,
              unit: toUnit,
              quantity: Math.min(maxTarget, item.quantity),
            }
          : item
      );
    });
  };

  const handleRemoveCartItem = (productId: string, unit: PurchaseUnit) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.unit === unit))
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const effectiveContacts =
    contactsInitialized || firestoreContacts.length > 0
      ? firestoreContacts
      : DEFAULT_STORE_CONTACTS;
  const primaryContact = getPrimarySalesContact(effectiveContacts);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#EEF4FC] dark:bg-[#081831] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col transition-colors">
        <Header
          activeView={activeView}
          activeCategory={activeCategory}
          categories={categories}
          cartCount={cartCount}
          theme={theme}
          isSignedIn={Boolean(currentUser && currentUser.email !== ADMIN_EMAIL)}
          isApprovedMerchant={isApprovedMerchant}
          accountName={userProfile?.displayName || currentUser?.displayName || null}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onSelectStore={(cat = 'all') => exitAdminToStore(cat)}
          onOpenCart={() => {
            setCartInitialStep('cart');
            setCartOpen(true);
          }}
          onOpenAccount={() => openAccountModal('account')}
        />

        <div className="flex-1">
          {activeView === 'store' ? (
            selectedProduct ? (
              <Suspense
                fallback={
                  <div className="max-w-[1280px] mx-auto px-3 sm:px-8 py-16 text-center text-sm text-[#475569] dark:text-[#BFDBFE]">
                    جاري تحميل صفحة المنتج...
                  </div>
                }
              >
                <ProductPage
                  key={selectedProduct.id}
                  product={selectedProduct}
                  allProducts={products}
                  categories={categories}
                  primaryContact={primaryContact}
                  inCartPieceQty={
                    cart.find(
                      (item) => item.productId === selectedProduct.id && item.unit === 'piece'
                    )?.quantity ?? 0
                  }
                  inCartCartonQty={
                    cart.find(
                      (item) => item.productId === selectedProduct.id && item.unit === 'carton'
                    )?.quantity ?? 0
                  }
                  isApprovedMerchant={isApprovedMerchant}
                  onBackToStore={() => {
                    setSelectedProduct(null);
                    syncUrlParams({ productId: null }, true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onSelectCategory={(cat) => {
                    setSelectedProduct(null);
                    setActiveCategory(cat);
                    syncUrlParams({ category: cat, productId: null }, true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onSelectProduct={(p) => {
                    setSelectedProduct(p);
                    syncUrlParams({ productId: p.id }, true);
                  }}
                  onAddToCart={handleAddToCart}
                  onBuyNow={handleBuyNow}
                />
              </Suspense>
            ) : pendingProductId && loading ? (
              <div className="max-w-[1280px] mx-auto px-3 sm:px-8 py-20 text-center text-sm text-[#475569] dark:text-[#BFDBFE]">
                جاري تحميل صفحة المنتج...
              </div>
            ) : (
              <StorefrontView
                products={products}
                categories={categories}
                contacts={effectiveContacts}
                loading={loading}
                activeCategory={activeCategory}
                searchQuery={searchQuery}
                isApprovedMerchant={isApprovedMerchant}
                userProfile={userProfile}
                isSignedIn={Boolean(currentUser && currentUser.email !== ADMIN_EMAIL)}
                onSearchChange={(q) => {
                  setSearchQuery(q);
                  syncUrlParams({ query: q }, false);
                }}
                onCategoryChange={(cat) => {
                  setActiveCategory(cat);
                  syncUrlParams({ category: cat, productId: null }, true);
                  const el = document.getElementById('catalog');
                  if (el && cat !== 'all') {
                    el.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                onSelectProduct={(p) => {
                  setSelectedProduct(p);
                  syncUrlParams({ productId: p.id }, true);
                }}
                onAddToCart={(p, unit) => handleAddToCart(p, 1, unit)}
                onOpenAdmin={openAdminRequireLogin}
                onOpenAccount={() => openAccountModal('account')}
              />
            )
          ) : (
            <Suspense
              fallback={
                <div className="max-w-[1280px] mx-auto px-3 sm:px-8 py-16 text-center text-sm text-[#475569] dark:text-[#BFDBFE]">
                  جاري تحميل لوحة الإدارة...
                </div>
              }
            >
              <AdminDashboard
                products={products}
                categories={categories}
                contacts={effectiveContacts}
                rawFirestoreContacts={firestoreContacts}
                contactsInitialized={contactsInitialized}
                authReady={authReady}
                isAdminAuthenticated={isAdminAuthenticated}
                adminEmail={currentUser?.email ?? null}
                onBackToStore={() => exitAdminToStore('all')}
              />
            </Suspense>
          )}
        </div>

        {/* Slide-over Cart & Checkout Drawer */}
        {cartOpen && (
          <Suspense fallback={null}>
            <CartDrawer
              open={cartOpen}
              initialStep={cartInitialStep}
              items={cart}
              products={products}
              primaryContact={primaryContact}
              isSignedIn={isShopperSignedIn}
              isApprovedMerchant={isApprovedMerchant}
              userProfile={userProfile}
              onClose={() => setCartOpen(false)}
              onRequestLoginForCheckout={handleRequestLoginForCheckout}
              onUpdateQty={handleUpdateCartQty}
              onChangeUnit={handleChangeCartUnit}
              onRemoveItem={handleRemoveCartItem}
              onClearCart={() => setCart([])}
            />
          </Suspense>
        )}

        {/* Animated Customer & Merchant Account / Checkout Login Modal */}
        {accountMounted && (
          <Suspense fallback={null}>
            <AccountModal
              open={accountOpen}
              reason={accountLoginReason}
              authUser={currentUser}
              userProfile={userProfile}
              onClose={() => {
                setAccountOpen(false);
                setResumeCheckoutAfterAuth(false);
              }}
              onAuthSuccess={handleAuthSuccessForCheckout}
              onProfileEnsured={(profile) => setUserProfile(profile)}
            />
          </Suspense>
        )}

        {/* Floating WhatsApp & Call quick buttons (visible across all views) */}
        <FloatingContactButtons contacts={effectiveContacts} />

        {/* Non-intrusive bottom feedback toast */}
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-5 left-5 z-50 px-4 py-3 rounded-lg bg-[#DC2626] text-white text-xs font-semibold shadow-lg border border-[#F87171]/40"
          >
            {toastMessage}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
