import { useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Camera, CheckCircle2, Trash2, UserPlus, UserRound } from 'lucide-react';
import {
  AGE_CATEGORIES,
  DISCIPLINES,
  formatCurrencyEGP,
  getAgeCategory,
  getAgeCategoryMeta,
  getDisciplineMonthlyFee,
} from '../lib/format';
import { formatParentIdentifier, registerParentWithChild } from '../lib/firestoreApi';
import { compressImageFileToDataUrl } from '../lib/imageCompression';
import type { Discipline, UserProfile } from '../types';

interface ParentOnboardingProps {
  fbUser: FirebaseUser;
  onComplete: (profile: UserProfile) => void;
}

export function ParentOnboarding({ fbUser, onComplete }: ParentOnboardingProps) {
  const [parentName, setParentName] = useState(fbUser.displayName || '');
  const [phone, setPhone] = useState('');
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState('9');
  const [discipline, setDiscipline] = useState<Discipline>('كيك بوكسينج');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCompressing, setPhotoCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPhotoCompressing(true);
    try {
      const result = await compressImageFileToDataUrl(file);
      setPhotoUrl(result.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تجهيز الصورة الشخصية');
    } finally {
      setPhotoCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const profile = await registerParentWithChild(fbUser, {
        parentName,
        phone,
        childName,
        childAge: Number(childAge),
        discipline,
        medicalNotes,
        photoUrl,
      });
      onComplete(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ البيانات. يرجى المحاولة مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="bg-white/95 border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-5 bg-[#111315] text-white border-b border-zinc-800 flex items-center gap-3">
          <img
            src="/alboob-logo.png"
            alt="شعار أكاديمية البوب"
            className="w-10 h-10 rounded-lg object-contain bg-[#111315] border border-[#D4A843]/50 shrink-0"
          />
          <div>
            <h1 className="text-lg font-extrabold">الخطوة الأخيرة: تسجيل بياناتك وبيانات اللاعب</h1>
            <p className="text-xs text-zinc-400 mt-0.5 font-mono" dir="ltr">
              {formatParentIdentifier(fbUser.email || '')}
            </p>
          </div>
        </div>

        {/* 2-Step Onboarding Progress Strip */}
        <div className="bg-[#F8F8F6] border-b border-zinc-200 px-6 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>01. تم تأكيد حساب Google بنجاح</span>
          </div>
          <div className="flex items-center gap-2 text-[#111315] font-extrabold">
            <span className="w-5 h-5 rounded bg-[#B91C1C] text-white font-mono text-[11px] flex items-center justify-center shrink-0">
              02
            </span>
            <span>02. أدخل البيانات التالية ليفتح حسابك والكارنيه</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed space-y-1">
            <div className="font-bold text-[#111315]">لماذا نطلب هذه البيانات؟</div>
            <p>
              هذه الخطوة تتم <span className="font-bold">مرة واحدة فقط</span>؛ لحفظ اسمك ورقم هاتفك للتواصل واستلام إشعارات الحضور والاشتراكات، وإصدار الكارنيه الرسمي لابنك مباشرة.
            </p>
          </div>

          {error && (
            <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#111315]">أولاً: بيانات ولي الأمر</div>
            <p className="text-xs text-zinc-500">تُستخدم للتواصل وتفعيل إشعارات الحضور والانصراف.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                اسم ولي الأمر بالكامل *
              </label>
              <input
                type="text"
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="مثال: محمد حسن علي"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                رقم الموبايل (عليه واتساب) *
              </label>
              <input
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010xxxxxxxx"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 space-y-4">
            <div>
              <div className="text-sm font-extrabold text-[#111315]">ثانياً: بيانات الابن / اللاعب</div>
              <p className="text-xs text-zinc-500 mt-0.5">
                تظهر هذه البيانات على كارنيه اللاعب الرسمي، ويمكنك إضافة أكثر من ابن لاحقاً من داخل البوابة.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  اسم اللاعب بالكامل *
                </label>
                <input
                  type="text"
                  required
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  placeholder="مثال: حمزة محمد حسن"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">
                    العمر (سنة) *
                  </label>
                  {childAge && Number(childAge) > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(Number(childAge)).badgeCls}`}
                    >
                      {getAgeCategory(Number(childAge))}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min={4}
                  max={35}
                  required
                  value={childAge}
                  onChange={(e) => setChildAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-[#F8F8F6] border border-zinc-200 rounded-lg px-3 py-2">
              <span className="font-semibold text-zinc-600 ml-1">التصنيف التلقائي:</span>
              {AGE_CATEGORIES.map((cat) => {
                const isCurrent =
                  Boolean(childAge) && Number(childAge) > 0 && getAgeCategory(Number(childAge)) === cat.label;
                return (
                  <span
                    key={cat.label}
                    className={`px-2 py-0.5 rounded border ${
                      isCurrent ? `${cat.badgeCls} font-bold` : 'bg-white text-zinc-500 border-zinc-200'
                    }`}
                  >
                    {cat.label} ({cat.rangeText})
                  </span>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  التدريب (الاشتراك الشهري {formatCurrencyEGP(getDisciplineMonthlyFee(discipline))})
                </label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as Discipline)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d} — {formatCurrencyEGP(getDisciplineMonthlyFee(d))} / شهر
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  ملاحظات صحية (اختياري)
                </label>
                <input
                  type="text"
                  value={medicalNotes}
                  onChange={(e) => setMedicalNotes(e.target.value)}
                  placeholder="مثال: لا توجد ملاحظات صحية"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
            </div>

            <div className="p-3.5 bg-[#F8F8F6] border border-zinc-200 rounded-xl flex items-center gap-4">
              <div className="w-16 h-20 rounded-md overflow-hidden border border-zinc-300 bg-white flex items-center justify-center shrink-0">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="معاينة الصورة الشخصية للكارنيه"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <UserRound className="w-7 h-7 text-zinc-400" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-xs font-bold text-[#111315]">
                  الصورة الشخصية للكارنيه (اختياري)
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  تظهر في بطاقة الكارنيه الرسمية للاعب ويمكن تعديلها لاحقاً في أي وقت.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-white rounded-md cursor-pointer transition-colors">
                    <Camera className="w-3.5 h-3.5 text-[#D4A843]" />
                    <span>
                      {photoCompressing
                        ? 'جاري التجهيز...'
                        : photoUrl
                          ? 'تغيير الصورة'
                          : 'اختيار صورة شخصية'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileChange}
                      disabled={photoCompressing || saving}
                      className="sr-only"
                    />
                  </label>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-white border border-red-200 hover:bg-red-50 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>إزالة</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" />
            <span>{saving ? 'جاري حفظ البيانات...' : 'حفظ البيانات والدخول لبوابة ولي الأمر'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
