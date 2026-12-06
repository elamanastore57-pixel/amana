import { Suspense, lazy, useEffect, useState } from 'react';
import { FloatingContactButtons } from './components/FloatingContactButtons';
import { Header, type ActiveView, type ThemeMode } from './components/Header';
import { StorefrontView } from './components/StorefrontView';
import { ADMIN_EMAIL } from './firebase';
import { subscribeCategories, subscribeProducts } from './services/firestoreStore';
import type {
  CartItem,
  CategoryItem,
  Product,
  ProductCategory,
} from './types';
import { getCategoryName, isProductOutOfStock } from './utils/format';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal').then((m) => ({
    default: m.ProductDetailModal,
  }))
);

interface AuthUserSummary {
  email: string | null;
  emailVerified: boolean;
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>('store');
  const [activeCategory, setActiveCategory] = useState<ProductCategory | 'all'>('all');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUserSummary | null>(null);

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

  // Lazy-load Firebase Auth only when Admin view is opened (saves ~100KB+ JS on initial load)
  useEffect(() => {
    if (activeView !== 'admin') return;
    let active = true;
    let unsubAuth: (() => void) | undefined;

    void import('./firebaseAuth').then(({ auth, onAuthStateChanged }) => {
      if (!active) return;
      unsubAuth = onAuthStateChanged(auth, (user) => {
        setCurrentUser(
          user
            ? { email: user.email, emailVerified: user.emailVerified }
            : null
        );
        setAuthReady(true);
      });
    });

    return () => {
      active = false;
      if (unsubAuth) unsubAuth();
    };
  }, [activeView]);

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
        setCart((prev) =>
          prev
            .map((item) => {
              const prod = nextProducts.find((p) => p.id === item.productId);
              if (!prod || isProductOutOfStock(prod)) return null;
              return {
                ...item,
                quantity: Math.min(item.quantity, prod.stock),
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

    return () => {
      unsubCategories();
      unsubProducts();
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Dynamic SEO canonical URL + live Catalog JSON-LD structured data (GEO/SEO)
  useEffect(() => {
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;

    const ldId = 'dynamic-catalog-jsonld';
    let script = document.getElementById(ldId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = ldId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'كتالوج الأمانة للأدوات الكهربائية والإضاءة الحديثة',
      numberOfItems: products.length,
      itemListElement: products.map((p, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Product',
          name: p.name,
          sku: p.sku,
          category: getCategoryName(categories, p.category),
          description: p.description || p.specs || p.name,
          image: p.imageUrl.startsWith('http')
            ? p.imageUrl
            : `${window.location.origin}${p.imageUrl}`,
          offers: {
            '@type': 'Offer',
            price: p.price,
            priceCurrency: 'EGP',
            availability: isProductOutOfStock(p)
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
            url: canonicalUrl,
          },
        },
      })),
    };
    script.textContent = JSON.stringify(itemList);
  }, [products, categories]);

  const showToast = (msg: string) => setToastMessage(msg);

  const isAdminAuthenticated = Boolean(
    currentUser &&
      currentUser.emailVerified &&
      currentUser.email === ADMIN_EMAIL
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
    setAuthReady(false);
    signOutIfLoaded();
    setActiveView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitAdminToStore = (cat: ProductCategory | 'all' = 'all') => {
    if (activeView === 'admin') {
      setCurrentUser(null);
      signOutIfLoaded();
    }
    setActiveView('store');
    setActiveCategory(cat);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    if (isProductOutOfStock(product)) {
      showToast('عذراً، هذا المنتج نفدت كميته حالياً.');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + quantity);
        if (nextQty === existing.quantity) {
          showToast('وصلت للحد الأقصى المتاح بالمخزون.');
          return prev;
        }
        showToast(`تمت إضافة "${product.name}" إلى السلة.`);
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: nextQty } : item
        );
      }
      showToast(`تمت إضافة "${product.name}" إلى السلة.`);
      return [...prev, { productId: product.id, quantity: Math.min(product.stock, quantity) }];
    });
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    const product = products.find((p) => p.id === productId);
    const maxStock = product ? product.stock : nextQty;
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.min(maxStock, nextQty) }
          : item
      )
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen bg-[#EEF4FC] dark:bg-[#081831] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col transition-colors">
      <Header
        activeView={activeView}
        activeCategory={activeCategory}
        categories={categories}
        cartCount={cartCount}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSelectStore={(cat = 'all') => exitAdminToStore(cat)}
        onOpenCart={() => setCartOpen(true)}
      />

      <div className="flex-1">
        {activeView === 'store' ? (
          <StorefrontView
            products={products}
            categories={categories}
            loading={loading}
            activeCategory={activeCategory}
            onCategoryChange={(cat) => {
              setActiveCategory(cat);
              const el = document.getElementById('catalog');
              if (el && cat !== 'all') {
                el.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            onSelectProduct={(p) => setSelectedProduct(p)}
            onAddToCart={(p) => handleAddToCart(p, 1)}
            onOpenAdmin={openAdminRequireLogin}
          />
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
              authReady={authReady}
              isAdminAuthenticated={isAdminAuthenticated}
              adminEmail={currentUser?.email ?? null}
              onBackToStore={() => exitAdminToStore('all')}
            />
          </Suspense>
        )}
      </div>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <Suspense fallback={null}>
          <ProductDetailModal
            key={selectedProduct.id}
            product={selectedProduct}
            categories={categories}
            inCartQty={
              cart.find((item) => item.productId === selectedProduct.id)?.quantity ?? 0
            }
            onClose={() => setSelectedProduct(null)}
            onAddToCart={handleAddToCart}
          />
        </Suspense>
      )}

      {/* Slide-over Cart & Checkout Drawer */}
      {cartOpen && (
        <Suspense fallback={null}>
          <CartDrawer
            open={cartOpen}
            items={cart}
            products={products}
            onClose={() => setCartOpen(false)}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => setCart([])}
          />
        </Suspense>
      )}

      {/* Floating WhatsApp & Call quick buttons (visible across all views) */}
      <FloatingContactButtons />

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
  );
}
