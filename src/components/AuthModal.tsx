import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  MessageCircle,
  Shield,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { COACH_ADMIN_EMAIL } from '../lib/firebase';
import {
  isCoachUser,
  signInParentWithCredentials,
  signInWithGoogle,
  signOutAccount,
} from '../lib/firestoreApi';

export type AuthModalTab = 'login_parent' | 'register_parent' | 'login_coach';

interface AuthModalProps {
  isOpen: boolean;
  initialTab: AuthModalTab;
  initialUsername?: string;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function AuthModal({
  isOpen,
  initialTab,
  initialUsername = '',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [tab, setTab] = useState<AuthModalTab>(initialTab);
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setError('');
      setPassword('');
      if (initialUsername) {
        setUsername(initialUsername);
      }
    }
  }, [isOpen, initialTab, initialUsername]);

  if (!isOpen) return null;

  const switchTab = (next: AuthModalTab) => {
    setTab(next);
    setError('');
  };

  const handleGoToPublicRegistration = () => {
    onClose();
    window.setTimeout(() => {
      const el = document.getElementById('academy-register-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  const handleParentCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInParentWithCredentials(username, password);
      if (isCoachUser(fbUser)) {
        await signOutAccount();
        setError('للدخول كمدرب يرجى استخدام تبويب «دخول المدرب».');
        return;
      }
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'تعذر تسجيل الدخول. يرجى التحقق من اسم المستخدم وكلمة المرور.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      if (tab === 'login_coach' && !isCoachUser(fbUser)) {
        await signOutAccount();
        setError(
          `لوحة المدرب مخصصة لحساب كابتن باهر مراد المعتمد (${COACH_ADMIN_EMAIL}). للدخول كولي أمر اختر «تسجيل الدخول».`
        );
        return;
      }
      onAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('تم إغلاق نافذة تسجيل الدخول قبل إتمام الخطوة. اضغط الزر مرة أخرى وأكمل اختيار الحساب.');
      } else if (msg.includes('popup-blocked')) {
        setError('يرجى السماح بالنوافذ المنبثقة (Popups) في المتصفح لإتمام تسجيل الدخول بحساب Google.');
      } else {
        setError('تعذر إتمام تسجيل الدخول بحساب Google. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-xl max-h-[94vh] overflow-y-auto bg-white border border-zinc-200 rounded-2xl shadow-2xl flex flex-col my-auto">
        {/* Top Dark Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-[#111315] text-white border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/alboob-logo.png"
              alt="شعار أكاديمية البوب"
              className="w-10 h-10 rounded-lg object-contain bg-[#111315] border border-[#D4A843]/50 shrink-0"
            />
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="text-base sm:text-lg font-extrabold truncate">
                بوابة أكاديمية البوب — الدخول وإنشاء الحساب
              </h2>
              <p className="text-[11px] text-[#D4A843] mt-0.5 truncate">
                اختر هل لديك حساب مسجل بالفعل أم هذه أول مرة لك في المنصة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white rounded-lg transition-colors shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clear 3-Mode Tab Bar */}
        <div className="px-5 sm:px-6 pt-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100 rounded-xl border border-zinc-200">
            <button
              type="button"
              onClick={() => switchTab('register_parent')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 flex flex-col items-center justify-center rounded-lg transition-colors ${
                tab === 'register_parent'
                  ? 'bg-white text-[#111315] shadow-sm border border-zinc-200'
                  : 'text-zinc-600 hover:text-[#111315]'
              }`}
            >
              <span className="text-xs font-extrabold whitespace-nowrap">إنشاء حساب جديد</span>
              <span className="text-[10px] text-zinc-500 whitespace-nowrap mt-0.5">
                لأول مرة
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('login_parent')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 flex flex-col items-center justify-center rounded-lg transition-colors ${
                tab === 'login_parent'
                  ? 'bg-white text-[#111315] shadow-sm border border-zinc-200'
                  : 'text-zinc-600 hover:text-[#111315]'
              }`}
            >
              <span className="text-xs font-extrabold whitespace-nowrap">تسجيل الدخول</span>
              <span className="text-[10px] text-zinc-500 whitespace-nowrap mt-0.5">
                لدي حساب
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('login_coach')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 flex flex-col items-center justify-center rounded-lg transition-colors ${
                tab === 'login_coach'
                  ? 'bg-[#111315] text-[#D4A843] shadow-sm'
                  : 'text-zinc-600 hover:text-[#111315]'
              }`}
            >
              <span className="text-xs font-extrabold whitespace-nowrap">دخول المدرب</span>
              <span
                className={`text-[10px] whitespace-nowrap mt-0.5 ${
                  tab === 'login_coach' ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                كابتن باهر
              </span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {error && (
            <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl leading-relaxed font-medium">
              {error}
            </div>
          )}

          {/* TAB 1: NEW PARENT ACCOUNT REGISTRATION */}
          {tab === 'register_parent' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-extrabold text-[#111315]">
                  <UserPlus className="w-5 h-5 text-[#B91C1C] shrink-0" />
                  <h3>إنشاء حساب ولي أمر جديد في خطوتين</h3>
                </div>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  لو أول مرة تدخل المنصة، أنشئ حسابك مجاناً في أقل من دقيقة لمتابعة حضور ابنك، استلام الإشعارات، والحصول على الكارنيه الرسمي.
                </p>
              </div>

              {/* Step-by-step clarity guide */}
              <div className="bg-[#F8F8F6] border border-zinc-200 rounded-xl p-4 space-y-3">
                <div className="text-xs font-extrabold text-[#111315]">
                  ماذا سيحدث عند الضغط على زر التسجيل؟
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-[#111315] text-[#D4A843] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      01
                    </span>
                    <div className="text-xs text-zinc-700 leading-relaxed">
                      <span className="font-bold text-[#111315]">تأكيد حسابك بجوجل:</span>{' '}
                      ستظهر نافذة سريعة تختار فيها بريدك الإلكتروني (Google) على الهاتف بدون الحاجة لحفظ كلمة مرور جديدة.
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-md bg-[#111315] text-[#D4A843] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      02
                    </span>
                    <div className="text-xs text-zinc-700 leading-relaxed">
                      <span className="font-bold text-[#111315]">إدخال بياناتك وبيانات اللاعب:</span>{' '}
                      بعدها مباشرة ستكتب اسمك ورقم موبايلك واسم ابنك وسنه ونوع التدريب، ثم تدخل فوراً لبوابة ولي الأمر ويظهر الكارنيه الشخصي للاعب.
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full min-h-[48px] flex items-center justify-center gap-3 py-3.5 px-5 font-bold text-sm rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white transition-colors disabled:opacity-60 shadow-sm"
              >
                <svg className="w-5 h-5 bg-white rounded-sm p-0.5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {loading
                    ? 'جاري فتح نافذة Google...'
                    : 'الخطوة 1: إنشاء حساب بالمتابعة بحساب Google'}
                </span>
              </button>

              {/* Alternative scenarios explanation */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2 text-xs text-amber-950">
                <div className="flex items-center gap-1.5 font-bold">
                  <HelpCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>هل استلمت اسم مستخدم وكلمة مرور من كابتن باهر بالفعل؟</span>
                </div>
                <p className="text-amber-900 leading-relaxed">
                  إذا كان الكابتن أنشأ لك حساباً جاهزاً وأرسل لك اليوزر وكلمة المرور، لا تحتاج لإنشاء حساب جديد.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => switchTab('login_parent')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#111315] hover:bg-zinc-800 text-[#D4A843] text-xs font-bold rounded-lg transition-colors"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>انتقل لتسجيل الدخول مباشرة</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGoToPublicRegistration}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-zinc-100 text-[#111315] border border-zinc-300 text-xs font-semibold rounded-lg transition-colors"
                  >
                    <span>أو قدّم طلب التحاق بدون حساب</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EXISTING PARENT LOGIN */}
          {tab === 'login_parent' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-extrabold text-[#111315]">
                  <UserCheck className="w-5 h-5 text-[#1E3A8A] shrink-0" />
                  <h3>تسجيل دخول ولي الأمر</h3>
                </div>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  اختر الطريقة المناسبة لحسابك: إما بكتابة <span className="font-bold text-[#111315]">اليوزر وكلمة المرور</span> التي أرسلها لك الكابتن، أو الضغط على <span className="font-bold text-[#111315]">حساب Google</span> بالأسفل.
                </p>
              </div>

              <form onSubmit={handleParentCredentialsLogin} className="space-y-3.5">
                <div className="bg-[#F8F8F6] border border-zinc-200 rounded-xl p-4 space-y-3.5">
                  <div className="text-xs font-extrabold text-[#111315]">
                    الطريقة الأولى: الدخول باليوزر وكلمة المرور
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      اسم المستخدم (أو رقم الهاتف / البريد المسجل)
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="مثال: 01012345678 أو ahmed2026"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1">
                      اكتب اسم المستخدم المرسل من كابتن باهر (بدون مسافات).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        dir="ltr"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="اكتب كلمة المرور (6 خانات على الأقل)"
                        className="w-full pl-11 pr-3.5 py-2.5 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-zinc-500 hover:text-[#111315]"
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 py-3 px-5 font-bold text-sm bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-xl transition-colors disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? 'جاري التحقق والدخول...' : 'دخول باليوزر وكلمة المرور'}</span>
                  </button>
                </div>
              </form>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-zinc-200" />
                <span className="shrink-0 mx-3 text-xs font-semibold text-zinc-500">
                  أو الطريقة الثانية (إذا سجلت بحساب Google)
                </span>
                <div className="flex-grow border-t border-zinc-200" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full min-h-[46px] flex items-center justify-center gap-3 py-3 px-5 font-bold text-sm rounded-xl bg-white hover:bg-zinc-50 text-[#111315] border-2 border-zinc-300 transition-colors disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {loading ? 'جاري التحقق من الحساب...' : 'الدخول السريع بحساب Google'}
                </span>
              </button>

              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div>
                  <div className="font-bold text-[#111315]">ليس لديك حساب بعد؟</div>
                  <div className="text-zinc-600 mt-0.5">
                    سيظل الحساب مفتوحاً على هاتفك بعد الدخول تلقائياً.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('register_parent')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#111315] hover:bg-zinc-800 text-[#D4A843] font-bold rounded-lg whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>أنشئ حساباً جديداً</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: COACH ADMIN & ASSISTANT COACH LOGIN */}
          {tab === 'login_coach' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-extrabold text-[#111315]">
                  <Shield className="w-5 h-5 text-[#D4A843] shrink-0" />
                  <h3>بوابة المدربين (الإدارة والمدربون)</h3>
                </div>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  اختر طريقة الدخول حسب صلاحية حسابك: كابتن باهر يدخل بحساب Google، والمدرب يدخل باليوزر وكلمة المرور المرسلة له.
                </p>
              </div>

              <div className="bg-[#F8F8F6] border border-zinc-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#111315]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>أولاً: دخول كابتن باهر مراد (إدارة كاملة)</span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  اضغط الزر بالأسفل واختر البريد الرسمي المعتمد:{' '}
                  <span className="font-mono font-bold text-[#111315]" dir="ltr">
                    {COACH_ADMIN_EMAIL}
                  </span>
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleAuth}
                  className="w-full min-h-[46px] flex items-center justify-center gap-3 py-3 px-5 font-bold text-sm rounded-xl bg-[#111315] hover:bg-zinc-800 text-[#D4A843] transition-colors disabled:opacity-60"
                >
                  <svg className="w-5 h-5 bg-white rounded-sm p-0.5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {loading ? 'جاري التحقق من الحساب...' : 'دخول كابتن باهر بحساب Google'}
                  </span>
                </button>
              </div>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-zinc-200" />
                <span className="shrink-0 mx-3 text-xs font-semibold text-zinc-500">
                  أو دخول مدرب (مراجعة الكتالوج فقط)
                </span>
                <div className="flex-grow border-t border-zinc-200" />
              </div>

              <form onSubmit={handleParentCredentialsLogin} className="space-y-3">
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-extrabold text-[#111315]">
                    ثانياً: دخول المدرب باليوزر وكلمة المرور
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      اسم المستخدم
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="coach_m2026"
                      className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        dir="ltr"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="كلمة المرور المرسلة من الإدارة"
                        className="w-full pl-11 pr-3.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-zinc-500 hover:text-[#111315]"
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 font-bold text-sm bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-xl transition-colors disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? 'جاري التحقق والدخول...' : 'دخول مدرب (الكتالوج فقط)'}</span>
                  </button>
                </div>
              </form>

              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                <span>هل أنت ولي أمر وتريد متابعة ابنك؟</span>
                <button
                  type="button"
                  onClick={() => switchTab('login_parent')}
                  className="font-bold text-[#1E3A8A] hover:underline"
                >
                  انتقل إلى دخول ولي الأمر
                </button>
              </div>
            </div>
          )}

          {/* Footer Support Strip */}
          <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>تحتاج مساعدة في الدخول أو استعادة كلمة المرور؟</span>
            <a
              href="https://wa.me/201080486524"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-[#15803D] hover:underline"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>واتساب كابتن باهر: 01080486524</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
