import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const COACH_ADMIN_EMAIL = 'bahermuorad2@gmail.com';
const CAIRO_TZ = 'Africa/Cairo';
const AUTO_REMINDER_START_HOUR = 10;
const AUTO_REMINDER_END_HOUR = 17;

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const projectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeAdminApp(projectId ? { projectId } : undefined);
const adminAuth = getAuth(adminApp);

const PUSH_DATA_DIR = path.join(__dirname, '.push-data');
const VAPID_FILE = path.join(PUSH_DATA_DIR, 'vapid.json');
const SUBS_FILE = path.join(PUSH_DATA_DIR, 'subscriptions.json');
const HOLIDAYS_FILE = path.join(PUSH_DATA_DIR, 'holidays.json');
const REMINDER_LOG_FILE = path.join(PUSH_DATA_DIR, 'reminder-log.json');
const MONTHLY_REMINDER_LOG_FILE = path.join(PUSH_DATA_DIR, 'monthly-reminder-log.json');
const VISIT_SETTINGS_FILE = path.join(PUSH_DATA_DIR, 'visit-settings.json');
const ATHLETE_SCHEDULES_FILE = path.join(PUSH_DATA_DIR, 'athlete-schedules.json');
const COACH_DUE_LOG_FILE = path.join(PUSH_DATA_DIR, 'coach-due-log.json');

interface VapidKeysConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  uid: string;
  email: string;
  role: 'coach' | 'parent';
  platform: string;
  updatedAt: string;
}

interface StoredHoliday {
  date: string;
  reason: string;
  updatedAt: string;
}

interface ReminderLogEntry {
  sentAt: string;
  sent: number;
  manual?: boolean;
}

function ensurePushDataDir() {
  if (!fs.existsSync(PUSH_DATA_DIR)) {
    fs.mkdirSync(PUSH_DATA_DIR, { recursive: true });
  }
}

function loadOrCreateVapidKeys(): VapidKeysConfig {
  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const envSub = (process.env.VAPID_SUBJECT || 'mailto:bahermuorad2@gmail.com').trim();

  if (envPub && envPriv) {
    return { publicKey: envPub, privateKey: envPriv, subject: envSub };
  }

  ensurePushDataDir();
  if (fs.existsSync(VAPID_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as Partial<VapidKeysConfig>;
      if (parsed.publicKey && parsed.privateKey) {
        return {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || envSub,
        };
      }
    } catch {
      // regenerate below
    }
  }

  const generated = webpush.generateVAPIDKeys();
  const config: VapidKeysConfig = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: envSub,
  };
  fs.writeFileSync(VAPID_FILE, JSON.stringify(config, null, 2), 'utf8');
  return config;
}

const vapidKeys = loadOrCreateVapidKeys();
webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);

function readSubscriptions(): StoredPushSubscription[] {
  ensurePushDataDir();
  if (!fs.existsSync(SUBS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as StoredPushSubscription[]) : [];
  } catch {
    return [];
  }
}

function writeSubscriptions(subs: StoredPushSubscription[]) {
  ensurePushDataDir();
  fs.writeFileSync(SUBS_FILE, JSON.stringify(subs, null, 2), 'utf8');
}

function readHolidays(): Record<string, StoredHoliday> {
  ensurePushDataDir();
  if (!fs.existsSync(HOLIDAYS_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(HOLIDAYS_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredHoliday>) : {};
  } catch {
    return {};
  }
}

function writeHolidays(holidays: Record<string, StoredHoliday>) {
  ensurePushDataDir();
  fs.writeFileSync(HOLIDAYS_FILE, JSON.stringify(holidays, null, 2), 'utf8');
}

function readReminderLog(): Record<string, ReminderLogEntry> {
  ensurePushDataDir();
  if (!fs.existsSync(REMINDER_LOG_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(REMINDER_LOG_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ReminderLogEntry>) : {};
  } catch {
    return {};
  }
}

function writeReminderLog(log: Record<string, ReminderLogEntry>) {
  ensurePushDataDir();
  fs.writeFileSync(REMINDER_LOG_FILE, JSON.stringify(log, null, 2), 'utf8');
}

function readMonthlyReminderLog(): Record<string, ReminderLogEntry> {
  ensurePushDataDir();
  if (!fs.existsSync(MONTHLY_REMINDER_LOG_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(MONTHLY_REMINDER_LOG_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ReminderLogEntry>) : {};
  } catch {
    return {};
  }
}

function writeMonthlyReminderLog(log: Record<string, ReminderLogEntry>) {
  ensurePushDataDir();
  fs.writeFileSync(MONTHLY_REMINDER_LOG_FILE, JSON.stringify(log, null, 2), 'utf8');
}

interface StoredAthleteSchedule {
  id: string;
  fullName: string;
  discipline: string;
  parentName: string;
  parentPhone: string;
  monthlyFee: number;
  subscriptionDate: string;
  paidMonths: string[];
}

function readAthleteSchedules(): StoredAthleteSchedule[] {
  ensurePushDataDir();
  if (!fs.existsSync(ATHLETE_SCHEDULES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(ATHLETE_SCHEDULES_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as StoredAthleteSchedule[]) : [];
  } catch {
    return [];
  }
}

function writeAthleteSchedules(list: StoredAthleteSchedule[]) {
  ensurePushDataDir();
  fs.writeFileSync(ATHLETE_SCHEDULES_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function readCoachDueLog(): Record<string, { sentAt: string; sent: number }> {
  ensurePushDataDir();
  if (!fs.existsSync(COACH_DUE_LOG_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(COACH_DUE_LOG_FILE, 'utf8'));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, { sentAt: string; sent: number }>)
      : {};
  } catch {
    return {};
  }
}

function writeCoachDueLog(log: Record<string, { sentAt: string; sent: number }>) {
  ensurePushDataDir();
  fs.writeFileSync(COACH_DUE_LOG_FILE, JSON.stringify(log, null, 2), 'utf8');
}

interface VisitNotificationSettings {
  notifyCoachOnVisit: boolean;
  updatedAt: string;
}

function readVisitSettings(): VisitNotificationSettings {
  ensurePushDataDir();
  if (!fs.existsSync(VISIT_SETTINGS_FILE)) {
    return { notifyCoachOnVisit: true, updatedAt: '' };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(VISIT_SETTINGS_FILE, 'utf8')) as Partial<VisitNotificationSettings>;
    return {
      notifyCoachOnVisit: parsed.notifyCoachOnVisit !== false,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { notifyCoachOnVisit: true, updatedAt: '' };
  }
}

function writeVisitSettings(settings: VisitNotificationSettings) {
  ensurePushDataDir();
  fs.writeFileSync(VISIT_SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
}

function formatArabicMonthLabel(monthKey: string): string {
  try {
    const dt = new Date(`${monthKey}-01T12:00:00Z`);
    return new Intl.DateTimeFormat('ar-EG', {
      timeZone: CAIRO_TZ,
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return monthKey;
  }
}

function getCairoNowInfo() {
  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = dateFormatter.format(now);
  const monthStr = dateStr.slice(0, 7);
  const dayOfMonth = dateStr.slice(8, 10);

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CAIRO_TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekdayShort = timeParts.find((p) => p.type === 'weekday')?.value || '';
  const hour = Number(timeParts.find((p) => p.type === 'hour')?.value || '0');
  const minute = Number(timeParts.find((p) => p.type === 'minute')?.value || '0');

  const weekdayArabicMap: Record<string, string> = {
    Sun: 'الأحد',
    Mon: 'الإثنين',
    Tue: 'الثلاثاء',
    Wed: 'الأربعاء',
    Thu: 'الخميس',
    Fri: 'الجمعة',
    Sat: 'السبت',
  };

  const isTrainingDay = weekdayShort === 'Mon' || weekdayShort === 'Wed' || weekdayShort === 'Fri';
  return {
    dateStr,
    monthStr,
    dayOfMonth,
    isFirstDayOfMonth: dayOfMonth === '01',
    arabicMonthLabel: formatArabicMonthLabel(monthStr),
    weekdayShort,
    arabicDayName: weekdayArabicMap[weekdayShort] || weekdayShort,
    isTrainingDay,
    hour,
    minute,
  };
}

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isCoach: boolean;
}

async function verifyRequestUser(req: Request): Promise<VerifiedCaller | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    const emailVerified = decoded.email_verified === true;
    return {
      uid: decoded.uid,
      email,
      emailVerified,
      isCoach: emailVerified && email === COACH_ADMIN_EMAIL.toLowerCase(),
    };
  } catch {
    return null;
  }
}

const registrationRateMap = new Map<string, number[]>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 8;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = (registrationRateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    registrationRateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  registrationRateMap.set(ip, prev);
  return false;
}

const visitRateMap = new Map<string, number[]>();
const VISIT_COOLDOWN_MS = 2 * 60 * 1000;
const VISIT_MAX_PER_WINDOW = 6;

function isVisitPushRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = (visitRateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  const lastTs = prev[prev.length - 1] || 0;
  if ((lastTs && now - lastTs < VISIT_COOLDOWN_MS) || prev.length >= VISIT_MAX_PER_WINDOW) {
    visitRateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  visitRateMap.set(ip, prev);
  return false;
}

const visitContextRateMap = new Map<string, number[]>();
const VISIT_CONTEXT_MAX_PER_WINDOW = 25;

function isVisitContextRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = (visitContextRateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= VISIT_CONTEXT_MAX_PER_WINDOW) {
    visitContextRateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  visitContextRateMap.set(ip, prev);
  return false;
}

function extractClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  let raw = '';
  if (typeof fwd === 'string' && fwd.trim()) {
    raw = fwd.split(',')[0].trim();
  } else if (Array.isArray(fwd) && fwd[0]) {
    raw = String(fwd[0]).split(',')[0].trim();
  } else {
    raw = req.ip || '';
  }
  const clean = raw.replace(/^::ffff:/i, '').trim();
  return net.isIP(clean) ? clean : '';
}

function isPublicRoutableIp(ip: string): boolean {
  const ver = net.isIP(ip);
  if (ver === 4) {
    const parts = ip.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return false;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a >= 224) return false;
    return true;
  }
  if (ver === 6) {
    const low = ip.toLowerCase();
    if (low === '::' || low === '::1') return false;
    if (low.startsWith('fe80:') || low.startsWith('fc') || low.startsWith('fd')) return false;
    return true;
  }
  return false;
}

function maskIpAddress(ip: string): string {
  if (!ip) return '';
  if (net.isIP(ip) === 4) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
  }
  if (net.isIP(ip) === 6) {
    const parts = ip.split(':').filter(Boolean);
    return `${parts.slice(0, 3).join(':')}::***`;
  }
  return '';
}

interface CachedGeoResult {
  city: string;
  country: string;
  isp: string;
  expiresAt: number;
}

const ipGeoCache = new Map<string, CachedGeoResult>();

async function lookupPublicIpGeo(ip: string): Promise<{ city: string; country: string; isp: string }> {
  if (!ip || !isPublicRoutableIp(ip)) {
    return { city: '', country: '', isp: '' };
  }
  const now = Date.now();
  const cached = ipGeoCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return { city: cached.city, country: cached.country, isp: cached.isp };
  }
  try {
    const resp = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1500),
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      return { city: '', country: '', isp: '' };
    }
    const data = (await resp.json()) as {
      success?: boolean;
      city?: unknown;
      region?: unknown;
      country?: unknown;
      connection?: { isp?: unknown; org?: unknown };
    };
    if (!data || data.success === false) {
      return { city: '', country: '', isp: '' };
    }
    const cityPart = typeof data.city === 'string' ? data.city.trim() : '';
    const regionPart = typeof data.region === 'string' ? data.region.trim() : '';
    const city =
      cityPart && regionPart && cityPart.toLowerCase() !== regionPart.toLowerCase()
        ? `${cityPart}، ${regionPart}`.slice(0, 100)
        : (cityPart || regionPart).slice(0, 100);
    const country = typeof data.country === 'string' ? data.country.trim().slice(0, 60) : '';
    const rawIsp =
      (typeof data.connection?.isp === 'string' && data.connection.isp.trim()) ||
      (typeof data.connection?.org === 'string' && data.connection.org.trim()) ||
      '';
    const isp = rawIsp.slice(0, 100);
    if (ipGeoCache.size >= 1000) {
      const oldestKey = ipGeoCache.keys().next().value;
      if (oldestKey) ipGeoCache.delete(oldestKey);
    }
    ipGeoCache.set(ip, { city, country, isp, expiresAt: now + 60 * 60 * 1000 });
    return { city, country, isp };
  } catch {
    return { city: '', country: '', isp: '' };
  }
}

const resubscribeRateMap = new Map<string, number[]>();
const RESUB_MAX_PER_WINDOW = 15;

function isResubscribeRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = (resubscribeRateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RESUB_MAX_PER_WINDOW) {
    resubscribeRateMap.set(ip, prev);
    return true;
  }
  prev.push(now);
  resubscribeRateMap.set(ip, prev);
  return false;
}

function getEndpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return 'unknown';
  }
}

interface WebPushBatchResult {
  sent: number;
  failed: number;
  prunedEndpoints: string[];
  targetCount: number;
  expiredCount: number;
  vapidMismatchCount: number;
  lastError: string;
}

async function sendWebPushBatch(
  targets: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }>,
  payload: {
    title: string;
    body: string;
    url: string;
    tag: string;
    requireInteraction?: boolean;
  }
): Promise<WebPushBatchResult> {
  const uniqueByEndpoint = new Map<
    string,
    { endpoint: string; keys: { p256dh: string; auth: string } }
  >();
  for (const t of targets) {
    if (isValidPushEndpoint(t.endpoint) && t.keys?.p256dh && t.keys?.auth && !uniqueByEndpoint.has(t.endpoint)) {
      uniqueByEndpoint.set(t.endpoint, t);
    }
  }

  const list = Array.from(uniqueByEndpoint.values());
  if (list.length === 0) {
    return {
      sent: 0,
      failed: 0,
      prunedEndpoints: [],
      targetCount: 0,
      expiredCount: 0,
      vapidMismatchCount: 0,
      lastError: '',
    };
  }

  const encodedPayload = JSON.stringify({
    title: payload.title.slice(0, 140),
    body: payload.body.slice(0, 400),
    url: payload.url && payload.url.startsWith('/') && !payload.url.startsWith('//') ? payload.url : '/',
    tag: payload.tag || `alboob-${Date.now()}`,
    timestamp: Date.now(),
    requireInteraction: payload.requireInteraction === true,
  });

  let sent = 0;
  let failed = 0;
  let expiredCount = 0;
  let vapidMismatchCount = 0;
  let lastError = '';
  const prunedEndpoints: string[] = [];

  await Promise.all(
    list.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          encodedPayload,
          {
            TTL: 60 * 60 * 24,
            urgency: 'high',
          }
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        const bodySnippet =
          typeof err === 'object' && err !== null && 'body' in err && typeof (err as { body?: unknown }).body === 'string'
            ? (err as { body: string }).body.slice(0, 120).replace(/\s+/g, ' ').trim()
            : '';
        if (statusCode === 404 || statusCode === 410) {
          expiredCount += 1;
          prunedEndpoints.push(sub.endpoint);
          lastError = `expired_${statusCode}`;
        } else if (statusCode === 401 || statusCode === 403) {
          vapidMismatchCount += 1;
          lastError = `vapid_mismatch_${statusCode}`;
        } else {
          lastError = statusCode ? `http_${statusCode}` : 'network_error';
        }
        console.warn(
          `[web-push] Delivery failed host=${getEndpointHost(sub.endpoint)} status=${statusCode || 'err'}${bodySnippet ? ` reason="${bodySnippet}"` : ''}`
        );
      }
    })
  );

  if (prunedEndpoints.length > 0) {
    const pruneSet = new Set(prunedEndpoints);
    const current = readSubscriptions();
    const filtered = current.filter((s) => !pruneSet.has(s.endpoint));
    if (filtered.length !== current.length) {
      writeSubscriptions(filtered);
    }
  }

  return {
    sent,
    failed,
    prunedEndpoints,
    targetCount: list.length,
    expiredCount,
    vapidMismatchCount,
    lastError,
  };
}

function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length < 12 || endpoint.length > 1000) {
    return false;
  }
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || net.isIP(host) !== 0) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isValidBase64UrlKey(val: unknown, minLen: number, maxLen: number): val is string {
  return (
    typeof val === 'string' &&
    val.length >= minLen &&
    val.length <= maxLen &&
    /^[A-Za-z0-9\-_]+={0,2}$/.test(val)
  );
}

function makeFallbackTag(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

async function sendAutomaticTrainingReminder(options?: {
  force?: boolean;
  extraSubscriptions?: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }>;
}): Promise<{ skipped: boolean; reason?: string; sent: number; dateStr: string }> {
  const cairo = getCairoNowInfo();
  const holidays = readHolidays();
  const log = readReminderLog();

  if (holidays[cairo.dateStr] && !options?.force) {
    return { skipped: true, reason: 'holiday', sent: 0, dateStr: cairo.dateStr };
  }

  if (!options?.force) {
    if (!cairo.isTrainingDay) {
      return { skipped: true, reason: 'not_training_day', sent: 0, dateStr: cairo.dateStr };
    }
    if (cairo.hour < AUTO_REMINDER_START_HOUR || cairo.hour >= AUTO_REMINDER_END_HOUR) {
      return { skipped: true, reason: 'outside_window', sent: 0, dateStr: cairo.dateStr };
    }
    if (log[cairo.dateStr]) {
      return { skipped: true, reason: 'already_sent', sent: log[cairo.dateStr].sent, dateStr: cairo.dateStr };
    }
  }

  const parentSubs = readSubscriptions()
    .filter((s) => s.role === 'parent')
    .map((s) => ({ endpoint: s.endpoint, keys: s.keys }));

  const targets = [...parentSubs, ...(options?.extraSubscriptions || [])];

  const title = `تذكير بموعد تمرين اليوم (${cairo.arabicDayName}) · أكاديمية البوب`;
  const body = `نذكركم بوجود تمرين اليوم (${cairo.arabicDayName}) الساعة 5:00 مساءً لجميع الألعاب (كيك بوكسينج · كونغ فو · ملاكمة · MMA) في أكاديمية البوب مع كابتن باهر مراد.`;

  const result = await sendWebPushBatch(targets, {
    title,
    body,
    url: '/',
    tag: `training-reminder-${cairo.dateStr}`,
  });

  if (result.sent > 0) {
    log[cairo.dateStr] = {
      sentAt: new Date().toISOString(),
      sent: result.sent,
      manual: Boolean(options?.force),
    };
    writeReminderLog(log);
  }

  return { skipped: false, sent: result.sent, dateStr: cairo.dateStr };
}

async function sendAutomaticMonthlySubscriptionReminder(options?: {
  force?: boolean;
  month?: string;
  targetUids?: string[];
  targetEmails?: string[];
  extraSubscriptions?: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }>;
}): Promise<{ skipped: boolean; reason?: string; sent: number; monthStr: string }> {
  const cairo = getCairoNowInfo();
  const monthKey =
    options?.month && /^\d{4}-\d{2}$/.test(options.month) ? options.month : cairo.monthStr;
  const monthlyLog = readMonthlyReminderLog();

  if (!options?.force) {
    if (!cairo.isFirstDayOfMonth) {
      return { skipped: true, reason: 'not_first_of_month', sent: 0, monthStr: monthKey };
    }
    if (cairo.hour < AUTO_REMINDER_START_HOUR || cairo.hour >= AUTO_REMINDER_END_HOUR) {
      return { skipped: true, reason: 'outside_window', sent: 0, monthStr: monthKey };
    }
    if (monthlyLog[monthKey]) {
      return {
        skipped: true,
        reason: 'already_sent',
        sent: monthlyLog[monthKey].sent,
        monthStr: monthKey,
      };
    }
  }

  const uidFilter = options?.targetUids?.length ? new Set(options.targetUids) : null;
  const emailFilter = options?.targetEmails?.length
    ? new Set(options.targetEmails.map((e) => e.toLowerCase()))
    : null;

  const parentSubs = readSubscriptions()
    .filter((s) => {
      if (s.role !== 'parent') return false;
      if (!uidFilter && !emailFilter) return true;
      return (
        Boolean(uidFilter?.has(s.uid)) ||
        Boolean(s.email && emailFilter?.has(s.email.toLowerCase()))
      );
    })
    .map((s) => ({ endpoint: s.endpoint, keys: s.keys }));

  const targets = [...parentSubs, ...(options?.extraSubscriptions || [])];
  const monthLabel = formatArabicMonthLabel(monthKey);
  const title = `تذكير باشتراك شهر ${monthLabel} · أكاديمية البوب`;
  const body = `أولياء الأمور الكرام، نذكركم بحلول موعد تجديد الاشتراك الشهري (كيك بوكسينج: 300 ج.م · كونغ فو: 300 ج.م · ملاكمة: 300 ج.م · MMA: 500 ج.م) لأبنائكم عن شهر ${monthLabel}. كابتن باهر مراد (01080486524).`;

  const result = await sendWebPushBatch(targets, {
    title,
    body,
    url: '/',
    tag: `monthly-subscription-${monthKey}`,
  });

  if (result.sent > 0) {
    monthlyLog[monthKey] = {
      sentAt: new Date().toISOString(),
      sent: result.sent,
      manual: Boolean(options?.force),
    };
    writeMonthlyReminderLog(monthlyLog);
  }

  return { skipped: false, sent: result.sent, monthStr: monthKey };
}

function getDueAthletesForDate(dateStr: string, monthStr: string): StoredAthleteSchedule[] {
  const year = Number(dateStr.slice(0, 4));
  const monthNum = Number(dateStr.slice(5, 7));
  const todayDay = Number(dateStr.slice(8, 10));
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();

  return readAthleteSchedules().filter((ath) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ath.subscriptionDate)) return false;
    const anchorDay = Number(ath.subscriptionDate.slice(8, 10));
    if (!Number.isFinite(anchorDay) || anchorDay < 1) return false;
    const effectiveDueDay = Math.min(anchorDay, daysInMonth);
    if (effectiveDueDay !== todayDay) return false;
    return !ath.paidMonths.includes(monthStr);
  });
}

async function sendAutomaticCoachAthleteDueReminders(options?: {
  force?: boolean;
}): Promise<{
  skipped: boolean;
  reason?: string;
  sent: number;
  dueCount: number;
  athleteNames: string[];
  dateStr: string;
}> {
  const cairo = getCairoNowInfo();
  const dueAthletes = getDueAthletesForDate(cairo.dateStr, cairo.monthStr);

  if (!options?.force && (cairo.hour < 9 || cairo.hour >= 23)) {
    return {
      skipped: true,
      reason: 'outside_window',
      sent: 0,
      dueCount: dueAthletes.length,
      athleteNames: dueAthletes.map((a) => a.fullName),
      dateStr: cairo.dateStr,
    };
  }

  const dueLog = readCoachDueLog();
  const pendingAthletes = options?.force
    ? dueAthletes
    : dueAthletes.filter((a) => !dueLog[`${cairo.monthStr}:${a.id}`]);

  if (pendingAthletes.length === 0) {
    return {
      skipped: true,
      reason: dueAthletes.length > 0 ? 'already_sent' : 'no_due_today',
      sent: 0,
      dueCount: dueAthletes.length,
      athleteNames: dueAthletes.map((a) => a.fullName),
      dateStr: cairo.dateStr,
    };
  }

  const coachSubs = readSubscriptions()
    .filter((s) => s.role === 'coach' && s.email.toLowerCase() === COACH_ADMIN_EMAIL.toLowerCase())
    .map((s) => ({ endpoint: s.endpoint, keys: s.keys }));

  if (coachSubs.length === 0) {
    return {
      skipped: true,
      reason: 'no_coach_device',
      sent: 0,
      dueCount: pendingAthletes.length,
      athleteNames: pendingAthletes.map((a) => a.fullName),
      dateStr: cairo.dateStr,
    };
  }

  let totalSent = 0;

  if (pendingAthletes.length <= 3) {
    for (const ath of pendingAthletes) {
      const title = `موعد تسديد اشتراك اليوم: ${ath.fullName}`;
      const body = `اليوم (${cairo.dateStr}) موعد تجديد اشتراك ${ath.fullName} (${ath.discipline}) · ${ath.monthlyFee} ج.م · ولي الأمر: ${ath.parentName} (${ath.parentPhone}).`;
      const res = await sendWebPushBatch(coachSubs, {
        title,
        body,
        url: '/',
        tag: `coach-due-${cairo.monthStr}-${ath.id}`,
      });
      totalSent += res.sent;
      if (res.sent > 0) {
        dueLog[`${cairo.monthStr}:${ath.id}`] = {
          sentAt: new Date().toISOString(),
          sent: res.sent,
        };
      }
    }
  } else {
    const namesPreview = pendingAthletes
      .slice(0, 4)
      .map((a) => a.fullName)
      .join('، ');
    const title = `مواعيد تسديد اشتراكات اليوم (${pendingAthletes.length} لاعبين)`;
    const body = `اليوم (${cairo.dateStr}) يحين موعد اشتراك: ${namesPreview}${
      pendingAthletes.length > 4 ? ` و${pendingAthletes.length - 4} آخرين` : ''
    }. افتح لوحة المدرب لتسجيل السداد.`;
    const res = await sendWebPushBatch(coachSubs, {
      title,
      body,
      url: '/',
      tag: `coach-due-batch-${cairo.dateStr}`,
    });
    totalSent += res.sent;
    if (res.sent > 0) {
      for (const ath of pendingAthletes) {
        dueLog[`${cairo.monthStr}:${ath.id}`] = {
          sentAt: new Date().toISOString(),
          sent: res.sent,
        };
      }
    }
  }

  if (totalSent > 0) {
    writeCoachDueLog(dueLog);
  }

  return {
    skipped: false,
    sent: totalSent,
    dueCount: pendingAthletes.length,
    athleteNames: pendingAthletes.map((a) => a.fullName),
    dateStr: cairo.dateStr,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.use((req: Request, res: Response, next) => {
    if (
      req.path === '/push-sw.js' ||
      req.path === '/sw.js' ||
      req.path === '/firebase-messaging-sw.js'
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
    }
    next();
  });

  app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/status', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = req.body as { endpoint?: unknown };
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    const allSubs = readSubscriptions();
    const userSubs = allSubs.filter((s) => s.uid === caller.uid);
    const registeredOnServer = Boolean(
      endpoint && userSubs.some((s) => s.endpoint === endpoint)
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      registeredOnServer,
      vapidPublicKey: vapidKeys.publicKey,
      userDeviceCount: userSubs.length,
      ...(caller.isCoach
        ? { totalParentDevices: allSubs.filter((s) => s.role === 'parent').length }
        : {}),
    });
  });

  app.post('/api/push/resubscribe', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req) || 'unknown';
    if (isResubscribeRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }

    const body = req.body as {
      oldEndpoint?: unknown;
      newSubscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    };
    const oldEndpoint = body?.oldEndpoint;
    const newEndpoint = body?.newSubscription?.endpoint;
    const p256dh = body?.newSubscription?.keys?.p256dh;
    const authKey = body?.newSubscription?.keys?.auth;

    if (
      !isValidPushEndpoint(oldEndpoint) ||
      !isValidPushEndpoint(newEndpoint) ||
      !isValidBase64UrlKey(p256dh, 10, 300) ||
      !isValidBase64UrlKey(authKey, 8, 200)
    ) {
      res.status(400).json({ error: 'Invalid resubscribe payload' });
      return;
    }

    const current = readSubscriptions();
    const existing = current.find((s) => s.endpoint === oldEndpoint);
    if (!existing) {
      res.status(404).json({ error: 'Original subscription not found' });
      return;
    }

    const conflicting = current.find((s) => s.endpoint === newEndpoint && s.uid !== existing.uid);
    if (conflicting) {
      res.status(409).json({ error: 'Endpoint already registered to another user' });
      return;
    }

    const next = current.filter((s) => s.endpoint !== oldEndpoint && s.endpoint !== newEndpoint);
    next.push({
      endpoint: newEndpoint,
      keys: { p256dh, auth: authKey },
      uid: existing.uid,
      email: existing.email,
      role: existing.role,
      platform: existing.platform,
      updatedAt: new Date().toISOString(),
    });
    writeSubscriptions(next);
    res.json({ ok: true });
  });

  app.get('/api/push/schedule-status', (_req: Request, res: Response) => {
    const cairo = getCairoNowInfo();
    const holidays = readHolidays();
    const log = readReminderLog();
    const monthlyLog = readMonthlyReminderLog();
    const todayHoliday = holidays[cairo.dateStr] || null;
    const todayLog = log[cairo.dateStr] || null;
    const monthLog = monthlyLog[cairo.monthStr] || null;
    const parentCount = readSubscriptions().filter((s) => s.role === 'parent').length;
    const dueTodayAthletes = getDueAthletesForDate(cairo.dateStr, cairo.monthStr);

    res.json({
      todayDate: cairo.dateStr,
      arabicDayName: cairo.arabicDayName,
      isTrainingDay: cairo.isTrainingDay,
      isHoliday: Boolean(todayHoliday),
      holidayReason: todayHoliday?.reason || '',
      autoReminderHourCairo: AUTO_REMINDER_START_HOUR,
      autoReminderSentToday: Boolean(todayLog),
      autoReminderSentAt: todayLog?.sentAt || null,
      registeredParentDevices: parentCount,
      currentMonth: cairo.monthStr,
      arabicMonthLabel: cairo.arabicMonthLabel,
      dayOfMonth: Number(cairo.dayOfMonth),
      isFirstDayOfMonth: cairo.isFirstDayOfMonth,
      monthlyReminderSentThisMonth: Boolean(monthLog),
      monthlyReminderSentAt: monthLog?.sentAt || null,
      dueTodayCount: dueTodayAthletes.length,
    });
  });

  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const body = req.body as {
      subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
      platform?: unknown;
    };

    const endpoint = body?.subscription?.endpoint;
    const p256dh = body?.subscription?.keys?.p256dh;
    const authKey = body?.subscription?.keys?.auth;
    const platform =
      typeof body?.platform === 'string' && body.platform.trim()
        ? body.platform.trim().slice(0, 40)
        : 'web';

    if (
      !isValidPushEndpoint(endpoint) ||
      typeof p256dh !== 'string' ||
      p256dh.length < 10 ||
      p256dh.length > 300 ||
      typeof authKey !== 'string' ||
      authKey.length < 8 ||
      authKey.length > 200
    ) {
      res.status(400).json({ error: 'Invalid Web Push subscription payload' });
      return;
    }

    const subs = readSubscriptions().filter((s) => s.endpoint !== endpoint);
    subs.push({
      endpoint,
      keys: { p256dh, auth: authKey },
      uid: caller.uid,
      email: caller.email,
      role: caller.isCoach ? 'coach' : 'parent',
      platform,
      updatedAt: new Date().toISOString(),
    });
    writeSubscriptions(subs);

    res.json({ ok: true, role: caller.isCoach ? 'coach' : 'parent' });
  });

  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const body = req.body as { endpoint?: unknown; all?: unknown };
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
    const all = body?.all === true;

    const current = readSubscriptions();
    const next = current.filter((s) => {
      if (s.uid !== caller.uid) return true;
      if (all) return false;
      return s.endpoint !== endpoint;
    });
    writeSubscriptions(next);

    res.json({ ok: true, removed: current.length - next.length });
  });

  app.post('/api/push/remove-user', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as { uid?: unknown; email?: unknown };
    const targetUid = typeof body?.uid === 'string' ? body.uid.trim() : '';
    const targetEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!targetUid && !targetEmail) {
      res.status(400).json({ error: 'Missing target uid or email' });
      return;
    }

    const current = readSubscriptions();
    const next = current.filter((s) => {
      if (targetUid && s.uid === targetUid) return false;
      if (targetEmail && s.email && s.email.toLowerCase() === targetEmail) return false;
      return true;
    });
    if (next.length !== current.length) {
      writeSubscriptions(next);
    }

    res.json({ ok: true, removed: current.length - next.length });
  });

  app.post('/api/push/sync-schedule', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as {
      holidays?: Array<{ date?: unknown; reason?: unknown }>;
      subscriptions?: Array<{
        uid?: unknown;
        email?: unknown;
        role?: unknown;
        endpoint?: unknown;
        p256dh?: unknown;
        auth?: unknown;
        platform?: unknown;
      }>;
      athleteSchedules?: Array<{
        id?: unknown;
        fullName?: unknown;
        discipline?: unknown;
        parentName?: unknown;
        parentPhone?: unknown;
        monthlyFee?: unknown;
        subscriptionDate?: unknown;
        paidMonths?: unknown;
      }>;
    };

    if (Array.isArray(body?.holidays)) {
      const nextHolidays: Record<string, StoredHoliday> = {};
      for (const h of body.holidays) {
        if (typeof h?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date)) {
          nextHolidays[h.date] = {
            date: h.date,
            reason: typeof h.reason === 'string' ? h.reason.slice(0, 200) : '',
            updatedAt: new Date().toISOString(),
          };
        }
      }
      writeHolidays(nextHolidays);
    }

    if (Array.isArray(body?.subscriptions)) {
      const current = readSubscriptions();
      const byEndpoint = new Map<string, StoredPushSubscription>(
        current.map((s) => [s.endpoint, s])
      );
      for (const item of body.subscriptions) {
        if (
          isValidPushEndpoint(item?.endpoint) &&
          isValidBase64UrlKey(item?.p256dh, 10, 300) &&
          isValidBase64UrlKey(item?.auth, 8, 200) &&
          typeof item?.uid === 'string' &&
          item.uid.length > 0
        ) {
          const existing = byEndpoint.get(item.endpoint);
          const nextEmail = typeof item.email === 'string' ? item.email.trim() : '';
          const nextRole: 'coach' | 'parent' = item.role === 'coach' ? 'coach' : 'parent';
          const nextPlatform = typeof item.platform === 'string' && item.platform.trim() ? item.platform.trim().slice(0, 40) : 'web';
          if (!existing) {
            byEndpoint.set(item.endpoint, {
              endpoint: item.endpoint,
              keys: { p256dh: item.p256dh, auth: item.auth },
              uid: item.uid,
              email: nextEmail,
              role: nextRole,
              platform: nextPlatform,
              updatedAt: new Date().toISOString(),
            });
          } else if (
            existing.keys.p256dh !== item.p256dh ||
            existing.keys.auth !== item.auth ||
            existing.email !== nextEmail ||
            existing.role !== nextRole ||
            existing.platform !== nextPlatform
          ) {
            byEndpoint.set(item.endpoint, {
              endpoint: item.endpoint,
              keys: { p256dh: item.p256dh, auth: item.auth },
              uid: existing.uid,
              email: nextEmail || existing.email,
              role: existing.role === 'coach' ? 'coach' : nextRole,
              platform: nextPlatform,
              updatedAt: new Date().toISOString(),
            });
          }
        }
      }
      writeSubscriptions(Array.from(byEndpoint.values()));
    }

    if (Array.isArray(body?.athleteSchedules)) {
      const sanitizedSchedules: StoredAthleteSchedule[] = [];
      for (const ath of body.athleteSchedules.slice(0, 1000)) {
        if (
          typeof ath?.id === 'string' &&
          ath.id.trim().length > 0 &&
          typeof ath?.subscriptionDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(ath.subscriptionDate.trim())
        ) {
          const paidMonths = Array.isArray(ath.paidMonths)
            ? ath.paidMonths
                .filter((m): m is string => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m))
                .slice(0, 36)
            : [];
          sanitizedSchedules.push({
            id: ath.id.trim().slice(0, 128),
            fullName:
              typeof ath.fullName === 'string' && ath.fullName.trim()
                ? ath.fullName.trim().slice(0, 100)
                : 'لاعب',
            discipline:
              typeof ath.discipline === 'string' ? ath.discipline.trim().slice(0, 40) : '',
            parentName:
              typeof ath.parentName === 'string' ? ath.parentName.trim().slice(0, 100) : '',
            parentPhone:
              typeof ath.parentPhone === 'string' ? ath.parentPhone.trim().slice(0, 20) : '',
            monthlyFee: Number.isFinite(Number(ath.monthlyFee))
              ? Number(ath.monthlyFee)
              : typeof ath.discipline === 'string' && ath.discipline.trim() === 'MMA'
                ? 500
                : 300,
            subscriptionDate: ath.subscriptionDate.trim(),
            paidMonths,
          });
        }
      }
      writeAthleteSchedules(sanitizedSchedules);
    }

    // Check if an automatic reminder is pending for today or the 1st of the month after syncing
    await sendAutomaticTrainingReminder().catch(() => {});
    await sendAutomaticMonthlySubscriptionReminder().catch(() => {});
    await sendAutomaticCoachAthleteDueReminders().catch(() => {});

    res.json({ ok: true });
  });

  app.post('/api/push/trigger-coach-due-reminders', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const result = await sendAutomaticCoachAthleteDueReminders({ force: true });
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/set-holiday', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as {
      date?: unknown;
      isHoliday?: unknown;
      reason?: unknown;
    };

    const date = typeof body?.date === 'string' ? body.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Invalid date format (YYYY-MM-DD)' });
      return;
    }

    const holidays = readHolidays();
    if (body?.isHoliday === false) {
      delete holidays[date];
    } else {
      holidays[date] = {
        date,
        reason: typeof body?.reason === 'string' ? body.reason.trim().slice(0, 200) : '',
        updatedAt: new Date().toISOString(),
      };
    }
    writeHolidays(holidays);
    res.json({ ok: true, date, isHoliday: body?.isHoliday !== false });
  });

  app.post('/api/push/trigger-training-reminder', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as {
      fallbackSubscriptions?: Array<{ endpoint?: unknown; p256dh?: unknown; auth?: unknown }>;
    };

    const extras: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }> = [];
    if (Array.isArray(body?.fallbackSubscriptions)) {
      for (const fb of body.fallbackSubscriptions) {
        if (
          isValidPushEndpoint(fb?.endpoint) &&
          typeof fb?.p256dh === 'string' &&
          fb.p256dh.length >= 10 &&
          typeof fb?.auth === 'string' &&
          fb.auth.length >= 8
        ) {
          extras.push({
            endpoint: fb.endpoint,
            keys: { p256dh: fb.p256dh, auth: fb.auth },
          });
        }
      }
    }

    const result = await sendAutomaticTrainingReminder({
      force: true,
      extraSubscriptions: extras,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/trigger-monthly-reminder', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as {
      month?: unknown;
      targets?: Array<{ parentUid?: unknown; parentEmail?: unknown }>;
      fallbackSubscriptions?: Array<{ endpoint?: unknown; p256dh?: unknown; auth?: unknown }>;
    };

    const month =
      typeof body?.month === 'string' && /^\d{4}-\d{2}$/.test(body.month.trim())
        ? body.month.trim()
        : undefined;

    const targetUids: string[] = [];
    const targetEmails: string[] = [];
    if (Array.isArray(body?.targets)) {
      for (const t of body.targets) {
        if (typeof t?.parentUid === 'string' && t.parentUid.trim()) {
          targetUids.push(t.parentUid.trim());
        }
        if (typeof t?.parentEmail === 'string' && t.parentEmail.trim()) {
          targetEmails.push(t.parentEmail.trim().toLowerCase());
        }
      }
    }

    const extras: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }> = [];
    if (Array.isArray(body?.fallbackSubscriptions)) {
      for (const fb of body.fallbackSubscriptions) {
        if (
          isValidPushEndpoint(fb?.endpoint) &&
          typeof fb?.p256dh === 'string' &&
          fb.p256dh.length >= 10 &&
          typeof fb?.auth === 'string' &&
          fb.auth.length >= 8
        ) {
          extras.push({
            endpoint: fb.endpoint,
            keys: { p256dh: fb.p256dh, auth: fb.auth },
          });
        }
      }
    }

    const result = await sendAutomaticMonthlySubscriptionReminder({
      force: true,
      month,
      targetUids,
      targetEmails,
      extraSubscriptions: extras,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/send-parents', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }

    const body = req.body as {
      title?: unknown;
      body?: unknown;
      url?: unknown;
      tag?: unknown;
      targets?: Array<{ parentUid?: unknown; parentEmail?: unknown }>;
      fallbackSubscriptions?: Array<{ endpoint?: unknown; p256dh?: unknown; auth?: unknown }>;
    };

    const title =
      typeof body?.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 140)
        : 'أكاديمية البوب للفنون القتالية';
    const messageBody = typeof body?.body === 'string' ? body.body.trim().slice(0, 400) : '';
    if (!messageBody) {
      res.status(400).json({ error: 'Missing notification body' });
      return;
    }
    const url = typeof body?.url === 'string' && body.url.startsWith('/') ? body.url : '/';
    const tag =
      typeof body?.tag === 'string' && body.tag.trim()
        ? body.tag.trim().slice(0, 80)
        : makeFallbackTag('parent');

    const targetUids = new Set<string>();
    const targetEmails = new Set<string>();
    if (Array.isArray(body?.targets)) {
      for (const t of body.targets) {
        if (typeof t?.parentUid === 'string' && t.parentUid.trim()) {
          targetUids.add(t.parentUid.trim());
        }
        if (typeof t?.parentEmail === 'string' && t.parentEmail.trim()) {
          targetEmails.add(t.parentEmail.trim().toLowerCase());
        }
      }
    }

    const stored = readSubscriptions().filter(
      (s) =>
        s.role === 'parent' &&
        (targetUids.has(s.uid) || (s.email && targetEmails.has(s.email.toLowerCase())))
    );

    const targets: Array<{ endpoint: string; keys: { p256dh: string; auth: string } }> = stored.map(
      (s) => ({ endpoint: s.endpoint, keys: s.keys })
    );

    if (Array.isArray(body?.fallbackSubscriptions)) {
      for (const fb of body.fallbackSubscriptions) {
        if (
          isValidPushEndpoint(fb?.endpoint) &&
          typeof fb?.p256dh === 'string' &&
          fb.p256dh.length >= 10 &&
          typeof fb?.auth === 'string' &&
          fb.auth.length >= 8
        ) {
          targets.push({
            endpoint: fb.endpoint,
            keys: { p256dh: fb.p256dh, auth: fb.auth },
          });
        }
      }
    }

    const result = await sendWebPushBatch(targets, {
      title,
      body: messageBody,
      url,
      tag,
    });
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/notify-coach', async (req: Request, res: Response) => {
    const body = req.body as {
      kind?: unknown;
      title?: unknown;
      body?: unknown;
      url?: unknown;
      tag?: unknown;
      parentPhone?: unknown;
    };

    const kind = body?.kind;
    if (
      kind !== 'parent_message' &&
      kind !== 'registration_request' &&
      kind !== 'catalog_photo' &&
      kind !== 'link_visit'
    ) {
      res.status(400).json({ error: 'Invalid notification kind' });
      return;
    }

    if (kind === 'parent_message' || kind === 'catalog_photo') {
      const caller = await verifyRequestUser(req);
      if (!caller) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
    } else if (kind === 'link_visit') {
      const settings = readVisitSettings();
      if (!settings.notifyCoachOnVisit) {
        res.json({ ok: true, sent: 0, skipped: true, reason: 'disabled_by_coach' });
        return;
      }
      const clientIp =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0].trim()
          : '') ||
        req.ip ||
        'unknown';
      if (isVisitPushRateLimited(clientIp)) {
        res.status(429).json({ error: 'Visit notification cooldown active' });
        return;
      }
    } else {
      const phone = typeof body?.parentPhone === 'string' ? body.parentPhone.trim() : '';
      if (phone.length < 8 || phone.length > 20 || !/^[0-9+\-\s]+$/.test(phone)) {
        res.status(400).json({ error: 'Invalid parent phone number' });
        return;
      }
      const clientIp =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0].trim()
          : '') ||
        req.ip ||
        'unknown';
      if (isRateLimited(clientIp)) {
        res.status(429).json({ error: 'Too many requests' });
        return;
      }
    }

    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const messageBody = typeof body?.body === 'string' ? body.body.trim().slice(0, 400) : '';
    if (!title || !messageBody) {
      res.status(400).json({ error: 'Missing title or body' });
      return;
    }

    const url = typeof body?.url === 'string' && body.url.startsWith('/') ? body.url : '/';
    const tag =
      typeof body?.tag === 'string' && body.tag.trim()
        ? body.tag.trim().slice(0, 80)
        : makeFallbackTag('coach');

    const coachSubs = readSubscriptions().filter(
      (s) => s.role === 'coach' && s.email.toLowerCase() === COACH_ADMIN_EMAIL.toLowerCase()
    );

    if (coachSubs.length === 0) {
      console.warn(`[web-push] No coach device registered for kind=${kind}`);
    }

    const result = await sendWebPushBatch(
      coachSubs.map((s) => ({ endpoint: s.endpoint, keys: s.keys })),
      {
        title,
        body: messageBody,
        url,
        tag,
        requireInteraction: kind === 'parent_message' || kind === 'registration_request',
      }
    );
    res.json({ ok: true, ...result });
  });

  app.get('/api/push/visit-settings', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }
    res.json(readVisitSettings());
  });

  app.post('/api/push/visit-settings', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller || !caller.isCoach) {
      res.status(403).json({ error: 'Forbidden: Coach authentication required' });
      return;
    }
    const body = req.body as { notifyCoachOnVisit?: unknown };
    const next: VisitNotificationSettings = {
      notifyCoachOnVisit: Boolean(body?.notifyCoachOnVisit),
      updatedAt: new Date().toISOString(),
    };
    writeVisitSettings(next);
    res.json({ ok: true, ...next });
  });

  app.get('/api/visit/context', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);
    const rateKey = clientIp || 'unknown';
    if (isVisitContextRateLimited(rateKey)) {
      res.json({ ipMasked: maskIpAddress(clientIp), city: '', country: '', isp: '' });
      return;
    }

    const headerCity =
      (typeof req.headers['x-appengine-city'] === 'string' && req.headers['x-appengine-city'].trim()) ||
      (typeof req.headers['cf-ipcity'] === 'string' && req.headers['cf-ipcity'].trim()) ||
      (typeof req.headers['x-vercel-ip-city'] === 'string' && req.headers['x-vercel-ip-city'].trim()) ||
      '';
    const headerRegion =
      (typeof req.headers['x-appengine-region'] === 'string' &&
        req.headers['x-appengine-region'].trim()) ||
      '';
    const headerCountry =
      (typeof req.headers['x-appengine-country'] === 'string' &&
        req.headers['x-appengine-country'].trim()) ||
      (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry'].trim()) ||
      (typeof req.headers['x-vercel-ip-country'] === 'string' &&
        req.headers['x-vercel-ip-country'].trim()) ||
      '';

    let city =
      headerCity && headerRegion && headerCity.toLowerCase() !== headerRegion.toLowerCase()
        ? `${headerCity}، ${headerRegion}`.slice(0, 100)
        : (headerCity || headerRegion).slice(0, 100);
    let country = headerCountry.slice(0, 60);
    let isp = '';

    if (!city || !isp) {
      const looked = await lookupPublicIpGeo(clientIp);
      if (!city && looked.city) city = looked.city;
      if ((!country || country.length === 2) && looked.country) country = looked.country;
      if (looked.isp) isp = looked.isp;
    }

    res.json({
      ipMasked: maskIpAddress(clientIp).slice(0, 64),
      city: city.slice(0, 100),
      country: country.slice(0, 60),
      isp: isp.slice(0, 100),
    });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const caller = await verifyRequestUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const body = req.body as {
      currentSubscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    };

    const userSubs = readSubscriptions()
      .filter((s) => s.uid === caller.uid)
      .map((s) => ({ endpoint: s.endpoint, keys: s.keys }));

    const cur = body?.currentSubscription;
    if (
      isValidPushEndpoint(cur?.endpoint) &&
      isValidBase64UrlKey(cur?.keys?.p256dh, 10, 300) &&
      isValidBase64UrlKey(cur?.keys?.auth, 8, 200)
    ) {
      userSubs.push({
        endpoint: cur.endpoint,
        keys: { p256dh: cur.keys.p256dh, auth: cur.keys.auth },
      });
    }

    const result = await sendWebPushBatch(userSubs, {
      title: 'أكاديمية البوب للفنون القتالية',
      body: caller.isCoach
        ? 'تم التحقق بنجاح! ستصلك إشعارات طلبات التسجيل ورسائل أولياء الأمور فوراً حتى عند إغلاق التطبيق.'
        : 'تم التحقق بنجاح! ستصلك إشعارات التذكير بالتمرين والحضور والانصراف والاشتراكات فوراً حتى عند إغلاق التطبيق.',
      url: '/',
      tag: `alboob-push-test-${Date.now()}`,
      requireInteraction: true,
    });

    const savedOnServer = readSubscriptions().some((s) => s.uid === caller.uid);
    res.json({ ok: result.sent > 0, savedOnServer, ...result });
  });

  // Automatic Training-Day, 1st-of-Month, & Per-Athlete Due-Date Reminder Scheduler (Cairo time)
  setTimeout(() => {
    void sendAutomaticTrainingReminder().catch(() => {});
    void sendAutomaticMonthlySubscriptionReminder().catch(() => {});
    void sendAutomaticCoachAthleteDueReminders().catch(() => {});
  }, 5000);
  setInterval(() => {
    void sendAutomaticTrainingReminder().catch(() => {});
    void sendAutomaticMonthlySubscriptionReminder().catch(() => {});
    void sendAutomaticCoachAthleteDueReminders().catch(() => {});
  }, 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in preview */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Pop Martial Arts Academy server listening on http://localhost:${PORT}`);
  });
}

startServer();
