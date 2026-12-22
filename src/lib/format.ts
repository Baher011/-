import type { Discipline } from '../types';

export function formatArabicTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

export function formatArabicDate(dateStr: string): string {
  try {
    const dt = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

export function formatArabicMonth(monthStr: string): string {
  try {
    const dt = new Date(`${monthStr}-01T12:00:00`);
    return new Intl.DateTimeFormat('ar-EG', {
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return monthStr;
  }
}

export function formatCurrencyEGP(amount: number): string {
  return `${amount.toLocaleString('en-US')} ج.م`;
}

export function getCurrentMonthString(): string {
  return getTodayDateString().slice(0, 7);
}

export function getTodayDateString(): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // fallback below
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTrainingDayDate(dateStr: string): boolean {
  try {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    const day = dt.getUTCDay();
    // Monday (1), Wednesday (3), Friday (5)
    return day === 1 || day === 3 || day === 5;
  } catch {
    return false;
  }
}

export function getArabicWeekdayName(dateStr: string): string {
  try {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    const names = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    return names[dt.getUTCDay()] || dateStr;
  } catch {
    return dateStr;
  }
}

export function generateAthleteCode(): string {
  const num = 10000 + Math.floor(Math.random() * 90000);
  return `ALB-${num}`;
}

export function getAthleteDisplayCode(athlete: {
  id: string;
  athleteCode?: string;
}): string {
  const explicit = (athlete.athleteCode || '').trim();
  if (explicit) return explicit;
  let hash = 0;
  for (let i = 0; i < athlete.id.length; i += 1) {
    hash = (hash * 31 + athlete.id.charCodeAt(i)) % 90000;
  }
  return `ALB-${10000 + Math.abs(hash)}`;
}

export function getNextTrainingSessionInfo(
  todayStr: string,
  holidays: Array<{ date: string; reason?: string }>
): {
  date: string;
  arabicDate: string;
  weekdayName: string;
  isToday: boolean;
  timeLabel: string;
} {
  const holidaySet = new Set(holidays.map((h) => h.date));
  const base = new Date(`${todayStr}T12:00:00Z`);

  for (let offset = 0; offset <= 14; offset += 1) {
    const candidate = new Date(base.getTime() + offset * 86400000);
    const y = candidate.getUTCFullYear();
    const m = String(candidate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(candidate.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    if (isTrainingDayDate(dateStr) && !holidaySet.has(dateStr)) {
      return {
        date: dateStr,
        arabicDate: formatArabicDate(dateStr),
        weekdayName: getArabicWeekdayName(dateStr),
        isToday: offset === 0,
        timeLabel: '5:00 مساءً',
      };
    }
  }

  return {
    date: todayStr,
    arabicDate: formatArabicDate(todayStr),
    weekdayName: getArabicWeekdayName(todayStr),
    isToday: false,
    timeLabel: '5:00 مساءً',
  };
}

export const DEFAULT_MONTHLY_FEE = 300;

export const DISCIPLINES = ['كيك بوكسينج', 'كونغ فو', 'ملاكمة', 'MMA'] as const;

export const DISCIPLINE_MONTHLY_FEES: Record<Discipline, number> = {
  'كيك بوكسينج': 300,
  'كونغ فو': 300,
  'ملاكمة': 300,
  MMA: 500,
};

export function getDisciplineMonthlyFee(discipline: string | undefined): number {
  if (discipline === 'MMA') return DISCIPLINE_MONTHLY_FEES.MMA;
  if (discipline === 'كونغ فو') return DISCIPLINE_MONTHLY_FEES['كونغ فو'];
  if (discipline === 'ملاكمة') return DISCIPLINE_MONTHLY_FEES['ملاكمة'];
  if (discipline === 'كيك بوكسينج') return DISCIPLINE_MONTHLY_FEES['كيك بوكسينج'];
  return DEFAULT_MONTHLY_FEE;
}

export function getAssistantCoachCardCode(profile: { uid: string; cardCode?: string }): string {
  const existing = (profile.cardCode || '').trim();
  if (existing.length >= 3) return existing;
  const raw = (profile.uid || '0000').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = raw.slice(-4).padStart(4, '0');
  return `ALB-C-${suffix}`;
}

export const PAYMENT_METHODS = [
  'نقدي',
  'إنستاباي',
  'فودافون كاش',
  'تحويل بنكي',
] as const;

export type AgeCategoryLabel = 'براعم' | 'ناشئين' | 'شباب' | 'عموم';

export interface AgeCategoryMeta {
  label: AgeCategoryLabel;
  rangeText: string;
  badgeCls: string;
  darkBadgeCls: string;
}

export const AGE_CATEGORIES: AgeCategoryMeta[] = [
  {
    label: 'براعم',
    rangeText: 'تحت 10 سنوات',
    badgeCls: 'bg-sky-50 text-sky-900 border-sky-200',
    darkBadgeCls: 'bg-sky-950/70 text-sky-200 border-sky-400/40',
  },
  {
    label: 'ناشئين',
    rangeText: 'من 10 إلى 14 سنة',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    darkBadgeCls: 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40',
  },
  {
    label: 'شباب',
    rangeText: 'من 15 إلى 17 سنة',
    badgeCls: 'bg-amber-50 text-amber-900 border-amber-200',
    darkBadgeCls: 'bg-amber-950/70 text-amber-200 border-amber-400/40',
  },
  {
    label: 'عموم',
    rangeText: '18 سنة فأكثر',
    badgeCls: 'bg-[#111315] text-[#D4A843] border-[#D4A843]/40',
    darkBadgeCls: 'bg-[#D4A843]/20 text-[#D4A843] border-[#D4A843]/50',
  },
];

export function getAgeCategory(age: number): AgeCategoryLabel {
  const n = Number(age);
  if (!Number.isFinite(n) || n < 10) return 'براعم';
  if (n < 15) return 'ناشئين';
  if (n < 18) return 'شباب';
  return 'عموم';
}

export function getAgeCategoryMeta(age: number): AgeCategoryMeta {
  const label = getAgeCategory(age);
  return AGE_CATEGORIES.find((c) => c.label === label) || AGE_CATEGORIES[0];
}

export interface SubscriptionDueInfo {
  hasDate: boolean;
  subscriptionDate: string;
  dueDay: number | null;
  effectiveDueDay: number | null;
  currentMonthDueDate: string | null;
  nextDueDate: string | null;
  status: 'unset' | 'paid' | 'due_today' | 'overdue' | 'upcoming';
  daysDiff: number;
  shortLabel: string;
  detailLabel: string;
}

export function getDaysInMonth(year: number, monthOneIndexed: number): number {
  return new Date(Date.UTC(year, monthOneIndexed, 0)).getUTCDate();
}

export function getSubscriptionDueInfo(
  subscriptionDate: string | undefined,
  isPaidCurrentMonth: boolean,
  referenceDateStr = getTodayDateString()
): SubscriptionDueInfo {
  const cleanDate = (subscriptionDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return {
      hasDate: false,
      subscriptionDate: '',
      dueDay: null,
      effectiveDueDay: null,
      currentMonthDueDate: null,
      nextDueDate: null,
      status: 'unset',
      daysDiff: 0,
      shortLabel: 'غير محدد',
      detailLabel: 'لم يتم تحديد تاريخ تسديد الاشتراك بعد',
    };
  }

  const dueDay = Number(cleanDate.slice(8, 10));
  const refYear = Number(referenceDateStr.slice(0, 4));
  const refMonth = Number(referenceDateStr.slice(5, 7));
  const refDay = Number(referenceDateStr.slice(8, 10));

  const daysInCurMonth = getDaysInMonth(refYear, refMonth);
  const effectiveDueDay = Math.min(dueDay, daysInCurMonth);
  const currentMonthDueDate = `${refYear}-${String(refMonth).padStart(2, '0')}-${String(
    effectiveDueDay
  ).padStart(2, '0')}`;

  const nextMonthYear = refMonth === 12 ? refYear + 1 : refYear;
  const nextMonthNum = refMonth === 12 ? 1 : refMonth + 1;
  const daysInNextMonth = getDaysInMonth(nextMonthYear, nextMonthNum);
  const nextMonthEffectiveDay = Math.min(dueDay, daysInNextMonth);
  const nextMonthDueDate = `${nextMonthYear}-${String(nextMonthNum).padStart(2, '0')}-${String(
    nextMonthEffectiveDay
  ).padStart(2, '0')}`;

  if (isPaidCurrentMonth) {
    return {
      hasDate: true,
      subscriptionDate: cleanDate,
      dueDay,
      effectiveDueDay,
      currentMonthDueDate,
      nextDueDate: nextMonthDueDate,
      status: 'paid',
      daysDiff: 0,
      shortLabel: `مسدد · القادم يوم ${dueDay}`,
      detailLabel: `تم السداد · الموعد القادم ${formatArabicDate(nextMonthDueDate)}`,
    };
  }

  if (refDay === effectiveDueDay) {
    return {
      hasDate: true,
      subscriptionDate: cleanDate,
      dueDay,
      effectiveDueDay,
      currentMonthDueDate,
      nextDueDate: currentMonthDueDate,
      status: 'due_today',
      daysDiff: 0,
      shortLabel: 'موعد السداد اليوم!',
      detailLabel: `يستحق السداد اليوم (يوم ${dueDay} من كل شهر)`,
    };
  }

  if (refDay > effectiveDueDay) {
    const overdueDays = refDay - effectiveDueDay;
    return {
      hasDate: true,
      subscriptionDate: cleanDate,
      dueDay,
      effectiveDueDay,
      currentMonthDueDate,
      nextDueDate: currentMonthDueDate,
      status: 'overdue',
      daysDiff: overdueDays,
      shortLabel: `متأخر ${overdueDays} يوم`,
      detailLabel: `كان موعده يوم ${dueDay} (متأخر ${overdueDays} يوم)`,
    };
  }

  const remainingDays = effectiveDueDay - refDay;
  return {
    hasDate: true,
    subscriptionDate: cleanDate,
    dueDay,
    effectiveDueDay,
    currentMonthDueDate,
    nextDueDate: currentMonthDueDate,
    status: 'upcoming',
    daysDiff: remainingDays,
    shortLabel: `يوم ${dueDay} (بعد ${remainingDays} يوم)`,
    detailLabel: `موعد السداد القادم: يوم ${dueDay} (بعد ${remainingDays} يوم)`,
  };
}

