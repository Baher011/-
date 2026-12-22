import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AcademyIdCard } from './AcademyIdCard';
import {
  assistantReviewCatalogPhoto,
  subscribeAssistantCatalog,
  updateUserProfilePhoto,
} from '../lib/firestoreApi';
import { getAssistantCoachCardCode } from '../lib/format';
import type {
  CatalogCategory,
  CatalogPhotoItem,
  CatalogPhotoStatus,
  UserProfile,
} from '../types';

type AssistantFilter = 'pending' | 'approved' | 'rejected' | 'all';

const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  champions: 'أبطال وإنجازات',
  training: 'التدريبات واللياقة',
  coach: 'كابتن باهر مراد',
  identity: 'اعتمادات وهوية الأكاديمية',
};

interface AssistantCoachPortalProps {
  profile: UserProfile;
  onProfileUpdated?: (updated: UserProfile) => void;
}

export function AssistantCoachPortal({
  profile,
  onProfileUpdated,
}: AssistantCoachPortalProps) {
  const [photos, setPhotos] = useState<CatalogPhotoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<AssistantFilter>('pending');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<CatalogPhotoItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAssistantCatalog((items) => {
      setPhotos(items);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const filteredPhotos = useMemo(() => {
    if (filter === 'all') return photos;
    return photos.filter((p) => p.status === filter);
  }, [photos, filter]);

  const handleReview = async (photo: CatalogPhotoItem, status: CatalogPhotoStatus) => {
    setFeedback(null);
    setBusyId(photo.id);
    try {
      const note = (noteDrafts[photo.id] ?? photo.coachNote ?? '').trim();
      await assistantReviewCatalogPhoto({
        photoId: photo.id,
        status,
        coachNote: note,
      });
      setNoteDrafts((prev) => {
        const next = { ...prev };
        delete next[photo.id];
        return next;
      });
      setFeedback({
        type: 'ok',
        text:
          status === 'approved'
            ? `تمت الموافقة ونشر الصورة «${photo.title}» في الكتالوج العام.`
            : status === 'rejected'
              ? `تم رفض الصورة «${photo.title}» وحفظ الملاحظة.`
              : `تمت إعادة الصورة «${photo.title}» إلى قائمة المراجعة.`,
      });
      if (previewPhoto?.id === photo.id) {
        setPreviewPhoto(null);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر تحديث حالة الصورة. يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const cardCode = getAssistantCoachCardCode(profile);
  const specialtyText = profile.specialty?.trim() || 'كيك بوكسينج · كونغ فو · ملاكمة · MMA';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Coach Personal National-ID Card (كارنيه المدرب) */}
      <AcademyIdCard
        variant="coach"
        cardSubtitle="رقم المدرب"
        memberCode={cardCode}
        holderName={profile.fullName}
        photoUrl={profile.photoUrl}
        details={[
          {
            label: 'الصفة',
            value: 'مدرب',
          },
          {
            label: 'نوع اللعبة / التخصص',
            value: specialtyText,
            highlight: 'gold',
          },
        ]}
        exportFileName={`alboob-assistant-coach-card-${cardCode}.png`}
        canEditPhoto={true}
        onSavePhoto={async (nextPhotoUrl) => {
          const saved = await updateUserProfilePhoto(profile.uid, nextPhotoUrl);
          onProfileUpdated?.({ ...profile, photoUrl: saved });
          setFeedback({
            type: 'ok',
            text: saved
              ? 'تم حفظ صورتك في الكارنيه الشخصي بنجاح.'
              : 'تمت إزالة الصورة من الكارنيه.',
          });
        }}
      />

      {/* Compact Header Card — Strictly Zero Athlete/Revenue Counts */}
      <div className="bg-[#111315] text-white rounded-2xl border border-zinc-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/40 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5 text-[#D4A843]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              بوابة مراجعة كتالوج الصور
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 mt-1">
              مرحباً <span className="font-bold text-[#D4A843]">{profile.fullName}</span> — صلاحية هذا الحساب مخصصة لمراجعة صور الكتالوج والموافقة عليها أو رفضها فقط.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-xs font-semibold text-zinc-200 self-start sm:self-center shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#D4A843]" />
          <span>مدرب · كتالوج فقط</span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-[#B91C1C]'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 opacity-70 hover:opacity-100"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-[#111315]">قائمة صور الكتالوج</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            اضغط «موافقة ونشر» لإظهار الصورة بالكتالوج العام، أو «رفض» مع كتابة السبب إن لزم.
          </p>
        </div>
        <div className="inline-flex flex-wrap p-1 bg-zinc-100 rounded-lg border border-zinc-200 gap-0.5">
          {(
            [
              ['pending', 'بانتظار المراجعة'],
              ['approved', 'مقبولة ومنشورة'],
              ['rejected', 'مرفوضة'],
              ['all', 'الكل'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-[#111315] text-[#D4A843]'
                  : 'text-zinc-700 hover:text-[#111315]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Photo Grid */}
      {loading ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-sm text-zinc-500">
          جاري تحميل صور الكتالوج...
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-2">
          <Camera className="w-8 h-8 text-zinc-300 mx-auto" />
          <div className="text-sm font-bold text-zinc-700">
            لا توجد صور في هذا التصنيف حالياً
          </div>
          <p className="text-xs text-zinc-500">
            ستظهر هنا تلقائياً أي صور جديدة بانتظار المراجعة فور إرسالها.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPhotos.map((photo) => {
            const isBusy = busyId === photo.id;
            const noteDraft = noteDrafts[photo.id] ?? photo.coachNote ?? '';
            const statusMeta =
              photo.status === 'approved'
                ? {
                    label: 'مقبولة ومنشورة',
                    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                  }
                : photo.status === 'rejected'
                  ? {
                      label: 'مرفوضة',
                      cls: 'bg-red-50 text-red-800 border-red-200',
                    }
                  : {
                      label: 'بانتظار المراجعة',
                      cls: 'bg-amber-50 text-amber-900 border-amber-300',
                    };

            return (
              <div
                key={photo.id}
                className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(photo)}
                  className="relative group block w-full h-52 bg-zinc-900 overflow-hidden text-right"
                  title="تكبير الصورة"
                >
                  <img
                    src={photo.imageUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-center justify-between text-[11px] text-white">
                    <span className="font-semibold">
                      {CATEGORY_LABELS[photo.category] || photo.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-black/55 rounded text-[10px]">
                      <Eye className="w-3 h-3" />
                      <span>معاينة</span>
                    </span>
                  </div>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#111315] leading-snug">
                        {photo.title}
                      </h3>
                      <span
                        className={`shrink-0 px-2 py-0.5 text-[10px] font-bold border rounded ${statusMeta.cls}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    {photo.caption && (
                      <p className="text-xs text-zinc-600 leading-relaxed line-clamp-2">
                        {photo.caption}
                      </p>
                    )}

                    <div className="text-[11px] text-zinc-500">
                      المصدر: {photo.submittedByRole === 'coach' ? 'الإدارة' : 'مشاركة مرسلة للكتالوج'}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-zinc-100">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                        ملاحظة المراجعة (اختياري)
                      </label>
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [photo.id]: e.target.value,
                          }))
                        }
                        placeholder="اكتب ملاحظة عند الرفض أو القبول..."
                        maxLength={300}
                        className="w-full px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy || photo.status === 'approved'}
                        onClick={() => handleReview(photo, 'approved')}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors disabled:opacity-45"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>موافقة ونشر</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || photo.status === 'rejected'}
                        onClick={() => handleReview(photo, 'rejected')}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-lg transition-colors disabled:opacity-45"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Image Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="w-full max-w-3xl bg-[#111315] border border-zinc-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{previewPhoto.title}</div>
                <div className="text-[11px] text-[#D4A843]">
                  {CATEGORY_LABELS[previewPhoto.category] || previewPhoto.category}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={previewPhoto.imageUrl}
                alt={previewPhoto.title}
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div className="p-4 bg-[#16191D] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-zinc-300 flex-1 min-w-[200px]">
                {previewPhoto.caption || 'بدون وصف إضافي'}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === previewPhoto.id || previewPhoto.status === 'approved'}
                  onClick={() => handleReview(previewPhoto, 'approved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg disabled:opacity-45"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>موافقة ونشر</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === previewPhoto.id || previewPhoto.status === 'rejected'}
                  onClick={() => handleReview(previewPhoto, 'rejected')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-lg disabled:opacity-45"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>رفض</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
