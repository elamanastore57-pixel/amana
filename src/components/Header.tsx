import { useState } from 'react';
import { Briefcase, Menu, Moon, ShoppingBag, Sun, User, X } from 'lucide-react';
import type { CategoryItem, ProductCategory } from '../types';
import { BrandLogo } from './BrandLogo';

export type ActiveView = 'store' | 'admin';
export type ThemeMode = 'light' | 'dark';

interface HeaderProps {
  activeView: ActiveView;
  activeCategory: ProductCategory | 'all';
  categories: CategoryItem[];
  cartCount: number;
  theme: ThemeMode;
  isSignedIn: boolean;
  isApprovedMerchant: boolean;
  accountName: string | null;
  onToggleTheme: () => void;
  onSelectStore: (category?: ProductCategory | 'all') => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
}

export function Header({
  activeView,
  activeCategory,
  categories,
  cartCount,
  theme,
  isSignedIn,
  isApprovedMerchant,
  accountName,
  onToggleTheme,
  onSelectStore,
  onOpenCart,
  onOpenAccount,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    `text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 py-1 border-b-2 ${
      isActive
        ? 'text-[#1E3A8A] dark:text-white border-[#DC2626]'
        : 'text-[#475569] dark:text-[#CBD5E1] border-transparent hover:text-[#1E3A8A] dark:hover:text-white hover:border-[#CBD5E1] dark:hover:border-[#3B82F6]/50'
    }`;

  // Keep top bar uncluttered (1 store link + up to 3 primary categories = 4 links)
  const topNavCategories = categories.slice(0, 3);
  const isDark = theme === 'dark';

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B1E3D]/95 backdrop-blur-sm border-b border-[#CBD5E1] dark:border-[#1E3A8A]">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-8 min-h-[72px] sm:min-h-[76px] py-2 flex items-center justify-between gap-2 sm:gap-6 md:gap-8">
        {/* Zone 1: Brand Logo */}
        <button
          type="button"
          onClick={() => {
            onSelectStore('all');
            setMobileMenuOpen(false);
          }}
          aria-label="الأمانة للأدوات الكهربائية والإضاءة الحديثة"
          className="min-w-0 flex-1 md:flex-initial text-right rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#DC2626] cursor-pointer"
        >
          <BrandLogo variant="header" />
        </button>

        {/* Zone 2: Single-line dynamic customer nav links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="التنقل الرئيسي">
          <button
            type="button"
            onClick={() => onSelectStore('all')}
            className={`${navLinkClass(activeView === 'store' && activeCategory === 'all')} cursor-pointer`}
          >
            المتجر
          </button>
          {topNavCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectStore(cat.id)}
              className={`${navLinkClass(
                activeView === 'store' && activeCategory === cat.id
              )} cursor-pointer`}
            >
              {cat.name}
            </button>
          ))}
        </nav>

        {/* Zone 3: Social Icons + Theme Toggle + Primary Cart Action + Mobile Menu */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="https://www.facebook.com/profile.php?id=61596847936262&locale=ar_AR"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="صفحة الأمانة على فيسبوك"
            title="فيسبوك"
            className="hidden sm:inline-flex w-10 h-10 items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1877F2] dark:text-[#60A5FA] hover:bg-[#1877F2] hover:text-white hover:border-[#1877F2] transition-colors shrink-0"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22 12.07C22 6.508 17.523 2 12 2S2 6.508 2 12.07c0 5.025 3.657 9.19 8.438 9.945v-7.035H7.898v-2.91h2.54V9.85c0-2.52 1.492-3.913 3.777-3.913 1.094 0 2.238.197 2.238.197v2.476h-1.26c-1.243 0-1.63.776-1.63 1.573v1.887h2.773l-.443 2.91h-2.33v7.035C18.343 21.26 22 17.095 22 12.07Z" />
            </svg>
          </a>

          <a
            href="https://www.tiktok.com/@elamanastore1?is_from_webapp=1&sender_device=pc"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="حساب الأمانة على تيك توك"
            title="تيك توك"
            className="hidden sm:inline-flex w-10 h-10 items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white hover:bg-[#0F172A] hover:text-white dark:hover:bg-white dark:hover:text-[#0F172A] transition-colors shrink-0"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
            </svg>
          </a>

          <button
            type="button"
            onClick={onOpenAccount}
            title={isSignedIn ? 'إدارة حسابي' : 'تسجيل الدخول للتجار والعملاء'}
            className={`inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3.5 text-xs font-semibold rounded-lg border transition-colors shrink-0 cursor-pointer ${
              isApprovedMerchant
                ? 'border-[#86EFAC] dark:border-[#16A34A]/60 bg-[#F0FDF4] dark:bg-[#052E16]/70 text-[#15803D] dark:text-[#4ADE80]'
                : isSignedIn
                ? 'border-[#93C5FD] dark:border-[#3B82F6]/60 bg-[#EFF6FF] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#93C5FD]'
                : 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A]'
            }`}
          >
            {isApprovedMerchant ? (
              <Briefcase className="w-4 h-4 shrink-0" />
            ) : (
              <User className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline max-w-[100px] truncate">
              {isApprovedMerchant
                ? 'حساب تاجر'
                : isSignedIn && accountName
                ? accountName
                : 'دخول / حسابي'}
            </span>
            <span className="sm:hidden">
              {isApprovedMerchant ? 'تاجر' : isSignedIn ? 'حسابي' : 'دخول'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
            aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] text-[#1E3A8A] dark:text-[#FDE047] hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-4 text-xs sm:text-sm font-semibold bg-[#1E3A8A] dark:bg-[#DC2626] text-white rounded-lg hover:bg-[#1D4ED8] dark:hover:bg-[#B91C1C] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>السلة</span>
            <span className="hidden sm:inline">التسوق</span>
            {cartCount > 0 && (
              <span className="font-mono tabular-nums text-xs text-[#FCA5A5] dark:text-white">
                ({cartCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden w-10 h-10 flex items-center justify-center text-[#1E3A8A] dark:text-white rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] hover:bg-[#E2E8F0] dark:hover:bg-[#1E3A8A] shrink-0 cursor-pointer"
            aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Compact Social Icons Strip visible at the top on mobile */}
      <div className="sm:hidden border-t border-[#E2E8F0] dark:border-[#1E3A8A]/70 bg-[#F8FAFC]/90 dark:bg-[#081831]/70 px-3 py-1.5 flex items-center justify-center gap-3 text-xs font-semibold">
        <a
          href="https://www.facebook.com/profile.php?id=61596847936262&locale=ar_AR"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="صفحة الأمانة على فيسبوك"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[#1877F2] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#132B52] transition-colors"
        >
          <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22 12.07C22 6.508 17.523 2 12 2S2 6.508 2 12.07c0 5.025 3.657 9.19 8.438 9.945v-7.035H7.898v-2.91h2.54V9.85c0-2.52 1.492-3.913 3.777-3.913 1.094 0 2.238.197 2.238.197v2.476h-1.26c-1.243 0-1.63.776-1.63 1.573v1.887h2.773l-.443 2.91h-2.33v7.035C18.343 21.26 22 17.095 22 12.07Z" />
          </svg>
          <span>فيسبوك</span>
        </a>
        <span className="text-[#CBD5E1] dark:text-[#2B4C8C]" aria-hidden="true">|</span>
        <a
          href="https://www.tiktok.com/@elamanastore1?is_from_webapp=1&sender_device=pc"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="حساب الأمانة على تيك توك"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#132B52] transition-colors"
        >
          <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
          </svg>
          <span>تيك توك</span>
        </a>
      </div>

      {/* Mobile navigation */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#CBD5E1] dark:border-[#1E3A8A] bg-white dark:bg-[#0B1E3D] px-3 py-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectStore('all');
              setMobileMenuOpen(false);
            }}
            className={`h-11 px-3 rounded-lg text-xs sm:text-sm font-semibold text-center border ${
              activeView === 'store' && activeCategory === 'all'
                ? 'bg-[#1E3A8A] dark:bg-[#DC2626] text-white border-[#1E3A8A] dark:border-[#DC2626]'
                : 'bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white border-[#CBD5E1] dark:border-[#2B4C8C]'
            }`}
          >
            المتجر
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectStore(cat.id);
                setMobileMenuOpen(false);
              }}
              className={`h-11 px-3 rounded-lg text-xs sm:text-sm font-semibold text-center truncate border ${
                activeView === 'store' && activeCategory === cat.id
                  ? 'bg-[#1E3A8A] dark:bg-[#DC2626] text-white border-[#1E3A8A] dark:border-[#DC2626]'
                  : 'bg-[#F8FAFC] dark:bg-[#132B52] text-[#0F172A] dark:text-white border-[#CBD5E1] dark:border-[#2B4C8C]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
