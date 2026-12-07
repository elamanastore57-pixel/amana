import { useEffect, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  LogOut,
  Package,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from '../firebaseAuth';
import {
  ensureUserProfileOnAuth,
  subscribeUserOrders,
  updateOwnUserProfile,
} from '../services/firestoreStore';
import {
  ORDER_STATUS_LABELS,
  type Order,
  type UserProfile,
  type UserRole,
} from '../types';
import { formatPrice } from '../utils/format';

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

interface AccountModalProps {
  open: boolean;
  authUser: AuthUserInfo | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onProfileEnsured?: (profile: UserProfile) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجل بالفعل. قم بتسجيل الدخول أو استخدم استعادة كلمة المرور.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً. يجب أن تكون ٦ أحرف أو أرقام على الأقل.';
    case 'auth/too-many-requests':
      return 'تم إجراء محاولات كثيرة متتالية. انتظر قليلاً ثم حاول مرة أخرى.';
    case 'auth/operation-not-allowed':
      return 'طريقة الدخول هذه غير مفعّلة بعد في إعدادات Firebase (Authentication → Sign-in method).';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `الدومين الحالي (${host}) غير مضاف في Authorized domains داخل Firebase Authentication.`;
    }
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'تم إغلاق نافذة Google قبل إتمام الدخول.';
    case 'auth/popup-blocked':
      return 'المتصفح حجب النافذة المنبثقة. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بالإنترنت. تحقق من الشبكة وحاول مرة أخرى.';
    default:
      if (err instanceof Error && !err.message.startsWith('{') && err.message.length < 180) {
        return err.message;
      }
      return `حدث خطأ أثناء العملية${code ? ` (${code})` : ''}. حاول مرة أخرى.`;
  }
}

export function AccountModal({
  open,
  authUser,
  userProfile,
  onClose,
  onProfileEnsured,
}: AccountModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [accountSubTab, setAccountSubTab] = useState<'profile' | 'orders'>('profile');

  // Auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [requestedRole, setRequestedRole] = useState<UserRole>('customer');

  // Logged-in profile edit fields
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCompany, setEditCompany] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Orders history for logged-in user
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setEditName(userProfile.displayName || '');
      setEditPhone(userProfile.phone || '');
      setEditCity(userProfile.city || '');
      setEditAddress(userProfile.address || '');
      setEditCompany(userProfile.companyName || '');
    } else if (authUser) {
      setEditName(authUser.displayName || '');
    }
  }, [userProfile, authUser]);

  useEffect(() => {
    if (!open || !authUser?.uid || accountSubTab !== 'orders') return;
    setOrdersLoading(true);
    const unsub = subscribeUserOrders(
      authUser.uid,
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );
    return () => unsub();
  }, [open, authUser?.uid, accountSubTab]);

  if (!open) return null;

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('كلمة المرور يجب أن تكون ٦ أحرف أو أرقام على الأقل.');
      return;
    }

    if (authTab === 'register' && fullName.trim().length < 2) {
      setErrorMsg('يرجى إدخال الاسم الكامل (حرفان على الأقل).');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const cleanName = fullName.trim();
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        const ensured = await ensureUserProfileOnAuth({
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          displayName: cleanName,
          phone: phone.trim(),
          companyName: companyName.trim(),
          requestedRole,
        });
        if (onProfileEnsured) onProfileEnsured(ensured);
        setSuccessMsg(
          requestedRole === 'merchant'
            ? 'تم إنشاء حسابك وإرسال طلب الترقية كتاجر للمراجعة. سيتم تفعيل أسعار التجار فور موافقة الإدارة.'
            : 'تم إنشاء حسابك بنجاح!'
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        const ensured = await ensureUserProfileOnAuth({
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          displayName: cred.user.displayName || cleanEmail.split('@')[0] || 'عميل الأمانة',
          requestedRole: 'customer',
        });
        if (onProfileEnsured) onProfileEnsured(ensured);
        setSuccessMsg('تم تسجيل الدخول بنجاح.');
      }
      setPassword('');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const desiredRole: UserRole =
        authTab === 'register' ? requestedRole : 'customer';
      const ensured = await ensureUserProfileOnAuth({
        uid: cred.user.uid,
        email: cred.user.email || '',
        displayName:
          cred.user.displayName ||
          cred.user.email?.split('@')[0] ||
          'عميل الأمانة',
        phone: authTab === 'register' ? phone.trim() : '',
        companyName: authTab === 'register' ? companyName.trim() : '',
        requestedRole: desiredRole,
      });

      // If user explicitly chose merchant registration on Google sign-up and their profile was still basic customer
      if (
        desiredRole === 'merchant' &&
        ensured.role !== 'merchant' &&
        ensured.merchantStatus === 'none'
      ) {
        await updateOwnUserProfile(cred.user.uid, ensured, {
          companyName: companyName.trim() || ensured.companyName,
          phone: phone.trim() || ensured.phone,
          requestedRole: 'merchant',
        });
      }

      if (onProfileEnsured) onProfileEnsured(ensured);
      setSuccessMsg('تم تسجيل الدخول عبر Google بنجاح.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('اكتب بريدك الإلكتروني أولاً لنرسل لك رابط استعادة كلمة المرور.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setSuccessMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || !userProfile) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await updateOwnUserProfile(authUser.uid, userProfile, {
        displayName: editName,
        phone: editPhone,
        city: editCity,
        address: editAddress,
        companyName: editCompany,
      });
      setSuccessMsg('تم حفظ بياناتك بنجاح — ستظهر تلقائياً عند إتمام الطلب.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestMerchantUpgrade = async () => {
    if (!authUser || !userProfile) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      await updateOwnUserProfile(authUser.uid, userProfile, {
        companyName: editCompany,
        phone: editPhone,
        requestedRole: 'merchant',
      });
      setSuccessMsg(
        'تم إرسال طلب الترقية لحساب تاجر بنجاح. سيقوم مدير المتجر بمراجعته وتفعيل أسعار التجار لك.'
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      setSuccessMsg('');
      setErrorMsg('');
    } finally {
      setBusy(false);
    }
  };

  const isApprovedMerchant = Boolean(
    userProfile &&
      userProfile.role === 'merchant' &&
      userProfile.merchantStatus === 'approved'
  );
  const isPendingMerchant = Boolean(
    userProfile && userProfile.merchantStatus === 'pending'
  );
  const isRejectedMerchant = Boolean(
    userProfile && userProfile.merchantStatus === 'rejected'
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] bg-white dark:bg-[#0F2444] rounded-2xl border border-[#CBD5E1] dark:border-[#1E3A8A] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#CBD5E1] dark:border-[#1E3A8A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            {isApprovedMerchant ? (
              <Briefcase className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
            ) : (
              <User className="w-5 h-5 text-[#1E3A8A] dark:text-[#93C5FD]" />
            )}
            <h2
              id="account-modal-title"
              className="text-lg font-bold text-[#1E3A8A] dark:text-white"
            >
              {authUser ? 'حسابي في متجر الأمانة' : 'دخول العملاء والتجار'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white rounded-lg cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#450A0A]/60 border border-[#FECACA] dark:border-[#DC2626]/50 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-lg bg-[#F0FDF4] dark:bg-[#052E16]/70 border border-[#86EFAC] dark:border-[#16A34A]/50 text-xs font-semibold text-[#15803D] dark:text-[#86EFAC] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {!authUser ? (
            <>
              {/* Auth Mode Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8FAFC] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-[#1E3A8A] dark:bg-[#DC2626] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-[#1E3A8A] dark:bg-[#DC2626] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>

              {authTab === 'register' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                    نوع الحساب المطلوب *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRequestedRole('customer')}
                      className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                        requestedRole === 'customer'
                          ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#EFF6FF] dark:bg-[#132B52]'
                          : 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0B1E3D]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-[#0F172A] dark:text-white">
                        <User className="w-4 h-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
                        <span>عميل عادي</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                        شراء فوري بأسعار وخصومات العملاء
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRequestedRole('merchant')}
                      className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                        requestedRole === 'merchant'
                          ? 'border-[#DC2626] dark:border-[#F87171] bg-[#FEF2F2] dark:bg-[#450A0A]/40'
                          : 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0B1E3D]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-[#0F172A] dark:text-white">
                        <Briefcase className="w-4 h-4 text-[#DC2626] dark:text-[#FCA5A5]" />
                        <span>تاجر / جملة</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                        أسعار وخصومات التجار بعد موافقة الإدارة
                      </p>
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {authTab === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                        الاسم الكامل *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="مثال: محمد أحمد علي"
                        className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                          رقم الهاتف / الواتساب
                        </label>
                        <input
                          type="tel"
                          maxLength={24}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="010XXXXXXXX"
                          className="w-full h-11 px-3.5 text-sm font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A]"
                        />
                      </div>

                      {requestedRole === 'merchant' && (
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                            اسم المحل أو الشركة
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="مثال: معرض النور للكهرباء"
                            className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A]"
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                    البريد الإلكتروني *
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-11 px-3.5 text-sm font-mono text-left text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      كلمة المرور *
                    </label>
                    {authTab === 'login' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleForgotPassword}
                        className="text-[11px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD] hover:underline cursor-pointer"
                      >
                        نسيت كلمة المرور؟
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full h-11 px-3.5 text-sm font-mono text-left text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 px-5 bg-[#DC2626] text-white text-sm font-bold rounded-lg hover:bg-[#B91C1C] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy
                    ? 'جاري التنفيذ...'
                    : authTab === 'register'
                    ? 'إنشاء الحساب الآن'
                    : 'تسجيل الدخول'}
                </button>
              </form>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-[#E2E8F0] dark:border-[#1E3A8A] w-full" />
                <span className="px-3 text-xs text-[#64748B] dark:text-[#94A3B8] bg-white dark:bg-[#0F2444] shrink-0">
                  أو عبر
                </span>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full h-11 px-5 bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authTab === 'register' && requestedRole === 'merchant'
                  ? 'التسجيل السريع عبر Google (طلب حساب تاجر)'
                  : 'المتابعة السريعة بحساب Google'}
              </button>
            </>
          ) : (
            <>
              {/* Account Role & Tier Status Card */}
              <div
                className={`p-4 rounded-xl border ${
                  isApprovedMerchant
                    ? 'bg-[#F0FDF4] dark:bg-[#052E16]/60 border-[#86EFAC] dark:border-[#16A34A]/50'
                    : isPendingMerchant
                    ? 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#FDE68A] dark:border-[#D97706]/50'
                    : isRejectedMerchant
                    ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/50 border-[#FECACA] dark:border-[#DC2626]/50'
                    : 'bg-[#EFF6FF] dark:bg-[#132B52] border-[#BFDBFE] dark:border-[#2B4C8C]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A] dark:text-white">
                      {isApprovedMerchant ? (
                        <>
                          <BadgeCheck className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
                          <span>حساب تاجر معتمد — أسعار التجار مفعّلة</span>
                        </>
                      ) : isPendingMerchant ? (
                        <>
                          <Clock className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" />
                          <span>طلب حساب تاجر قيد المراجعة</span>
                        </>
                      ) : isRejectedMerchant ? (
                        <>
                          <ShieldAlert className="w-5 h-5 text-[#DC2626] dark:text-[#FCA5A5]" />
                          <span>حساب عميل عادي (لم يُعتمد طلب التاجر)</span>
                        </>
                      ) : (
                        <>
                          <User className="w-5 h-5 text-[#1E3A8A] dark:text-[#60A5FA]" />
                          <span>حساب عميل عادي</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] dark:text-[#CBD5E1] font-mono">
                      {authUser.email || userProfile?.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0F2444] text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>خروج</span>
                  </button>
                </div>

                {!isApprovedMerchant && !isPendingMerchant && userProfile && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRequestMerchantUpgrade}
                    className="mt-3 w-full h-9 px-3 rounded-lg bg-[#1E3A8A] dark:bg-[#DC2626] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    طلب ترقية الحساب إلى تاجر / أسعار الجملة
                  </button>
                )}
              </div>

              {/* Logged-in Sub-tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F8FAFC] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAccountSubTab('profile')}
                  className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                    accountSubTab === 'profile'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  بياناتي وعنوان التوصيل
                </button>
                <button
                  type="button"
                  onClick={() => setAccountSubTab('orders')}
                  className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                    accountSubTab === 'orders'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  سجل طلباتي
                </button>
              </div>

              {accountSubTab === 'profile' ? (
                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                        الاسم الكامل *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                        رقم الهاتف
                      </label>
                      <input
                        type="tel"
                        maxLength={24}
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="010XXXXXXXX"
                        className="w-full h-10 px-3 text-sm font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                        المحافظة / المدينة
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        placeholder="مثال: القاهرة"
                        className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                        اسم النشاط التجاري (للتجار)
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={editCompany}
                        onChange={(e) => setEditCompany(e.target.value)}
                        placeholder="اختياري"
                        className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                      العنوان التفصيلي للتوصيل
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="الشارع، رقم العقار، الدور..."
                      className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-lg bg-[#F8FAFC] dark:bg-[#132B52]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !userProfile}
                    className="w-full h-11 px-5 bg-[#1E3A8A] text-white text-sm font-bold rounded-lg hover:bg-[#DC2626] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? 'جاري الحفظ...' : 'حفظ بيانات الحساب'}
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  {ordersLoading ? (
                    <p className="text-center text-xs text-[#64748B] dark:text-[#94A3B8] py-8">
                      جاري تحميل سجل طلباتك...
                    </p>
                  ) : orders.length === 0 ? (
                    <div className="text-center py-8 space-y-2">
                      <Package className="w-8 h-8 text-[#94A3B8] mx-auto" />
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        لا توجد طلبات مسجلة بهذا الحساب بعد.
                      </p>
                    </div>
                  ) : (
                    orders.map((order) => (
                      <div
                        key={order.id}
                        className="p-3.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-[#F8FAFC] dark:bg-[#132B52] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                            {order.orderNumber}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {order.priceTier === 'merchant' && (
                              <span className="px-2 py-0.5 rounded bg-[#DCFCE7] dark:bg-[#14532D] text-[#15803D] dark:text-[#86EFAC] text-[10px] font-bold">
                                سعر التاجر
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] text-[11px] font-semibold text-[#0F172A] dark:text-white">
                              {ORDER_STATUS_LABELS[order.status]}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                          {order.items.map((i) => `${i.name} (×${i.quantity})`).join(' · ')}
                        </p>
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">
                            {new Date(order.createdAt).toLocaleDateString('ar-EG')}
                          </span>
                          <span className="font-mono font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                            {formatPrice(order.total)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
