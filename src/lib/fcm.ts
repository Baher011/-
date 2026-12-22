import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { OperationType, app, auth, db, handleFirestoreError } from './firebase';
import type {
  AcademyHoliday,
  Athlete,
  PaymentRecord,
  PushSubscriptionDoc,
  UserProfile,
} from '../types';

export type PushEnableResult =
  | {
      status: 'enabled';
      fcmTokenRegistered: boolean;
      backgroundPushRegistered: boolean;
      message: string;
    }
  | { status: 'ios_requires_pwa'; message: string }
  | { status: 'denied'; message: string }
  | { status: 'unsupported'; message: string }
  | { status: 'error'; message: string };

const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
const PUSH_SW_URL = '/push-sw.js';
const PUSH_SW_SCOPE = '/alboob-push-scope';

export function detectPlatformState() {
  if (typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, isStandalone: false };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return { isIOS, isAndroid, isStandalone };
}

function getPlatformLabel(): string {
  const { isIOS, isAndroid, isStandalone } = detectPlatformState();
  if (isIOS) return isStandalone ? 'ios_pwa' : 'ios_web';
  if (isAndroid) return isStandalone ? 'android_pwa' : 'android_web';
  return isStandalone ? 'desktop_pwa' : 'desktop_web';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function waitForServiceWorkerActive(reg: ServiceWorkerRegistration): Promise<void> {
  if (reg.active) return;
  const sw = reg.installing || reg.waiting;
  if (!sw) return;
  await new Promise<void>((resolve) => {
    const onState = () => {
      if (sw.state === 'activated' || sw.state === 'redundant') {
        sw.removeEventListener('statechange', onState);
        resolve();
      }
    };
    sw.addEventListener('statechange', onState);
    setTimeout(() => {
      sw.removeEventListener('statechange', onState);
      resolve();
    }, 4000);
  });
}

export async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register(FCM_SW_URL, {
      scope: FCM_SW_SCOPE,
    });
  } catch (err) {
    console.warn('FCM service worker registration warning:', err);
    return null;
  }
}

async function pingServiceWorker(reg: ServiceWorkerRegistration): Promise<boolean> {
  const sw = reg.active;
  if (!sw) return false;
  return await new Promise<boolean>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, 700);
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (ev) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(Boolean(ev.data && ev.data.ok));
        }
      };
      sw.postMessage({ type: 'ALBOOB_PUSH_PING' }, [channel.port2]);
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(false);
      }
    }
  });
}

export async function registerBackgroundPushServiceWorker(options?: {
  forceUpdate?: boolean;
}): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    // 1. Prefer the unified root-scope ('/') Service Worker so background push works reliably even when closed
    const existingRoot = await navigator.serviceWorker.getRegistration('/');
    if (existingRoot) {
      if (options?.forceUpdate) {
        await existingRoot.update().catch(() => {});
      }
      await waitForServiceWorkerActive(existingRoot);
      const supportsPush = await pingServiceWorker(existingRoot);
      if (supportsPush) {
        return existingRoot;
      }
    }

    // 2. Register the authoritative root-scope SW (Workbox + /push-sw.js in prod; /push-sw.js directly in dev)
    const rootScript = import.meta.env.PROD ? '/sw.js' : PUSH_SW_URL;
    const rootReg = await navigator.serviceWorker.register(rootScript, {
      scope: '/',
      updateViaCache: 'none',
    });
    if (options?.forceUpdate) {
      await rootReg.update().catch(() => {});
    }
    await waitForServiceWorkerActive(rootReg);
    if (await pingServiceWorker(rootReg)) {
      return rootReg;
    }

    // 3. Fallback only if root SW doesn't respond to the push ping
    const fallbackReg = await navigator.serviceWorker.register(PUSH_SW_URL, {
      scope: PUSH_SW_SCOPE,
      updateViaCache: 'none',
    });
    await waitForServiceWorkerActive(fallbackReg);
    return fallbackReg;
  } catch (err) {
    console.warn('Background push service worker registration warning:', err);
    return null;
  }
}

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: unknown };
    return typeof data.publicKey === 'string' && data.publicKey.length > 20 ? data.publicKey : null;
  } catch {
    return null;
  }
}

function makeSubDocId(uid: string, endpoint: string): string {
  let hash = 0;
  for (let i = 0; i < endpoint.length; i++) {
    hash = (hash * 31 + endpoint.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36);
  return `psub_${uid}_${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

async function savePushSubscriptionToFirestore(
  profile: UserProfile,
  subJson: PushSubscriptionJSON,
  platform: string
): Promise<void> {
  const endpoint = (subJson.endpoint || '').slice(0, 1000);
  const p256dh = (subJson.keys?.p256dh || '').slice(0, 300);
  const authKey = (subJson.keys?.auth || '').slice(0, 200);
  if (!endpoint || !p256dh || !authKey) return;

  const subId = makeSubDocId(profile.uid, endpoint);
  const path = `pushSubscriptions/${subId}`;

  try {
    const ref = doc(db, 'pushSubscriptions', subId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        endpoint,
        p256dh,
        auth: authKey,
        platform: platform.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: subId,
        uid: profile.uid,
        email: (profile.email || 'user@alboob.app').slice(0, 160),
        role: profile.role,
        endpoint,
        p256dh,
        auth: authKey,
        platform: platform.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function saveFcmTokenToFirestore(
  profile: UserProfile,
  token: string,
  platform: string
): Promise<void> {
  const tokenSuffix = token.slice(-16).replace(/[^a-zA-Z0-9_-]/g, '_');
  const tokenId = `fcm_${profile.uid}_${tokenSuffix}`.slice(0, 120);
  const path = `fcmTokens/${tokenId}`;

  try {
    const ref = doc(db, 'fcmTokens', tokenId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        token: token.slice(0, 500),
        platform: platform.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: tokenId,
        uid: profile.uid,
        email: profile.email.slice(0, 160),
        role: profile.role,
        token: token.slice(0, 500),
        platform: platform.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function cleanupLegacyPushScopeIfDifferent(newEndpoint: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const legacyReg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
    if (!legacyReg || !legacyReg.pushManager) return;
    const legacySub = await legacyReg.pushManager.getSubscription();
    if (legacySub && legacySub.endpoint !== newEndpoint) {
      await legacySub.unsubscribe().catch(() => false);
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function subscribeDeviceToWebPush(
  profile?: UserProfile | null,
  options?: { forceUpdate?: boolean }
): Promise<{
  registered: boolean;
  serverSaved: boolean;
  subscriptionJson: PushSubscriptionJSON | null;
  errorMessage?: string;
}> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      registered: false,
      serverSaved: false,
      subscriptionJson: null,
      errorMessage: 'المتصفح لا يدعم اشتراكات إشعارات الخلفية.',
    };
  }

  try {
    const [publicKey, reg] = await Promise.all([
      fetchVapidPublicKey(),
      registerBackgroundPushServiceWorker({ forceUpdate: options?.forceUpdate }),
    ]);
    if (!publicKey) {
      return {
        registered: false,
        serverSaved: false,
        subscriptionJson: null,
        errorMessage: 'تعذر جلب مفتاح الإشعارات من الخادم.',
      };
    }
    if (!reg || !reg.pushManager) {
      return {
        registered: false,
        serverSaved: false,
        subscriptionJson: null,
        errorMessage: 'تعذر تشغيل خدمة الإشعارات في الخلفية على هذا المتصفح.',
      };
    }

    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      const existingKey = arrayBufferToBase64Url(sub.options?.applicationServerKey || null);
      if (existingKey && existingKey !== publicKey) {
        await sub.unsubscribe().catch(() => false);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = sub.toJSON();
    const hasKeys = Boolean(subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth);
    if (!hasKeys) {
      return {
        registered: false,
        serverSaved: false,
        subscriptionJson: null,
        errorMessage: 'تعذر إنشاء اشتراك الإشعارات على هذا الجهاز.',
      };
    }

    const platform = getPlatformLabel();
    let serverSaved = false;
    let errorMessage: string | undefined;

    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) {
      errorMessage = 'يجب تسجيل الدخول أولاً لربط الجهاز بخادم الإشعارات.';
    } else {
      try {
        const subRes = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ subscription: subJson, platform }),
        });
        if (subRes.ok) {
          serverSaved = true;
        } else {
          errorMessage = 'تعذر حفظ اشتراك الجهاز على خادم الإشعارات.';
        }
      } catch {
        errorMessage = 'تعذر الاتصال بخادم الإشعارات لحفظ الاشتراك.';
      }
    }

    if (profile) {
      await savePushSubscriptionToFirestore(profile, subJson, platform).catch(() => {});
    }

    // Only clean up legacy sub-scope registration after root SW subscription is confirmed on server
    if (serverSaved && subJson.endpoint && reg.scope.endsWith('/')) {
      const legacyScopeCheck = !reg.scope.includes(PUSH_SW_SCOPE);
      if (legacyScopeCheck) {
        void cleanupLegacyPushScopeIfDifferent(subJson.endpoint);
      }
    }

    return {
      registered: serverSaved,
      serverSaved,
      subscriptionJson: subJson,
      errorMessage,
    };
  } catch (err) {
    console.warn('Web Push subscription warning:', err);
    return {
      registered: false,
      serverSaved: false,
      subscriptionJson: null,
      errorMessage:
        err instanceof Error ? err.message : 'حدث خطأ أثناء تسجيل الجهاز للإشعارات.',
    };
  }
}

export async function checkServerPushStatus(): Promise<{
  registeredOnServer: boolean;
  hasLocalSub: boolean;
  userDeviceCount: number;
}> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return { registeredOnServer: false, hasLocalSub: false, userDeviceCount: 0 };
  }
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) {
      return { registeredOnServer: false, hasLocalSub: false, userDeviceCount: 0 };
    }
    const rootReg = await navigator.serviceWorker.getRegistration('/');
    let endpoint = '';
    if (rootReg && rootReg.pushManager && (await pingServiceWorker(rootReg))) {
      const sub = await rootReg.pushManager.getSubscription();
      endpoint = sub?.endpoint || '';
    }
    const res = await fetch('/api/push/status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ endpoint }),
    });
    if (!res.ok) {
      return {
        registeredOnServer: false,
        hasLocalSub: Boolean(endpoint),
        userDeviceCount: 0,
      };
    }
    const data = (await res.json()) as {
      registeredOnServer?: boolean;
      userDeviceCount?: number;
    };
    return {
      registeredOnServer: data.registeredOnServer === true,
      hasLocalSub: Boolean(endpoint),
      userDeviceCount: Number(data.userDeviceCount) || 0,
    };
  } catch {
    return { registeredOnServer: false, hasLocalSub: false, userDeviceCount: 0 };
  }
}

export async function syncPushSubscriptionIfGranted(profile: UserProfile | null): Promise<boolean> {
  if (!profile || typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const { isIOS, isStandalone } = detectPlatformState();
  if (isIOS && !isStandalone) return false;
  const res = await subscribeDeviceToWebPush(profile);
  return res.serverSaved;
}

export async function sendTestBackgroundPush(
  profile: UserProfile | null
): Promise<{ ok: boolean; sent: number; message: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, sent: 0, message: 'المتصفح لا يدعم الإشعارات.' };
  }
  if (Notification.permission !== 'granted') {
    return { ok: false, sent: 0, message: 'يرجى تفعيل إذن الإشعارات أولاً.' };
  }

  try {
    const subRes = await subscribeDeviceToWebPush(profile, { forceUpdate: true });
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) {
      await showLocalPushNotification(
        'أكاديمية البوب للفنون القتالية',
        'إشعار تجريبي محلي — سجّل الدخول لتجربة إشعار الخلفية من الخادم.',
        'alboob-test-local'
      );
      return { ok: true, sent: 1, message: 'تم إرسال إشعار تجريبي محلي بنجاح.' };
    }

    if (!subRes.serverSaved) {
      return {
        ok: false,
        sent: 0,
        message: subRes.errorMessage || 'تعذر ربط هذا الجهاز بخادم الإشعارات.',
      };
    }

    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ currentSubscription: subRes.subscriptionJson }),
    });

    if (!res.ok) {
      throw new Error('تعذر التواصل مع خادم الإشعارات.');
    }
    const data = (await res.json()) as {
      sent?: number;
      failed?: number;
      targetCount?: number;
      expiredCount?: number;
      vapidMismatchCount?: number;
    };
    const sentCount = Number(data.sent) || 0;
    const vapidMismatchCount = Number(data.vapidMismatchCount) || 0;
    const expiredCount = Number(data.expiredCount) || 0;
    const targetCount = Number(data.targetCount) || 0;

    if (sentCount > 0) {
      return {
        ok: true,
        sent: sentCount,
        message:
          'تم إرسال إشعار الخلفية الحقيقي بأولوية عالية! سيظهر الآن حتى لو كان التطبيق مغلقاً.',
      };
    }
    if (vapidMismatchCount > 0) {
      return {
        ok: false,
        sent: 0,
        message: 'تغيّر مفتاح الخادم — اضغط «إعادة التفعيل» لتجديد ربط جهازك فوراً.',
      };
    }
    if (expiredCount > 0) {
      return {
        ok: false,
        sent: 0,
        message: 'انتهت صلاحية الاشتراك السابق لهذا الجهاز — اضغط «إعادة التفعيل».',
      };
    }
    return {
      ok: false,
      sent: 0,
      message:
        targetCount === 0
          ? 'لم يتم العثور على اشتراك نشط لهذا الجهاز، اضغط إعادة التفعيل.'
          : 'تعذر تسليم الإشعار من خدمة المتصفح — تأكد من الإنترنت وأعد التفعيل.',
    };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      message: err instanceof Error ? err.message : 'تعذر إرسال الإشعار التجريبي.',
    };
  }
}

export async function dispatchParentsBackgroundPush(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  targets: Array<{ parentUid?: string; parentEmail?: string }>;
  knownSubscriptions?: PushSubscriptionDoc[];
}): Promise<void> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return;

    const uidSet = new Set(params.targets.map((t) => t.parentUid).filter(Boolean));
    const emailSet = new Set(
      params.targets
        .map((t) => (t.parentEmail || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const fallbackSubscriptions = (params.knownSubscriptions || [])
      .filter(
        (sub) =>
          sub.role === 'parent' &&
          (uidSet.has(sub.uid) || (sub.email && emailSet.has(sub.email.toLowerCase())))
      )
      .map((sub) => ({
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
      }));

    await fetch('/api/push/send-parents', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        title: params.title,
        body: params.body,
        url: params.url || '/',
        tag: params.tag,
        targets: params.targets,
        fallbackSubscriptions,
      }),
    });
  } catch {
    // Non-blocking: Firestore write already succeeded
  }
}

export async function dispatchCoachBackgroundPush(params: {
  kind: 'parent_message' | 'registration_request' | 'catalog_photo' | 'link_visit';
  title: string;
  body: string;
  url?: string;
  tag?: string;
  parentPhone?: string;
}): Promise<void> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.kind === 'parent_message' || params.kind === 'catalog_photo') {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (!idToken) return;
      headers.Authorization = `Bearer ${idToken}`;
    }

    await fetch('/api/push/notify-coach', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        kind: params.kind,
        title: params.title,
        body: params.body,
        url: params.url || '/',
        tag: params.tag,
        parentPhone: params.parentPhone,
      }),
    });
  } catch {
    // Non-blocking: Firestore write already succeeded
  }
}

export async function fetchCoachVisitSettings(): Promise<{ notifyCoachOnVisit: boolean }> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return { notifyCoachOnVisit: true };
    const res = await fetch('/api/push/visit-settings', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return { notifyCoachOnVisit: true };
    const data = (await res.json()) as { notifyCoachOnVisit?: unknown };
    return { notifyCoachOnVisit: data.notifyCoachOnVisit !== false };
  } catch {
    return { notifyCoachOnVisit: true };
  }
}

export async function updateCoachVisitSettings(
  notifyCoachOnVisit: boolean
): Promise<{ ok: boolean; notifyCoachOnVisit: boolean }> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return { ok: false, notifyCoachOnVisit };
    const res = await fetch('/api/push/visit-settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ notifyCoachOnVisit }),
    });
    if (!res.ok) return { ok: false, notifyCoachOnVisit };
    const data = (await res.json()) as { notifyCoachOnVisit?: unknown };
    return { ok: true, notifyCoachOnVisit: data.notifyCoachOnVisit !== false };
  } catch {
    return { ok: false, notifyCoachOnVisit };
  }
}

export interface ServerScheduleStatus {
  todayDate: string;
  arabicDayName: string;
  isTrainingDay: boolean;
  isHoliday: boolean;
  holidayReason: string;
  autoReminderHourCairo: number;
  autoReminderSentToday: boolean;
  autoReminderSentAt: string | null;
  registeredParentDevices: number;
  currentMonth?: string;
  arabicMonthLabel?: string;
  dayOfMonth?: number;
  isFirstDayOfMonth?: boolean;
  monthlyReminderSentThisMonth?: boolean;
  monthlyReminderSentAt?: string | null;
  dueTodayCount?: number;
}

export async function fetchScheduleStatus(): Promise<ServerScheduleStatus | null> {
  try {
    const res = await fetch('/api/push/schedule-status', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as ServerScheduleStatus;
  } catch {
    return null;
  }
}

export async function syncCoachScheduleAndSubscriptions(
  holidays: AcademyHoliday[],
  subscriptions: PushSubscriptionDoc[],
  athletes: Athlete[] = [],
  payments: PaymentRecord[] = []
): Promise<void> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return;

    const paidByAthMonth = new Map<string, Map<string, number>>();
    for (const p of payments) {
      let mMap = paidByAthMonth.get(p.athleteId);
      if (!mMap) {
        mMap = new Map<string, number>();
        paidByAthMonth.set(p.athleteId, mMap);
      }
      mMap.set(p.month, (mMap.get(p.month) || 0) + p.amount);
    }

    const athleteSchedules = athletes
      .filter((a) => a.active !== false && /^\d{4}-\d{2}-\d{2}$/.test((a.subscriptionDate || '').trim()))
      .map((a) => {
        const mMap = paidByAthMonth.get(a.id);
        const paidMonths: string[] = [];
        if (mMap) {
          for (const [month, total] of mMap.entries()) {
            const fallbackFee = a.discipline === 'MMA' ? 500 : 300;
            if (total >= (a.monthlyFee || fallbackFee)) {
              paidMonths.push(month);
            }
          }
        }
        return {
          id: a.id,
          fullName: a.fullName,
          discipline: a.discipline,
          parentName: a.parentName,
          parentPhone: a.parentPhone,
          monthlyFee: a.monthlyFee,
          subscriptionDate: (a.subscriptionDate || '').trim(),
          paidMonths,
        };
      });

    await fetch('/api/push/sync-schedule', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        holidays: holidays.map((h) => ({ date: h.date, reason: h.reason })),
        subscriptions: subscriptions.map((s) => ({
          uid: s.uid,
          email: s.email,
          role: s.role,
          endpoint: s.endpoint,
          p256dh: s.p256dh,
          auth: s.auth,
          platform: s.platform,
        })),
        athleteSchedules,
      }),
    });
  } catch {
    // non-blocking
  }
}

export async function triggerCoachDueRemindersNow(): Promise<{
  ok: boolean;
  sent: number;
  dueCount: number;
  skipped?: boolean;
  reason?: string;
}> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return { ok: false, sent: 0, dueCount: 0 };
    const res = await fetch('/api/push/trigger-coach-due-reminders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) return { ok: false, sent: 0, dueCount: 0 };
    return (await res.json()) as {
      ok: boolean;
      sent: number;
      dueCount: number;
      skipped?: boolean;
      reason?: string;
    };
  } catch {
    return { ok: false, sent: 0, dueCount: 0 };
  }
}

export async function notifyServerHolidayChange(
  date: string,
  isHoliday: boolean,
  reason = ''
): Promise<void> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return;
    await fetch('/api/push/set-holiday', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ date, isHoliday, reason }),
    });
  } catch {
    // non-blocking
  }
}

export async function triggerTrainingReminderNow(
  subscriptions: PushSubscriptionDoc[]
): Promise<{ ok: boolean; sent: number; skipped?: boolean; reason?: string }> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return { ok: false, sent: 0 };

    const res = await fetch('/api/push/trigger-training-reminder', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        fallbackSubscriptions: subscriptions
          .filter((s) => s.role === 'parent')
          .map((s) => ({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth })),
      }),
    });
    if (!res.ok) return { ok: false, sent: 0 };
    return (await res.json()) as { ok: boolean; sent: number; skipped?: boolean; reason?: string };
  } catch {
    return { ok: false, sent: 0 };
  }
}

export async function triggerMonthlySubscriptionReminderNow(params: {
  month?: string;
  targets?: Array<{ parentUid?: string; parentEmail?: string }>;
  subscriptions: PushSubscriptionDoc[];
}): Promise<{ ok: boolean; sent: number; monthStr?: string }> {
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return { ok: false, sent: 0 };

    const uidSet = new Set((params.targets || []).map((t) => t.parentUid).filter(Boolean));
    const emailSet = new Set(
      (params.targets || [])
        .map((t) => (t.parentEmail || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const fallbackSubscriptions = params.subscriptions
      .filter((s) => {
        if (s.role !== 'parent') return false;
        if (uidSet.size === 0 && emailSet.size === 0) return true;
        return uidSet.has(s.uid) || (s.email && emailSet.has(s.email.toLowerCase()));
      })
      .map((s) => ({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }));

    const res = await fetch('/api/push/trigger-monthly-reminder', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        month: params.month,
        targets: params.targets,
        fallbackSubscriptions,
      }),
    });
    if (!res.ok) return { ok: false, sent: 0 };
    return (await res.json()) as { ok: boolean; sent: number; monthStr?: string };
  } catch {
    return { ok: false, sent: 0 };
  }
}

export async function showLocalPushNotification(
  title: string,
  body: string,
  tag = 'alboob-notif'
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const rootReg = await navigator.serviceWorker.getRegistration('/');
      const pushReg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
      const fcmReg = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
      const activeReg = rootReg || pushReg || fcmReg;
      if (activeReg && activeReg.showNotification) {
        await activeReg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          dir: 'rtl',
          lang: 'ar',
          tag,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      tag,
    });
  } catch {
    // Fallback if browser blocks background Notification constructor
  }
}

export async function attachForegroundFcmListener(
  onPayload: (title: string, body: string) => void
): Promise<(() => void) | null> {
  try {
    const supported = await isSupported();
    if (!supported) return null;
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const title =
        payload.notification?.title ||
        payload.data?.title ||
        'أكاديمية البوب للفنون القتالية';
      const body =
        payload.notification?.body ||
        payload.data?.body ||
        'لديك إشعار جديد من الأكاديمية';
      onPayload(title, body);
    });
  } catch {
    return null;
  }
}

export async function enablePushNotifications(
  profile?: UserProfile | null
): Promise<PushEnableResult> {
  const { isIOS, isStandalone } = detectPlatformState();

  if (isIOS && !isStandalone) {
    return {
      status: 'ios_requires_pwa',
      message:
        'على أجهزة iPhone و iPad يجب أولاً تثبيت التطبيق على الشاشة الرئيسية عبر متصفح Safari ثم فتحه لتفعيل الإشعارات الفورية.',
    };
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      status: 'unsupported',
      message: 'هذا المتصفح لا يدعم إشعارات الدفع الفورية (Web Push).',
    };
  }

  if (Notification.permission === 'denied') {
    return {
      status: 'denied',
      message:
        'تم حظر إذن الإشعارات مسبقاً في إعدادات المتصفح. يرجى السماح بالإشعارات من أيقونة القفل/الإعدادات بجانب عنوان الموقع.',
    };
  }

  try {
    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

    if (permission !== 'granted') {
      return {
        status: 'denied',
        message:
          'لم يتم منح إذن الإشعارات. يمكنك تفعيله في أي وقت من إعدادات المتصفح بجانب رابط الموقع.',
      };
    }

    const webPushRes = await subscribeDeviceToWebPush(profile, { forceUpdate: true });
    const backgroundPushRegistered = webPushRes.serverSaved;

    // Also preserve legacy FCM token registration if VITE_FIREBASE_VAPID_KEY is configured
    const swReg = await registerFcmServiceWorker();
    const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
    const messagingSupported = await isSupported().catch(() => false);

    let fcmTokenRegistered = false;
    if (messagingSupported && vapidKey && swReg) {
      try {
        const messaging = getMessaging(app);
        const token = await getToken(messaging, {
          vapidKey,
          serviceWorkerRegistration: swReg,
        });
        if (token && profile) {
          await saveFcmTokenToFirestore(profile, token, getPlatformLabel());
          fcmTokenRegistered = true;
        }
      } catch (tokenErr) {
        console.warn('FCM getToken notice:', tokenErr);
      }
    }

    if (!backgroundPushRegistered && !fcmTokenRegistered) {
      return {
        status: 'error',
        message:
          webPushRes.errorMessage ||
          'تم منح إذن المتصفح ولكن تعذر ربط الجهاز بخادم الإشعارات الفورية. حاول مرة أخرى.',
      };
    }

    await showLocalPushNotification(
      'أكاديمية البوب للفنون القتالية',
      profile?.role === 'coach'
        ? 'تم تفعيل الإشعارات الفورية لحساب المدرب! ستصلك تنبيهات طلبات التسجيل ورسائل أولياء الأمور حتى عند إغلاق التطبيق.'
        : 'تم تفعيل الإشعارات الفورية بنجاح! ستصلك تنبيهات الحضور والانصراف مباشرة حتى عند إغلاق التطبيق.',
      'alboob-welcome'
    );

    return {
      status: 'enabled',
      fcmTokenRegistered: backgroundPushRegistered || fcmTokenRegistered,
      backgroundPushRegistered,
      message: backgroundPushRegistered
        ? 'تم تفعيل إشعارات الخلفية بأولوية عالية وربط هذا الجهاز بالخادم (تعمل حتى عند إغلاق التطبيق).'
        : 'تم تفعيل الإشعارات الفورية وربط الجهاز بنجاح.',
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error ? err.message : 'حدث خطأ أثناء تفعيل الإشعارات الفورية.',
    };
  }
}

export async function removePushUserFromServer(uid: string, email?: string): Promise<void> {
  if (!uid && !email) return;
  try {
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) return;
    await fetch('/api/push/remove-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        uid: uid || '',
        email: email || '',
      }),
    });
  } catch {
    // Non-blocking cleanup
  }
}
