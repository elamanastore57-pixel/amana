import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Package,
  Phone,
  ShieldAlert,
  ShoppingBag,
  User,
  X,
  Zap,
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
import { formatOrderItemLabel } from '../utils/format';

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

export type AccountLoginReason = 'account' | 'checkout';

interface AccountModalProps {
  open: boolean;
  reason?: AccountLoginReason;
  authUser: AuthUserInfo | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onAuthSuccess?: () => void;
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
  reason = 'account',
  authUser,
  userProfile,
  onClose,
  onAuthSuccess,
  onProfileEnsured,
}: AccountModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [accountSubTab, setAccountSubTab] = useState<'profile' | 'orders'>('profile');

  // Auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
  const [errorKey, setErrorKey] = useState(0);

  // Orders history for logged-in user
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [open]);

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

  const showError = (msg: string) => {
    setErrorMsg(msg);
    setErrorKey((k) => k + 1);
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 6) {
      showError('كلمة المرور يجب أن تكون ٦ أحرف أو أرقام على الأقل.');
      return;
    }

    if (authTab === 'register' && fullName.trim().length < 2) {
      showError('يرجى إدخال الاسم الكامل (حرفان على الأقل).');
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
            ? 'تم إنشاء حسابك وإرسال طلب الترقية كتاجر للمراجعة.'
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
        setSuccessMsg('مرحباً بك! تم تسجيل الدخول بنجاح.');
      }
      setPassword('');
      if (onAuthSuccess && reason === 'checkout') {
        setTimeout(() => onAuthSuccess(), 450);
      }
    } catch (err) {
      showError(mapFirebaseAuthError(err));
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
      if (onAuthSuccess && reason === 'checkout') {
        setTimeout(() => onAuthSuccess(), 400);
      }
    } catch (err) {
      showError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showError('اكتب بريدك الإلكتروني أولاً لنرسل لك رابط استعادة كلمة المرور.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setSuccessMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (err) {
      showError(mapFirebaseAuthError(err));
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
      showError(mapFirebaseAuthError(err));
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
        'تم إرسال طلب الترقية لحساب تاجر بنجاح. سيقوم مدير المتجر بمراجعته وتفعيله لك.'
      );
    } catch (err) {
      showError(mapFirebaseAuthError(err));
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
    <AnimatePresence>
      {open && (
        <motion.div
          key="account-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061024]/75 backdrop-blur-md p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          onClick={onClose}
        >
          <motion.div
            key="account-modal-dialog"
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28, mass: 0.85 }}
            className="relative w-full max-w-[490px] max-h-[92vh] bg-white dark:bg-[#0D2140] rounded-3xl border border-[#CBD5E1]/80 dark:border-[#2563EB]/40 shadow-[0_28px_80px_-15px_rgba(11,26,51,0.55)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Atmospheric Animated Lighting Header */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#081730] via-[#102E63] to-[#1E3A8A] px-5 sm:px-7 pt-6 pb-5 text-white shrink-0">
              {/* Subtle moving ambient architectural light orbs (compositor-only transforms) */}
              <motion.div
                aria-hidden="true"
                animate={{
                  x: [0, 32, -16, 0],
                  y: [0, -14, 18, 0],
                  scale: [1, 1.15, 0.95, 1],
                }}
                transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-[#3B82F6]/30 blur-2xl"
              />
              <motion.div
                aria-hidden="true"
                animate={{
                  x: [0, -26, 20, 0],
                  y: [0, 16, -10, 0],
                  scale: [1, 1.2, 0.92, 1],
                }}
                transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -bottom-14 -left-10 w-44 h-44 rounded-full bg-[#F59E0B]/25 blur-2xl"
              />
              <motion.div
                aria-hidden="true"
                animate={{ opacity: [0.15, 0.4, 0.15], x: ['-30%', '130%'] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/15 to-transparent -skew-x-12"
              />

              <div className="relative flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <motion.div
                    initial={{ rotate: -10, scale: 0.8 }}
                    animate={{ rotate: 0, scale: 1, y: [0, -3, 0] }}
                    transition={{
                      rotate: { type: 'spring', stiffness: 260, damping: 18 },
                      scale: { type: 'spring', stiffness: 260, damping: 18 },
                      y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
                    }}
                    className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F59E0B] to-[#DC2626] flex items-center justify-center shadow-[0_8px_24px_-6px_rgba(245,158,11,0.65)] shrink-0"
                  >
                    {authUser ? (
                      isApprovedMerchant ? (
                        <Briefcase className="w-6 h-6 text-white" />
                      ) : (
                        <User className="w-6 h-6 text-white" />
                      )
                    ) : reason === 'checkout' ? (
                      <ShoppingBag className="w-6 h-6 text-white" />
                    ) : (
                      <Zap className="w-6 h-6 text-white" />
                    )}
                  </motion.div>

                  <div>
                    <h2
                      id="account-modal-title"
                      className="text-lg sm:text-xl font-bold tracking-tight text-white"
                    >
                      {authUser
                        ? 'حسابي في متجر الأمانة'
                        : reason === 'checkout'
                        ? 'سجّل دخولك لإتمام الطلب'
                        : 'أهلاً بك في الأمانة'}
                    </h2>
                    <p className="text-xs text-[#BFDBFE] mt-0.5 leading-relaxed">
                      {authUser
                        ? isApprovedMerchant
                          ? 'حساب تاجر معتمد · جاهز لطلبات الجملة والكراتين'
                          : 'إدارة بيانات التوصيل ومتابعة طلباتك'
                        : reason === 'checkout'
                        ? 'خطوة واحدة لتأكيد طلبك (بالقطعة أو الكرتونة) ومتابعة حالته'
                        : 'دخول العملاء والتجار لطلب المنتجات ومتابعة الشحن'}
                    </p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.08, rotate: 90 }}
                  whileTap={{ scale: 0.92 }}
                  transition={{ duration: 0.18 }}
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              <AnimatePresence mode="wait">
                {errorMsg && (
                  <motion.div
                    key={`err-${errorKey}`}
                    initial={{ opacity: 0, y: -6, x: -6 }}
                    animate={{ opacity: 1, y: 0, x: [0, 6, -5, 3, 0] }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.32 }}
                    role="alert"
                    className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#450A0A]/70 border border-[#FECACA] dark:border-[#DC2626]/50 text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5] flex items-start gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </motion.div>
                )}

                {successMsg && (
                  <motion.div
                    key={`ok-${successMsg}`}
                    initial={{ opacity: 0, scale: 0.95, y: -6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    className="p-3.5 rounded-xl bg-[#F0FDF4] dark:bg-[#052E16]/80 border border-[#86EFAC] dark:border-[#16A34A]/50 text-xs font-semibold text-[#15803D] dark:text-[#86EFAC] flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{successMsg}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {!authUser ? (
                <>
                  {/* Animated Segmented Auth Tabs */}
                  <div className="relative grid grid-cols-2 p-1 bg-[#F1F5F9] dark:bg-[#132B52] border border-[#CBD5E1]/80 dark:border-[#2B4C8C] rounded-2xl">
                    {(['login', 'register'] as const).map((tab) => {
                      const active = authTab === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => {
                            setAuthTab(tab);
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className={`relative z-10 h-10 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                            active
                              ? 'text-white'
                              : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="auth-mode-pill"
                              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                              className="absolute inset-0 rounded-xl bg-gradient-to-l from-[#1E3A8A] to-[#2563EB] dark:from-[#DC2626] dark:to-[#EF4444] shadow-sm -z-10"
                            />
                          )}
                          {tab === 'login' ? 'تسجيل الدخول' : 'حساب جديد'}
                        </button>
                      );
                    })}
                  </div>

                  {/* Animated Google Quick Login */}
                  <motion.button
                    whileHover={{ y: -1, scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleLogin}
                    className="w-full h-12 px-4 rounded-xl border border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#132B52] hover:bg-[#F8FAFC] dark:hover:bg-[#1A386B] text-[#0F172A] dark:text-white text-sm font-bold shadow-xs transition-colors flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.29A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
                      />
                    </svg>
                    <span>
                      {authTab === 'register' && requestedRole === 'merchant'
                        ? 'التسجيل السريع عبر Google (تاجر)'
                        : 'المتابعة السريعة بحساب Google'}
                    </span>
                  </motion.button>

                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-[#E2E8F0] dark:border-[#1E3A8A] w-full" />
                    <span className="px-3 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] bg-white dark:bg-[#0D2140] shrink-0">
                      أو بالبريد الإلكتروني
                    </span>
                  </div>

                  {/* Animated Form Switcher */}
                  <AnimatePresence mode="wait">
                    <motion.form
                      key={authTab}
                      initial={{ opacity: 0, x: authTab === 'register' ? -14 : 14 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: authTab === 'register' ? 14 : -14 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      onSubmit={handleEmailAuth}
                      className="space-y-3.5"
                    >
                      {authTab === 'register' && (
                        <>
                          <div className="space-y-2">
                            <span className="block text-xs font-bold text-[#334155] dark:text-[#CBD5E1]">
                              نوع الحساب
                            </span>
                            <div className="grid grid-cols-2 gap-2.5">
                              <motion.button
                                whileTap={{ scale: 0.97 }}
                                type="button"
                                onClick={() => setRequestedRole('customer')}
                                className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                                  requestedRole === 'customer'
                                    ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#132B52] ring-1 ring-[#2563EB]/30'
                                    : 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0A1A33]'
                                }`}
                              >
                                <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-[#0F172A] dark:text-white">
                                  <User className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                                  <span>عميل عادي</span>
                                </div>
                                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                                  طلب بالقطعة أو الكرتونة بسهولة
                                </p>
                              </motion.button>

                              <motion.button
                                whileTap={{ scale: 0.97 }}
                                type="button"
                                onClick={() => setRequestedRole('merchant')}
                                className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                                  requestedRole === 'merchant'
                                    ? 'border-[#DC2626] bg-[#FEF2F2] dark:bg-[#450A0A]/45 ring-1 ring-[#DC2626]/30'
                                    : 'border-[#CBD5E1] dark:border-[#2B4C8C] bg-white dark:bg-[#0A1A33]'
                                }`}
                              >
                                <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-[#0F172A] dark:text-white">
                                  <Briefcase className="w-4 h-4 text-[#DC2626] dark:text-[#FCA5A5]" />
                                  <span>تاجر / جملة</span>
                                </div>
                                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                                  حساب جملة وتجار بعد المراجعة
                                </p>
                              </motion.button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                              الاسم الكامل *
                            </label>
                            <div className="relative">
                              <User className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                required
                                maxLength={80}
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="مثال: محمد أحمد علي"
                                className="w-full h-11 pr-10 pl-3.5 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-all"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1">
                                رقم الهاتف / الواتساب
                              </label>
                              <div className="relative">
                                <Phone className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="tel"
                                  maxLength={24}
                                  value={phone}
                                  onChange={(e) => setPhone(e.target.value)}
                                  placeholder="010XXXXXXXX"
                                  className="w-full h-11 pr-10 pl-3.5 text-sm font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-all"
                                />
                              </div>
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
                                  placeholder="معرض النور للكهرباء"
                                  className="w-full h-11 px-3.5 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-all"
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
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="email"
                            required
                            dir="ltr"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full h-11 pr-10 pl-3.5 text-sm font-mono text-left text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-all"
                          />
                        </div>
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
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            dir="ltr"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••"
                            className="w-full h-11 pr-10 pl-10 text-sm font-mono text-left text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-all"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                            className="w-9 h-9 flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white absolute left-1 top-1/2 -translate-y-1/2 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <motion.button
                        whileHover={{ y: -1, scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        type="submit"
                        disabled={busy}
                        className="relative overflow-hidden w-full h-12 px-5 bg-gradient-to-l from-[#B91C1C] via-[#DC2626] to-[#EF4444] text-white text-sm font-bold rounded-xl shadow-[0_10px_25px_-8px_rgba(220,38,38,0.65)] disabled:opacity-60 transition-opacity cursor-pointer"
                      >
                        <span className="relative z-10">
                          {busy
                            ? 'جاري التنفيذ...'
                            : authTab === 'register'
                            ? reason === 'checkout'
                              ? 'إنشاء الحساب ومتابعة الطلب'
                              : 'إنشاء الحساب الآن'
                            : reason === 'checkout'
                            ? 'تسجيل الدخول ومتابعة الطلب'
                            : 'تسجيل الدخول'}
                        </span>
                      </motion.button>
                    </motion.form>
                  </AnimatePresence>
                </>
              ) : (
                <>
                  {/* Account Role Status Card */}
                  <div
                    className={`p-4 rounded-2xl border ${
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
                              <span>حساب تاجر معتمد</span>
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
                        طلب ترقية الحساب إلى تاجر / جملة
                      </button>
                    )}
                  </div>

                  {/* Logged-in Sub-tabs */}
                  <div className="relative grid grid-cols-2 p-1 bg-[#F1F5F9] dark:bg-[#132B52] border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl">
                    {(['profile', 'orders'] as const).map((sub) => {
                      const active = accountSubTab === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setAccountSubTab(sub)}
                          className={`relative z-10 h-9 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            active ? 'text-white' : 'text-[#475569] dark:text-[#CBD5E1]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="account-subtab-pill"
                              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                              className="absolute inset-0 rounded-lg bg-[#1E3A8A] -z-10"
                            />
                          )}
                          {sub === 'profile' ? 'بياناتي وعنوان التوصيل' : 'سجل طلباتي'}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence mode="wait">
                    {accountSubTab === 'profile' ? (
                      <motion.form
                        key="profile-form"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        onSubmit={handleSaveProfile}
                        className="space-y-3.5"
                      >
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
                              className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52]"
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
                              className="w-full h-10 px-3 text-sm font-mono text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52]"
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
                              className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52]"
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
                              className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52]"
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
                            className="w-full h-10 px-3 text-sm text-[#0F172A] dark:text-white border border-[#CBD5E1] dark:border-[#2B4C8C] rounded-xl bg-[#F8FAFC] dark:bg-[#132B52]"
                          />
                        </div>

                        <motion.button
                          whileTap={{ scale: 0.985 }}
                          type="submit"
                          disabled={busy || !userProfile}
                          className="w-full h-11 px-5 bg-[#1E3A8A] text-white text-sm font-bold rounded-xl hover:bg-[#DC2626] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {busy ? 'جاري الحفظ...' : 'حفظ بيانات الحساب'}
                        </motion.button>
                      </motion.form>
                    ) : (
                      <motion.div
                        key="orders-list"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-3"
                      >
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
                                      حساب تاجر
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded bg-white dark:bg-[#0F2444] border border-[#CBD5E1] dark:border-[#1E3A8A] text-[11px] font-semibold text-[#0F172A] dark:text-white">
                                    {ORDER_STATUS_LABELS[order.status]}
                                  </span>
                                </div>
                              </div>
                              <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                                {order.items.map((i) => formatOrderItemLabel(i)).join(' · ')}
                              </p>
                              <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E2E8F0] dark:border-[#1E3A8A]">
                                <span className="text-[#64748B] dark:text-[#94A3B8]">
                                  {new Date(order.createdAt).toLocaleDateString('ar-EG')}
                                </span>
                                <span className="font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                                  التسعير عند التأكيد
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
