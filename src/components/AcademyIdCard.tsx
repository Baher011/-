import { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Trash2,
  UserRound,
} from 'lucide-react';
import { exportAcademyCardPng, type CardExportField } from '../lib/cardExport';
import { compressImageFileToDataUrl } from '../lib/imageCompression';

export interface AcademyCardDetailItem {
  label: string;
  value: string;
  mono?: boolean;
  dir?: 'ltr' | 'rtl';
  highlight?: 'gold' | 'green' | 'red' | 'default';
}

interface AcademyIdCardProps {
  variant: 'athlete' | 'coach';
  cardTitle?: string;
  cardSubtitle: string;
  memberCode: string;
  holderName: string;
  holderRoleLine?: string;
  photoUrl?: string;
  details: AcademyCardDetailItem[];
  footerNote?: string;
  exportFileName: string;
  canEditPhoto: boolean;
  onSavePhoto: (nextPhotoUrl: string) => Promise<void>;
  extraHeaderSlot?: React.ReactNode;
}

// Deterministic organic gold splatter clusters (kept strongest near corners & edges for maximum text clarity)
const GOLD_SPLASH_BLOBS: Array<{ cx: number; cy: number; rx: number; ry: number; rot: number; op: number; c: string }> = [
  { cx: 92, cy: 64, rx: 38, ry: 18, rot: -22, op: 0.34, c: '#D4A843' },
  { cx: 148, cy: 42, rx: 22, ry: 10, rot: 14, op: 0.42, c: '#F5D06B' },
  { cx: 48, cy: 132, rx: 26, ry: 12, rot: 38, op: 0.32, c: '#B8860B' },
  { cx: 1110, cy: 76, rx: 44, ry: 16, rot: 18, op: 0.34, c: '#D4A843' },
  { cx: 1042, cy: 48, rx: 18, ry: 9, rot: -16, op: 0.46, c: '#F5D06B' },
  { cx: 1165, cy: 148, rx: 28, ry: 13, rot: -32, op: 0.28, c: '#B8860B' },
  { cx: 1122, cy: 432, rx: 46, ry: 19, rot: -20, op: 0.34, c: '#D4A843' },
  { cx: 1054, cy: 468, rx: 22, ry: 9, rot: 11, op: 0.44, c: '#F5D06B' },
  { cx: 118, cy: 442, rx: 38, ry: 15, rot: 26, op: 0.32, c: '#D4A843' },
  { cx: 210, cy: 472, rx: 19, ry: 8, rot: -14, op: 0.38, c: '#FFF0B3' },
  { cx: 342, cy: 84, rx: 20, ry: 6, rot: -34, op: 0.24, c: '#F5D06B' },
  { cx: 882, cy: 112, rx: 24, ry: 7, rot: 28, op: 0.22, c: '#D4A843' },
  { cx: 790, cy: 438, rx: 26, ry: 8, rot: -24, op: 0.24, c: '#F5D06B' },
  { cx: 436, cy: 452, rx: 21, ry: 7, rot: 19, op: 0.22, c: '#D4A843' },
];

const GOLD_FLECKS = Array.from({ length: 120 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
  const s3 = Math.sin(i * 39.425 + 4.3) * 19531.1234;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  const cx = Math.round(r1 * 1200);
  const cy = Math.round(r2 * 500);
  // Keep outer margins richer, center softer so text stays razor sharp
  const distEdge = Math.min(cx / 600, (1200 - cx) / 600, cy / 250, (500 - cy) / 250);
  const r = Number((1.1 + r3 * 4.6).toFixed(1));
  const op = Number((distEdge < 0.45 ? 0.48 + r3 * 0.4 : 0.16 + r3 * 0.24).toFixed(2));
  const palette = ['#F5D06B', '#D4A843', '#FFF0B3', '#B8860B'];
  return { key: i, cx, cy, r, op, fill: palette[i % palette.length] };
});

export function AcademyIdCard({
  variant,
  cardTitle,
  cardSubtitle,
  memberCode,
  holderName,
  photoUrl,
  details,
  exportFileName,
  canEditPhoto,
  onSavePhoto,
  extraHeaderSlot,
}: AcademyIdCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadedFeedback, setDownloadedFeedback] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(memberCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    setUploadingPhoto(true);
    try {
      const { dataUrl } = await compressImageFileToDataUrl(file);
      await onSavePhoto(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'تعذر حفظ صورة البطاقة');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoError('');
    setRemovingPhoto(true);
    try {
      await onSavePhoto('');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'تعذر إزالة الصورة');
    } finally {
      setRemovingPhoto(false);
    }
  };

  const handleDownloadCard = async () => {
    setPhotoError('');
    setDownloading(true);
    try {
      const exportFields: CardExportField[] = details.slice(0, 4).map((item) => ({
        label: item.label,
        value: item.value,
        highlight: item.highlight,
      }));
      await exportAcademyCardPng({
        cardTitle,
        cardSubtitle,
        memberCode,
        holderName,
        photoUrl,
        fields: exportFields,
        fileName: exportFileName,
      });
      setDownloadedFeedback(true);
      window.setTimeout(() => setDownloadedFeedback(false), 2500);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'تعذر تنزيل صورة البطاقة');
    } finally {
      setDownloading(false);
    }
  };

  const barcodeBars = Array.from({ length: 34 }, (_, idx) => {
    const codeChar = memberCode.charCodeAt(idx % Math.max(1, memberCode.length)) || 65;
    const widthClass =
      (codeChar + idx) % 3 === 0 ? 'w-[3px]' : (codeChar + idx) % 2 === 0 ? 'w-[2px]' : 'w-[1.5px]';
    return { key: idx, widthClass };
  });

  const spacedMemberCode = memberCode.split('').join(' ');

  return (
    <section
      aria-label={cardTitle || 'أكاديمية البوب للفنون القتالية'}
      className="relative w-full bg-gradient-to-br from-[#070708] via-[#111113] to-[#040405] text-white border-2 border-[#D4A843]/85 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] overflow-hidden"
    >
      {/* Ambient Metallic Gold Radial Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 bg-[#D4A843]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 bg-[#B8860B]/15 blur-3xl"
      />

      {/* Organic Gold Paint Splatter & Gold Dust Flecks Overlay */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 500"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        {/* Diagonal Gold Paint Brush Flick Trails */}
        <path
          d="M -20 90 Q 120 55 245 108 T 410 72"
          fill="none"
          stroke="#D4A843"
          strokeOpacity="0.18"
          strokeWidth="2.5"
          strokeDasharray="18 14 6 22"
        />
        <path
          d="M 860 445 Q 990 390 1125 430 T 1240 365"
          fill="none"
          stroke="#F5D06B"
          strokeOpacity="0.22"
          strokeWidth="3"
          strokeDasharray="24 12 8 18"
        />
        <path
          d="M 940 30 Q 1060 95 1190 48"
          fill="none"
          stroke="#F5D06B"
          strokeOpacity="0.2"
          strokeWidth="2"
          strokeDasharray="10 10 4 16"
        />

        {/* Splash Blobs */}
        {GOLD_SPLASH_BLOBS.map((b, idx) => (
          <ellipse
            key={idx}
            cx={b.cx}
            cy={b.cy}
            rx={b.rx}
            ry={b.ry}
            fill={b.c}
            fillOpacity={b.op}
            transform={`rotate(${b.rot} ${b.cx} ${b.cy})`}
          />
        ))}

        {/* Fine Scattered Gold Droplets */}
        {GOLD_FLECKS.map((f) => (
          <circle
            key={f.key}
            cx={f.cx}
            cy={f.cy}
            r={f.r}
            fill={f.fill}
            fillOpacity={f.op}
          />
        ))}
      </svg>

      {/* Subtle Center Crest Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]"
      >
        <img
          src="/alboob-logo.png"
          alt=""
          className="w-64 h-64 sm:w-80 sm:h-80 object-contain"
        />
      </div>

      {/* Inner Hairline Metallic Gold Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 sm:inset-2.5 border border-[#D4A843]/35 rounded-xl z-10"
      />

      {/* TOP PRESTIGE HEADER — Academy Logo & Name Prominently Centered On Top */}
      <div className="relative z-10 px-5 sm:px-8 pt-5 pb-4 bg-gradient-to-b from-black/80 via-[#0C0C0E]/75 to-transparent flex flex-col items-center justify-center text-center gap-2">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-black border-2 border-[#D4A843] p-1 shadow-[0_0_22px_rgba(212,168,67,0.45)] shrink-0">
            <img
              src="/alboob-logo.png"
              alt="شعار أكاديمية البوب"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-xl sm:text-3xl font-black text-[#F5D06B] tracking-wide leading-tight drop-shadow-[0_2px_10px_rgba(212,168,67,0.35)]">
              أكاديمية البوب للفنون القتالية
            </h2>
            <div
              dir="ltr"
              className="font-['Orbitron','IBM_Plex_Mono',monospace] text-[10px] sm:text-xs font-extrabold tracking-[0.3em] text-[#D4A843]/90 uppercase"
            >
              AL-BOOB MARTIAL ARTS ACADEMY
            </div>
          </div>
        </div>
      </div>

      {/* Metallic Gold Triple Divider */}
      <div aria-hidden="true" className="relative z-10 w-full px-4 sm:px-6">
        <div className="h-[2px] w-full bg-gradient-to-l from-transparent via-[#F5D06B] to-transparent" />
        <div className="h-[1px] w-full bg-[#D4A843]/30 mt-1" />
      </div>

      {/* MAIN CARD BODY */}
      <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row items-stretch gap-5 sm:gap-7">
        {/* RIGHT ZONE (First in RTL): Name + Details + Big Electronic ID Number */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Holder Name */}
            <div className="pb-3 border-b border-[#D4A843]/35">
              <div className="text-xs font-bold text-[#D4A843]/90">الاسم</div>
              <h3 className="text-2xl sm:text-4xl font-black text-white truncate mt-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                {holderName}
              </h3>
            </div>

            {photoError && (
              <div className="px-3.5 py-2 bg-red-950/85 border border-red-500/60 text-red-200 text-xs font-semibold rounded-lg">
                {photoError}
              </div>
            )}

            {/* Printed Card Details (Age + Sport Type / Role + Specialty) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              {details.map((item) => {
                const valueColor =
                  item.highlight === 'green'
                    ? 'text-emerald-400'
                    : item.highlight === 'red'
                      ? 'text-red-400'
                      : item.highlight === 'gold'
                        ? 'text-[#F5D06B]'
                        : 'text-white';

                return (
                  <div
                    key={item.label}
                    className="border-b border-[#D4A843]/25 pb-2.5 min-w-0"
                  >
                    <div className="text-xs font-bold text-[#D4A843]/85 truncate">
                      {item.label}
                    </div>
                    <div
                      dir={item.dir}
                      className={`text-lg sm:text-xl font-black mt-1 truncate ${
                        item.mono
                          ? "font-['Chakra_Petch','IBM_Plex_Mono',monospace] tabular-nums tracking-wider"
                          : ''
                      } ${valueColor}`}
                      title={item.value}
                    >
                      {item.value || '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Big Clear Electronic ID Number Display Panel */}
          <div className="relative bg-black/75 border-2 border-[#D4A843]/80 rounded-xl px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[inset_0_0_24px_rgba(212,168,67,0.12),0_0_20px_rgba(0,0,0,0.6)]">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#D4A843] tracking-wide">
                {cardSubtitle}
              </div>
              <div
                dir="ltr"
                className="font-['Orbitron','Chakra_Petch','IBM_Plex_Mono',monospace] text-2xl sm:text-4xl font-black tracking-[0.14em] text-[#F5D06B] tabular-nums mt-1.5 select-all break-all drop-shadow-[0_0_16px_rgba(245,208,107,0.5)] text-right sm:text-right"
              >
                {spacedMemberCode}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] bg-[#D4A843] hover:bg-[#E5BC5B] text-[#0A0A0C] text-xs font-extrabold rounded-lg transition-colors shrink-0 whitespace-nowrap"
            >
              {copiedCode ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>نسخ الرقم</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* LEFT ZONE (Second in RTL): Gold-Framed Portrait Photo + Gold Barcode + Controls */}
        <div className="flex flex-row lg:flex-col items-start sm:items-stretch gap-4 lg:w-52 shrink-0">
          <div className="flex flex-col gap-2.5 w-32 sm:w-40 lg:w-full shrink-0">
            <div className="relative w-full h-44 sm:h-52 rounded-xl bg-zinc-900 border-2 border-[#D4A843] overflow-hidden flex items-center justify-center shadow-[0_0_26px_rgba(212,168,67,0.28)]">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={`صورة ${holderName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 p-3 text-center">
                  <div className="w-14 h-14 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/40 flex items-center justify-center text-[#F5D06B]">
                    <UserRound className="w-7 h-7" />
                  </div>
                  <span className="text-[11px] font-bold text-[#D4A843]/90 leading-snug">
                    {variant === 'coach' ? 'صورة المدرب' : 'صورة اللاعب'}
                  </span>
                </div>
              )}
            </div>

            {/* Gold Electronic Barcode Strip */}
            <div className="bg-black/90 border border-[#D4A843]/60 rounded-lg px-2.5 py-2 flex items-center justify-center">
              <div
                className="flex items-center gap-[1.5px] h-5 flex-1 overflow-hidden justify-center"
                aria-hidden="true"
              >
                {barcodeBars.map((bar) => (
                  <span key={bar.key} className={`h-full ${bar.widthClass} bg-[#F5D06B]`} />
                ))}
              </div>
            </div>
          </div>

          {canEditPhoto && (
            <div className="flex flex-col gap-2 flex-1 lg:flex-none w-full">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handlePhotoSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto || removingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[42px] bg-[#D4A843] hover:bg-[#E5BC5B] text-[#0A0A0C] text-xs font-extrabold rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>
                  {uploadingPhoto
                    ? 'جاري الحفظ...'
                    : photoUrl
                      ? 'تغيير الصورة'
                      : 'إضافة صورة بالكارنيه'}
                </span>
              </button>

              {photoUrl && (
                <button
                  type="button"
                  disabled={uploadingPhoto || removingPhoto}
                  onClick={handleRemovePhoto}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] bg-black/70 hover:bg-red-950/70 border border-red-500/50 text-[11px] font-bold text-red-300 rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{removingPhoto ? 'جاري الإزالة...' : 'إزالة الصورة'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Bar (Download PNG + Optional Extra Slot) */}
      <div className="relative z-10 px-5 sm:px-7 py-3.5 bg-black/75 border-t border-[#D4A843]/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {extraHeaderSlot}
        </div>

        <button
          type="button"
          onClick={handleDownloadCard}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] bg-gradient-to-l from-[#D4A843] to-[#F5D06B] hover:from-[#C49630] hover:to-[#E5BC5B] text-[#0A0A0C] text-xs sm:text-sm font-black rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap shadow-[0_4px_18px_rgba(212,168,67,0.35)]"
        >
          {downloadedFeedback ? (
            <>
              <Check className="w-4 h-4 text-emerald-900" />
              <span>تم تنزيل صورة الكارنيه</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>{downloading ? 'جاري التجهيز...' : 'تنزيل صورة الكارت'}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
