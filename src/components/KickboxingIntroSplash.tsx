import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame } from 'lucide-react';
import { mountKickboxing3DScene } from '../lib/kickboxing3dScene';

interface KickboxingIntroSplashProps {
  onComplete: () => void;
}

export function KickboxingIntroSplash({ onComplete }: KickboxingIntroSplashProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  const finishedRef = useRef(false);

  onCompleteRef.current = onComplete;

  const finishIntro = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 320);
  };

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      if (!finishedRef.current) {
        setFadingOut(true);
      }
    }, 3050);

    const doneTimer = window.setTimeout(() => {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onCompleteRef.current();
      }
    }, 3400);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let handle: ReturnType<typeof mountKickboxing3DScene> | null = null;
    try {
      handle = mountKickboxing3DScene(container);
    } catch {
      setWebglFailed(true);
    }

    return () => {
      if (handle) {
        handle.dispose();
      }
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#0A0B0E] text-white flex flex-col justify-between p-4 sm:p-6 transition-opacity duration-300 select-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="أكاديمية البوب للفنون القتالية — شاشة الترحيب"
    >
      {/* Subtle Ambient Combat Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(212,168,67,0.16),rgba(185,28,28,0.08)_45%,transparent_75%)]"
      />

      {/* Top Bar */}
      <div className="relative z-10 max-w-4xl w-full mx-auto flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#12141B] border border-[#D4A843]/40 rounded-lg text-[11px] font-bold text-[#D4A843]">
          <Flame className="w-3.5 h-3.5 text-[#B91C1C]" />
          <span>AL-BOOB ACADEMY · 3D KICKBOXING</span>
        </div>

        <button
          type="button"
          onClick={finishIntro}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#161922] hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 rounded-lg transition-colors"
        >
          <span>دخول مباشر</span>
          <ArrowLeft className="w-3.5 h-3.5 text-[#D4A843]" />
        </button>
      </div>

      {/* Center Interactive 3D Kickboxing Ring Stage */}
      <div className="relative z-10 max-w-2xl w-full mx-auto flex flex-col items-center text-center space-y-5 my-auto">
        <div className="relative w-full max-w-[520px] h-[250px] sm:h-[310px] bg-[#0A0B0E] border border-[#D4A843]/35 rounded-2xl shadow-2xl overflow-hidden">
          {webglFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 bg-[#111318]">
              <img
                src="/alboob-logo.png"
                alt="شعار أكاديمية البوب"
                className="w-20 h-20 rounded-xl object-contain border border-[#D4A843]/60"
              />
              <div className="text-sm font-extrabold text-[#D4A843]">
                أكاديمية البوب للكيك بوكسينج والفنون القتالية
              </div>
            </div>
          ) : (
            <div
              ref={mountRef}
              className="w-full h-full touch-pan-y cursor-grab active:cursor-grabbing"
              aria-label="عرض ثلاثي الأبعاد تفاعلي لحلبة الكيك بوكسينج"
            />
          )}

          {/* Bottom-Left Subtle 3D Label (opaque dark surface, no backdrop-blur) */}
          <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-md bg-[#0A0B0E] border border-[#D4A843]/30 text-[10px] font-bold text-[#D4A843]">
            3D LIVE RING
          </div>
        </div>

        {/* Academy Crest & Title */}
        <div className="flex flex-col items-center space-y-2.5">
          <div className="flex items-center gap-3">
            <img
              src="/alboob-logo.png"
              alt="شعار أكاديمية البوب"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-contain bg-[#111315] border border-[#D4A843]/60 shadow-lg"
            />
            <div className="text-right">
              <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                أكاديمية البوب للفنون القتالية
              </h1>
              <div className="text-xs sm:text-sm font-bold text-[#D4A843]">
                كيك بوكسينج · كونغ فو · ملاكمة · MMA · ميت غمر
              </div>
            </div>
          </div>
          <p className="text-xs text-zinc-400">
            إشراف كابتن باهر مراد · الإثنين والأربعاء والجمعة الساعة 5:00 مساءً
          </p>
        </div>

        {/* Smooth Progress Indicator */}
        <div className="w-full max-w-xs space-y-1.5">
          <div className="w-full h-2 bg-zinc-900 border border-zinc-800 rounded-md overflow-hidden">
            <div className="h-full bg-gradient-to-l from-[#D4A843] to-[#B91C1C] rounded-md kb-progress-fill" />
          </div>
          <div className="text-[11px] font-medium text-zinc-400">
            جاري دخول المنصة وبوابة أولياء الأمور...
          </div>
        </div>
      </div>

      {/* Bottom Legal / Location Tag */}
      <div className="relative z-10 text-center text-[11px] text-zinc-500">
        ميت غمر — محافظة الدقهلية · هاتف وواتساب:{' '}
        <span className="font-mono text-zinc-300" dir="ltr">
          01080486524
        </span>
      </div>
    </div>
  );
}
