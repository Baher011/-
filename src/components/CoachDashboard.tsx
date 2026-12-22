import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  CalendarOff,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Monitor,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  StickyNote,
  Tablet,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  fetchCoachVisitSettings,
  fetchScheduleStatus,
  showLocalPushNotification,
  syncCoachScheduleAndSubscriptions,
  triggerCoachDueRemindersNow,
  triggerTrainingReminderNow,
  updateCoachVisitSettings,
  type ServerScheduleStatus,
} from '../lib/fcm';
import {
  PARENT_SYNTHETIC_DOMAIN,
  buildMonthlyReport,
  coachAddAthlete,
  coachApproveRegistrationRequest,
  coachBroadcastNotification,
  coachBulkAttendance,
  coachCancelHoliday,
  coachClearAllLinkVisits,
  coachCreateAssistantCoachAccount,
  coachCreateParentAccount,
  coachDeclareHoliday,
  coachDeleteAssistantCoachAccount,
  coachDeleteAthlete,
  coachDeleteLinkVisit,
  coachDeleteParentAccount,
  coachDeleteParentMessage,
  coachDeletePayment,
  coachDeleteRegistrationRequest,
  coachMarkParentMessageRead,
  coachPublishCatalogPhoto,
  coachRecordAttendance,
  coachRecordPayment,
  coachReplyParentMessage,
  coachRestoreRevokedAccount,
  coachReviewCatalogPhoto,
  coachSendMonthlySubscriptionReminders,
  coachSendNotification,
  coachSyncDisciplineFees,
  coachUpdateAssistantCoachProfile,
  coachUpdateAthlete,
  coachUpdateAthleteSubscriptionDate,
  coachUpdateParentCredentialsNote,
  coachUpdateParentProfile,
  coachUpdatePayment,
  coachUpdateRegistrationRequest,
  convertArabicDigits,
  deleteCatalogPhoto,
  evaluateAthleteMonthPayment,
  formatParentIdentifier,
  subscribeCoachPortal,
  updateAthleteCardPhoto,
  updateUserProfilePhoto,
  type CoachCreateAssistantCoachResult,
  type CoachCreateParentAccountResult,
} from '../lib/firestoreApi';
import {
  AGE_CATEGORIES,
  DEFAULT_MONTHLY_FEE,
  DISCIPLINES,
  PAYMENT_METHODS,
  type AgeCategoryLabel,
  formatArabicDate,
  formatArabicMonth,
  formatArabicTime,
  formatCurrencyEGP,
  getAgeCategory,
  getAgeCategoryMeta,
  getArabicWeekdayName,
  getAssistantCoachCardCode,
  getAthleteDisplayCode,
  getCurrentMonthString,
  getDisciplineMonthlyFee,
  getSubscriptionDueInfo,
  getTodayDateString,
  isTrainingDayDate,
} from '../lib/format';
import { compressImageFileToDataUrl } from '../lib/imageCompression';
import type {
  AcademyHoliday,
  AcademyNotification,
  Athlete,
  AttendanceRecord,
  CatalogCategory,
  CatalogPhotoItem,
  CatalogPhotoStatus,
  Discipline,
  LinkVisit,
  ParentMessage,
  PaymentMethod,
  PaymentRecord,
  PushSubscriptionDoc,
  RegistrationRequest,
  RegistrationRequestStatus,
  RevokedAccount,
  SubscriptionPlanType,
  UserProfile,
} from '../types';
import { AcademyIdCard } from './AcademyIdCard';
import { PWAInstallButton } from './PWAInstallButton';
import { PushNotificationButton } from './PushNotificationButton';

type CoachTab =
  | 'attendance'
  | 'athletes'
  | 'payments'
  | 'monthly_report'
  | 'parents'
  | 'parent_messages'
  | 'requests'
  | 'catalog'
  | 'visits';
type ReportFilter = 'all' | 'regular' | 'high_absence' | 'unpaid';
type MessageFilter = 'all' | 'unread' | 'replied';
type RequestFilter = 'all' | RegistrationRequestStatus;
type CatalogFilter = 'all' | CatalogPhotoStatus;
type VisitFilter =
  | 'all'
  | 'today'
  | 'anonymous'
  | 'parent'
  | 'invite_link'
  | 'ref_link'
  | 'repeat';

const COACH_PHOTO_CATEGORIES: Array<{ value: CatalogCategory; label: string }> = [
  { value: 'champions', label: 'أبطال وإنجازات' },
  { value: 'training', label: 'التدريبات واللياقة' },
  { value: 'coach', label: 'كابتن باهر مراد' },
  { value: 'identity', label: 'اعتمادات وهوية الأكاديمية' },
];

interface CoachDashboardProps {
  profile: UserProfile;
  onProfileUpdated?: (updated: UserProfile) => void;
}

export function CoachDashboard({ profile, onProfileUpdated }: CoachDashboardProps) {
  const [activeTab, setActiveTab] = useState<CoachTab>('attendance');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthString());

  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [coachNotifications, setCoachNotifications] = useState<AcademyNotification[]>([]);
  const [parents, setParents] = useState<UserProfile[]>([]);
  const [assistantCoaches, setAssistantCoaches] = useState<UserProfile[]>([]);
  const [parentMessages, setParentMessages] = useState<ParentMessage[]>([]);
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>([]);
  const [pushSubscriptions, setPushSubscriptions] = useState<PushSubscriptionDoc[]>([]);
  const [holidays, setHolidays] = useState<AcademyHoliday[]>([]);
  const [catalogPhotos, setCatalogPhotos] = useState<CatalogPhotoItem[]>([]);
  const [linkVisits, setLinkVisits] = useState<LinkVisit[]>([]);
  const [revokedAccounts, setRevokedAccounts] = useState<RevokedAccount[]>([]);
  const [serverScheduleStatus, setServerScheduleStatus] = useState<ServerScheduleStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Filters & bulk selection
  const [searchQuery, setSearchQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('all');
  const [ageCategoryFilter, setAgeCategoryFilter] = useState<'all' | AgeCategoryLabel>('all');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all');
  const [quickNote, setQuickNote] = useState('');
  const [busyAthleteId, setBusyAthleteId] = useState<string | null>(null);
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Assistant Coaches (Catalog-Only Staff) Management
  const [showAddAssistant, setShowAddAssistant] = useState(false);
  const [assistantName, setAssistantName] = useState('');
  const [assistantPhone, setAssistantPhone] = useState('');
  const [assistantUsername, setAssistantUsername] = useState('');
  const [assistantPassword, setAssistantPassword] = useState('');
  const [assistantSpecialty, setAssistantSpecialty] = useState(
    'كيك بوكسينج · كونغ فو · ملاكمة · MMA'
  );
  const [creatingAssistant, setCreatingAssistant] = useState(false);
  const [assistantFormError, setAssistantFormError] = useState('');
  const [createdAssistantResult, setCreatedAssistantResult] =
    useState<CoachCreateAssistantCoachResult | null>(null);
  const [copiedAssistantKey, setCopiedAssistantKey] = useState<string | null>(null);
  const [confirmDeleteAssistantUid, setConfirmDeleteAssistantUid] = useState<string | null>(null);
  const [deletingAssistantUid, setDeletingAssistantUid] = useState<string | null>(null);
  const [viewingAssistantUid, setViewingAssistantUid] = useState<string | null>(null);
  const [editAssistantName, setEditAssistantName] = useState('');
  const [editAssistantPhone, setEditAssistantPhone] = useState('');
  const [editAssistantSpecialty, setEditAssistantSpecialty] = useState('');
  const [editAssistantCardCode, setEditAssistantCardCode] = useState('');
  const [savingAssistantProfile, setSavingAssistantProfile] = useState(false);
  const [assistantProfileError, setAssistantProfileError] = useState('');

  // Add Athlete Modal
  const [showAddAthlete, setShowAddAthlete] = useState(false);
  const [newAthName, setNewAthName] = useState('');
  const [newAthAge, setNewAthAge] = useState('10');
  const [newAthDisc, setNewAthDisc] = useState<Discipline>('كيك بوكسينج');
  const [newAthFee, setNewAthFee] = useState(String(DEFAULT_MONTHLY_FEE));
  const [newAthSubDate, setNewAthSubDate] = useState(getTodayDateString());
  const [newParentName, setNewParentName] = useState('');
  const [newParentPhone, setNewParentPhone] = useState('');
  const [newParentEmail, setNewParentEmail] = useState('');
  const [newAthNotes, setNewAthNotes] = useState('');
  const [savingAthlete, setSavingAthlete] = useState(false);

  // Edit Athlete Modal
  const [editingAthlete, setEditingAthlete] = useState<Athlete | null>(null);
  const [editAge, setEditAge] = useState('10');
  const [editDisc, setEditDisc] = useState<Discipline>('كيك بوكسينج');
  const [editFee, setEditFee] = useState(String(DEFAULT_MONTHLY_FEE));
  const [editSubDate, setEditSubDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Record Payment Modal
  const [paymentAthlete, setPaymentAthlete] = useState<Athlete | null>(null);
  const [payPlanType, setPayPlanType] = useState<SubscriptionPlanType>('full');
  const [payAmount, setPayAmount] = useState(String(DEFAULT_MONTHLY_FEE));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('نقدي');
  const [paySubDate, setPaySubDate] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [updatingSubDateId, setUpdatingSubDateId] = useState<string | null>(null);
  const [sendingCoachDueTest, setSendingCoachDueTest] = useState(false);

  // Edit / Undo Mistaken Payment Modal & Receipt Actions
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [editPayMonth, setEditPayMonth] = useState(getCurrentMonthString());
  const [editPayPlanType, setEditPayPlanType] = useState<SubscriptionPlanType>('full');
  const [editPayAmount, setEditPayAmount] = useState('');
  const [editPayMethod, setEditPayMethod] = useState<PaymentMethod>('نقدي');
  const [editPayNotes, setEditPayNotes] = useState('');
  const [savingEditPayment, setSavingEditPayment] = useState(false);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [confirmDeleteInEditModal, setConfirmDeleteInEditModal] = useState(false);

  // Delete Athlete Modal
  const [deletingAthlete, setDeletingAthlete] = useState<Athlete | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Athlete ID Card Modal (for Coach view / photo / download)
  const [cardAthleteModalId, setCardAthleteModalId] = useState<string | null>(null);

  // Individual Notification Modal
  const [notifyAthlete, setNotifyAthlete] = useState<Athlete | null>(null);
  const [notifyTitle, setNotifyTitle] = useState('رسالة من كابتن باهر مراد');
  const [notifyBody, setNotifyBody] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  // Group Broadcast Notification Modal
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | Discipline>('all');
  const [broadcastTitle, setBroadcastTitle] = useState('إشعار جماعي من أكاديمية البوب');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Create Parent Account Modal (Username + Password)
  const [showCreateParentModal, setShowCreateParentModal] = useState(false);
  const [parentAccountMode, setParentAccountMode] = useState<'existing_athlete' | 'new_athlete'>(
    'existing_athlete'
  );
  const [parentTargetAthleteId, setParentTargetAthleteId] = useState('');
  const [linkSamePhoneAthletes, setLinkSamePhoneAthletes] = useState(true);
  const [acctParentName, setAcctParentName] = useState('');
  const [acctParentPhone, setAcctParentPhone] = useState('');
  const [acctUsername, setAcctUsername] = useState('');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctChildName, setAcctChildName] = useState('');
  const [acctChildAge, setAcctChildAge] = useState('10');
  const [acctDiscipline, setAcctDiscipline] = useState<Discipline>('كيك بوكسينج');
  const [acctFee, setAcctFee] = useState(String(DEFAULT_MONTHLY_FEE));
  const [acctNotes, setAcctNotes] = useState('');
  const [creatingParentAcct, setCreatingParentAcct] = useState(false);
  const [parentAcctError, setParentAcctError] = useState('');
  const [createdParentResult, setCreatedParentResult] = useState<{
    info: CoachCreateParentAccountResult;
    password: string;
  } | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  // Registered Parents & Messages state
  const [parentSearchQuery, setParentSearchQuery] = useState('');
  const [messageFilter, setMessageFilter] = useState<MessageFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingMsgId, setReplyingMsgId] = useState<string | null>(null);
  const [markingMsgId, setMarkingMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  // Registration Requests state
  const [requestFilter, setRequestFilter] = useState<RequestFilter>('all');
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [deletingRequestId, setDeletingRequestId] = useState<string | null>(null);
  const [requestNoteDrafts, setRequestNoteDrafts] = useState<Record<string, string>>({});

  // Holiday & Auto Training Reminder + Monthly Subscription Reminder state
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holidayDate, setHolidayDate] = useState<string>(getTodayDateString());
  const [holidayReason, setHolidayReason] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [cancellingHoliday, setCancellingHoliday] = useState(false);
  const [triggeringReminder, setTriggeringReminder] = useState(false);
  const [sendingMonthlyReminder, setSendingMonthlyReminder] = useState(false);

  // Edit Parent Credentials Note state
  const [editingNoteParent, setEditingNoteParent] = useState<UserProfile | null>(null);
  const [noteUsernameDraft, setNoteUsernameDraft] = useState('');
  const [notePasswordDraft, setNotePasswordDraft] = useState('');
  const [savingParentNote, setSavingParentNote] = useState(false);
  const [revealedParentUids, setRevealedParentUids] = useState<Record<string, boolean>>({});
  const [copiedParentUid, setCopiedParentUid] = useState<string | null>(null);

  // Delete / Revoke Parent Account state
  const [deletingParent, setDeletingParent] = useState<{
    parent: UserProfile;
    children: Athlete[];
  } | null>(null);
  const [deleteParentWithChildren, setDeleteParentWithChildren] = useState(false);
  const [blockDeletedParentLogin, setBlockDeletedParentLogin] = useState(true);
  const [deletingParentBusy, setDeletingParentBusy] = useState(false);
  const [restoringUid, setRestoringUid] = useState<string | null>(null);

  // Catalog Photo Manager state
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [coachPhotoTitle, setCoachPhotoTitle] = useState('');
  const [coachPhotoCaption, setCoachPhotoCaption] = useState('');
  const [coachPhotoCategory, setCoachPhotoCategory] = useState<CatalogCategory>('champions');
  const [coachPhotoUploading, setCoachPhotoUploading] = useState(false);
  const [photoNoteDrafts, setPhotoNoteDrafts] = useState<Record<string, string>>({});
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const coachPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Link Visits Tracking state
  const [visitFilter, setVisitFilter] = useState<VisitFilter>('all');
  const [notifyCoachOnVisit, setNotifyCoachOnVisit] = useState(true);
  const [savingVisitSetting, setSavingVisitSetting] = useState(false);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [confirmClearVisits, setConfirmClearVisits] = useState(false);
  const [clearingVisits, setClearingVisits] = useState(false);
  const [copiedAcademyLink, setCopiedAcademyLink] = useState(false);
  const [customRefTag, setCustomRefTag] = useState('');
  const [copiedCustomRefLink, setCopiedCustomRefLink] = useState(false);
  const [selectedVisitDetails, setSelectedVisitDetails] = useState<LinkVisit | null>(null);

  // Parent Profile Visitor & Card Editor state
  const [visitingParentUid, setVisitingParentUid] = useState<string | null>(null);
  const [editingVisitedParent, setEditingVisitedParent] = useState(false);
  const [visitParentName, setVisitParentName] = useState('');
  const [visitParentPhone, setVisitParentPhone] = useState('');
  const [savingVisitedParent, setSavingVisitedParent] = useState(false);
  const [updatingVisitedParentPhoto, setUpdatingVisitedParentPhoto] = useState(false);
  const visitParentPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [showAddChildInVisit, setShowAddChildInVisit] = useState(false);
  const [visitChildName, setVisitChildName] = useState('');
  const [visitChildAge, setVisitChildAge] = useState('10');
  const [visitChildDisc, setVisitChildDisc] = useState<Discipline>('كيك بوكسينج');
  const [visitChildFee, setVisitChildFee] = useState(String(getDisciplineMonthlyFee('كيك بوكسينج')));
  const [syncingFees, setSyncingFees] = useState(false);
  const [savingVisitChild, setSavingVisitChild] = useState(false);

  // Inline Athlete ID Card Field Editor state (used in Parent Profile & Card Modal)
  const [editingCardAthleteId, setEditingCardAthleteId] = useState<string | null>(null);
  const [cardEditName, setCardEditName] = useState('');
  const [cardEditCode, setCardEditCode] = useState('');
  const [cardEditAge, setCardEditAge] = useState('10');
  const [cardEditDiscipline, setCardEditDiscipline] = useState<Discipline>('كيك بوكسينج');
  const [savingCardEdit, setSavingCardEdit] = useState(false);

  const seenMsgIdsRef = useRef<Set<string> | null>(null);
  const seenReqIdsRef = useRef<Set<string> | null>(null);
  const seenPhotoIdsRef = useRef<Set<string> | null>(null);
  const seenVisitIdsRef = useRef<Set<string> | null>(null);
  const notifyCoachOnVisitRef = useRef(true);
  const autoMonthlySentMonthRef = useRef<string>('');

  useEffect(() => {
    notifyCoachOnVisitRef.current = notifyCoachOnVisit;
  }, [notifyCoachOnVisit]);

  useEffect(() => {
    setLoading(true);
    seenMsgIdsRef.current = null;
    seenReqIdsRef.current = null;
    seenPhotoIdsRef.current = null;
    seenVisitIdsRef.current = null;

    const unsub = subscribeCoachPortal((state) => {
      setAthletes(state.athletes);
      setAttendance(state.attendance);
      setPayments(state.payments);
      setCoachNotifications(state.notifications || []);
      setParents(state.parents);
      setAssistantCoaches(state.assistantCoaches || []);
      setParentMessages(state.parentMessages);
      setRegistrationRequests(state.registrationRequests);
      setPushSubscriptions(state.pushSubscriptions);
      setHolidays(state.holidays);
      setCatalogPhotos(state.catalogPhotos || []);
      setLinkVisits(state.linkVisits || []);
      setRevokedAccounts(state.revokedAccounts || []);
      setLoading(false);

      if (seenMsgIdsRef.current === null) {
        seenMsgIdsRef.current = new Set(state.parentMessages.map((m) => m.id));
      } else {
        for (const msg of state.parentMessages) {
          if (!seenMsgIdsRef.current.has(msg.id)) {
            seenMsgIdsRef.current.add(msg.id);
            if (!msg.readByCoach) {
              const notice = `رسالة جديدة من ولي الأمر ${msg.parentName}: ${msg.subject}`;
              setActionMessage(notice);
              void showLocalPushNotification(
                `رسالة جديدة من ${msg.parentName}`,
                `${msg.subject} — ${msg.message.slice(0, 120)}`,
                `coach_msg_${msg.id}`
              );
              break;
            }
          }
        }
      }

      if (seenReqIdsRef.current === null) {
        seenReqIdsRef.current = new Set(state.registrationRequests.map((r) => r.id));
      } else {
        for (const req of state.registrationRequests) {
          if (!seenReqIdsRef.current.has(req.id)) {
            seenReqIdsRef.current.add(req.id);
            if (req.status === 'pending') {
              const notice = `طلب تسجيل جديد: ${req.athleteName} (${req.discipline}) · ولي الأمر: ${req.parentName}`;
              setActionMessage(notice);
              void showLocalPushNotification(
                'طلب تسجيل لاعب جديد في الأكاديمية',
                `${req.athleteName} (${req.age} سنة) · ${req.discipline} · هاتف ${req.parentPhone}`,
                `coach_req_${req.id}`
              );
              break;
            }
          }
        }
      }

      const incomingPhotos = state.catalogPhotos || [];
      if (seenPhotoIdsRef.current === null) {
        seenPhotoIdsRef.current = new Set(incomingPhotos.map((p) => p.id));
      } else {
        for (const ph of incomingPhotos) {
          if (!seenPhotoIdsRef.current.has(ph.id)) {
            seenPhotoIdsRef.current.add(ph.id);
            if (ph.submittedByRole === 'parent' && ph.status === 'pending') {
              const notice = `صورة جديدة للكتالوج من ${ph.submittedByName} بانتظار موافقتك: ${ph.title}`;
              setActionMessage(notice);
              void showLocalPushNotification(
                'صورة جديدة للكتالوج بانتظار الموافقة',
                `${ph.submittedByName}: ${ph.title}`,
                `coach_photo_${ph.id}`
              );
              break;
            }
          }
        }
      }

      const incomingVisits = state.linkVisits || [];
      if (seenVisitIdsRef.current === null) {
        seenVisitIdsRef.current = new Set(incomingVisits.map((v) => v.id));
      } else {
        for (const visit of incomingVisits) {
          if (!seenVisitIdsRef.current.has(visit.id)) {
            seenVisitIdsRef.current.add(visit.id);
            if (notifyCoachOnVisitRef.current) {
              const visitWho =
                visit.visitorType === 'parent'
                  ? `ولي الأمر: ${visit.visitorName}`
                  : visit.visitorType === 'invite_link'
                    ? `رابط دعوة (${visit.invitedUsername || 'ولي أمر'})`
                    : visit.refTag
                      ? `رابط مخصص: ${visit.refTag}`
                      : visit.rememberedIdentity
                        ? visit.rememberedIdentity
                        : 'زائر جديد';
              const geoTxt = [visit.visitorCity, visit.visitorCountry].filter(Boolean).join('، ');
              const deviceTxt = visit.deviceModel || visit.deviceLabel;
              const noticeParts = [
                `زيارة جديدة: ${visitWho}`,
                geoTxt || '',
                visit.visitorIsp || '',
                `${deviceTxt}${visit.browserName ? ` (${visit.browserName})` : ''}`,
                visit.referrerHost,
              ].filter(Boolean);
              const notice = noticeParts.join(' · ');
              setActionMessage(notice);
              void showLocalPushNotification(
                'زيارة جديدة لرابط أكاديمية البوب',
                `${visitWho}${geoTxt ? ` من ${geoTxt}` : ''} · ${deviceTxt}`,
                `coach_visit_${visit.id}`
              );
              break;
            }
          }
        }
      }
    });
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    void fetchScheduleStatus().then((status) => {
      if (status) setServerScheduleStatus(status);
    });
    void fetchCoachVisitSettings().then((settings) => {
      setNotifyCoachOnVisit(settings.notifyCoachOnVisit);
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    void syncCoachScheduleAndSubscriptions(holidays, pushSubscriptions, athletes, payments).then(
      () =>
        fetchScheduleStatus().then((status) => {
          if (status) setServerScheduleStatus(status);
        })
    );
  }, [holidays, pushSubscriptions, athletes, payments, loading]);

  // Automatic 1st-of-month in-app subscription reminder dispatch (idempotent per month)
  useEffect(() => {
    if (loading || athletes.length === 0) return;
    const todayStr = getTodayDateString();
    const dayOfMonth = todayStr.slice(8, 10);
    const currentMonth = todayStr.slice(0, 7);
    if (dayOfMonth !== '01') return;
    if (autoMonthlySentMonthRef.current === currentMonth) return;

    try {
      if (window.localStorage.getItem(`alboob_monthly_sub_${currentMonth}`) === '1') {
        autoMonthlySentMonthRef.current = currentMonth;
        return;
      }
    } catch {
      // ignore storage errors
    }

    const monthLabel = formatArabicMonth(currentMonth);
    const alreadyInFirestore = coachNotifications.some(
      (n) => n.type === 'payment' && n.title.includes(monthLabel)
    );
    if (alreadyInFirestore) {
      autoMonthlySentMonthRef.current = currentMonth;
      return;
    }

    const hasLinkedParents = athletes.some(
      (a) => a.active !== false && (a.parentUid || a.parentEmail)
    );
    if (!hasLinkedParents) return;

    autoMonthlySentMonthRef.current = currentMonth;
    void coachSendMonthlySubscriptionReminders({
      athletes,
      payments,
      month: currentMonth,
      onlyUnpaid: false,
      knownSubscriptions: pushSubscriptions,
    })
      .then((res) => {
        try {
          window.localStorage.setItem(`alboob_monthly_sub_${currentMonth}`, '1');
        } catch {
          // ignore
        }
        if (res.notifiedParents > 0) {
          setActionMessage(
            `تذكير أول الشهر التلقائي: تم إرسال إشعار اشتراك شهر ${monthLabel} إلى ${res.notifiedParents} ولي أمر.`
          );
          void fetchScheduleStatus().then((s) => s && setServerScheduleStatus(s));
        }
      })
      .catch(() => {
        autoMonthlySentMonthRef.current = '';
      });
  }, [loading, athletes, payments, coachNotifications, pushSubscriptions]);

  const dayAttendance = useMemo(
    () => attendance.filter((r) => r.date === selectedDate),
    [attendance, selectedDate]
  );

  const monthPayments = useMemo(
    () => payments.filter((p) => p.month === selectedMonth),
    [payments, selectedMonth]
  );

  const report = useMemo(
    () => buildMonthlyReport(athletes, attendance, payments, selectedMonth),
    [athletes, attendance, payments, selectedMonth]
  );

  const showNotice = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => {
      setActionMessage((prev) => (prev === msg ? '' : prev));
    }, 5500);
  };

  const handleAttendanceAction = async (
    athlete: Athlete,
    action: 'check_in' | 'check_out' | 'absent'
  ) => {
    setBusyAthleteId(athlete.id);
    setError('');
    try {
      const existingRecord = dayAttendance.find((r) => r.athleteId === athlete.id);
      await coachRecordAttendance({
        athlete,
        existingRecord,
        action,
        date: selectedDate,
        coachNote: quickNote,
        knownSubscriptions: pushSubscriptions,
      });
      const actionLabel =
        action === 'check_in'
          ? `تم تسجيل حضور ${athlete.fullName} وإرسال إشعار لولي الأمر (${athlete.parentName})`
          : action === 'check_out'
            ? `تم تسجيل انصراف ${athlete.fullName} وإرسال إشعار لولي الأمر (${athlete.parentName})`
            : `تم تسجيل غياب ${athlete.fullName} وإرسال تنبيه لولي الأمر`;
      showNotice(actionLabel);
      setQuickNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الحضور');
    } finally {
      setBusyAthleteId(null);
    }
  };

  const handleBulkAttendance = async (action: 'check_in' | 'check_out') => {
    if (selectedAthleteIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      const selectedAthletes = athletes.filter((a) => selectedAthleteIds.includes(a.id));
      const count = await coachBulkAttendance({
        athletes: selectedAthletes,
        dayAttendance,
        action,
        date: selectedDate,
        coachNote: quickNote,
        knownSubscriptions: pushSubscriptions,
      });
      setSelectedAthleteIds([]);
      setQuickNote('');
      showNotice(
        action === 'check_in'
          ? `تم تسجيل حضور ${count} لاعب وإرسال إشعارات فورية لأولياء أمورهم`
          : `تم تسجيل انصراف ${count} لاعب وإرسال إشعارات فورية لأولياء أمورهم`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الإشعار الجماعي');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    setError('');
    try {
      const sentCount = await coachBroadcastNotification({
        athletes,
        targetDiscipline: broadcastTarget,
        title: broadcastTitle,
        message: broadcastMessage,
        knownSubscriptions: pushSubscriptions,
      });
      setShowBroadcastModal(false);
      setBroadcastMessage('');
      showNotice(
        sentCount > 0
          ? `تم إرسال الإشعار الجماعي بنجاح إلى ${sentCount} ولي أمر`
          : 'لا يوجد أولياء أمور مسجلون في الفئة المختارة حالياً'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال الإشعار الجماعي');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleAddAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAthlete(true);
    setError('');
    try {
      await coachAddAthlete({
        fullName: newAthName,
        age: Number(newAthAge),
        discipline: newAthDisc,
        monthlyFee: Number(newAthFee),
        parentName: newParentName,
        parentPhone: newParentPhone,
        parentEmail: newParentEmail,
        medicalNotes: newAthNotes,
        subscriptionDate: newAthSubDate,
      });
      setShowAddAthlete(false);
      setNewAthName('');
      setNewAthSubDate(getTodayDateString());
      setNewParentName('');
      setNewParentPhone('');
      setNewParentEmail('');
      setNewAthNotes('');
      showNotice('تم إضافة اللاعب بنجاح');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة اللاعب');
    } finally {
      setSavingAthlete(false);
    }
  };

  const handleSaveEditAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAthlete) return;
    setSavingAthlete(true);
    try {
      await coachUpdateAthlete(editingAthlete.id, {
        age: Number(editAge),
        discipline: editDisc,
        monthlyFee: Number(editFee),
        medicalNotes: editNotes,
        subscriptionDate: editSubDate,
      });
      const editedName = editingAthlete.fullName;
      setEditingAthlete(null);
      showNotice(`تم تحديث بيانات اللاعب ${editedName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث البيانات');
    } finally {
      setSavingAthlete(false);
    }
  };

  const handleInlineSubDateChange = async (ath: Athlete, nextDate: string) => {
    setUpdatingSubDateId(ath.id);
    setError('');
    try {
      await coachUpdateAthleteSubscriptionDate(ath.id, nextDate);
      if (nextDate) {
        const day = Number(nextDate.slice(8, 10));
        showNotice(
          `تم تحديد تاريخ اشتراك ${ath.fullName} (يوم ${day} من كل شهر) ليصلك إشعار شهرياً.`
        );
      } else {
        showNotice(`تم مسح تاريخ تسديد اشتراك ${ath.fullName}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث تاريخ تسديد الاشتراك');
    } finally {
      setUpdatingSubDateId(null);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentAthlete) return;
    setSavingPayment(true);
    setError('');
    try {
      await coachRecordPayment({
        athlete: paymentAthlete,
        month: selectedMonth,
        amount: Number(payAmount),
        method: payMethod,
        planType: payPlanType,
        notes: payNotes,
        subscriptionDate: paySubDate,
        knownSubscriptions: pushSubscriptions,
      });
      const athName = paymentAthlete.fullName;
      const planLabel = payPlanType === 'half' ? 'نص شهر' : 'شهر كامل';
      setPaymentAthlete(null);
      setPayNotes('');
      showNotice(`تم تسجيل سداد اشتراك (${planLabel}) للاعب ${athName} وإرسال تأكيد لولي الأمر`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدفع');
    } finally {
      setSavingPayment(false);
    }
  };

  const openRecordPaymentModal = (ath: Athlete, defaultPlan: SubscriptionPlanType = 'full') => {
    const baseFee = ath.monthlyFee || DEFAULT_MONTHLY_FEE;
    setPaymentAthlete(ath);
    setPayPlanType(defaultPlan);
    setPayAmount(
      defaultPlan === 'half' ? String(Math.max(1, Math.round(baseFee / 2))) : String(baseFee)
    );
    setPayMethod('نقدي');
    setPaySubDate(ath.subscriptionDate || getTodayDateString());
    setPayNotes('');
  };

  const openEditPaymentModal = (pay: PaymentRecord) => {
    const ath = athletes.find((a) => a.id === pay.athleteId);
    const inferredPlan: SubscriptionPlanType =
      pay.planType === 'half' ||
      (!pay.planType && ath && pay.amount <= Math.ceil((ath.monthlyFee || DEFAULT_MONTHLY_FEE) / 2))
        ? 'half'
        : 'full';
    setEditingPayment(pay);
    setEditPayMonth(pay.month);
    setEditPayPlanType(pay.planType || inferredPlan);
    setEditPayAmount(String(pay.amount));
    setEditPayMethod(pay.method);
    setEditPayNotes(pay.notes || '');
    setConfirmDeleteInEditModal(false);
  };

  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment) return;
    setSavingEditPayment(true);
    setError('');
    try {
      await coachUpdatePayment(editingPayment.id, {
        month: editPayMonth,
        amount: Number(editPayAmount),
        method: editPayMethod,
        planType: editPayPlanType,
        notes: editPayNotes,
      });
      const athName =
        athletes.find((a) => a.id === editingPayment.athleteId)?.fullName || 'اللاعب';
      setEditingPayment(null);
      showNotice(`تم تعديل سداد اشتراك ${athName} بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تعديل السداد');
    } finally {
      setSavingEditPayment(false);
    }
  };

  const handleDeletePayment = async (pay: PaymentRecord) => {
    setDeletingPaymentId(pay.id);
    setError('');
    try {
      await coachDeletePayment(pay.id);
      const athName = athletes.find((a) => a.id === pay.athleteId)?.fullName || 'اللاعب';
      setConfirmDeletePaymentId(null);
      if (editingPayment?.id === pay.id) {
        setEditingPayment(null);
      }
      showNotice(`تم إلغاء وحذف سداد ${athName} (${formatCurrencyEGP(pay.amount)}) بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف السداد');
    } finally {
      setDeletingPaymentId(null);
    }
  };

  const paidAthleteIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of report.summaries) {
      if (s.isPaid) set.add(s.athleteId);
    }
    return set;
  }, [report.summaries]);

  const paidCurrentMonthAthleteIds = useMemo(() => {
    const currentMonth = getCurrentMonthString();
    const byAth = new Map<string, PaymentRecord[]>();
    for (const p of payments) {
      if (p.month === currentMonth) {
        const list = byAth.get(p.athleteId) || [];
        list.push(p);
        byAth.set(p.athleteId, list);
      }
    }
    const set = new Set<string>();
    for (const ath of athletes) {
      const athPays = byAth.get(ath.id) || [];
      if (evaluateAthleteMonthPayment(ath.monthlyFee, athPays).isPaid) {
        set.add(ath.id);
      }
    }
    return set;
  }, [athletes, payments]);

  const { dueTodayAthletes, overdueAthletes } = useMemo(() => {
    const todayStr = getTodayDateString();
    const dueToday: Array<{ athlete: Athlete; dueInfo: ReturnType<typeof getSubscriptionDueInfo> }> =
      [];
    const overdue: Array<{ athlete: Athlete; dueInfo: ReturnType<typeof getSubscriptionDueInfo> }> =
      [];
    for (const ath of athletes) {
      if (ath.active === false) continue;
      const dueInfo = getSubscriptionDueInfo(
        ath.subscriptionDate,
        paidCurrentMonthAthleteIds.has(ath.id),
        todayStr
      );
      if (dueInfo.status === 'due_today') {
        dueToday.push({ athlete: ath, dueInfo });
      } else if (dueInfo.status === 'overdue') {
        overdue.push({ athlete: ath, dueInfo });
      }
    }
    overdue.sort((a, b) => b.dueInfo.daysDiff - a.dueInfo.daysDiff);
    return { dueTodayAthletes: dueToday, overdueAthletes: overdue };
  }, [athletes, paidCurrentMonthAthleteIds]);

  useEffect(() => {
    if (loading || dueTodayAthletes.length === 0) return;
    const todayStr = getTodayDateString();
    const signature = `${todayStr}:${dueTodayAthletes.map((x) => x.athlete.id).join(',')}`;
    const storageKey = `alboob_coach_due_local_${todayStr}`;
    try {
      if (window.localStorage.getItem(storageKey) === signature) return;
      window.localStorage.setItem(storageKey, signature);
    } catch {
      // ignore storage errors
    }
    const names = dueTodayAthletes
      .slice(0, 4)
      .map((x) => x.athlete.fullName)
      .join('، ');
    void showLocalPushNotification(
      `مواعيد تسديد اشتراكات اليوم (${dueTodayAthletes.length})`,
      `اليوم موعد تجديد اشتراك: ${names}${
        dueTodayAthletes.length > 4 ? ` و${dueTodayAthletes.length - 4} آخرين` : ''
      }.`,
      `coach-local-due-${todayStr}`
    );
  }, [loading, dueTodayAthletes]);

  const handleTriggerCoachDuePushNow = async () => {
    setSendingCoachDueTest(true);
    setError('');
    try {
      const res = await triggerCoachDueRemindersNow();
      if (res.dueCount === 0) {
        showNotice('لا يوجد لاعبين مستحق سداد اشتراكهم اليوم غير مسددين.');
      } else if (res.sent > 0) {
        showNotice(
          `تم إرسال إشعار مواعيد السداد اليوم (${res.dueCount} لاعب) إلى ${res.sent} جهاز للمدرب.`
        );
      } else if (res.reason === 'no_coach_device') {
        setError('يرجى الضغط على زر تفعيل الإشعارات الفورية بالأعلى على هذا الهاتف أولاً لاستقبال إشعارات الخلفية.');
      } else {
        showNotice(`يوجد ${res.dueCount} لاعب يستحق سدادهم اليوم.`);
      }
    } finally {
      setSendingCoachDueTest(false);
    }
  };

  const handleConfirmDeleteAthlete = async () => {
    if (!deletingAthlete) return;
    setDeletingBusy(true);
    setError('');
    try {
      const targetId = deletingAthlete.id;
      const targetName = deletingAthlete.fullName;
      await coachDeleteAthlete(targetId);
      setSelectedAthleteIds((prev) => prev.filter((id) => id !== targetId));
      setDeletingAthlete(null);
      showNotice(`تم حذف اللاعب ${targetName} وكافة سجلاته من الموقع بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف اللاعب');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleSendCustomNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyAthlete) return;
    setSendingNotif(true);
    try {
      await coachSendNotification({
        athlete: notifyAthlete,
        title: notifyTitle,
        message: notifyBody,
        knownSubscriptions: pushSubscriptions,
      });
      const name = notifyAthlete.fullName;
      setNotifyAthlete(null);
      setNotifyBody('');
      showNotice(`تم إرسال إشعار خاص إلى ولي أمر ${name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال الإشعار');
    } finally {
      setSendingNotif(false);
    }
  };

  const openHolidayModal = (dateToSet?: string) => {
    setHolidayDate(dateToSet || selectedDate || getTodayDateString());
    setHolidayReason('');
    setShowHolidayModal(true);
  };

  const handleConfirmDeclareHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHoliday(true);
    setError('');
    try {
      const { notifiedParents } = await coachDeclareHoliday({
        date: holidayDate,
        reason: holidayReason,
        athletes,
        knownSubscriptions: pushSubscriptions,
      });
      setShowHolidayModal(false);
      setHolidayReason('');
      showNotice(
        `تم إعلان يوم ${getArabicWeekdayName(holidayDate)} (${holidayDate}) إجازة وإبلاغ ${notifiedParents} ولي أمر وإيقاف التذكير التلقائي لهذا اليوم.`
      );
      void fetchScheduleStatus().then((s) => s && setServerScheduleStatus(s));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إعلان الإجازة');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleCancelHoliday = async (dateStr: string) => {
    setCancellingHoliday(true);
    setError('');
    try {
      await coachCancelHoliday({
        date: dateStr,
        athletes,
        notifyParents: true,
        knownSubscriptions: pushSubscriptions,
      });
      showNotice(
        `تم إلغاء إجازة يوم ${getArabicWeekdayName(dateStr)} (${dateStr}) وإرسال إشعار باستئناف التمرين لأولياء الأمور.`
      );
      void fetchScheduleStatus().then((s) => s && setServerScheduleStatus(s));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إلغاء الإجازة');
    } finally {
      setCancellingHoliday(false);
    }
  };

  const handleTriggerTrainingReminderNow = async () => {
    setTriggeringReminder(true);
    setError('');
    try {
      const res = await triggerTrainingReminderNow(pushSubscriptions);
      if (res.skipped) {
        showNotice(
          res.reason === 'holiday'
            ? 'تم تجاوز التذكير لأن اليوم معلن إجازة رسمية.'
            : 'اليوم ليس من أيام التمرين (الإثنين والأربعاء والجمعة).'
        );
      } else if (res.ok) {
        showNotice(`تم إرسال إشعار تذكير التمرين الفوري إلى ${res.sent} جهاز لولي أمر.`);
        void fetchScheduleStatus().then((s) => s && setServerScheduleStatus(s));
      } else {
        setError('تعذر إرسال تذكير التمرين حالياً.');
      }
    } finally {
      setTriggeringReminder(false);
    }
  };

  const handleSendMonthlySubscriptionReminder = async (onlyUnpaid = false) => {
    setSendingMonthlyReminder(true);
    setError('');
    try {
      const targetMonth = selectedMonth || getCurrentMonthString();
      const monthLabel = formatArabicMonth(targetMonth);
      const res = await coachSendMonthlySubscriptionReminders({
        athletes,
        payments,
        month: targetMonth,
        onlyUnpaid,
        knownSubscriptions: pushSubscriptions,
      });
      try {
        window.localStorage.setItem(`alboob_monthly_sub_${targetMonth}`, '1');
      } catch {
        // ignore storage errors
      }
      if (res.notifiedParents === 0) {
        showNotice(
          onlyUnpaid
            ? `جميع اللاعبين المرتبطين بحسابات قد سددوا اشتراك شهر ${monthLabel} بالفعل.`
            : 'لا يوجد حسابات أولياء أمور مرتبطة لإرسال تذكير الاشتراك لها حالياً.'
        );
      } else {
        showNotice(
          `تم إرسال تذكير اشتراك شهر ${monthLabel} بنجاح إلى ${res.notifiedParents} ولي أمر${
            res.pushedDevices > 0 ? ` (${res.pushedDevices} جهاز بالخلفية)` : ''
          }.`
        );
      }
      void fetchScheduleStatus().then((s) => s && setServerScheduleStatus(s));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال تذكير الاشتراك الشهري');
    } finally {
      setSendingMonthlyReminder(false);
    }
  };

  const openVisitParentProfile = (parent: UserProfile) => {
    setVisitingParentUid(parent.uid);
    setEditingVisitedParent(false);
    setVisitParentName(parent.fullName);
    setVisitParentPhone(parent.phone);
    setShowAddChildInVisit(false);
    setVisitChildName('');
    setVisitChildAge('10');
    setVisitChildDisc('كيك بوكسينج');
    setVisitChildFee(String(DEFAULT_MONTHLY_FEE));
    setEditingCardAthleteId(null);
    setError('');
  };

  const handleSaveVisitedParentProfile = async (
    e: React.FormEvent,
    parent: UserProfile,
    children: Athlete[]
  ) => {
    e.preventDefault();
    setSavingVisitedParent(true);
    setError('');
    try {
      await coachUpdateParentProfile(parent.uid, {
        fullName: visitParentName,
        phone: visitParentPhone,
        linkedAthleteIds: children.map((c) => c.id),
      });
      setEditingVisitedParent(false);
      showNotice(`تم حفظ وتحديث بيانات الملف الشخصي لولي الأمر (${visitParentName.trim()}) بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث بيانات ولي الأمر');
    } finally {
      setSavingVisitedParent(false);
    }
  };

  const handleVisitedParentPhotoSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    parent: UserProfile
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpdatingVisitedParentPhoto(true);
    setError('');
    try {
      const { dataUrl } = await compressImageFileToDataUrl(file);
      await updateUserProfilePhoto(parent.uid, dataUrl);
      showNotice(`تم تحديث صورة حساب ولي الأمر (${parent.fullName}) بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث صورة ولي الأمر');
    } finally {
      setUpdatingVisitedParentPhoto(false);
      if (visitParentPhotoInputRef.current) {
        visitParentPhotoInputRef.current.value = '';
      }
    }
  };

  const handleRemoveVisitedParentPhoto = async (parent: UserProfile) => {
    setUpdatingVisitedParentPhoto(true);
    setError('');
    try {
      await updateUserProfilePhoto(parent.uid, '');
      showNotice(`تمت إزالة صورة حساب ولي الأمر (${parent.fullName})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إزالة صورة ولي الأمر');
    } finally {
      setUpdatingVisitedParentPhoto(false);
    }
  };

  const handleAddChildInsideVisit = async (e: React.FormEvent, parent: UserProfile) => {
    e.preventDefault();
    setSavingVisitChild(true);
    setError('');
    try {
      const created = await coachAddAthlete({
        fullName: visitChildName,
        age: Number(visitChildAge),
        discipline: visitChildDisc,
        monthlyFee: Number(visitChildFee),
        parentName: parent.fullName,
        parentPhone: parent.phone,
        parentEmail: parent.email,
        parentUid: parent.uid,
        medicalNotes: 'لا توجد ملاحظات صحية',
        subscriptionDate: getTodayDateString(),
      });
      setShowAddChildInVisit(false);
      setVisitChildName('');
      setVisitChildAge('10');
      showNotice(`تم إضافة اللاعب ${created.fullName} وإصدار الكارت الشخصي في ملف ${parent.fullName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة اللاعب لملف ولي الأمر');
    } finally {
      setSavingVisitChild(false);
    }
  };

  const openInlineCardEditor = (ath: Athlete) => {
    if (editingCardAthleteId === ath.id) {
      setEditingCardAthleteId(null);
      return;
    }
    setEditingCardAthleteId(ath.id);
    setCardEditName(ath.fullName);
    setCardEditCode(getAthleteDisplayCode(ath));
    setCardEditAge(String(ath.age));
    setCardEditDiscipline(ath.discipline);
    setError('');
  };

  const handleSaveCardEdits = async (e: React.FormEvent, ath: Athlete) => {
    e.preventDefault();
    setSavingCardEdit(true);
    setError('');
    try {
      const shouldUpdateFee =
        ath.discipline !== cardEditDiscipline &&
        (ath.monthlyFee === 250 || ath.monthlyFee === getDisciplineMonthlyFee(ath.discipline));
      await coachUpdateAthlete(ath.id, {
        fullName: cardEditName,
        athleteCode: cardEditCode,
        age: Number(cardEditAge),
        discipline: cardEditDiscipline,
        ...(shouldUpdateFee ? { monthlyFee: getDisciplineMonthlyFee(cardEditDiscipline) } : {}),
      });
      setEditingCardAthleteId(null);
      showNotice(`تم حفظ تعديلات بطاقة اللاعب (${cardEditName.trim()}) بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ تعديلات البطاقة');
    } finally {
      setSavingCardEdit(false);
    }
  };

  const openEditParentNoteModal = (parent: UserProfile) => {
    setEditingNoteParent(parent);
    setNoteUsernameDraft(
      (parent.loginUsername || '').trim() || formatParentIdentifier(parent.email)
    );
    setNotePasswordDraft((parent.loginPasswordNote || '').trim());
    setError('');
  };

  const handleSaveParentCredentialsNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNoteParent) return;
    setSavingParentNote(true);
    setError('');
    try {
      await coachUpdateParentCredentialsNote(editingNoteParent.uid, {
        loginUsername: noteUsernameDraft,
        loginPasswordNote: notePasswordDraft,
      });
      const parentName = editingNoteParent.fullName;
      setEditingNoteParent(null);
      showNotice(`تم حفظ نوتة بيانات الدخول لولي الأمر (${parentName}) وستظهر أعلى حسابه فوراً.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ نوتة بيانات الدخول');
    } finally {
      setSavingParentNote(false);
    }
  };

  const openDeleteParentModal = (parent: UserProfile, children: Athlete[]) => {
    setError('');
    setDeleteParentWithChildren(false);
    setBlockDeletedParentLogin(true);
    setDeletingParent({ parent, children });
  };

  const handleConfirmDeleteParent = async () => {
    if (!deletingParent) return;
    setDeletingParentBusy(true);
    setError('');
    try {
      const targetParent = deletingParent.parent;
      const childIds = deletingParent.children.map((c) => c.id);
      const res = await coachDeleteParentAccount({
        parent: targetParent,
        deleteLinkedAthletes: deleteParentWithChildren,
        blockFutureLogin: blockDeletedParentLogin,
      });
      if (deleteParentWithChildren && childIds.length > 0) {
        setSelectedAthleteIds((prev) => prev.filter((id) => !childIds.includes(id)));
      }
      setDeletingParent(null);
      const detailText =
        res.deletedAthletesCount > 0
          ? `وتم حذف ${res.deletedAthletesCount} لاعب مرتبطين به وسجلاتهم نهائياً.`
          : res.unlinkedAthletesCount > 0
            ? `مع إبقاء ${res.unlinkedAthletesCount} لاعب في جدول الأكاديمية بدون حساب مرتبط.`
            : '';
      showNotice(`تم حذف حساب ولي الأمر (${targetParent.fullName}) بنجاح ${detailText}`.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف حساب ولي الأمر');
    } finally {
      setDeletingParentBusy(false);
    }
  };

  const handleRestoreRevokedAccount = async (rev: RevokedAccount) => {
    setRestoringUid(rev.uid);
    setError('');
    try {
      await coachRestoreRevokedAccount(rev.uid);
      showNotice(`تم إلغاء الحظر عن حساب (${rev.fullName}) ويمكنه إعادة التسجيل الآن.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إلغاء حظر الحساب');
    } finally {
      setRestoringUid(null);
    }
  };

  const generateEasyPassword = () => String(Math.floor(100000 + Math.random() * 900000));

  const suggestUsernameFromPhone = (phone: string) => {
    const digits = convertArabicDigits(phone).replace(/[^a-zA-Z0-9._-]/g, '');
    return digits.slice(0, 32);
  };

  const openCreateParentModal = (athlete?: Athlete) => {
    setParentAcctError('');
    setCreatedParentResult(null);
    setCopiedCredentials(false);
    setAcctPassword(generateEasyPassword());
    setLinkSamePhoneAthletes(true);

    if (athlete) {
      setParentAccountMode('existing_athlete');
      setParentTargetAthleteId(athlete.id);
      setAcctParentName(athlete.parentName);
      setAcctParentPhone(athlete.parentPhone);
      setAcctUsername(
        athlete.parentEmail
          ? formatParentIdentifier(athlete.parentEmail)
          : suggestUsernameFromPhone(athlete.parentPhone)
      );
    } else {
      const firstUnlinked = athletes.find((a) => !a.parentUid) || athletes[0];
      if (firstUnlinked) {
        setParentAccountMode('existing_athlete');
        setParentTargetAthleteId(firstUnlinked.id);
        setAcctParentName(firstUnlinked.parentName);
        setAcctParentPhone(firstUnlinked.parentPhone);
        setAcctUsername(
          firstUnlinked.parentEmail
            ? formatParentIdentifier(firstUnlinked.parentEmail)
            : suggestUsernameFromPhone(firstUnlinked.parentPhone)
        );
      } else {
        setParentAccountMode('new_athlete');
        setParentTargetAthleteId('');
        setAcctParentName('');
        setAcctParentPhone('');
        setAcctUsername('');
      }
    }

    setAcctChildName('');
    setAcctChildAge('10');
    setAcctDiscipline('كيك بوكسينج');
    setAcctFee(String(DEFAULT_MONTHLY_FEE));
    setAcctNotes('');
    setShowCreateParentModal(true);
  };

  const handleSelectTargetAthlete = (athId: string) => {
    setParentTargetAthleteId(athId);
    const ath = athletes.find((a) => a.id === athId);
    if (ath) {
      setAcctParentName(ath.parentName);
      setAcctParentPhone(ath.parentPhone);
      setAcctUsername(
        ath.parentEmail
          ? formatParentIdentifier(ath.parentEmail)
          : suggestUsernameFromPhone(ath.parentPhone)
      );
    }
  };

  const outdatedFeeAthletesCount = useMemo(
    () =>
      athletes.filter(
        (a) => a.active !== false && a.monthlyFee === 250 && a.monthlyFee !== getDisciplineMonthlyFee(a.discipline)
      ).length,
    [athletes]
  );

  const handleSyncDisciplineFees = async () => {
    setSyncingFees(true);
    setError('');
    try {
      const updatedCount = await coachSyncDisciplineFees(athletes);
      showNotice(
        updatedCount > 0
          ? `تم تحديث أسعار اشتراك ${updatedCount} لاعب (كيك بوكسينج وكونغ فو وملاكمة: 300 ج.م · MMA: 500 ج.م)`
          : 'جميع أسعار اشتراكات اللاعبين محدثة بالفعل'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث أسعار الاشتراكات');
    } finally {
      setSyncingFees(false);
    }
  };

  const handleCreateParentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setParentAcctError('');
    setCreatingParentAcct(true);
    try {
      const cleanPass = convertArabicDigits(acctPassword).trim();
      const result = await coachCreateParentAccount({
        mode: parentAccountMode,
        athleteId: parentTargetAthleteId,
        linkMatchingPhoneAthletes: linkSamePhoneAthletes,
        parentName: acctParentName,
        parentPhone: acctParentPhone,
        usernameOrEmail: acctUsername,
        password: cleanPass,
        childName: acctChildName,
        childAge: Number(acctChildAge),
        discipline: acctDiscipline,
        monthlyFee: Number(acctFee),
        medicalNotes: acctNotes,
      });
      setCreatedParentResult({ info: result, password: cleanPass });
      showNotice(`تم إنشاء حساب ولي الأمر (${result.parentName}) بنجاح`);
    } catch (err) {
      setParentAcctError(err instanceof Error ? err.message : 'تعذر إنشاء حساب ولي الأمر');
    } finally {
      setCreatingParentAcct(false);
    }
  };

  const handleSaveAthleteWithoutPassword = async () => {
    if (parentAccountMode !== 'new_athlete') return;
    setParentAcctError('');
    setCreatingParentAcct(true);
    try {
      await coachAddAthlete({
        fullName: acctChildName,
        age: Number(acctChildAge),
        discipline: acctDiscipline,
        monthlyFee: Number(acctFee),
        parentName: acctParentName,
        parentPhone: acctParentPhone,
        medicalNotes: acctNotes,
      });
      setShowCreateParentModal(false);
      showNotice(
        `تم حفظ اللاعب ${acctChildName} بنجاح (يمكنك إنشاء حساب الدخول لاحقاً فور تفعيل Email/Password من Firebase)`
      );
    } catch (err) {
      setParentAcctError(err instanceof Error ? err.message : 'تعذر حفظ بيانات اللاعب');
    } finally {
      setCreatingParentAcct(false);
    }
  };

  const getParentInviteDetails = () => {
    if (!createdParentResult) {
      return { loginUrl: '', shareText: '', whatsappHref: '#' };
    }
    const baseOrigin =
      typeof window !== 'undefined'
        ? window.location.origin.replace('ais-dev-', 'ais-pre-')
        : '';
    const loginUrl = `${baseOrigin}/?login=parent&u=${encodeURIComponent(createdParentResult.info.username)}`;
    const athletesLabel =
      createdParentResult.info.linkedAthleteNames.length > 0
        ? createdParentResult.info.linkedAthleteNames.join(' و ')
        : 'اللاعب';
    const shareText = [
      'أهلاً بك في أكاديمية البوب للفنون القتالية (كابتن باهر مراد)',
      '',
      `تم تفعيل حساب ولي الأمر الخاص بكم لمتابعة: ${athletesLabel}`,
      'يمكنكم الدخول بنفس البيانات من أكثر من هاتف وسيظل الحساب مسجلاً تلقائياً:',
      '',
      `رابط الدخول المباشر:`,
      loginUrl,
      '',
      `اسم المستخدم: ${createdParentResult.info.username}`,
      `كلمة المرور: ${createdParentResult.password}`,
      '',
      'بعد فتح الرابط والدخول، فعّل الإشعارات وثبّت التطبيق على الشاشة الرئيسية.',
    ].join('\n');

    const rawDigits = createdParentResult.info.parentPhone.replace(/[^0-9]/g, '');
    const waPhone = rawDigits.startsWith('01') && rawDigits.length === 11 ? `2${rawDigits}` : rawDigits;
    const whatsappHref = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(shareText)}`
      : `https://wa.me/?text=${encodeURIComponent(shareText)}`;

    return { loginUrl, shareText, whatsappHref };
  };

  const handleCopyCredentials = async () => {
    const { shareText } = getParentInviteDetails();
    if (!shareText) return;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    } catch {
      setParentAcctError('تعذر النسخ التلقائي. يمكنك نسخ البيانات يدوياً من البطاقة.');
    }
  };

  const buildParentWhatsAppHref = (phone: string, text?: string) => {
    const digits = convertArabicDigits(phone).replace(/[^0-9]/g, '');
    const intl = digits.startsWith('01') && digits.length === 11 ? `2${digits}` : digits;
    if (!intl) return 'https://wa.me/';
    return text
      ? `https://wa.me/${intl}?text=${encodeURIComponent(text)}`
      : `https://wa.me/${intl}`;
  };

  const handleMarkMessageRead = async (msgId: string) => {
    setMarkingMsgId(msgId);
    setError('');
    try {
      await coachMarkParentMessageRead(msgId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث حالة الرسالة');
    } finally {
      setMarkingMsgId(null);
    }
  };

  const handleSendReply = async (msgDoc: ParentMessage) => {
    const draft = (replyDrafts[msgDoc.id] || '').trim();
    if (!draft) return;
    setReplyingMsgId(msgDoc.id);
    setError('');
    try {
      const fallbackAthlete =
        athletes.find(
          (a) => a.parentUid === msgDoc.parentUid || (msgDoc.parentEmail && a.parentEmail === msgDoc.parentEmail)
        ) || null;
      await coachReplyParentMessage({
        messageDoc: msgDoc,
        replyText: draft,
        fallbackAthlete,
        knownSubscriptions: pushSubscriptions,
      });
      setReplyDrafts((prev) => ({ ...prev, [msgDoc.id]: '' }));
      showNotice(`تم إرسال ردك إلى ولي الأمر (${msgDoc.parentName}) بنجاح`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال الرد');
    } finally {
      setReplyingMsgId(null);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    setDeletingMsgId(msgId);
    setError('');
    try {
      await coachDeleteParentMessage(msgId);
      showNotice('تم حذف الرسالة بنجاح');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الرسالة');
    } finally {
      setDeletingMsgId(null);
    }
  };

  const unreadParentMessagesCount = useMemo(
    () => parentMessages.filter((m) => !m.readByCoach).length,
    [parentMessages]
  );

  const filteredParentMessages = useMemo(() => {
    return parentMessages.filter((m) => {
      if (messageFilter === 'unread') return !m.readByCoach;
      if (messageFilter === 'replied') return Boolean(m.coachReply);
      return true;
    });
  }, [parentMessages, messageFilter]);

  const pendingRequestsCount = useMemo(
    () => registrationRequests.filter((r) => r.status === 'pending').length,
    [registrationRequests]
  );

  const filteredRegistrationRequests = useMemo(() => {
    if (requestFilter === 'all') return registrationRequests;
    return registrationRequests.filter((r) => r.status === requestFilter);
  }, [registrationRequests, requestFilter]);

  const handleApproveRequest = async (req: RegistrationRequest, openAccountModal: boolean) => {
    setBusyRequestId(req.id);
    setError('');
    try {
      const createdAth = await coachApproveRegistrationRequest(req);
      showNotice(`تم قبول طلب ${req.athleteName} وإضافته إلى قائمة لاعبي الأكاديمية بنجاح`);
      if (openAccountModal) {
        openCreateParentModal(createdAth);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قبول الطلب');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleUpdateRequestStatus = async (
    req: RegistrationRequest,
    status: RegistrationRequestStatus
  ) => {
    setBusyRequestId(req.id);
    setError('');
    try {
      await coachUpdateRegistrationRequest(req.id, {
        status,
        coachNote: requestNoteDrafts[req.id] ?? req.coachNote,
      });
      showNotice(
        status === 'contacted'
          ? `تم تحديث طلب ${req.athleteName} إلى "تم التواصل"`
          : status === 'rejected'
            ? `تم تحديث طلب ${req.athleteName} إلى "مؤجل / مرفوض"`
            : `تم تحديث حالة طلب ${req.athleteName}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    setDeletingRequestId(requestId);
    setError('');
    try {
      await coachDeleteRegistrationRequest(requestId);
      showNotice('تم حذف طلب التسجيل بنجاح');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الطلب');
    } finally {
      setDeletingRequestId(null);
    }
  };

  const parentsWithChildren = useMemo(() => {
    const q = parentSearchQuery.trim().toLowerCase();
    return parents
      .map((p) => {
        const linkedChildren = athletes.filter(
          (a) =>
            a.parentUid === p.uid ||
            (p.email && a.parentEmail && a.parentEmail.toLowerCase() === p.email.toLowerCase())
        );
        return { parent: p, children: linkedChildren };
      })
      .filter(({ parent, children }) => {
        if (!q) return true;
        const identifier = formatParentIdentifier(parent.email).toLowerCase();
        return (
          parent.fullName.toLowerCase().includes(q) ||
          parent.phone.includes(q) ||
          parent.email.toLowerCase().includes(q) ||
          identifier.includes(q) ||
          children.some((c) => c.fullName.toLowerCase().includes(q))
        );
      });
  }, [parents, athletes, parentSearchQuery]);

  const unlinkedCoachAthletes = useMemo(
    () => athletes.filter((a) => !a.parentUid),
    [athletes]
  );

  const exportParentsCsv = () => {
    const headers = [
      'اسم ولي الأمر',
      'رقم الهاتف',
      'نوع الحساب',
      'اسم المستخدم / البريد',
      'الأبناء المسجلون',
      'تاريخ التسجيل',
    ];
    const rows = parentsWithChildren.map(({ parent, children }) => {
      const isPasswordAcct = parent.email.toLowerCase().endsWith(PARENT_SYNTHETIC_DOMAIN);
      return [
        parent.fullName,
        parent.phone,
        isPasswordAcct ? 'يوزر وباسورد' : 'حساب Google',
        formatParentIdentifier(parent.email),
        children.map((c) => `${c.fullName} (${c.discipline})`).join(' | ') || 'لا يوجد أبناء مرتبطون',
        parent.createdAtIso ? formatArabicDate(parent.createdAtIso) : '—',
      ];
    });
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alpop-registered-parents-${getTodayDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingPhotosCount = useMemo(
    () => catalogPhotos.filter((p) => p.status === 'pending').length,
    [catalogPhotos]
  );

  const filteredCatalogPhotos = useMemo(() => {
    if (catalogFilter === 'all') return catalogPhotos;
    return catalogPhotos.filter((p) => p.status === catalogFilter);
  }, [catalogPhotos, catalogFilter]);

  const handleCoachAutoUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;
    setCoachPhotoUploading(true);
    setError('');

    let uploadedCount = 0;
    try {
      const catLabel =
        COACH_PHOTO_CATEGORIES.find((c) => c.value === coachPhotoCategory)?.label ||
        'أكاديمية البوب';
      for (let idx = 0; idx < files.length; idx += 1) {
        const file = files[idx];
        const { dataUrl } = await compressImageFileToDataUrl(file);
        const fallbackTitle =
          files.length === 1 && coachPhotoTitle.trim().length >= 2
            ? coachPhotoTitle.trim()
            : coachPhotoTitle.trim().length >= 2
              ? `${coachPhotoTitle.trim()} (${idx + 1})`
              : `${catLabel} — ${getTodayDateString()}`;
        const captionText =
          coachPhotoCaption.trim() || 'من قلب تدريبات وبطولات أكاديمية البوب · كابتن باهر مراد';

        await coachPublishCatalogPhoto(profile, {
          title: fallbackTitle,
          caption: captionText,
          category: coachPhotoCategory,
          imageUrl: dataUrl,
        });
        uploadedCount += 1;
      }

      setCoachPhotoTitle('');
      setCoachPhotoCaption('');
      if (coachPhotoInputRef.current) {
        coachPhotoInputRef.current.value = '';
      }
      showNotice(
        uploadedCount === 1
          ? 'تمت إضافة الصورة ونشرها تلقائياً في كتالوج الأكاديمية!'
          : `تمت إضافة ${uploadedCount} صور ونشرها تلقائياً في كتالوج الأكاديمية!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر نشر الصورة في الكتالوج');
    } finally {
      setCoachPhotoUploading(false);
    }
  };

  const handleReviewCatalogPhoto = async (
    photo: CatalogPhotoItem,
    status: CatalogPhotoStatus
  ) => {
    setBusyPhotoId(photo.id);
    setError('');
    try {
      const targetAthlete =
        athletes.find(
          (a) => a.id === photo.athleteId || (photo.submittedByUid && a.parentUid === photo.submittedByUid)
        ) || null;
      await coachReviewCatalogPhoto({
        photo,
        status,
        coachNote: photoNoteDrafts[photo.id] ?? photo.coachNote,
        targetAthlete,
        knownSubscriptions: pushSubscriptions,
      });
      showNotice(
        status === 'approved'
          ? `تمت الموافقة ونشر "${photo.title}" في الكتالوج العام وإشعار ولي الأمر!`
          : `تم تحديث حالة الصورة "${photo.title}"`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث حالة الصورة');
    } finally {
      setBusyPhotoId(null);
    }
  };

  const handleDeleteCatalogPhoto = async (photo: CatalogPhotoItem) => {
    setBusyPhotoId(photo.id);
    setError('');
    try {
      await deleteCatalogPhoto(photo.id);
      showNotice(`تم حذف الصورة "${photo.title}" من الكتالوج`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الصورة');
    } finally {
      setBusyPhotoId(null);
    }
  };

  const todayVisitsCount = useMemo(() => {
    const todayStr = getTodayDateString();
    return linkVisits.filter((v) => v.date === todayStr).length;
  }, [linkVisits]);

  const mobileVisitsCount = useMemo(
    () => linkVisits.filter((v) => v.deviceType === 'mobile' || v.deviceType === 'tablet').length,
    [linkVisits]
  );

  const inviteVisitsCount = useMemo(
    () => linkVisits.filter((v) => v.visitorType === 'invite_link' || Boolean(v.invitedUsername)).length,
    [linkVisits]
  );

  const refTaggedVisitsCount = useMemo(
    () => linkVisits.filter((v) => Boolean(v.refTag)).length,
    [linkVisits]
  );

  const visitTokenCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of linkVisits) {
      if (v.visitorToken) {
        map.set(v.visitorToken, (map.get(v.visitorToken) || 0) + 1);
      }
    }
    return map;
  }, [linkVisits]);

  const uniqueDevicesCount = useMemo(() => {
    const tokens = new Set<string>();
    for (const v of linkVisits) {
      tokens.add(v.visitorToken || v.id);
    }
    return tokens.size;
  }, [linkVisits]);

  const repeatVisitsCount = useMemo(
    () =>
      linkVisits.filter(
        (v) =>
          (typeof v.visitNumber === 'number' && v.visitNumber > 1) ||
          (v.visitorToken ? (visitTokenCounts.get(v.visitorToken) || 0) > 1 : false)
      ).length,
    [linkVisits, visitTokenCounts]
  );

  const filteredLinkVisits = useMemo(() => {
    const todayStr = getTodayDateString();
    return linkVisits.filter((v) => {
      if (visitFilter === 'today') return v.date === todayStr;
      if (visitFilter === 'anonymous') return v.visitorType === 'anonymous';
      if (visitFilter === 'parent') return v.visitorType === 'parent';
      if (visitFilter === 'invite_link') {
        return v.visitorType === 'invite_link' || Boolean(v.invitedUsername);
      }
      if (visitFilter === 'ref_link') return Boolean(v.refTag);
      if (visitFilter === 'repeat') {
        return (
          (typeof v.visitNumber === 'number' && v.visitNumber > 1) ||
          (v.visitorToken ? (visitTokenCounts.get(v.visitorToken) || 0) > 1 : false)
        );
      }
      return true;
    });
  }, [linkVisits, visitFilter, visitTokenCounts]);

  const handleToggleVisitPush = async () => {
    const nextVal = !notifyCoachOnVisit;
    setSavingVisitSetting(true);
    setError('');
    try {
      const res = await updateCoachVisitSettings(nextVal);
      if (res.ok) {
        setNotifyCoachOnVisit(res.notifyCoachOnVisit);
        showNotice(
          res.notifyCoachOnVisit
            ? 'تم تفعيل الإشعار الفوري عند زيارة أي شخص لرابط الأكاديمية.'
            : 'تم إيقاف الإشعارات الفورية للزيارات (سيستمر تسجيل الزيارات داخل السجل).'
        );
      }
    } finally {
      setSavingVisitSetting(false);
    }
  };

  const handleCopyAcademyShareLink = async () => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin.replace('ais-dev-', 'ais-pre-')}/`
        : '';
    if (!baseUrl) return;
    try {
      await navigator.clipboard.writeText(baseUrl);
      setCopiedAcademyLink(true);
      showNotice('تم نسخ رابط الأكاديمية العام — أي شخص يفتح الرابط سيظهر لك في سجل الزيارات فوراً.');
      setTimeout(() => setCopiedAcademyLink(false), 3000);
    } catch {
      setError('تعذر نسخ الرابط تلقائياً.');
    }
  };

  const handleCopyCustomRefLink = async () => {
    const tag = customRefTag.trim().slice(0, 100);
    if (!tag) {
      setError('اكتب اسم الشخص أو الحملة أولاً لإنشاء رابط مخصص له.');
      return;
    }
    const baseOrigin =
      typeof window !== 'undefined'
        ? window.location.origin.replace('ais-dev-', 'ais-pre-')
        : '';
    if (!baseOrigin) return;
    const trackedUrl = `${baseOrigin}/?ref=${encodeURIComponent(tag)}`;
    try {
      await navigator.clipboard.writeText(trackedUrl);
      setCopiedCustomRefLink(true);
      showNotice(`تم نسخ رابط التتبع الخاص بـ (${tag}) — عند فتحه سيصلك اسمه مباشرة مع كل بيانات جهازه وموقعه.`);
      setTimeout(() => setCopiedCustomRefLink(false), 3500);
    } catch {
      setError('تعذر نسخ الرابط تلقائياً.');
    }
  };

  const handleDeleteVisit = async (visitId: string) => {
    setBusyVisitId(visitId);
    setError('');
    try {
      await coachDeleteLinkVisit(visitId);
      showNotice('تم حذف سجل الزيارة بنجاح');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف سجل الزيارة');
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleClearAllVisits = async () => {
    if (linkVisits.length === 0) return;
    setClearingVisits(true);
    setError('');
    try {
      await coachClearAllLinkVisits(linkVisits);
      setConfirmClearVisits(false);
      showNotice('تم مسح سجل الزيارات بالكامل');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر مسح سجل الزيارات');
    } finally {
      setClearingVisits(false);
    }
  };

  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return athletes.filter((ath) => {
      const matchesDisc = disciplineFilter === 'all' || ath.discipline === disciplineFilter;
      const category = getAgeCategory(ath.age);
      const matchesAgeCat = ageCategoryFilter === 'all' || category === ageCategoryFilter;
      const code = getAthleteDisplayCode(ath).toLowerCase();
      const matchesQ =
        !q ||
        ath.fullName.toLowerCase().includes(q) ||
        ath.parentName.toLowerCase().includes(q) ||
        ath.parentPhone.includes(q) ||
        code.includes(q) ||
        category.includes(q);
      return matchesDisc && matchesAgeCat && matchesQ;
    });
  }, [athletes, searchQuery, disciplineFilter, ageCategoryFilter]);

  const allFilteredSelected =
    filteredAthletes.length > 0 &&
    filteredAthletes.every((a) => selectedAthleteIds.includes(a.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredAthletes.map((a) => a.id));
      setSelectedAthleteIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedAthleteIds, ...filteredAthletes.map((a) => a.id)]);
      setSelectedAthleteIds(Array.from(merged));
    }
  };

  const toggleSelectAthlete = (athleteId: string) => {
    setSelectedAthleteIds((prev) =>
      prev.includes(athleteId) ? prev.filter((id) => id !== athleteId) : [...prev, athleteId]
    );
  };

  const filteredReportSummaries = useMemo(() => {
    return report.summaries.filter((row) => {
      if (reportFilter === 'regular') return row.presentDays > 0 && row.attendanceRate >= 75;
      if (reportFilter === 'high_absence') return row.absentDays > 0;
      if (reportFilter === 'unpaid') return !row.isPaid;
      return true;
    });
  }, [report.summaries, reportFilter]);

  const exportMonthlyCsv = () => {
    const headers = [
      'اللاعب',
      'العمر',
      'الفئة العمرية',
      'ولي الأمر',
      'رقم الهاتف',
      'التدريب',
      'أيام الحضور',
      'أيام الغياب',
      'نسبة الالتزام %',
      'الاشتراك الشهري',
      'المدفوع',
      'حالة السداد',
    ];
    const rows = report.summaries.map((s) => [
      s.athleteName,
      `${s.age} سنة`,
      getAgeCategory(s.age),
      s.parentName,
      s.parentPhone,
      s.discipline,
      String(s.presentDays),
      String(s.absentDays),
      `${s.attendanceRate}%`,
      String(s.monthlyFee),
      String(s.paidAmount),
      s.isPaid ? 'مدفوع' : 'غير مسدد',
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alpop-monthly-report-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center text-sm text-zinc-500">
          جاري تحميل لوحة إدارة المدرب...
        </div>
      </div>
    );
  }

  const presentTodayCount = dayAttendance.filter(
    (r) => r.status === 'present' || r.status === 'checked_out'
  ).length;
  const checkedOutTodayCount = dayAttendance.filter(
    (r) => r.status === 'checked_out'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Full-Width Top Coach Personal ID Card (كارنيه المدرب) */}
      <AcademyIdCard
        variant="coach"
        cardSubtitle="رقم المدرب"
        memberCode="ALB-COACH-01"
        holderName={profile.fullName}
        photoUrl={profile.photoUrl}
        details={[
          {
            label: 'الصفة',
            value: 'المدير الفني والمدرب',
          },
          {
            label: 'نوع اللعبة',
            value: 'كيك بوكسينج · كونغ فو · ملاكمة · MMA',
            highlight: 'gold',
          },
        ]}
        exportFileName="alboob-coach-card-ALB-COACH-01.png"
        canEditPhoto={true}
        onSavePhoto={async (nextPhotoUrl) => {
          const saved = await updateUserProfilePhoto(profile.uid, nextPhotoUrl);
          onProfileUpdated?.({ ...profile, photoUrl: saved });
          showNotice(saved ? 'تم حفظ صورة المدرب في الكارنيه بنجاح' : 'تمت إزالة صورة المدرب من الكارنيه');
        }}
      />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <div className="text-xs font-medium text-[#A17415]">
            لوحة تحكم المدرب الخاصة · أكاديمية البوب للفنون القتالية ·{' '}
            <span className="font-mono" dir="ltr">
              {profile.phone}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111315] mt-1">
            أهلاً {profile.fullName}
          </h1>
        </div>

        <div className="flex flex-wrap items-start gap-2.5">
          <PushNotificationButton profile={profile} />
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => openCreateParentModal()}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#111315] hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4 text-[#D4A843]" />
            <span>إنشاء حساب ولي أمر</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBroadcastModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#111315] bg-[#D4A843] hover:bg-[#c29634] rounded-lg transition-colors whitespace-nowrap"
          >
            <Megaphone className="w-4 h-4" />
            <span>إشعار جماعي لأولياء الأمور</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddAthlete(true)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة لاعب جديد</span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-medium rounded-lg flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg">
          {error}
        </div>
      )}

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <div className="text-xs text-zinc-500">إجمالي اللاعبين المسجلين</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111315] mt-1">
            {athletes.length}
          </div>
          <div className="text-xs text-zinc-500 mt-1">كيك بوكسينج · كونغ فو · ملاكمة · MMA</div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <div className="text-xs text-zinc-500">حضور اليوم ({formatArabicDate(selectedDate)})</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {presentTodayCount}
          </div>
          <div className="text-xs text-zinc-500 mt-1 tabular-nums">
            انصرف منهم: {checkedOutTodayCount}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <div className="text-xs text-zinc-500">
            محصل اشتراكات {formatArabicMonth(selectedMonth)}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#111315] mt-1">
            {formatCurrencyEGP(report.totalRevenue)}
          </div>
          <div className="text-xs text-zinc-500 mt-1 tabular-nums">
            من أصل {formatCurrencyEGP(report.expectedRevenue)}
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <div className="text-xs text-zinc-500">حالة سداد الشهر (300 ج.م · MMA 500 ج.م)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">
            {report.unpaidCount} غير مسدد
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-1 tabular-nums">
            {report.paidCount} مسددين بالكامل
          </div>
        </div>
      </div>

      {/* Automatic Training Reminder & One-Click Holiday Control Bar */}
      {(() => {
        const todayStr = getTodayDateString();
        const activeHoliday = holidays.find((h) => h.date === selectedDate) || null;
        const todayHoliday = holidays.find((h) => h.date === todayStr) || null;
        const isSelectedTraining = isTrainingDayDate(selectedDate);
        const parentDeviceCount = pushSubscriptions.filter((s) => s.role === 'parent').length;

        return (
          <div className="bg-white/95 border border-zinc-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {activeHoliday ? (
                  <CalendarOff className="w-4 h-4 text-[#B91C1C] shrink-0" />
                ) : (
                  <BellRing className="w-4 h-4 text-[#A17415] shrink-0" />
                )}
                <h2 className="text-sm font-bold text-[#111315]">
                  التذكير التلقائي بموعد التمرين وإعلان الإجازة
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  · أجهزة أولياء الأمور المفعّلة للخلفية: {parentDeviceCount}
                </span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                {activeHoliday ? (
                  <>
                    تاريخ{' '}
                    <strong className="text-[#B91C1C]">
                      {getArabicWeekdayName(selectedDate)} ({selectedDate})
                    </strong>{' '}
                    مُعلن إجازة رسمية{activeHoliday.reason ? ` (${activeHoliday.reason})` : ''} — تم إيقاف التذكير التلقائي لهذا اليوم.
                  </>
                ) : isSelectedTraining ? (
                  <>
                    يوم{' '}
                    <strong className="text-emerald-700">
                      {getArabicWeekdayName(selectedDate)} ({selectedDate})
                    </strong>{' '}
                    يوم تمرين (5:00 مساءً) · يتم إرسال إشعار تذكير تلقائي لأولياء الأمور الساعة 10:00 ص بتوقيت القاهرة أيام الإثنين والأربعاء والجمعة.
                  </>
                ) : (
                  <>
                    يوم {getArabicWeekdayName(selectedDate)} ({selectedDate}) ليس يوم تمرين · التذكير التلقائي يعمل أيام الإثنين والأربعاء والجمعة الساعة 10:00 ص بتوقيت القاهرة.
                  </>
                )}
                {serverScheduleStatus?.isTrainingDay && !todayHoliday && (
                  <span className="mr-2 font-semibold text-emerald-700">
                    {serverScheduleStatus.autoReminderSentToday
                      ? '· تم إرسال تذكير اليوم تلقائياً'
                      : '· تذكير اليوم التلقائي مفعّل وجاهز'}
                  </span>
                )}
              </p>
              <p className="text-xs text-zinc-600 leading-relaxed">
                <strong className="text-[#111315]">تذكير اشتراك أول الشهر:</strong> يُرسل تلقائياً يوم 1 من كل شهر لكل أولياء الأمور (
                {serverScheduleStatus?.monthlyReminderSentThisMonth ? (
                  <span className="text-emerald-700 font-semibold">
                    تم إرسال تذكير شهر {formatArabicMonth(getCurrentMonthString())}
                  </span>
                ) : (
                  <span className="text-[#A17415] font-semibold">جاهز ومفعّل</span>
                )}
                ).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activeHoliday ? (
                <button
                  type="button"
                  disabled={cancellingHoliday}
                  onClick={() => handleCancelHoliday(selectedDate)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4" />
                  <span>
                    {cancellingHoliday
                      ? 'جاري الاستئناف...'
                      : 'إلغاء الإجازة واستئناف التمرين'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openHolidayModal(selectedDate)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  <CalendarOff className="w-4 h-4" />
                  <span>اليوم إجازة — إبلاغ أولياء الأمور</span>
                </button>
              )}

              <button
                type="button"
                disabled={triggeringReminder}
                onClick={handleTriggerTrainingReminderNow}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {triggeringReminder ? 'جاري الإرسال...' : 'إرسال تذكير التمرين الآن'}
                </span>
              </button>

              <button
                type="button"
                disabled={sendingMonthlyReminder}
                onClick={() => handleSendMonthlySubscriptionReminder(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-[#D4A843] hover:bg-[#c29634] text-[#111315] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>
                  {sendingMonthlyReminder
                    ? 'جاري إرسال تذكير الاشتراك...'
                    : 'تذكير أول الشهر بالاشتراك للجميع'}
                </span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Per-Athlete Monthly Subscription Due-Date Alert Panel */}
      {(dueTodayAthletes.length > 0 || overdueAthletes.length > 0) && (
        <div className="bg-white border-2 border-[#D4A843] rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 bg-[#111315] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-5 h-5 text-[#D4A843] shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-white">
                  إشعارات مواعيد تسديد اشتراكات اللاعبين ({formatArabicMonth(selectedMonth)})
                </h2>
                <div className="text-[11px] text-zinc-300 mt-0.5 tabular-nums">
                  {dueTodayAthletes.length > 0 && (
                    <span className="text-[#D4A843] font-bold">
                      مستحق السداد اليوم: {dueTodayAthletes.length}
                    </span>
                  )}
                  {dueTodayAthletes.length > 0 && overdueAthletes.length > 0 && ' · '}
                  {overdueAthletes.length > 0 && (
                    <span className="text-red-300 font-semibold">
                      متأخر عن الموعد هذا الشهر: {overdueAthletes.length}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {dueTodayAthletes.length > 0 && (
              <button
                type="button"
                disabled={sendingCoachDueTest}
                onClick={handleTriggerCoachDuePushNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#D4A843] hover:bg-[#c59834] text-[#111315] rounded-lg transition-colors disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingCoachDueTest ? 'جاري الإرسال...' : 'إرسال إشعار لموبايلي الآن'}
                </span>
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-200 max-h-72 overflow-y-auto">
            {dueTodayAthletes.map(({ athlete: ath, dueInfo }) => (
              <div
                key={`due_${ath.id}`}
                className="px-5 py-3 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-[#B91C1C] text-white rounded">
                      موعد السداد اليوم
                    </span>
                    <span className="font-bold text-sm text-[#111315]">{ath.fullName}</span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(ath.age).badgeCls}`}
                    >
                      {getAgeCategory(ath.age)}
                    </span>
                    <span className="font-mono font-bold text-[#111315]">
                      {formatCurrencyEGP(ath.monthlyFee)}
                    </span>
                  </div>
                  <div className="text-zinc-600">
                    ولي الأمر: {ath.parentName} (
                    <span className="font-mono" dir="ltr">
                      {ath.parentPhone}
                    </span>
                    ) · يتكرر يوم {dueInfo.dueDay} من كل شهر
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openRecordPaymentModal(ath, 'full')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تسجيل السداد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifyAthlete(ath);
                      setNotifyTitle(`تذكير بموعد الاشتراك الشهري — ${ath.fullName}`);
                      setNotifyBody(
                        `ولي الأمر الكريم ${ath.parentName}، نذكركم بأن اليوم هو الموعد الشهري لتجديد اشتراك اللاعب ${ath.fullName} (${formatCurrencyEGP(ath.monthlyFee)}).`
                      );
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-md"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>تنبيه ولي الأمر</span>
                  </button>
                </div>
              </div>
            ))}

            {overdueAthletes.slice(0, 8).map(({ athlete: ath, dueInfo }) => (
              <div
                key={`over_${ath.id}`}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-zinc-50"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-red-50 text-[#B91C1C] border border-red-200 rounded">
                      {dueInfo.shortLabel}
                    </span>
                    <span className="font-bold text-[#111315]">{ath.fullName}</span>
                    <span className="font-mono font-semibold text-zinc-700">
                      {formatCurrencyEGP(ath.monthlyFee)}
                    </span>
                  </div>
                  <div className="text-zinc-500">
                    ولي الأمر: {ath.parentName} (
                    <span className="font-mono" dir="ltr">
                      {ath.parentPhone}
                    </span>
                    ) · {dueInfo.detailLabel}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openRecordPaymentModal(ath, 'full')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-md"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>تسجيل سداد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifyAthlete(ath);
                      setNotifyTitle(`تذكير بموعد الاشتراك الشهري — ${ath.fullName}`);
                      setNotifyBody(
                        `ولي الأمر الكريم ${ath.parentName}، نذكركم بحلول موعد تجديد اشتراك اللاعب ${ath.fullName} (يوم ${dueInfo.dueDay} من الشهر · ${formatCurrencyEGP(ath.monthlyFee)}).`
                      );
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] rounded-md"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>تذكير</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Workspace Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg border border-zinc-200">
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'attendance'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            الحضور والانصراف وإرسال الإشعارات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('athletes')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'athletes'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            بيانات اللعيبة وأولياء الأمور
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'payments'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            الاشتراكات والرسوم
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monthly_report')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'monthly_report'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            تجميع نهاية الشهر (حضور وغياب)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('parents')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'parents'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>أولياء الأمور المسجلون ({parents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('parent_messages')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'parent_messages'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>رسائل أولياء الأمور</span>
            {unreadParentMessagesCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#B91C1C] text-white rounded">
                {unreadParentMessagesCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'requests'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>طلبات التسجيل ({registrationRequests.length})</span>
            {pendingRequestsCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#B91C1C] text-white rounded">
                {pendingRequestsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'catalog'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            <Camera className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>الكتالوج والمدربون</span>
            {pendingPhotosCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#B91C1C] text-white rounded">
                {pendingPhotosCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('visits')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === 'visits'
                ? 'bg-[#111315] text-white'
                : 'text-zinc-700 hover:text-[#111315]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[#D4A843]" />
            <span>زيارات الرابط ({linkVisits.length})</span>
            {todayVisitsCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-emerald-700 text-white rounded">
                اليوم {todayVisitsCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {activeTab === 'attendance' ? (
            <div className="flex items-center gap-2">
              <label htmlFor="coach-date" className="text-xs font-semibold text-zinc-600">
                تاريخ التمرين:
              </label>
              <input
                id="coach-date"
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setSelectedMonth(e.target.value.slice(0, 7));
                }}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="coach-month" className="text-xs font-semibold text-zinc-600">
                الشهر:
              </label>
              <input
                id="coach-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              />
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: DAILY ATTENDANCE + INDIVIDUAL & BULK NOTIFICATIONS */}
      {activeTab === 'attendance' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم اللاعب أو ولي الأمر أو الهاتف..."
                  className="w-full pr-9 pl-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
              <select
                value={disciplineFilter}
                onChange={(e) => setDisciplineFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              >
                <option value="all">كل التدريبات</option>
                {DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={ageCategoryFilter}
                onChange={(e) => setAgeCategoryFilter(e.target.value as 'all' | AgeCategoryLabel)}
                className="px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              >
                <option value="all">كل الفئات العمرية</option>
                {AGE_CATEGORIES.map((cat) => (
                  <option key={cat.label} value={cat.label}>
                    {cat.label} ({cat.rangeText})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 min-w-[260px]">
              <input
                type="text"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="ملاحظة اختيارية تُرفق بالإشعار (مثال: أداء ممتاز)"
                className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              />
            </div>
          </div>

          {selectedAthleteIds.length > 0 && (
            <div className="px-5 py-3 bg-[#111315] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold">
                تم تحديد <span className="font-mono text-[#D4A843]">{selectedAthleteIds.length}</span> لاعب لإرسال إشعار جماعي
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => handleBulkAttendance('check_in')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>إشعار حضور جماعي للمحددين</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => handleBulkAttendance('check_out')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#D4A843] hover:bg-[#c29634] text-[#111315] rounded-md transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>إشعار انصراف جماعي للمحددين</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAthleteIds([])}
                  className="px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white"
                >
                  إلغاء التحديد
                </button>
              </div>
            </div>
          )}

          {filteredAthletes.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              لا يوجد لاعبون مسجلون حتى الآن. أضف أول لاعب من زر «إضافة لاعب جديد» أو شارك الرابط مع أولياء الأمور للتسجيل.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="تحديد جميع اللاعبين"
                        className="w-4 h-4 accent-[#111315] rounded cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4">اللاعب</th>
                    <th className="py-3 px-4">ولي الأمر</th>
                    <th className="py-3 px-4">التدريب</th>
                    <th className="py-3 px-4">حالة اليوم</th>
                    <th className="py-3 px-4">الحضور / الانصراف</th>
                    <th className="py-3 px-4">إجراءات الإشعار الفوري</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {filteredAthletes.map((ath) => {
                    const rec = dayAttendance.find((r) => r.athleteId === ath.id);
                    const isBusy = busyAthleteId === ath.id;
                    const isChecked = selectedAthleteIds.includes(ath.id);
                    return (
                      <tr key={ath.id} className="hover:bg-zinc-50/70">
                        <td className="py-3.5 px-4">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectAthlete(ath.id)}
                            aria-label={`تحديد ${ath.fullName}`}
                            className="w-4 h-4 accent-[#111315] rounded cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#111315] whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{ath.fullName}</span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(ath.age).badgeCls}`}
                            >
                              {getAgeCategory(ath.age)} · {ath.age} سنة
                            </span>
                            {paidAthleteIds.has(ath.id) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const latestPay = monthPayments
                                    .filter((p) => p.athleteId === ath.id)
                                    .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
                                  if (latestPay) openEditPaymentModal(latestPay);
                                }}
                                title="تعديل أو إلغاء السداد"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>تم السداد (تعديل)</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openRecordPaymentModal(ath, 'full')}
                                title={`تسجيل دفع اشتراك شهر ${selectedMonth}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                              >
                                <Wallet className="w-3 h-3" />
                                <span>تسجيل سداد</span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-600 whitespace-nowrap">
                          <div>{ath.parentName}</div>
                          <div className="font-mono text-zinc-500 mt-0.5" dir="ltr">
                            {ath.parentPhone}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-700 whitespace-nowrap">
                          {ath.discipline}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {rec?.status === 'present' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700">
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>حاضر الآن</span>
                            </span>
                          )}
                          {rec?.status === 'checked_out' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تم الانصراف</span>
                            </span>
                          )}
                          {rec?.status === 'absent' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>غائب</span>
                            </span>
                          )}
                          {!rec && <span className="text-xs text-zinc-400">بانتظار التسجيل</span>}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-zinc-700 whitespace-nowrap">
                          {rec?.checkInTime ? formatArabicTime(rec.checkInTime) : '—'} /{' '}
                          {rec?.checkOutTime ? formatArabicTime(rec.checkOutTime) : '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAttendanceAction(ath, 'check_in')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md transition-colors disabled:opacity-50"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>حضور + إشعار</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAttendanceAction(ath, 'check_out')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-md transition-colors disabled:opacity-50"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>انصراف + إشعار</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAttendanceAction(ath, 'absent')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-red-200 text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
                            >
                              <span>غياب</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setNotifyAthlete(ath)}
                              className="p-1.5 text-zinc-600 hover:text-[#111315] border border-zinc-200 rounded-md"
                              title="إرسال إشعار خاص لولي الأمر"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAthlete(ath)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-zinc-500 hover:text-[#B91C1C] hover:bg-red-50 border border-zinc-200 hover:border-red-200 rounded-md transition-colors"
                              title={`حذف اللاعب ${ath.fullName} من الموقع`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATHLETES & PARENTS DIRECTORY */}
      {activeTab === 'athletes' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث عن لاعب أو فئة أو رقم هاتف..."
                  className="w-full pr-9 pl-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
              <select
                value={ageCategoryFilter}
                onChange={(e) => setAgeCategoryFilter(e.target.value as 'all' | AgeCategoryLabel)}
                className="px-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
              >
                <option value="all">كل الفئات العمرية</option>
                {AGE_CATEGORIES.map((cat) => (
                  <option key={cat.label} value={cat.label}>
                    {cat.label} ({cat.rangeText})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowAddAthlete(true)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111315] text-white rounded-lg"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4A843]" />
              <span>تسجيل لاعب جديد</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-4">الكود</th>
                  <th className="py-3 px-4">اسم اللاعب</th>
                  <th className="py-3 px-4">العمر والفئة</th>
                  <th className="py-3 px-4">التدريب</th>
                  <th className="py-3 px-4">ولي الأمر والهاتف</th>
                  <th className="py-3 px-4">الاشتراك وتاريخ التسديد الشهري</th>
                  <th className="py-3 px-4">ملاحظات صحية</th>
                  <th className="py-3 px-4">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filteredAthletes.map((ath) => {
                  const dueInfo = getSubscriptionDueInfo(
                    ath.subscriptionDate,
                    paidCurrentMonthAthleteIds.has(ath.id)
                  );
                  return (
                  <tr key={ath.id} className="hover:bg-zinc-50/70">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className="px-2 py-0.5 text-[11px] font-mono font-bold bg-[#111315] text-[#D4A843] rounded"
                        dir="ltr"
                      >
                        {getAthleteDisplayCode(ath)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#111315] whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{ath.fullName}</span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(ath.age).badgeCls}`}
                        >
                          {getAgeCategory(ath.age)}
                        </span>
                        {paidAthleteIds.has(ath.id) ? (
                          <button
                            type="button"
                            onClick={() => {
                              const latestPay = monthPayments
                                .filter((p) => p.athleteId === ath.id)
                                .sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
                              if (latestPay) openEditPaymentModal(latestPay);
                            }}
                            title="تعديل أو إلغاء السداد"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تم السداد (تعديل)</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(ath, 'full')}
                            title={`تسجيل دفع اشتراك شهر ${selectedMonth}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>تسجيل سداد</span>
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{ath.age} سنة</span>
                        <span
                          className={`px-2 py-0.5 font-sans text-[10px] font-bold border rounded ${getAgeCategoryMeta(ath.age).badgeCls}`}
                        >
                          {getAgeCategory(ath.age)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">{ath.discipline}</td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="font-medium text-[#111315]">{ath.parentName}</div>
                      <div className="font-mono text-zinc-500" dir="ltr">
                        {ath.parentPhone}
                      </div>
                      {ath.parentUid ? (
                        <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>حساب مفعل</span>
                          {ath.parentEmail && (
                            <span className="font-mono text-zinc-500 font-normal" dir="ltr">
                              ({formatParentIdentifier(ath.parentEmail)})
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openCreateParentModal(ath)}
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 rounded-md transition-colors"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>إنشاء حساب دخول</span>
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums font-bold text-[#111315]">
                            {formatCurrencyEGP(ath.monthlyFee)}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                              dueInfo.status === 'due_today'
                                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                : dueInfo.status === 'overdue'
                                  ? 'bg-red-50 text-[#B91C1C] border-red-200'
                                  : dueInfo.status === 'paid'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : dueInfo.status === 'upcoming'
                                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                                      : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                            }`}
                          >
                            {dueInfo.shortLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={ath.subscriptionDate || ''}
                            disabled={updatingSubDateId === ath.id}
                            onChange={(e) => handleInlineSubDateChange(ath, e.target.value)}
                            aria-label={`تاريخ تسديد اشتراك ${ath.fullName}`}
                            className="px-2 py-1 text-[11px] font-mono bg-zinc-50 border border-zinc-300 rounded focus:outline-none focus:border-[#111315] disabled:opacity-50"
                          />
                          {dueInfo.hasDate && (
                            <span className="text-[10px] text-zinc-500">
                              (كل شهر يوم {dueInfo.dueDay})
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-600 max-w-xs">
                      {ath.medicalNotes}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCardAthleteModalId(ath.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-md transition-colors"
                          title={`عرض وتنزيل كارنيه ${ath.fullName}`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>كارنيه</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAthlete(ath);
                            setEditAge(String(ath.age));
                            setEditDisc(ath.discipline);
                            setEditFee(String(ath.monthlyFee));
                            setEditSubDate(ath.subscriptionDate || getTodayDateString());
                            setEditNotes(ath.medicalNotes);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold border border-zinc-300 hover:border-[#111315] rounded-md"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingAthlete(ath)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-md transition-colors"
                          title={`حذف اللاعب ${ath.fullName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SUBSCRIPTIONS & FEES */}
      {activeTab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#111315]">
                  حالة الاشتراكات لشهر {formatArabicMonth(selectedMonth)}
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  مسدد: {report.paidCount} · متبقي: {report.unpaidCount}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {outdatedFeeAthletesCount > 0 && (
                  <button
                    type="button"
                    disabled={syncingFees}
                    onClick={handleSyncDisciplineFees}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>
                      {syncingFees
                        ? 'جاري التحديث...'
                        : `تحديث الأسعار الجديدة (${outdatedFeeAthletesCount})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={sendingMonthlyReminder}
                  onClick={() => handleSendMonthlySubscriptionReminder(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>
                    {sendingMonthlyReminder ? 'جاري الإرسال...' : 'تذكير الاشتراك لكل أولياء الأمور'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={sendingMonthlyReminder || report.unpaidCount === 0}
                  onClick={() => handleSendMonthlySubscriptionReminder(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>تذكير غير المسددين فقط ({report.unpaidCount})</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">اللاعب</th>
                    <th className="py-3 px-4">ولي الأمر</th>
                    <th className="py-3 px-4">موعد التسديد الشهري</th>
                    <th className="py-3 px-4">القيمة المطلوبة</th>
                    <th className="py-3 px-4">المدفوع</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {report.summaries.map((row) => {
                    const ath = athletes.find((a) => a.id === row.athleteId);
                    const dueInfo = getSubscriptionDueInfo(ath?.subscriptionDate, row.isPaid);
                    const athMonthPays = monthPayments
                      .filter((p) => p.athleteId === row.athleteId)
                      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
                    const latestAthPay = athMonthPays[0] || null;
                    return (
                      <tr key={row.athleteId} className="hover:bg-zinc-50/70">
                        <td className="py-3.5 px-4 font-bold text-[#111315] whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{row.athleteName}</span>
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(row.age).badgeCls}`}
                            >
                              {getAgeCategory(row.age)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-zinc-600 whitespace-nowrap">
                          {row.parentName}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          {ath ? (
                            <div className="space-y-1">
                              <input
                                type="date"
                                value={ath.subscriptionDate || ''}
                                disabled={updatingSubDateId === ath.id}
                                onChange={(e) => handleInlineSubDateChange(ath, e.target.value)}
                                aria-label={`موعد اشتراك ${ath.fullName}`}
                                className="px-2 py-1 text-[11px] font-mono bg-zinc-50 border border-zinc-300 rounded focus:outline-none focus:border-[#111315] disabled:opacity-50"
                              />
                              <div>
                                <span
                                  className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border ${
                                    dueInfo.status === 'due_today'
                                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                      : dueInfo.status === 'overdue'
                                        ? 'bg-red-50 text-[#B91C1C] border-red-200'
                                        : dueInfo.status === 'paid'
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : dueInfo.status === 'upcoming'
                                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                                            : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                                  }`}
                                >
                                  {dueInfo.shortLabel}
                                </span>
                              </div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs">
                          <div>{formatCurrencyEGP(row.monthlyFee)}</div>
                          <div className="text-[10px] text-zinc-500">
                            نص شهر: {formatCurrencyEGP(Math.round(row.monthlyFee / 2))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-bold">
                          {formatCurrencyEGP(row.paidAmount)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {row.isPaid ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {row.planStatus === 'half' ? 'مسدد (نص شهر)' : 'مسدد (شهر كامل)'}
                                </span>
                              </span>
                            </div>
                          ) : row.paidAmount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                              <Wallet className="w-3.5 h-3.5" />
                              <span>مدفوع جزء</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C]">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>غير مسدد</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ath && (
                              <button
                                type="button"
                                onClick={() => openRecordPaymentModal(ath, 'full')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-md"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>{row.isPaid ? 'إضافة دفعة' : 'تسجيل دفع'}</span>
                              </button>
                            )}
                            {latestAthPay && (
                              <button
                                type="button"
                                onClick={() => openEditPaymentModal(latestAthPay)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>تعديل / إلغاء</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#111315]">إيصالات الشهر المسجلة</h3>
              <span className="text-xs text-zinc-500 tabular-nums">{monthPayments.length} إيصال</span>
            </div>
            {monthPayments.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                لا توجد مدفوعات مسجلة لهذا الشهر بعد.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 max-h-[560px] overflow-y-auto">
                {monthPayments.map((pay) => {
                  const ath = athletes.find((a) => a.id === pay.athleteId);
                  const isHalf = pay.planType === 'half';
                  const isConfirmingDel = confirmDeletePaymentId === pay.id;
                  return (
                    <div key={pay.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#111315]">
                              {ath?.fullName || 'لاعب'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                                isHalf
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {isHalf ? 'نص شهر' : 'شهر كامل'}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">
                            {pay.method} · {formatArabicDate(pay.paidAt)}
                          </div>
                          {pay.notes && (
                            <div className="text-[11px] text-zinc-600 mt-0.5">{pay.notes}</div>
                          )}
                        </div>
                        <div className="font-mono text-sm font-bold tabular-nums text-emerald-700 shrink-0">
                          {formatCurrencyEGP(pay.amount)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditPaymentModal(pay)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] border border-zinc-200 rounded"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>تعديل السداد</span>
                        </button>

                        {!isConfirmingDel ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePaymentId(pay.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>إلغاء / حذف</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                            <span className="text-[10px] font-bold text-[#B91C1C]">تأكيد؟</span>
                            <button
                              type="button"
                              disabled={deletingPaymentId === pay.id}
                              onClick={() => handleDeletePayment(pay)}
                              className="px-2 py-0.5 text-[10px] font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded disabled:opacity-50"
                            >
                              {deletingPaymentId === pay.id ? 'جاري...' : 'نعم، احذف'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePaymentId(null)}
                              className="px-1.5 py-0.5 text-[10px] text-zinc-600 hover:text-[#111315]"
                            >
                              تراجع
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: END OF MONTH AGGREGATION REPORT */}
      {activeTab === 'monthly_report' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#111315]">
                التقرير التجميعي لنهاية الشهر — {formatArabicMonth(selectedMonth)}
              </h2>
              <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                <span>إجمالي مرات الحضور: {report.totalPresentRecords}</span>
                <span aria-hidden="true">·</span>
                <span>إجمالي مرات الغياب: {report.totalAbsentRecords}</span>
                <span aria-hidden="true">·</span>
                <span>الإيراد المحصل: {formatCurrencyEGP(report.totalRevenue)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                {(
                  [
                    ['all', 'الكل'],
                    ['regular', 'المنتظمون'],
                    ['high_absence', 'لديهم غياب'],
                    ['unpaid', 'غير مسددين'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReportFilter(key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      reportFilter === key
                        ? 'bg-white text-[#111315] shadow-sm'
                        : 'text-zinc-600 hover:text-[#111315]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={exportMonthlyCsv}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-white rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#D4A843]" />
                <span>تصدير التقرير CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-4">اللاعب</th>
                  <th className="py-3 px-4">ولي الأمر</th>
                  <th className="py-3 px-4">التدريب</th>
                  <th className="py-3 px-4">أيام الحضور</th>
                  <th className="py-3 px-4">أيام الغياب</th>
                  <th className="py-3 px-4">نسبة الالتزام</th>
                  <th className="py-3 px-4">الاشتراك</th>
                  <th className="py-3 px-4">آخر حضور</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filteredReportSummaries.map((row) => (
                  <tr key={row.athleteId} className="hover:bg-zinc-50/70">
                    <td className="py-3.5 px-4 font-bold text-[#111315] whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{row.athleteName}</span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(row.age).badgeCls}`}
                        >
                          {getAgeCategory(row.age)} · {row.age} سنة
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-600 whitespace-nowrap">
                      {row.parentName} · <span className="font-mono">{row.parentPhone}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-700 whitespace-nowrap">
                      {row.discipline}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-emerald-700">
                      {row.presentDays}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-[#B91C1C]">
                      {row.absentDays}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#111315]">
                      {row.attendanceRate}%
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {row.isPaid ? (
                        <span className="font-bold text-emerald-700 tabular-nums">
                          مسدد ({formatCurrencyEGP(row.paidAmount)})
                        </span>
                      ) : (
                        <span className="font-bold text-[#B91C1C] tabular-nums">
                          غير مسدد ({formatCurrencyEGP(row.monthlyFee)})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 whitespace-nowrap">
                      {row.lastCheckIn ? formatArabicDate(row.lastCheckIn) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ALL REGISTERED PARENTS DIRECTORY */}
      {activeTab === 'parents' && (
        <div className="space-y-6">
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-zinc-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#111315]">
                  دليل حسابات أولياء الأمور المسجلين ({parents.length})
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  جميع بيانات أولياء الأمور المسجلين في التطبيق مع أرقام الهواتف والأبناء المرتبطين بكل حساب.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[230px]">
                  <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={parentSearchQuery}
                    onChange={(e) => setParentSearchQuery(e.target.value)}
                    placeholder="بحث باسم ولي الأمر أو الهاتف أو الابن..."
                    className="w-full pr-9 pl-3 py-2 text-xs bg-zinc-50 border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                  />
                </div>
                <button
                  type="button"
                  onClick={exportParentsCsv}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-white rounded-lg whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4A843]" />
                  <span>تصدير CSV</span>
                </button>
              </div>
            </div>

            {parentsWithChildren.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                لا يوجد حسابات أولياء أمور مطابقة للبحث حالياً.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                    <tr>
                      <th className="py-3 px-4">ولي الأمر</th>
                      <th className="py-3 px-4">رقم الهاتف والتواصل</th>
                      <th className="py-3 px-4">بيانات الحساب والدخول</th>
                      <th className="py-3 px-4">الأبناء المسجلون وحالة الاشتراك</th>
                      <th className="py-3 px-4">تاريخ التسجيل</th>
                      <th className="py-3 px-4">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {parentsWithChildren.map(({ parent: p, children }) => {
                      const isPasswordAcct = p.email
                        .toLowerCase()
                        .endsWith(PARENT_SYNTHETIC_DOMAIN);
                      const firstChild = children[0];
                      return (
                        <tr key={p.uid} className="hover:bg-zinc-50/70 align-top">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openVisitParentProfile(p)}
                              className="text-right font-bold text-[#111315] hover:text-[#1E3A8A] hover:underline underline-offset-2 transition-colors"
                            >
                              {p.fullName}
                            </button>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[11px] text-zinc-400 font-mono">
                                {p.uid.slice(0, 10)}...
                              </span>
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 rounded">
                                {children.length === 0
                                  ? 'بدون كروت'
                                  : children.length === 1
                                    ? 'كارت واحد'
                                    : `${children.length} كروت`}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-[#111315]" dir="ltr">
                              {p.phone}
                            </div>
                            <div className="flex items-center gap-2 mt-1.5">
                              <a
                                href={`tel:${p.phone}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] rounded border border-zinc-200"
                              >
                                <Phone className="w-3 h-3" />
                                <span>اتصال</span>
                              </a>
                              <a
                                href={buildParentWhatsAppHref(p.phone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded border border-emerald-200"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>واتساب</span>
                              </a>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                                isPasswordAcct
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-zinc-100 text-zinc-800 border-zinc-200'
                              }`}
                            >
                              {isPasswordAcct ? 'حساب يوزر وباسورد' : 'حساب Google'}
                            </span>
                            <div className="font-mono text-xs text-[#111315] font-semibold mt-1" dir="ltr">
                              {(p.loginUsername || '').trim() || formatParentIdentifier(p.email)}
                            </div>
                            {p.loginPasswordNote ? (
                              <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                                <span className="text-zinc-500">كلمة المرور:</span>
                                <span className="font-mono font-bold text-[#B91C1C]" dir="ltr">
                                  {revealedParentUids[p.uid] ? p.loginPasswordNote : '••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedParentUids((prev) => ({
                                      ...prev,
                                      [p.uid]: !prev[p.uid],
                                    }))
                                  }
                                  className="p-0.5 text-zinc-500 hover:text-[#111315]"
                                  aria-label={
                                    revealedParentUids[p.uid] ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                                  }
                                >
                                  {revealedParentUids[p.uid] ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const userLabel =
                                      (p.loginUsername || '').trim() ||
                                      formatParentIdentifier(p.email);
                                    const text = `بيانات دخول ولي الأمر — أكاديمية البوب:\nاليوزر: ${userLabel}\nكلمة المرور: ${p.loginPasswordNote}`;
                                    try {
                                      await navigator.clipboard.writeText(text);
                                      setCopiedParentUid(p.uid);
                                      setTimeout(
                                        () =>
                                          setCopiedParentUid((cur) => (cur === p.uid ? null : cur)),
                                        2200
                                      );
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="p-0.5 text-zinc-500 hover:text-emerald-700"
                                  title="نسخ بيانات النوتة"
                                >
                                  {copiedParentUid === p.uid ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <div className="text-[11px] text-amber-800 mt-1">
                                نوتة كلمة المرور غير مكتوبة بعد
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {children.length === 0 ? (
                              <span className="text-xs text-zinc-400">
                                لم يتم ربط أبناء بعد
                              </span>
                            ) : (
                              <div className="space-y-1.5">
                                {children.map((child) => (
                                  <div
                                    key={child.id}
                                    className="text-xs flex flex-wrap items-center gap-2"
                                  >
                                    <span className="font-bold text-[#111315]">
                                      {child.fullName}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(child.age).badgeCls}`}
                                    >
                                      {getAgeCategory(child.age)} ({child.age} سنة)
                                    </span>
                                    <span className="text-zinc-500">({child.discipline})</span>
                                    {paidAthleteIds.has(child.id) ? (
                                      <span className="text-[11px] font-semibold text-emerald-700">
                                        · مسدد
                                      </span>
                                    ) : (
                                      <span className="text-[11px] font-semibold text-[#B91C1C]">
                                        · غير مسدد
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 whitespace-nowrap">
                            {p.createdAtIso ? formatArabicDate(p.createdAtIso) : '—'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openVisitParentProfile(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-md transition-colors"
                                title={`زيارة الملف الشخصي وكروت اللاعبين لحساب ${p.fullName}`}
                              >
                                <UserCheck className="w-3.5 h-3.5 text-[#F3D078]" />
                                <span>زيارة الملف الشخصي</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditParentNoteModal(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-md"
                              >
                                <StickyNote className="w-3.5 h-3.5" />
                                <span>{p.loginPasswordNote ? 'تعديل النوتة' : 'كتابة نوتة الدخول'}</span>
                              </button>
                              {firstChild && (
                                <button
                                  type="button"
                                  onClick={() => setNotifyAthlete(firstChild)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-md"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>إرسال إشعار</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDeleteParentModal(p, children)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-md transition-colors"
                                title={`حذف حساب ${p.fullName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف الحساب</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {unlinkedCoachAthletes.length > 0 && (
            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#111315]">
                    أولياء أمور مضافون في جدول اللاعبين بدون حساب دخول ({unlinkedCoachAthletes.length})
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    هؤلاء اللاعبون تم تسجيل بياناتهم بواسطة المدرب ولم يفعّل أولياء أمورهم حساب دخول بعد.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-zinc-200">
                {unlinkedCoachAthletes.map((ath) => (
                  <div
                    key={ath.id}
                    className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#111315]">{ath.parentName}</span>
                      <span className="mx-2 text-zinc-300">·</span>
                      <span className="font-mono text-zinc-600" dir="ltr">
                        {ath.parentPhone}
                      </span>
                      <span className="mx-2 text-zinc-300">·</span>
                      <span className="text-zinc-600 inline-flex flex-wrap items-center gap-1.5">
                        <span>
                          اللاعب: {ath.fullName} ({ath.discipline})
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold border rounded ${getAgeCategoryMeta(ath.age).badgeCls}`}
                        >
                          {getAgeCategory(ath.age)} · {ath.age} سنة
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateParentModal(ath)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 rounded-md"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>إنشاء حساب دخول لولي الأمر</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {revokedAccounts.length > 0 && (
            <div className="bg-white border border-red-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-red-100 bg-red-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldOff className="w-4 h-4 text-[#B91C1C]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#111315]">
                      الحسابات المحذوفة والممنوعة من الدخول ({revokedAccounts.length})
                    </h3>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      هذه الحسابات تم حذفها وإيقاف دخولها للمنصة. يمكنك السماح لأي حساب بإعادة التسجيل عند الحاجة.
                    </p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-zinc-200">
                {revokedAccounts.map((rev) => (
                  <div
                    key={rev.uid}
                    className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#111315]">{rev.fullName}</span>
                        {rev.email && (
                          <span className="font-mono text-zinc-600" dir="ltr">
                            {formatParentIdentifier(rev.email)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {rev.reason}
                        {rev.revokedAtIso ? ` · ${formatArabicDate(rev.revokedAtIso)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={restoringUid === rev.uid}
                      onClick={() => handleRestoreRevokedAccount(rev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] border border-zinc-300 rounded-md transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {restoringUid === rev.uid ? 'جاري التحديث...' : 'السماح بإعادة التسجيل'}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: INCOMING MESSAGES FROM PARENTS */}
      {activeTab === 'parent_messages' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#111315]">
                رسائل واستفسارات أولياء الأمور ({parentMessages.length})
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                جميع الرسائل الواردة من أولياء الأمور مع إمكانية الرد المباشر ليصلهم فوراً داخل التطبيق.
              </p>
            </div>
            <div className="inline-flex p-1 bg-zinc-100 rounded-lg border border-zinc-200">
              {(
                [
                  ['all', `الكل (${parentMessages.length})`],
                  ['unread', `غير مقروءة (${unreadParentMessagesCount})`],
                  ['replied', 'تم الرد'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMessageFilter(key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    messageFilter === key
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-zinc-600 hover:text-[#111315]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredParentMessages.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              لا توجد رسائل من أولياء الأمور في هذا القسم حالياً.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {filteredParentMessages.map((msg) => {
                const draft = replyDrafts[msg.id] ?? '';
                const isReplying = replyingMsgId === msg.id;
                const isMarking = markingMsgId === msg.id;
                const isDeleting = deletingMsgId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`p-5 space-y-3 ${
                      msg.readByCoach ? 'bg-white' : 'bg-[#FFFDF5]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#111315]">
                            {msg.parentName}
                          </span>
                          <span className="text-xs text-zinc-500">· {msg.athleteName}</span>
                          {!msg.readByCoach && (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#B91C1C] text-white rounded">
                              رسالة جديدة
                            </span>
                          )}
                          {msg.coachReply && (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                              تم الرد
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 mt-1">
                          <span className="font-mono" dir="ltr">
                            {msg.parentPhone}
                          </span>
                          <a
                            href={buildParentWhatsAppHref(msg.parentPhone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-700 font-semibold hover:underline inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>واتساب</span>
                          </a>
                          <span>
                            {msg.createdAtIso
                              ? `${formatArabicDate(msg.createdAtIso)} · ${formatArabicTime(msg.createdAtIso)}`
                              : 'الآن'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!msg.readByCoach && (
                          <button
                            type="button"
                            disabled={isMarking}
                            onClick={() => handleMarkMessageRead(msg.id)}
                            className="px-3 py-1.5 text-xs font-semibold border border-zinc-300 hover:border-[#111315] text-[#111315] rounded-md disabled:opacity-50"
                          >
                            {isMarking ? 'جاري...' : 'تحديد كمقروء'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-md disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>

                    <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3.5 space-y-1">
                      <div className="text-xs font-bold text-[#111315]">{msg.subject}</div>
                      <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                        {msg.message}
                      </p>
                    </div>

                    {msg.coachReply && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-900">
                          <span>ردك المرسل لولي الأمر:</span>
                          {msg.repliedAt && (
                            <span className="font-mono font-normal">
                              {formatArabicDate(msg.repliedAt)} · {formatArabicTime(msg.repliedAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-emerald-950 leading-relaxed">{msg.coachReply}</p>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                        }
                        placeholder={
                          msg.coachReply
                            ? 'تعديل الرد أو إرسال رد جديد لولي الأمر...'
                            : 'اكتب ردك لولي الأمر هنا (سيصله إشعار فوري)...'
                        }
                        className="flex-1 px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                      />
                      <button
                        type="button"
                        disabled={isReplying || !draft.trim()}
                        onClick={() => handleSendReply(msg)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isReplying ? 'جاري الإرسال...' : 'إرسال الرد لولي الأمر'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: PUBLIC REGISTRATION REQUESTS */}
      {activeTab === 'requests' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#111315]">
                طلبات التسجيل الواردة من المنصة ({registrationRequests.length})
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                راجع طلبات الالتحاق الجديدة واقبل اللاعب لإضافته مباشرة إلى قائمة الأكاديمية أو تواصل مع ولي الأمر عبر واتساب.
              </p>
            </div>
            <div className="inline-flex flex-wrap p-1 bg-zinc-100 rounded-lg border border-zinc-200">
              {(
                [
                  ['all', `الكل (${registrationRequests.length})`],
                  ['pending', `قيد المراجعة (${pendingRequestsCount})`],
                  ['contacted', 'تم التواصل'],
                  ['approved', 'مقبول'],
                  ['rejected', 'مؤجل / مرفوض'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRequestFilter(key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    requestFilter === key
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-zinc-600 hover:text-[#111315]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRegistrationRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              لا توجد طلبات تسجيل في هذا القسم حالياً.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {filteredRegistrationRequests.map((req) => {
                const isBusy = busyRequestId === req.id;
                const isDeleting = deletingRequestId === req.id;
                const noteVal = requestNoteDrafts[req.id] ?? req.coachNote;
                const statusBadge =
                  req.status === 'approved'
                    ? { label: 'تم القبول والإضافة', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                    : req.status === 'contacted'
                      ? { label: 'تم التواصل', cls: 'bg-sky-50 text-sky-800 border-sky-200' }
                      : req.status === 'rejected'
                        ? { label: 'مؤجل / مرفوض', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300' }
                        : { label: 'طلب جديد', cls: 'bg-amber-50 text-amber-900 border-amber-200' };

                const waInvite = buildParentWhatsAppHref(
                  req.parentPhone,
                  `السلام عليكم أستاذ ${req.parentName}، معكم كابتن باهر مراد من أكاديمية البوب للفنون القتالية بخصوص طلب تسجيل اللاعب (${req.athleteName}) في تدريب ${req.discipline}.`
                );

                return (
                  <div
                    key={req.id}
                    className={`p-5 space-y-4 ${
                      req.status === 'pending' ? 'bg-[#FFFDF5]' : 'bg-white'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-[#111315]">
                            {req.athleteName}
                          </span>
                          <span className="text-xs text-zinc-500 tabular-nums">
                            ({req.age} سنة)
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(req.age).badgeCls}`}
                          >
                            {getAgeCategory(req.age)}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-semibold bg-zinc-100 text-[#111315] border border-zinc-200 rounded">
                            {req.discipline}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold border rounded ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
                          <span>
                            ولي الأمر: <strong className="text-[#111315]">{req.parentName}</strong>
                          </span>
                          <a
                            href={`tel:${req.parentPhone}`}
                            dir="ltr"
                            className="inline-flex items-center gap-1 font-mono text-[#111315] hover:text-[#B91C1C]"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{req.parentPhone}</span>
                          </a>
                          <a
                            href={waInvite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#15803D] hover:bg-[#166534] text-white font-semibold rounded-md transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب ولي الأمر</span>
                          </a>
                          {req.createdAtIso && (
                            <span className="text-zinc-400">
                              {formatArabicDate(req.createdAtIso)} · {formatArabicTime(req.createdAtIso)}
                            </span>
                          )}
                        </div>

                        {req.notes && (
                          <div className="text-xs text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2">
                            <span className="font-semibold text-zinc-500">ملاحظات ولي الأمر: </span>
                            {req.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {req.status !== 'approved' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApproveRequest(req, false)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isBusy ? 'جاري التنفيذ...' : 'قبول وإضافة اللاعب'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApproveRequest(req, true)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg transition-colors disabled:opacity-50"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>قبول + إنشاء حساب دخول</span>
                            </button>
                          </>
                        )}
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateRequestStatus(req, 'contacted')}
                            className="px-3 py-2 text-xs font-semibold border border-zinc-300 hover:border-[#111315] text-[#111315] rounded-lg disabled:opacity-50"
                          >
                            تم التواصل
                          </button>
                        )}
                        {req.status !== 'approved' && req.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateRequestStatus(req, 'rejected')}
                            className="px-3 py-2 text-xs font-semibold border border-zinc-300 hover:border-red-300 text-zinc-600 hover:text-[#B91C1C] rounded-lg disabled:opacity-50"
                          >
                            تأجيل / رفض
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteRequest(req.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-lg disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setRequestNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="ملاحظة داخلية للمدرب على الطلب (مثال: تم الاتفاق على حضور أول حصة الإثنين الساعة 5)..."
                        className="flex-1 px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateRequestStatus(req, req.status)}
                        className="px-4 py-2 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] border border-zinc-300 rounded-lg whitespace-nowrap disabled:opacity-50"
                      >
                        حفظ الملاحظة
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 8: PHOTO CATALOG (AUTO COACH UPLOAD + PARENT SUBMISSIONS APPROVAL) */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Assistant Coaches Management (Catalog-Only Permissions) */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 bg-zinc-50 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#111315] border border-[#D4A843]/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#D4A843]" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#111315]">
                    حسابات المدربين (صلاحية الكتالوج فقط) ({assistantCoaches.length})
                  </h2>
                  <p className="text-[11px] text-zinc-600 mt-0.5">
                    المدرب يقدر يراجع صور الكتالوج ويوافق عليها أو يرفضها فقط — ممنوع تماماً من رؤية عدد اللعيبة أو الاشتراكات أو بيانات أي لاعب.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssistantFormError('');
                  setCreatedAssistantResult(null);
                  setShowAddAssistant(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#111315] hover:bg-zinc-800 text-[#D4A843] text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إنشاء حساب مدرب</span>
              </button>
            </div>

            {assistantCoaches.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                لا يوجد حسابات مدربين حالياً. اضغط «إنشاء حساب مدرب» لإنشاء حساب بصلاحية الكتالوج فقط.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {assistantCoaches.map((assistant) => {
                  const loginId = assistant.loginUsername || assistant.email;
                  const assistantCardCode = getAssistantCoachCardCode(assistant);
                  const assistantSpec =
                    assistant.specialty?.trim() || 'كيك بوكسينج · كونغ فو · ملاكمة · MMA';
                  const shareText = `مرحباً كابتن ${assistant.fullName}\nتم إنشاء حسابك كمدرب في أكاديمية البوب (صلاحية مراجعة وقبول الكتالوج فقط):\nرقم الكارنيه: ${assistantCardCode}\nرابط الدخول: ${window.location.origin}\nمن خانة «دخول المدرب»:\nاسم المستخدم: ${loginId}\nكلمة المرور: ${assistant.loginPasswordNote || '(كما أُرسلت لك)'}`;
                  const waHref = buildParentWhatsAppHref(assistant.phone, shareText);
                  const isConfirming = confirmDeleteAssistantUid === assistant.uid;
                  const isDeleting = deletingAssistantUid === assistant.uid;

                  return (
                    <div
                      key={assistant.uid}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingAssistantUid(assistant.uid);
                            setEditAssistantName(assistant.fullName);
                            setEditAssistantPhone(assistant.phone);
                            setEditAssistantSpecialty(assistantSpec);
                            setEditAssistantCardCode(assistantCardCode);
                            setAssistantProfileError('');
                          }}
                          className="w-12 h-14 rounded-lg bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center shrink-0 hover:border-[#1E3A8A] transition-colors"
                          title="فتح الملف الشخصي والكارنيه"
                        >
                          {assistant.photoUrl ? (
                            <img
                              src={assistant.photoUrl}
                              alt={assistant.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserRound className="w-5 h-5 text-slate-500" />
                          )}
                        </button>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#111315]">
                              {assistant.fullName}
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300 rounded" dir="ltr">
                              {assistantCardCode}
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 rounded">
                              كتالوج فقط (قبول / رفض)
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-600 truncate">
                            التخصص: <span className="font-semibold text-[#111315]">{assistantSpec}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                            <span className="font-mono" dir="ltr">
                              {assistant.phone}
                            </span>
                            <span>
                              المستخدم:{' '}
                              <span className="font-mono font-bold text-[#111315]" dir="ltr">
                                {loginId}
                              </span>
                            </span>
                            {assistant.loginPasswordNote && (
                              <span>
                                كلمة المرور:{' '}
                                <span className="font-mono font-bold text-[#111315]" dir="ltr">
                                  {assistant.loginPasswordNote}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setViewingAssistantUid(assistant.uid);
                            setEditAssistantName(assistant.fullName);
                            setEditAssistantPhone(assistant.phone);
                            setEditAssistantSpecialty(assistantSpec);
                            setEditAssistantCardCode(assistantCardCode);
                            setAssistantProfileError('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-lg"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>الملف الشخصي والكارنيه</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(shareText);
                              setCopiedAssistantKey(assistant.uid);
                              window.setTimeout(() => setCopiedAssistantKey(null), 2000);
                            } catch {
                              setActionMessage('تعذر النسخ التلقائي. يمكنك تحديد البيانات ونسخها يدوياً.');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] border border-zinc-300 rounded-lg"
                        >
                          {copiedAssistantKey === assistant.uid ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>نسخ البيانات</span>
                            </>
                          )}
                        </button>
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>إرسال واتساب</span>
                        </a>
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={async () => {
                                setDeletingAssistantUid(assistant.uid);
                                setError('');
                                try {
                                  await coachDeleteAssistantCoachAccount(assistant);
                                  setConfirmDeleteAssistantUid(null);
                                  setActionMessage(
                                    `تم إيقاف وحذف حساب المدرب «${assistant.fullName}» فوراً.`
                                  );
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر حذف حساب المدرب.'
                                  );
                                } finally {
                                  setDeletingAssistantUid(null);
                                }
                              }}
                              className="px-3 py-1.5 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg disabled:opacity-50"
                            >
                              {isDeleting ? 'جاري الإيقاف...' : 'تأكيد الإيقاف'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAssistantUid(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold bg-zinc-100 border border-zinc-300 text-zinc-700 rounded-lg"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAssistantUid(assistant.uid)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-red-50 hover:bg-red-100 text-[#B91C1C] border border-red-200 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>إيقاف الحساب</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Direct Automatic Coach Photo Upload Card */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#111315] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ImagePlus className="w-5 h-5 text-[#D4A843]" />
                <div>
                  <h2 className="text-sm font-bold">إضافة صور للكتالوج تلقائياً من التطبيق</h2>
                  <p className="text-[11px] text-zinc-400">
                    اختر صورة أو عدة صور من هاتفك أو جهازك ليتم ضغطها ونشرها مباشرة في كتالوج الصفحة الرئيسية
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#D4A843]">نشر فوري وتلقائي</span>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  التصنيف في الكتالوج
                </label>
                <select
                  value={coachPhotoCategory}
                  onChange={(e) => setCoachPhotoCategory(e.target.value as CatalogCategory)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                >
                  {COACH_PHOTO_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  عنوان الصورة (اختياري)
                </label>
                <input
                  type="text"
                  value={coachPhotoTitle}
                  onChange={(e) => setCoachPhotoTitle(e.target.value)}
                  placeholder="مثال: تتويج أبطال الجمعة"
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  وصف مختصر (اختياري)
                </label>
                <input
                  type="text"
                  value={coachPhotoCaption}
                  onChange={(e) => setCoachPhotoCaption(e.target.value)}
                  placeholder="مثال: تدريب كيك بوكسينج بمقر ميت غمر"
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="w-full cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold rounded-lg transition-colors">
                  <Camera className="w-4 h-4" />
                  <span>
                    {coachPhotoUploading
                      ? 'جاري الضبط والنشر...'
                      : 'اختر صورة/صور للنشر التلقائي'}
                  </span>
                  <input
                    ref={coachPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={coachPhotoUploading}
                    onChange={handleCoachAutoUploadPhotos}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Pending & Published Dynamic Photos Review List */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#111315]">
                  صور الكتالوج ومشاركات أولياء الأمور ({catalogPhotos.length})
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  لا تظهر صور أولياء الأمور في الكتالوج العام إلا بعد ضغطك على «موافقة ونشر في الكتالوج».
                </p>
              </div>

              <div className="inline-flex flex-wrap p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                {(
                  [
                    ['all', `الكل (${catalogPhotos.length})`],
                    ['pending', `بانتظار الموافقة (${pendingPhotosCount})`],
                    ['approved', 'منشورة بالكتالوج'],
                    ['rejected', 'مرفوضة'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCatalogFilter(key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      catalogFilter === key
                        ? 'bg-white text-[#111315] shadow-sm'
                        : 'text-zinc-600 hover:text-[#111315]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCatalogPhotos.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500">
                لا توجد صور مضافة أو مرسلة في هذا القسم حالياً.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {filteredCatalogPhotos.map((photo) => {
                  const isBusy = busyPhotoId === photo.id;
                  const noteDraft = photoNoteDrafts[photo.id] ?? photo.coachNote;
                  const statusBadge =
                    photo.status === 'approved'
                      ? { label: 'منشورة بالكتالوج', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
                      : photo.status === 'rejected'
                        ? { label: 'مرفوضة', cls: 'bg-red-50 text-red-800 border-red-200' }
                        : { label: 'بانتظار موافقتك', cls: 'bg-amber-50 text-amber-900 border-amber-300' };

                  return (
                    <div
                      key={photo.id}
                      className={`p-5 flex flex-col lg:flex-row gap-4 items-start ${
                        photo.status === 'pending' ? 'bg-[#FFFDF5]' : 'bg-white'
                      }`}
                    >
                      <img
                        src={photo.imageUrl}
                        alt={photo.title}
                        className="w-full lg:w-44 h-36 object-cover rounded-lg border border-zinc-200 shrink-0 bg-zinc-900"
                      />

                      <div className="flex-1 min-w-0 space-y-2.5 w-full">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#111315]">
                              {photo.title}
                            </span>
                            <span className="px-2 py-0.5 text-[11px] font-semibold bg-zinc-100 text-zinc-700 border border-zinc-200 rounded">
                              {COACH_PHOTO_CATEGORIES.find((c) => c.value === photo.category)?.label || photo.category}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold border rounded ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>

                          <span className="text-[11px] text-zinc-500">
                            {photo.submittedByRole === 'coach'
                              ? 'مضافة من المدرب'
                              : `مرسلة من ولي الأمر: ${photo.submittedByName}${photo.athleteName ? ` (${photo.athleteName})` : ''}`}
                          </span>
                        </div>

                        {photo.caption && (
                          <p className="text-xs text-zinc-600 leading-relaxed">{photo.caption}</p>
                        )}

                        {photo.submittedByRole === 'parent' && (
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) =>
                              setPhotoNoteDrafts((prev) => ({ ...prev, [photo.id]: e.target.value }))
                            }
                            placeholder="ملاحظة اختيارية لولي الأمر عند الموافقة أو الرفض..."
                            className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                          />
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {photo.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewCatalogPhoto(photo, 'approved')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isBusy ? 'جاري التنفيذ...' : 'موافقة ونشر في الكتالوج'}</span>
                            </button>
                          )}

                          {photo.status !== 'rejected' && photo.submittedByRole === 'parent' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewCatalogPhoto(photo, 'rejected')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-zinc-300 hover:border-red-300 text-zinc-700 hover:text-[#B91C1C] rounded-lg disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>رفض / إخفاء</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteCatalogPhoto(photo)}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-lg disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف نهائي</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 9: ACADEMY LINK VISITS TRACKER */}
      {activeTab === 'visits' && (
        <div className="space-y-6">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">زيارات الرابط اليوم ({getTodayDateString()})</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {todayVisitsCount}
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                يُحدَّث فورياً عند فتح أي شخص للرابط
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">إجمالي الزيارات المسجلة</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#111315] mt-1">
                {linkVisits.length}
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                منهم {mobileVisitsCount} من الهاتف/التابلت
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">أجهزة فريدة / عودة زوار</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#A17415] mt-1">
                {uniqueDevicesCount} جهاز · {repeatVisitsCount} متكرر
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                يميز الزائر العائد لنفس الجهاز تلقائياً
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs text-zinc-500">روابط مخصصة ودعوات</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#111315] mt-1">
                {refTaggedVisitsCount} مخصص · {inviteVisitsCount} دعوة
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                تتبع من أرسلت لهم الرابط باسمهم
              </div>
            </div>
          </div>

          {/* Custom Named Tracking Link Builder */}
          <div className="bg-[#FFFDF7] border border-[#D4A843]/50 rounded-xl p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#111315] flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#A17415]" />
                  <span>إنشاء رابط تتبع مخصص باسم الشخص (لمعرفة من فتحه فوراً)</span>
                </h3>
                <p className="text-xs text-zinc-600 mt-1">
                  قبل إرسال الرابط لأي شخص على واتساب أو فيسبوك اكتب اسمه هنا وانسخ الرابط؛ وبمجرد أن يفتحه سيظهر اسمه مع مدينته وشبكته وجهازه في السجل والإشعارات.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={100}
                  value={customRefTag}
                  onChange={(e) => setCustomRefTag(e.target.value)}
                  placeholder="مثال: ولي أمر يوسف / إعلان فيسبوك"
                  className="w-64 max-w-full px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
                <button
                  type="button"
                  onClick={handleCopyCustomRefLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedCustomRefLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCustomRefLink ? 'تم نسخ الرابط المخصص' : 'نسخ رابط مخصص بالاسم'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Controls & Live Log Table */}
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#111315] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#A17415]" />
                  <span>سجل زيارات رابط الأكاديمية المفصل</span>
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  يعرض الاسم المحتمل أو الرابط المخصص، المدينة وشبكة الإنترنت، موديل الجهاز ونظام التشغيل والمتصفح، وحجم الشاشة وتكرار الزيارات.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={savingVisitSetting}
                  onClick={handleToggleVisitPush}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap disabled:opacity-50 ${
                    notifyCoachOnVisit
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-zinc-100 text-zinc-700 border-zinc-300 hover:bg-zinc-200'
                  }`}
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>
                    {notifyCoachOnVisit
                      ? 'إشعار الزيارات الفوري: مفعّل'
                      : 'إشعار الزيارات الفوري: متوقف'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyAcademyShareLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedAcademyLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedAcademyLink ? 'تم نسخ الرابط' : 'نسخ الرابط العام'}</span>
                </button>

                {linkVisits.length > 0 && !confirmClearVisits && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearVisits(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح السجل</span>
                  </button>
                )}

                {confirmClearVisits && (
                  <div className="inline-flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
                    <span className="text-xs font-semibold text-[#B91C1C]">تأكيد مسح الكل؟</span>
                    <button
                      type="button"
                      disabled={clearingVisits}
                      onClick={handleClearAllVisits}
                      className="px-2.5 py-1 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-md disabled:opacity-50"
                    >
                      {clearingVisits ? 'جاري...' : 'نعم، امسح'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearVisits(false)}
                      className="px-2 py-1 text-xs text-zinc-600 hover:text-[#111315]"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-b border-zinc-200 bg-zinc-50/70 flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', `الكل (${linkVisits.length})`],
                  ['today', `اليوم (${todayVisitsCount})`],
                  ['parent', 'أولياء أمور مسجلون'],
                  ['ref_link', `روابط مخصصة (${refTaggedVisitsCount})`],
                  ['invite_link', 'روابط الدعوة'],
                  ['repeat', `زوار متكررون (${repeatVisitsCount})`],
                  ['anonymous', 'زوار جدد'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVisitFilter(key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    visitFilter === key
                      ? 'bg-[#111315] text-white'
                      : 'bg-white border border-zinc-200 text-zinc-700 hover:text-[#111315]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredLinkVisits.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500">
                لا توجد زيارات مسجلة في هذا التصنيف حتى الآن. شارك رابط الأكاديمية أو أنشئ رابطاً مخصصاً بالاسم وسيظهر كل من يفتحه مباشرة.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200">
                    <tr>
                      <th className="py-3 px-4">الزائر والهوية</th>
                      <th className="py-3 px-4">الموقع والشبكة</th>
                      <th className="py-3 px-4">الجهاز والمتصفح</th>
                      <th className="py-3 px-4">المصدر والرابط</th>
                      <th className="py-3 px-4">التاريخ والوقت</th>
                      <th className="py-3 px-4">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {filteredLinkVisits.map((visit) => {
                      const isToday = visit.date === getTodayDateString();
                      const tokenHits = visit.visitorToken
                        ? visitTokenCounts.get(visit.visitorToken) || 1
                        : 1;
                      const effectiveVisitNum = Math.max(visit.visitNumber || 1, tokenHits);
                      const badge =
                        visit.visitorType === 'parent'
                          ? {
                              label: 'ولي أمر مسجل',
                              cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                            }
                          : visit.visitorType === 'invite_link'
                            ? {
                                label: 'رابط دعوة خاص',
                                cls: 'bg-amber-50 text-amber-900 border-amber-200',
                              }
                            : visit.refTag
                              ? {
                                  label: 'رابط مخصص',
                                  cls: 'bg-purple-50 text-purple-900 border-purple-200',
                                }
                              : {
                                  label: 'زائر جديد',
                                  cls: 'bg-sky-50 text-sky-900 border-sky-200',
                                };

                      const locationText = [visit.visitorCity, visit.visitorCountry]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <tr key={visit.id} className={isToday ? 'bg-[#FFFDF5]' : 'hover:bg-zinc-50/70'}>
                          <td className="py-3.5 px-4 align-top min-w-[220px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-bold border rounded ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              {effectiveVisitNum > 1 && (
                                <span className="px-2 py-0.5 text-[10px] font-bold border rounded bg-amber-50 text-amber-900 border-amber-300 tabular-nums">
                                  زيارة #{effectiveVisitNum}
                                </span>
                              )}
                            </div>
                            <div className="font-bold text-[#111315] mt-1">
                              {visit.visitorType === 'invite_link' && visit.invitedUsername
                                ? `دعوة: ${visit.invitedUsername}`
                                : visit.refTag && visit.visitorType !== 'parent'
                                  ? `رابط: ${visit.refTag}`
                                  : visit.visitorName}
                            </div>
                            {visit.refTag && visit.visitorType === 'parent' && (
                              <div className="text-[11px] text-purple-800 font-medium mt-0.5">
                                عبر رابط: {visit.refTag}
                              </div>
                            )}
                            {visit.rememberedIdentity && visit.visitorType !== 'parent' && (
                              <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 mt-1.5">
                                تم التعرف على الجهاز: {visit.rememberedIdentity}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-xs text-zinc-700 min-w-[180px]">
                            <div className="flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#B91C1C] mt-0.5 shrink-0" />
                              <span className="font-semibold text-[#111315]">
                                {locationText || 'موقع غير محدد'}
                              </span>
                            </div>
                            {visit.visitorIsp && (
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-600 mt-1">
                                <Wifi className="w-3 h-3 text-zinc-400 shrink-0" />
                                <span>{visit.visitorIsp}</span>
                              </div>
                            )}
                            {visit.visitorIp && (
                              <div className="text-[11px] font-mono text-zinc-500 mt-0.5" dir="ltr">
                                IP: {visit.visitorIp}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-xs text-zinc-700 min-w-[185px]">
                            <div className="inline-flex items-center gap-1.5 font-semibold text-[#111315]">
                              {visit.deviceType === 'mobile' ? (
                                <Smartphone className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              ) : visit.deviceType === 'tablet' ? (
                                <Tablet className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              ) : (
                                <Monitor className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                              )}
                              <span>
                                {visit.deviceModel
                                  ? `${visit.deviceLabel} (${visit.deviceModel})`
                                  : visit.deviceLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-600 mt-0.5">
                              {visit.browserName || 'متصفح ويب'}
                              {visit.osLabel ? ` · ${visit.osLabel}` : ''}
                            </div>
                            {(visit.screenSize || visit.connectionType) && (
                              <div className="text-[11px] text-zinc-500 mt-0.5 font-mono" dir="ltr">
                                {[visit.screenSize, visit.connectionType?.toUpperCase()]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-xs text-zinc-700 min-w-[155px]">
                            <div className="font-semibold text-[#111315]">
                              {visit.referrerHost || 'فتح مباشر / واتساب'}
                            </div>
                            <div
                              className="text-[11px] font-mono text-zinc-500 max-w-[170px] truncate mt-0.5"
                              dir="ltr"
                            >
                              {visit.pagePath}
                            </div>
                            {(visit.timezone || visit.browserLang) && (
                              <div className="text-[11px] text-zinc-500 mt-0.5" dir="ltr">
                                {[visit.browserLang, visit.timezone].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-xs text-zinc-600 whitespace-nowrap tabular-nums">
                            {visit.createdAtIso
                              ? `${formatArabicDate(visit.createdAtIso)} · ${formatArabicTime(visit.createdAtIso)}`
                              : visit.date}
                          </td>

                          <td className="py-3.5 px-4 align-top whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedVisitDetails(visit)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#111315] bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 rounded-md"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>تفاصيل</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyVisitId === visit.id}
                                onClick={() => handleDeleteVisit(visit.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-md disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>حذف</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Broadcast Group Notification */}
      {showBroadcastModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#D4A843]" />
                <h3 className="text-base font-bold">إشعار جماعي لأولياء الأمور</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBroadcastModal(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSendBroadcast} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  الفئة المستهدفة
                </label>
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value as 'all' | Discipline)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                >
                  <option value="all">جميع أولياء أمور الأكاديمية</option>
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      أولياء أمور تدريب: {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  عنوان الإشعار
                </label>
                <input
                  type="text"
                  required
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  نص الإشعار الجماعي *
                </label>
                <textarea
                  rows={4}
                  required
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="مثال: تنبيه هام: تمرين الغد الساعة 6 مساءً في موعده، يرجى الالتزام بالزي الرسمي."
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>
              <button
                type="submit"
                disabled={sendingBroadcast}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg"
              >
                <Send className="w-4 h-4" />
                <span>{sendingBroadcast ? 'جاري الإرسال...' : 'إرسال الإشعار الجماعي الآن'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add Athlete */}
      {showAddAthlete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <h3 className="text-base font-bold">إضافة لاعب جديد</h3>
              <button
                type="button"
                onClick={() => setShowAddAthlete(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddAthlete} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    اسم اللاعب *
                  </label>
                  <input
                    type="text"
                    required
                    value={newAthName}
                    onChange={(e) => setNewAthName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-zinc-700">العمر *</label>
                    {newAthAge && Number(newAthAge) > 0 && (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(Number(newAthAge)).badgeCls}`}
                      >
                        {getAgeCategory(Number(newAthAge))}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    required
                    value={newAthAge}
                    onChange={(e) => setNewAthAge(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-[#F8F8F6] border border-zinc-200 rounded-lg px-3 py-2">
                <span className="font-semibold text-zinc-600 ml-1">الفئة العمرية:</span>
                {AGE_CATEGORIES.map((cat) => {
                  const isCurrent =
                    Boolean(newAthAge) && Number(newAthAge) > 0 && getAgeCategory(Number(newAthAge)) === cat.label;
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
                    التدريب
                  </label>
                  <select
                    value={newAthDisc}
                    onChange={(e) => {
                      const nextDisc = e.target.value as Discipline;
                      setNewAthDisc(nextDisc);
                      setNewAthFee(String(getDisciplineMonthlyFee(nextDisc)));
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  >
                    {DISCIPLINES.map((d) => (
                      <option key={d} value={d}>
                        {d} ({formatCurrencyEGP(getDisciplineMonthlyFee(d))})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    قيمة الاشتراك (ج.م)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newAthFee}
                    onChange={(e) => setNewAthFee(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-200">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    اسم ولي الأمر *
                  </label>
                  <input
                    type="text"
                    required
                    value={newParentName}
                    onChange={(e) => setNewParentName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    هاتف ولي الأمر *
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={newParentPhone}
                    onChange={(e) => setNewParentPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg text-right"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  بريد Google لولي الأمر (اختياري للربط التلقائي عند دخوله)
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={newParentEmail}
                  onChange={(e) => setNewParentEmail(e.target.value)}
                  placeholder="parent@gmail.com"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg text-right"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  تاريخ تسديد الاشتراك (يصلك إشعار شهرياً في نفس اليوم)
                </label>
                <input
                  type="date"
                  value={newAthSubDate}
                  onChange={(e) => setNewAthSubDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  ملاحظات صحية
                </label>
                <input
                  type="text"
                  value={newAthNotes}
                  onChange={(e) => setNewAthNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={savingAthlete}
                className="w-full py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg"
              >
                {savingAthlete ? 'جاري الحفظ...' : 'حفظ بيانات اللاعب'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Athlete */}
      {editingAthlete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <h3 className="text-base font-bold">تعديل بيانات: {editingAthlete.fullName}</h3>
              <button
                type="button"
                onClick={() => setEditingAthlete(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAthlete} className="p-6 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">العمر (سنة)</label>
                  {editAge && Number(editAge) > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(Number(editAge)).badgeCls}`}
                    >
                      {getAgeCategory(Number(editAge))}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min={4}
                  max={35}
                  required
                  value={editAge}
                  onChange={(e) => setEditAge(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">التدريب</label>
                <select
                  value={editDisc}
                  onChange={(e) => {
                    const nextDisc = e.target.value as Discipline;
                    const oldDefault = getDisciplineMonthlyFee(editDisc);
                    setEditDisc(nextDisc);
                    const curFeeNum = Number(editFee);
                    if (!curFeeNum || curFeeNum === 250 || curFeeNum === oldDefault) {
                      setEditFee(String(getDisciplineMonthlyFee(nextDisc)));
                    }
                  }}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d} ({formatCurrencyEGP(getDisciplineMonthlyFee(d))})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  الاشتراك الشهري (ج.م)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editFee}
                  onChange={(e) => setEditFee(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  تاريخ تسديد الاشتراك (يتكرر شهرياً)
                </label>
                <input
                  type="date"
                  value={editSubDate}
                  onChange={(e) => setEditSubDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  ملاحظات صحية
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingAthlete}
                className="w-full py-2.5 bg-[#111315] text-white text-sm font-semibold rounded-lg"
              >
                {savingAthlete ? 'جاري التحديث...' : 'حفظ التعديلات'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Record Payment */}
      {paymentAthlete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <h3 className="text-base font-bold">تسجيل دفع اشتراك: {paymentAthlete.fullName}</h3>
              <button
                type="button"
                onClick={() => setPaymentAthlete(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              <div className="text-xs text-zinc-600">
                الشهر المحدد: <span className="font-bold">{formatArabicMonth(selectedMonth)}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  مدة / نوع الاشتراك *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        value: 'full' as const,
                        label: 'شهر كامل',
                        suggested: paymentAthlete.monthlyFee || DEFAULT_MONTHLY_FEE,
                      },
                      {
                        value: 'half' as const,
                        label: 'نص شهر',
                        suggested: Math.max(
                          1,
                          Math.round((paymentAthlete.monthlyFee || DEFAULT_MONTHLY_FEE) / 2)
                        ),
                      },
                    ]
                  ).map((opt) => {
                    const active = payPlanType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setPayPlanType(opt.value);
                          setPayAmount(String(opt.suggested));
                        }}
                        className={`p-3 rounded-lg border text-right transition-colors ${
                          active
                            ? 'bg-[#111315] text-white border-[#D4A843]'
                            : 'bg-zinc-50 text-[#111315] border-zinc-300 hover:bg-zinc-100'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div
                          className={`text-[11px] font-mono mt-0.5 ${
                            active ? 'text-[#D4A843]' : 'text-zinc-600'
                          }`}
                        >
                          {formatCurrencyEGP(opt.suggested)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  المبلغ المدفوع (ج.م) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={50000}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  طريقة الدفع
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  تاريخ التسديد الشهري المتكرر
                </label>
                <input
                  type="date"
                  value={paySubDate}
                  onChange={(e) => setPaySubDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  ملاحظات (اختياري)
                </label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder={
                    payPlanType === 'half' ? 'مثال: اشتراك نص شهر' : 'مثال: اشتراك شهر كامل'
                  }
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingPayment}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg"
              >
                {savingPayment
                  ? 'جاري التسجيل...'
                  : `تأكيد سداد (${payPlanType === 'half' ? 'نص شهر' : 'شهر كامل'}) وإرسال إشعار`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Individual Custom Notification */}
      {notifyAthlete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <h3 className="text-base font-bold">
                إشعار لولي أمر: {notifyAthlete.parentName}
              </h3>
              <button
                type="button"
                onClick={() => setNotifyAthlete(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSendCustomNotification} className="p-6 space-y-4">
              <div className="text-xs text-zinc-600">
                اللاعب: <span className="font-bold text-[#111315]">{notifyAthlete.fullName}</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  عنوان الإشعار
                </label>
                <input
                  type="text"
                  required
                  value={notifyTitle}
                  onChange={(e) => setNotifyTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  نص الرسالة *
                </label>
                <textarea
                  rows={3}
                  required
                  value={notifyBody}
                  onChange={(e) => setNotifyBody(e.target.value)}
                  placeholder="مثال: مستوى اللاعب ممتاز اليوم في تمرين الكيك بوكسينج."
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={sendingNotif}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg"
              >
                <Send className="w-4 h-4" />
                <span>{sendingNotif ? 'جاري الإرسال...' : 'إرسال الإشعار الآن'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirm Delete Athlete */}
      {deletingAthlete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-[#B91C1C]" />
                <h3 className="text-base font-bold">تأكيد حذف اللاعب من الموقع</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingAthlete(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-zinc-700 leading-relaxed">
                هل أنت متأكد من حذف اللاعب{' '}
                <strong className="text-[#111315]">{deletingAthlete.fullName}</strong> نهائياً من الموقع؟
                سيتم أيضاً حذف سجلات الحضور والاشتراكات والإشعارات الخاصة به.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={handleConfirmDeleteAthlete}
                  className="flex-1 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {deletingBusy ? 'جاري الحذف...' : 'نعم، حذف نهائي'}
                </button>
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => setDeletingAthlete(null)}
                  className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-[#111315] text-sm font-semibold rounded-lg transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Confirm Delete Parent Account */}
      {deletingParent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-[#B91C1C]" />
                <h3 className="text-base font-bold">تأكيد حذف حساب ولي الأمر</h3>
              </div>
              <button
                type="button"
                disabled={deletingParentBusy}
                onClick={() => setDeletingParent(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-1.5 text-sm">
                <div className="font-bold text-[#111315]">
                  {deletingParent.parent.fullName}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
                  <span className="font-mono" dir="ltr">
                    {deletingParent.parent.phone}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono" dir="ltr">
                    {(deletingParent.parent.loginUsername || '').trim() ||
                      formatParentIdentifier(deletingParent.parent.email)}
                  </span>
                </div>
                {deletingParent.children.length > 0 && (
                  <div className="pt-2 border-t border-zinc-200 mt-2 text-xs text-zinc-700">
                    <span className="font-semibold">الأبناء المرتبطون بالحساب: </span>
                    {deletingParent.children.map((c) => c.fullName).join(' ، ')}
                  </div>
                )}
              </div>

              {deletingParent.children.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#111315]">
                    ماذا تريد أن تفعل باللاعبين المرتبطين بهذا الحساب؟
                  </div>
                  <label
                    className={`flex items-start gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${
                      !deleteParentWithChildren
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-white border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deleteParentChildrenMode"
                      checked={!deleteParentWithChildren}
                      onChange={() => setDeleteParentWithChildren(false)}
                      className="mt-1 accent-[#111315]"
                    />
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-[#111315]">
                        حذف حساب الدخول فقط وإبقاء اللاعبين في الأكاديمية (موصى به)
                      </div>
                      <div className="text-zinc-600 leading-relaxed">
                        يتم حذف حساب ولي الأمر ورسائله وتنبيهات الدفع على جهازه، بينما يظل الأبناء وسجلات حضورهم واشتراكاتهم موجودة في لوحة المدرب ويمكن ربطهم بحساب جديد لاحقاً.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 border rounded-xl cursor-pointer transition-colors ${
                      deleteParentWithChildren
                        ? 'bg-red-50 border-red-300'
                        : 'bg-white border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deleteParentChildrenMode"
                      checked={deleteParentWithChildren}
                      onChange={() => setDeleteParentWithChildren(true)}
                      className="mt-1 accent-[#B91C1C]"
                    />
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-[#B91C1C]">
                        حذف الحساب وجميع اللاعبين المرتبطين به نهائياً
                      </div>
                      <div className="text-zinc-600 leading-relaxed">
                        يحذف الحساب مع الأبناء ({deletingParent.children.length}) وكافة سجلات الحضور والاشتراكات والإشعارات الخاصة بهم نهائياً بدون إمكانية استرجاعها.
                      </div>
                    </div>
                  </label>
                </div>
              ) : (
                <p className="text-xs text-zinc-600 leading-relaxed">
                  لا يوجد أبناء مرتبطون بهذا الحساب حالياً. سيتم حذف ملف الحساب ورسائله واشتراكات الإشعارات الخاصة به نهائياً.
                </p>
              )}

              <label className="flex items-start gap-2.5 p-3 bg-zinc-50 border border-zinc-200 rounded-lg cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={blockDeletedParentLogin}
                  onChange={(e) => setBlockDeletedParentLogin(e.target.checked)}
                  className="mt-0.5 accent-[#B91C1C]"
                />
                <span className="text-zinc-700 leading-relaxed">
                  منع هذا الحساب من تسجيل الدخول أو إعادة فتح حساب تلقائياً مستقبلاً (يتم تسجيل خروجه فوراً، ويمكنك إلغاء الحظر لاحقاً من قائمة الحسابات المحذوفة).
                </span>
              </label>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={deletingParentBusy}
                  onClick={handleConfirmDeleteParent}
                  className="flex-1 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {deletingParentBusy ? 'جاري حذف الحساب...' : 'تأكيد حذف الحساب'}
                </button>
                <button
                  type="button"
                  disabled={deletingParentBusy}
                  onClick={() => setDeletingParent(null)}
                  className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-[#111315] text-sm font-semibold rounded-lg transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Create Parent Account (Username & Password) */}
      {showCreateParentModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-[#D4A843]" />
                <h3 className="text-base font-bold">
                  {createdParentResult
                    ? 'تم إنشاء حساب ولي الأمر بنجاح'
                    : 'إنشاء حساب ولي أمر (يوزر وباسورد)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateParentModal(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdParentResult ? (
              (() => {
                const { loginUrl, whatsappHref } = getParentInviteDetails();
                return (
                  <div className="p-6 space-y-5 overflow-y-auto">
                    <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-lg leading-relaxed">
                      تم تفعيل حساب{' '}
                      <strong>{createdParentResult.info.parentName}</strong> وربطه باللاعب:{' '}
                      <strong>
                        {createdParentResult.info.linkedAthleteNames.join(' و ')}
                      </strong>
                      .
                    </div>

                    <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-zinc-500">اسم المستخدم:</span>
                        <span className="font-mono font-bold text-[#111315]" dir="ltr">
                          {createdParentResult.info.username}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200">
                        <span className="text-xs font-semibold text-zinc-500">كلمة المرور:</span>
                        <span className="font-mono font-bold text-[#B91C1C]" dir="ltr">
                          {createdParentResult.password}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-zinc-200 space-y-1">
                        <div className="text-xs font-semibold text-zinc-500">
                          رابط الدخول المباشر (يملأ اسم المستخدم تلقائياً):
                        </div>
                        <div
                          className="font-mono text-[11px] text-zinc-700 break-all bg-white border border-zinc-200 rounded-lg p-2"
                          dir="ltr"
                        >
                          {loginUrl}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-600 leading-relaxed">
                      يمكن لولي الأمر الدخول بهذه البيانات من أكثر من هاتف (الأب والأم مثلاً)، وسيبقى الحساب مسجلاً تلقائياً على كل جهاز.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={handleCopyCredentials}
                        className="flex items-center justify-center gap-2 py-2.5 px-4 bg-[#111315] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors"
                      >
                        {copiedCredentials ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            <span>تم نسخ رسالة الدخول</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-[#D4A843]" />
                            <span>نسخ رسالة الدخول والرابط</span>
                          </>
                        )}
                      </button>

                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>إرسال البيانات عبر واتساب</span>
                      </a>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200">
                      <button
                        type="button"
                        onClick={() => openCreateParentModal()}
                        className="text-xs font-semibold text-[#111315] hover:text-[#B91C1C]"
                      >
                        إنشاء حساب ولي أمر آخر
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateParentModal(false)}
                        className="px-4 py-2 text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-[#111315] rounded-lg"
                      >
                        إغلاق
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <form onSubmit={handleCreateParentAccount} className="p-6 pb-8 space-y-4 overflow-y-auto">
                {parentAcctError && (
                  <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-lg leading-relaxed space-y-2.5">
                    <div>{parentAcctError}</div>
                    {parentAcctError.includes('Email/Password') && (
                      <div className="pt-2 border-t border-red-200 space-y-2">
                        <div className="font-semibold text-[#111315]">
                          خطوة التفعيل (مرة واحدة فقط — 15 ثانية):
                        </div>
                        <ol className="list-decimal pr-4 space-y-1 text-zinc-700">
                          <li>اضغط الزر بالأسفل لفتح إعدادات طرق الدخول في Firebase.</li>
                          <li>اضغط «Add new provider» ثم اختر «Email/Password».</li>
                          <li>فعّل الخيار الأول «Enable» ثم اضغط «Save» وارجع هنا واضغط إنشاء.</li>
                        </ol>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#111315] hover:bg-zinc-800 text-[#D4A843] font-semibold rounded-md transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>فتح إعدادات Firebase للتفعيل</span>
                          </a>
                          {parentAccountMode === 'new_athlete' && acctChildName.trim().length >= 2 && (
                            <button
                              type="button"
                              disabled={creatingParentAcct}
                              onClick={handleSaveAthleteWithoutPassword}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-zinc-300 hover:border-[#111315] text-[#111315] font-semibold rounded-md transition-colors"
                            >
                              <span>حفظ اللاعب الآن مؤقتاً بدون حساب</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                  <button
                    type="button"
                    disabled={athletes.length === 0}
                    onClick={() => setParentAccountMode('existing_athlete')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors disabled:opacity-40 ${
                      parentAccountMode === 'existing_athlete'
                        ? 'bg-white text-[#111315] shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    ربط بلاعب مسجل حالياً
                  </button>
                  <button
                    type="button"
                    onClick={() => setParentAccountMode('new_athlete')}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors ${
                      parentAccountMode === 'new_athlete'
                        ? 'bg-white text-[#111315] shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    حساب + إضافة لاعب جديد
                  </button>
                </div>

                {parentAccountMode === 'existing_athlete' && athletes.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-zinc-700">
                      اختر اللاعب المراد إنشاء حساب لولي أمره *
                    </label>
                    <select
                      value={parentTargetAthleteId}
                      onChange={(e) => handleSelectTargetAthlete(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                    >
                      {athletes.map((ath) => (
                        <option key={ath.id} value={ath.id}>
                          {ath.fullName} ({ath.age} سنة · {getAgeCategory(ath.age)}) — ولي الأمر: {ath.parentName} (
                          {ath.parentUid ? 'لديه حساب' : 'بدون حساب'})
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-zinc-600 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={linkSamePhoneAthletes}
                        onChange={(e) => setLinkSamePhoneAthletes(e.target.checked)}
                        className="w-4 h-4 accent-[#111315] rounded"
                      />
                      <span>ربط أي أبناء آخرين بنفس رقم الهاتف بهذا الحساب تلقائياً</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-200">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      اسم ولي الأمر *
                    </label>
                    <input
                      type="text"
                      required
                      value={acctParentName}
                      onChange={(e) => setAcctParentName(e.target.value)}
                      placeholder="مثال: محمد حسن"
                      className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      رقم الموبايل *
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={acctParentPhone}
                      onChange={(e) => {
                        setAcctParentPhone(e.target.value);
                        if (!acctUsername) {
                          setAcctUsername(suggestUsernameFromPhone(e.target.value));
                        }
                      }}
                      placeholder="010xxxxxxxx"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg text-right"
                    />
                  </div>
                </div>

                {parentAccountMode === 'new_athlete' && (
                  <div className="space-y-3 pt-2 border-t border-zinc-200">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          اسم اللاعب الجديد *
                        </label>
                        <input
                          type="text"
                          required
                          value={acctChildName}
                          onChange={(e) => setAcctChildName(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="block text-xs font-semibold text-zinc-700">
                            العمر *
                          </label>
                          {acctChildAge && Number(acctChildAge) > 0 && (
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(Number(acctChildAge)).badgeCls}`}
                            >
                              {getAgeCategory(Number(acctChildAge))}
                            </span>
                          )}
                        </div>
                        <input
                          type="number"
                          min={4}
                          max={35}
                          required
                          value={acctChildAge}
                          onChange={(e) => setAcctChildAge(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-[#F8F8F6] border border-zinc-200 rounded-lg px-3 py-2">
                      {AGE_CATEGORIES.map((cat) => {
                        const isCurrent =
                          Boolean(acctChildAge) &&
                          Number(acctChildAge) > 0 &&
                          getAgeCategory(Number(acctChildAge)) === cat.label;
                        return (
                          <span
                            key={cat.label}
                            className={`px-2 py-0.5 rounded border ${
                              isCurrent
                                ? `${cat.badgeCls} font-bold`
                                : 'bg-white text-zinc-500 border-zinc-200'
                            }`}
                          >
                            {cat.label} ({cat.rangeText})
                          </span>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          التدريب
                        </label>
                        <select
                          value={acctDiscipline}
                          onChange={(e) => {
                            const nextDisc = e.target.value as Discipline;
                            setAcctDiscipline(nextDisc);
                            setAcctFee(String(getDisciplineMonthlyFee(nextDisc)));
                          }}
                          className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                        >
                          {DISCIPLINES.map((d) => (
                            <option key={d} value={d}>
                              {d} ({formatCurrencyEGP(getDisciplineMonthlyFee(d))})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                          قيمة الاشتراك (ج.م)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={acctFee}
                          onChange={(e) => setAcctFee(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                        ملاحظات صحية (اختياري)
                      </label>
                      <input
                        type="text"
                        value={acctNotes}
                        onChange={(e) => setAcctNotes(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-200">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      اسم المستخدم (اليوزر) *
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={acctUsername}
                      onChange={(e) => setAcctUsername(e.target.value)}
                      placeholder="01012345678"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg text-right"
                    />
                    <div className="text-[11px] text-zinc-500 mt-1">
                      أرقام أو حروف إنجليزية بدون مسافات
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-zinc-700">
                        كلمة المرور *
                      </label>
                      <button
                        type="button"
                        onClick={() => setAcctPassword(generateEasyPassword())}
                        className="text-[11px] font-semibold text-[#B91C1C] hover:underline"
                      >
                        توليد تلقائي
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      minLength={6}
                      dir="ltr"
                      value={acctPassword}
                      onChange={(e) => setAcctPassword(e.target.value)}
                      placeholder="6 أحرف أو أرقام على الأقل"
                      className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg text-right"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingParentAcct}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {creatingParentAcct
                      ? 'جاري إنشاء الحساب وربط السجلات...'
                      : 'إنشاء الحساب وتجهيز رسالة الإرسال'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Declare Holiday & Notify All Parents */}
      {showHolidayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <CalendarOff className="w-5 h-5 text-[#D4A843]" />
                <h3 className="text-base font-bold">إعلان إجازة وإبلاغ أولياء الأمور</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmDeclareHoliday} className="p-6 space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                عند التأكيد سيتم إيقاف التذكير التلقائي للتمرين في هذا اليوم وإرسال إشعار فوري
                لجميع أولياء الأمور بأن اليوم إجازة ولا يوجد تمرين.
              </p>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  تاريخ الإجازة *
                </label>
                <input
                  type="date"
                  required
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
                <div className="text-[11px] text-zinc-500 mt-1">
                  اليوم المختار: {getArabicWeekdayName(holidayDate)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  سبب الإجازة (اختياري)
                </label>
                <input
                  type="text"
                  value={holidayReason}
                  onChange={(e) => setHolidayReason(e.target.value)}
                  placeholder="مثال: إجازة رسمية / راحة للفريق / ظرف طارئ"
                  maxLength={200}
                  className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingHoliday}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{savingHoliday ? 'جاري الإبلاغ...' : 'تأكيد الإجازة وإرسال الإشعار'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingHoliday}
                  onClick={() => setShowHolidayModal(false)}
                  className="px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-[#111315] text-sm font-semibold rounded-lg"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Parent Credentials Note */}
      {editingNoteParent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <StickyNote className="w-5 h-5 text-[#D4A843]" />
                <h3 className="text-base font-bold">نوتة بيانات دخول ولي الأمر</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingNoteParent(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveParentCredentialsNote} className="p-6 space-y-4">
              <div className="bg-[#FFFBEB] border border-[#D4A843] rounded-lg p-3 text-xs text-zinc-700 leading-relaxed">
                ستظهر هذه النوتة أعلى صفحة ولي الأمر{' '}
                <strong className="text-[#111315]">{editingNoteParent.fullName}</strong> ليتمكن من
                فتح الحساب من أي هاتف آخر بدون نقل الجيميل.
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  اسم المستخدم (اليوزر) أو البريد المسجل *
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={noteUsernameDraft}
                  onChange={(e) => setNoteUsernameDraft(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  كلمة المرور المكتوبة في النوتة *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={64}
                  dir="ltr"
                  value={notePasswordDraft}
                  onChange={(e) => setNotePasswordDraft(e.target.value)}
                  placeholder="اكتب كلمة المرور المرسلة لولي الأمر"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingParentNote}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{savingParentNote ? 'جاري الحفظ...' : 'حفظ النوتة وإظهارها لولي الأمر'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingParentNote}
                  onClick={() => setEditingNoteParent(null)}
                  className="px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-[#111315] text-sm font-semibold rounded-lg"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Full Visitor Details */}
      {selectedVisitDetails && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#D4A843]" />
                <h3 className="text-base font-bold">كامل بيانات الزائر للرابط</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisitDetails(null)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">نوع الزائر / الاسم</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {selectedVisitDetails.visitorType === 'invite_link' &&
                    selectedVisitDetails.invitedUsername
                      ? `دعوة: ${selectedVisitDetails.invitedUsername}`
                      : selectedVisitDetails.visitorName}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">توقيت الزيارة</div>
                  <div className="font-bold text-[#111315] mt-1 tabular-nums">
                    {selectedVisitDetails.createdAtIso
                      ? `${formatArabicDate(selectedVisitDetails.createdAtIso)} · ${formatArabicTime(selectedVisitDetails.createdAtIso)}`
                      : selectedVisitDetails.date}
                  </div>
                </div>

                {selectedVisitDetails.refTag && (
                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg sm:col-span-2">
                    <div className="text-purple-700">الرابط المخصص (المُرسل إليه)</div>
                    <div className="font-bold text-purple-950 mt-1">
                      {selectedVisitDetails.refTag}
                    </div>
                  </div>
                )}

                {selectedVisitDetails.rememberedIdentity && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg sm:col-span-2">
                    <div className="text-emerald-800">الهوية المرتبطة بهذا الجهاز</div>
                    <div className="font-bold text-emerald-950 mt-1">
                      {selectedVisitDetails.rememberedIdentity}
                    </div>
                  </div>
                )}

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">المدينة / الدولة</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {[selectedVisitDetails.visitorCity, selectedVisitDetails.visitorCountry]
                      .filter(Boolean)
                      .join(' · ') || 'غير متاح'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">شركة الاتصالات / الشبكة</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {selectedVisitDetails.visitorIsp || 'غير متاح'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">الجهاز والموديل</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {selectedVisitDetails.deviceModel
                      ? `${selectedVisitDetails.deviceLabel} (${selectedVisitDetails.deviceModel})`
                      : selectedVisitDetails.deviceLabel}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">المتصفح ونظام التشغيل</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {[selectedVisitDetails.browserName, selectedVisitDetails.osLabel]
                      .filter(Boolean)
                      .join(' · ') || 'غير محدد'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">مصدر الدخول</div>
                  <div className="font-bold text-[#111315] mt-1">
                    {selectedVisitDetails.referrerHost || 'فتح مباشر / واتساب'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">عدد زيارات هذا الجهاز</div>
                  <div className="font-bold text-[#111315] mt-1 tabular-nums">
                    الزيارة رقم {selectedVisitDetails.visitNumber || 1}
                    {selectedVisitDetails.visitorToken
                      ? ` (معرّف الجهاز: ${selectedVisitDetails.visitorToken})`
                      : ''}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">الشاشة والاتصال واللغة</div>
                  <div className="font-bold text-[#111315] mt-1 font-mono" dir="ltr">
                    {[
                      selectedVisitDetails.screenSize,
                      selectedVisitDetails.connectionType?.toUpperCase(),
                      selectedVisitDetails.browserLang,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '-'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg">
                  <div className="text-zinc-500">IP الشبكة والمنطقة الزمنية</div>
                  <div className="font-bold text-[#111315] mt-1 font-mono" dir="ltr">
                    {[selectedVisitDetails.visitorIp, selectedVisitDetails.timezone]
                      .filter(Boolean)
                      .join(' · ') || '-'}
                  </div>
                </div>

                <div className="p-3 bg-[#F8F8F6] border border-zinc-200 rounded-lg sm:col-span-2">
                  <div className="text-zinc-500">المسار الكامل المفتوح</div>
                  <div className="font-bold text-[#111315] mt-1 font-mono break-all" dir="ltr">
                    {selectedVisitDetails.pagePath}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedVisitDetails(null)}
                  className="px-4 py-2 bg-[#111315] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Edit or Cancel Mistaken Payment */}
      {editingPayment && (() => {
        const editAth = athletes.find((a) => a.id === editingPayment.athleteId);
        const baseFee = editAth?.monthlyFee || DEFAULT_MONTHLY_FEE;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 bg-[#111315] text-white">
                <div className="flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#D4A843]" />
                  <h3 className="text-base font-bold">
                    تعديل أو إلغاء السداد: {editAth?.fullName || 'لاعب'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPayment(null)}
                  className="p-1 text-zinc-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditPayment} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    مدة / نوع الاشتراك
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          value: 'full' as const,
                          label: 'شهر كامل',
                          suggested: baseFee,
                        },
                        {
                          value: 'half' as const,
                          label: 'نص شهر',
                          suggested: Math.max(1, Math.round(baseFee / 2)),
                        },
                      ]
                    ).map((opt) => {
                      const active = editPayPlanType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setEditPayPlanType(opt.value);
                            setEditPayAmount(String(opt.suggested));
                          }}
                          className={`p-3 rounded-lg border text-right transition-colors ${
                            active
                              ? 'bg-[#111315] text-white border-[#D4A843]'
                              : 'bg-zinc-50 text-[#111315] border-zinc-300 hover:bg-zinc-100'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div
                            className={`text-[11px] font-mono mt-0.5 ${
                              active ? 'text-[#D4A843]' : 'text-zinc-600'
                            }`}
                          >
                            {formatCurrencyEGP(opt.suggested)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      الشهر *
                    </label>
                    <input
                      type="month"
                      required
                      value={editPayMonth}
                      onChange={(e) => setEditPayMonth(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      المبلغ (ج.م) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      required
                      value={editPayAmount}
                      onChange={(e) => setEditPayAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    طريقة الدفع
                  </label>
                  <select
                    value={editPayMethod}
                    onChange={(e) => setEditPayMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    ملاحظات
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={editPayNotes}
                    onChange={(e) => setEditPayNotes(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingEditPayment}
                  className="w-full py-2.5 bg-[#111315] hover:bg-zinc-800 text-[#D4A843] text-sm font-bold rounded-lg disabled:opacity-60"
                >
                  {savingEditPayment ? 'جاري حفظ التعديل...' : 'حفظ تعديل السداد'}
                </button>

                <div className="pt-3 border-t border-zinc-200">
                  {!confirmDeleteInEditModal ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteInEditModal(true)}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-[#B91C1C] border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>تم التفعيل بالغلط — إلغاء وحذف هذا السداد</span>
                    </button>
                  ) : (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-2">
                      <div className="text-xs font-bold text-[#B91C1C]">
                        سيتم حذف هذا الإيصال وإعادة حالة اللاعب إلى غير مسدد. هل أنت متأكد؟
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deletingPaymentId === editingPayment.id}
                          onClick={() => handleDeletePayment(editingPayment)}
                          className="flex-1 py-2 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-md disabled:opacity-50"
                        >
                          {deletingPaymentId === editingPayment.id
                            ? 'جاري الحذف...'
                            : 'نعم، احذف السداد'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInEditModal(false)}
                          className="px-3 py-2 text-xs font-semibold bg-white border border-zinc-300 text-zinc-700 rounded-md"
                        >
                          تراجع
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Visit Registered Parent Profile & Manage All Player ID Cards */}
      {visitingParentUid && (() => {
        const visitedParent = parents.find((p) => p.uid === visitingParentUid);
        if (!visitedParent) return null;

        const visitedChildren = athletes.filter(
          (a) =>
            a.parentUid === visitedParent.uid ||
            (visitedParent.email &&
              a.parentEmail &&
              a.parentEmail.toLowerCase() === visitedParent.email.toLowerCase())
        );

        const isPasswordAcct = visitedParent.email
          .toLowerCase()
          .endsWith(PARENT_SYNTHETIC_DOMAIN);
        const parentLoginId =
          (visitedParent.loginUsername || '').trim() ||
          formatParentIdentifier(visitedParent.email);

        return (
          <div
            className="fixed inset-0 z-40 flex items-start justify-center bg-black/75 p-3 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-5xl bg-zinc-50 border border-zinc-300 rounded-2xl shadow-2xl overflow-hidden my-4">
              {/* Top Modal Bar */}
              <div className="px-5 sm:px-6 py-4 bg-[#111315] text-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#1E3A8A] border border-[#D4A843]/60 flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-[#F3D078]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#D4A843]">
                      زيارة الملف الشخصي لولي الأمر
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold truncate">
                      {visitedParent.fullName}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setVisitingParentUid(null);
                    setEditingVisitedParent(false);
                    setEditingCardAthleteId(null);
                    setShowAddChildInVisit(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-xs font-bold text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span>إغلاق الملف</span>
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-6">
                {/* SECTION 1: Parent Account Profile Summary & Inline Edit */}
                <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                    {/* Parent Avatar + Info */}
                    <div className="flex flex-col sm:flex-row items-start gap-4 flex-1 min-w-0">
                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="w-24 h-28 rounded-xl bg-slate-100 border-2 border-[#1E3A8A]/40 overflow-hidden flex items-center justify-center">
                          {visitedParent.photoUrl ? (
                            <img
                              src={visitedParent.photoUrl}
                              alt={visitedParent.fullName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UserRound className="w-9 h-9 text-slate-400" />
                          )}
                        </div>
                        <input
                          ref={visitParentPhotoInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/*"
                          onChange={(e) => handleVisitedParentPhotoSelected(e, visitedParent)}
                          className="hidden"
                        />
                        <div className="flex flex-col gap-1 w-24">
                          <button
                            type="button"
                            disabled={updatingVisitedParentPhoto}
                            onClick={() => visitParentPhotoInputRef.current?.click()}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1 bg-[#1E3A8A] hover:bg-[#172554] text-white text-[11px] font-bold rounded-md disabled:opacity-50"
                          >
                            <Camera className="w-3 h-3" />
                            <span>{visitedParent.photoUrl ? 'تغيير' : 'صورة'}</span>
                          </button>
                          {visitedParent.photoUrl && (
                            <button
                              type="button"
                              disabled={updatingVisitedParentPhoto}
                              onClick={() => handleRemoveVisitedParentPhoto(visitedParent)}
                              className="inline-flex items-center justify-center gap-1 px-2 py-1 bg-white hover:bg-red-50 border border-red-200 text-[#B91C1C] text-[10px] font-bold rounded-md disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>إزالة</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                              isPasswordAcct
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : 'bg-zinc-100 text-zinc-800 border-zinc-200'
                            }`}
                          >
                            {isPasswordAcct ? 'حساب يوزر وباسورد' : 'حساب Google'}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">
                            عدد الكروت: {visitedChildren.length}
                          </span>
                          {visitedParent.createdAtIso && (
                            <span className="text-[11px] text-zinc-500">
                              مسجل منذ {formatArabicDate(visitedParent.createdAtIso)}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="text-lg font-extrabold text-[#111315]">
                            {visitedParent.fullName}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
                            <span className="font-mono font-bold text-zinc-700" dir="ltr">
                              {visitedParent.phone}
                            </span>
                            <a
                              href={`tel:${visitedParent.phone}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-zinc-100 hover:bg-zinc-200 text-[#111315] font-semibold rounded border border-zinc-200"
                            >
                              <Phone className="w-3 h-3" />
                              <span>اتصال</span>
                            </a>
                            <a
                              href={buildParentWhatsAppHref(visitedParent.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold rounded border border-emerald-200"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>واتساب</span>
                            </a>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                          <div>
                            <span className="text-zinc-500">معرف الدخول: </span>
                            <span className="font-mono font-bold text-[#111315]" dir="ltr">
                              {parentLoginId}
                            </span>
                          </div>
                          {visitedParent.loginPasswordNote && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-zinc-500">كلمة المرور:</span>
                              <span className="font-mono font-bold text-[#B91C1C]" dir="ltr">
                                {revealedParentUids[visitedParent.uid]
                                  ? visitedParent.loginPasswordNote
                                  : '••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedParentUids((prev) => ({
                                    ...prev,
                                    [visitedParent.uid]: !prev[visitedParent.uid],
                                  }))
                                }
                                className="p-0.5 text-zinc-500 hover:text-[#111315]"
                              >
                                {revealedParentUids[visitedParent.uid] ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Parent Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!editingVisitedParent) {
                            setVisitParentName(visitedParent.fullName);
                            setVisitParentPhone(visitedParent.phone);
                          }
                          setEditingVisitedParent((v) => !v);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>
                          {editingVisitedParent ? 'إلغاء تعديل ولي الأمر' : 'تعديل بيانات ولي الأمر'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditParentNoteModal(visitedParent)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg"
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                        <span>نوتة الدخول</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Edit Parent Form */}
                  {editingVisitedParent && (
                    <form
                      onSubmit={(e) =>
                        handleSaveVisitedParentProfile(e, visitedParent, visitedChildren)
                      }
                      className="mt-4 pt-4 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          اسم ولي الأمر
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={visitParentName}
                          onChange={(e) => setVisitParentName(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          رقم الهاتف
                        </label>
                        <input
                          type="tel"
                          required
                          minLength={8}
                          value={visitParentPhone}
                          onChange={(e) => setVisitParentPhone(e.target.value)}
                          dir="ltr"
                          className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg bg-white"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingVisitedParent}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-lg disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                          <span>{savingVisitedParent ? 'جاري الحفظ...' : 'حفظ بيانات ولي الأمر'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* SECTION 2: Linked Player ID Cards (View, Photo Upload, Download PNG, Edit & Save) */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-base font-extrabold text-[#111315]">
                        كروت اللاعبين ({visitedChildren.length})
                      </h4>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        يمكنك معاينة الكارت، تغيير الصورة، تنزيل صورة الكارت، أو تعديل بياناته وحفظها مباشرة.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddChildInVisit((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{showAddChildInVisit ? 'إلغاء الإضافة' : 'إضافة كارت لاعب جديد'}</span>
                    </button>
                  </div>

                  {showAddChildInVisit && (
                    <form
                      onSubmit={(e) => handleAddChildInsideVisit(e, visitedParent)}
                      className="bg-white border border-zinc-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
                    >
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          اسم اللاعب
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={visitChildName}
                          onChange={(e) => setVisitChildName(e.target.value)}
                          placeholder="اسم الابن ثلاثي"
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          السن
                        </label>
                        <input
                          type="number"
                          min={4}
                          max={35}
                          required
                          value={visitChildAge}
                          onChange={(e) => setVisitChildAge(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 mb-1">
                          نوع اللعبة
                        </label>
                        <select
                          value={visitChildDisc}
                          onChange={(e) => {
                            const nextDisc = e.target.value as Discipline;
                            setVisitChildDisc(nextDisc);
                            setVisitChildFee(String(getDisciplineMonthlyFee(nextDisc)));
                          }}
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        >
                          {DISCIPLINES.map((d) => (
                            <option key={d} value={d}>
                              {d} ({formatCurrencyEGP(getDisciplineMonthlyFee(d))})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={savingVisitChild}
                        className="px-4 py-2 text-xs font-bold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg disabled:opacity-50"
                      >
                        {savingVisitChild ? 'جاري الإضافة...' : 'إصدار وحفظ الكارت'}
                      </button>
                    </form>
                  )}

                  {visitedChildren.length === 0 ? (
                    <div className="bg-white border border-dashed border-zinc-300 rounded-xl p-8 text-center text-sm text-zinc-500">
                      لا يوجد كروت لاعبين مرتبطة بهذا الحساب حالياً. اضغط «إضافة كارت لاعب جديد» بالأعلى لإصدار كارت فوري.
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {visitedChildren.map((child) => {
                        const childCode = getAthleteDisplayCode(child);
                        const isPaidNow = paidCurrentMonthAthleteIds.has(child.id);
                        const isEditingThisCard = editingCardAthleteId === child.id;

                        return (
                          <div
                            key={child.id}
                            className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
                          >
                            {/* Child Card Toolbar */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-[#111315]">
                                  {child.fullName}
                                </span>
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-bold border rounded ${getAgeCategoryMeta(child.age).badgeCls}`}
                                >
                                  {getAgeCategory(child.age)} · {child.age} سنة
                                </span>
                                <span
                                  className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                                    isPaidNow
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-red-50 text-[#B91C1C] border-red-200'
                                  }`}
                                >
                                  {isPaidNow ? 'اشتراك الشهر مسدد' : 'غير مسدد هذا الشهر'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openInlineCardEditor(child)}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                                    isEditingThisCard
                                      ? 'bg-zinc-900 text-white border-zinc-900'
                                      : 'bg-[#F8FAFC] hover:bg-slate-100 text-[#1E3A8A] border-[#1E3A8A]/40'
                                  }`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>
                                    {isEditingThisCard ? 'إغلاق التعديل' : 'تعديل بيانات الكارت'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRecordPaymentModal(child)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg"
                                >
                                  <Wallet className="w-3.5 h-3.5" />
                                  <span>تسجيل سداد</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setNotifyAthlete(child)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#111315] hover:bg-zinc-800 text-[#D4A843] rounded-lg"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>إرسال إشعار</span>
                                </button>
                              </div>
                            </div>

                            {/* National ID Card Preview + Photo Upload + PNG Download */}
                            <AcademyIdCard
                              variant="athlete"
                              cardSubtitle="رقم اللاعب"
                              memberCode={childCode}
                              holderName={child.fullName}
                              photoUrl={child.photoUrl}
                              details={[
                                {
                                  label: 'السن',
                                  value: `${child.age} سنة`,
                                },
                                {
                                  label: 'نوع اللعبة',
                                  value: child.discipline,
                                  highlight: 'gold',
                                },
                              ]}
                              exportFileName={`alboob-player-card-${childCode}.png`}
                              canEditPhoto={true}
                              onSavePhoto={async (nextPhotoUrl) => {
                                await updateAthleteCardPhoto(child.id, nextPhotoUrl);
                                showNotice(
                                  nextPhotoUrl
                                    ? `تم حفظ صورة كارنيه اللاعب ${child.fullName} بنجاح`
                                    : `تمت إزالة صورة كارنيه اللاعب ${child.fullName}`
                                );
                              }}
                            />

                            {/* Inline Card Data Editor */}
                            {isEditingThisCard && (
                              <form
                                onSubmit={(e) => handleSaveCardEdits(e, child)}
                                className="bg-slate-50 border-2 border-[#1E3A8A]/25 rounded-xl p-4 space-y-3"
                              >
                                <div className="text-xs font-extrabold text-[#1E3A8A]">
                                  تعديل وحفظ بيانات الكارت ({child.fullName})
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                  <div>
                                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                                      اسم اللاعب
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      minLength={2}
                                      value={cardEditName}
                                      onChange={(e) => setCardEditName(e.target.value)}
                                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                                      رقم اللاعب
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      minLength={3}
                                      maxLength={24}
                                      dir="ltr"
                                      value={cardEditCode}
                                      onChange={(e) => setCardEditCode(e.target.value)}
                                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                                      السن (سنة)
                                    </label>
                                    <input
                                      type="number"
                                      min={4}
                                      max={35}
                                      required
                                      value={cardEditAge}
                                      onChange={(e) => setCardEditAge(e.target.value)}
                                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                                      نوع اللعبة
                                    </label>
                                    <select
                                      value={cardEditDiscipline}
                                      onChange={(e) =>
                                        setCardEditDiscipline(e.target.value as Discipline)
                                      }
                                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                                    >
                                      {DISCIPLINES.map((d) => (
                                        <option key={d} value={d}>
                                          {d}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingCardAthleteId(null)}
                                    className="px-4 py-2 text-xs font-semibold bg-white border border-zinc-300 text-zinc-700 rounded-lg hover:bg-zinc-100"
                                  >
                                    إلغاء
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={savingCardEdit}
                                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-lg disabled:opacity-50"
                                  >
                                    <Check className="w-4 h-4" />
                                    <span>
                                      {savingCardEdit ? 'جاري الحفظ...' : 'حفظ تعديلات الكارت'}
                                    </span>
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Athlete Official ID Card Preview / Photo Upload / Edit / Download Modal */}
      {cardAthleteModalId && (() => {
        const modalAthlete = athletes.find((a) => a.id === cardAthleteModalId);
        if (!modalAthlete) return null;
        const code = getAthleteDisplayCode(modalAthlete);
        const isEditingModalCard = editingCardAthleteId === modalAthlete.id;
        const linkedParentForModal = parents.find(
          (p) =>
            p.uid === modalAthlete.parentUid ||
            (p.email &&
              modalAthlete.parentEmail &&
              p.email.toLowerCase() === modalAthlete.parentEmail.toLowerCase())
        );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 overflow-y-auto">
            <div className="w-full max-w-5xl space-y-3 my-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 text-white">
                <div className="text-sm font-bold text-[#D4A843]">
                  بطاقة اللاعب — {modalAthlete.fullName}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {linkedParentForModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setCardAthleteModalId(null);
                        openVisitParentProfile(linkedParentForModal);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E3A8A] hover:bg-[#172554] border border-[#D4A843]/40 rounded-lg text-xs font-bold text-white"
                    >
                      <UserCheck className="w-4 h-4 text-[#F3D078]" />
                      <span>زيارة ملف ولي الأمر</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openInlineCardEditor(modalAthlete)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4A843] hover:bg-[#C49732] rounded-lg text-xs font-extrabold text-[#111315]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isEditingModalCard ? 'إغلاق التعديل' : 'تعديل بيانات الكارت'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardAthleteModalId(null);
                      setEditingCardAthleteId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-xs font-bold text-white"
                  >
                    <X className="w-4 h-4" />
                    <span>إغلاق</span>
                  </button>
                </div>
              </div>

              <AcademyIdCard
                variant="athlete"
                cardSubtitle="رقم اللاعب"
                memberCode={code}
                holderName={modalAthlete.fullName}
                photoUrl={modalAthlete.photoUrl}
                details={[
                  {
                    label: 'السن',
                    value: `${modalAthlete.age} سنة`,
                  },
                  {
                    label: 'نوع اللعبة',
                    value: modalAthlete.discipline,
                    highlight: 'gold',
                  },
                ]}
                exportFileName={`alboob-player-card-${code}.png`}
                canEditPhoto={true}
                onSavePhoto={async (nextPhotoUrl) => {
                  await updateAthleteCardPhoto(modalAthlete.id, nextPhotoUrl);
                  showNotice(
                    nextPhotoUrl
                      ? `تم تحديث صورة كارنيه اللاعب ${modalAthlete.fullName} بنجاح`
                      : `تمت إزالة صورة كارنيه اللاعب ${modalAthlete.fullName}`
                  );
                }}
              />

              {isEditingModalCard && (
                <form
                  onSubmit={(e) => handleSaveCardEdits(e, modalAthlete)}
                  className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl"
                >
                  <div className="text-sm font-extrabold text-[#111315]">
                    تعديل وحفظ بيانات الكارت ({modalAthlete.fullName})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1">
                        اسم اللاعب
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={cardEditName}
                        onChange={(e) => setCardEditName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1">
                        رقم اللاعب
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        dir="ltr"
                        value={cardEditCode}
                        onChange={(e) => setCardEditCode(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1">
                        السن (سنة)
                      </label>
                      <input
                        type="number"
                        min={4}
                        max={35}
                        required
                        value={cardEditAge}
                        onChange={(e) => setCardEditAge(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 mb-1">
                        نوع اللعبة
                      </label>
                      <select
                        value={cardEditDiscipline}
                        onChange={(e) => setCardEditDiscipline(e.target.value as Discipline)}
                        className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                      >
                        {DISCIPLINES.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCardAthleteId(null)}
                      className="px-4 py-2 text-xs font-semibold bg-zinc-100 border border-zinc-300 text-zinc-700 rounded-lg hover:bg-zinc-200"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={savingCardEdit}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-lg disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingCardEdit ? 'جاري الحفظ...' : 'حفظ تعديلات الكارت'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {/* Create Assistant Coach Modal (Catalog-Only Role) */}
      {showAddAssistant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-zinc-200 rounded-2xl shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-[#111315] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#D4A843]" />
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold">
                    إنشاء حساب مدرب (كتالوج فقط)
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    لا يرى عدد اللعيبة ولا الاشتراكات ولا بيانات أي لاعب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAssistant(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {createdAssistantResult ? (
                <div className="space-y-4">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs text-emerald-950">
                    <div className="flex items-center gap-2 font-extrabold text-emerald-800 text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>تم إنشاء حساب المدرب بنجاح!</span>
                    </div>
                    <p>
                      شارك البيانات التالية معه ليتمكن من الدخول من خانة «دخول المدرب» ومراجعة صور الكتالوج فقط:
                    </p>
                    <div className="bg-white border border-emerald-200 rounded-lg p-3 space-y-1.5 font-mono text-xs" dir="ltr">
                      <div>Name: {createdAssistantResult.fullName}</div>
                      <div>Card: {createdAssistantResult.cardCode}</div>
                      <div>Username: {createdAssistantResult.username}</div>
                      <div>Password: {createdAssistantResult.password}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const msg = `مرحباً كابتن ${createdAssistantResult.fullName}\nتم إنشاء حسابك كمدرب في أكاديمية البوب (صلاحية مراجعة وقبول الكتالوج فقط):\nرابط الدخول: ${window.location.origin}\nمن خانة «دخول المدرب»:\nاسم المستخدم: ${createdAssistantResult.username}\nكلمة المرور: ${createdAssistantResult.password}`;
                        try {
                          await navigator.clipboard.writeText(msg);
                          setCopiedAssistantKey('modal');
                          window.setTimeout(() => setCopiedAssistantKey(null), 2000);
                        } catch {
                          setActionMessage('تعذر النسخ التلقائي.');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#111315] text-[#D4A843] rounded-lg"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedAssistantKey === 'modal' ? 'تم النسخ!' : 'نسخ بيانات الدخول'}</span>
                    </button>
                    <a
                      href={buildParentWhatsAppHref(
                        createdAssistantResult.phone,
                        `مرحباً كابتن ${createdAssistantResult.fullName}\nتم إنشاء حسابك كمدرب في أكاديمية البوب (صلاحية مراجعة وقبول الكتالوج فقط):\nرابط الدخول: ${window.location.origin}\nمن خانة «دخول المدرب»:\nاسم المستخدم: ${createdAssistantResult.username}\nكلمة المرور: ${createdAssistantResult.password}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>إرسال على واتساب</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedAssistantResult(null);
                        setShowAddAssistant(false);
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-zinc-100 border border-zinc-300 text-zinc-700 rounded-lg"
                    >
                      تم
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAssistantFormError('');
                    setCreatingAssistant(true);
                    try {
                      const res = await coachCreateAssistantCoachAccount({
                        fullName: assistantName,
                        phone: assistantPhone,
                        usernameOrEmail: assistantUsername,
                        password: assistantPassword,
                        specialty: assistantSpecialty,
                      });
                      setCreatedAssistantResult(res);
                      setAssistantName('');
                      setAssistantPhone('');
                      setAssistantUsername('');
                      setAssistantPassword('');
                      setAssistantSpecialty('كيك بوكسينج · كونغ فو · ملاكمة · MMA');
                      setActionMessage(
                        `تم إنشاء حساب المدرب «${res.fullName}» وكارنيه ${res.cardCode} بنجاح.`
                      );
                    } catch (err) {
                      setAssistantFormError(
                        err instanceof Error
                          ? err.message
                          : 'تعذر إنشاء حساب المدرب.'
                      );
                    } finally {
                      setCreatingAssistant(false);
                    }
                  }}
                  className="space-y-3.5"
                >
                  {assistantFormError && (
                    <div className="p-3 bg-red-50 border border-red-200 text-[#B91C1C] rounded-lg text-xs font-semibold">
                      {assistantFormError}
                    </div>
                  )}

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-950 leading-relaxed">
                    <strong>الصلاحيات المفعّلة تلقائياً على قاعدة البيانات:</strong>{' '}
                    عرض صور الكتالوج، الموافقة ونشر الصورة، أو رفضها مع ملاحظة فقط. لا يمكن لهذا الحساب رؤية أعداد اللعيبة أو الاشتراكات أو الحضور أو أرقام الهواتف أو أي بيانات خاصة باللاعبين.
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      اسم المدرب
                    </label>
                    <input
                      type="text"
                      required
                      value={assistantName}
                      onChange={(e) => setAssistantName(e.target.value)}
                      placeholder="مثال: كابتن محمد أحمد"
                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      رقم الموبايل (لإرسال البيانات على واتساب)
                    </label>
                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={assistantPhone}
                      onChange={(e) => setAssistantPhone(e.target.value)}
                      placeholder="01012345678"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        اسم المستخدم (أو رقم الهاتف)
                      </label>
                      <input
                        type="text"
                        required
                        dir="ltr"
                        value={assistantUsername}
                        onChange={(e) => setAssistantUsername(e.target.value)}
                        placeholder="coach_m2026"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        كلمة المرور (6 خانات على الأقل)
                      </label>
                      <input
                        type="text"
                        required
                        minLength={6}
                        dir="ltr"
                        value={assistantPassword}
                        onChange={(e) => setAssistantPassword(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1">
                      التخصص / اللعبة (تظهر على الكارنيه)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={assistantSpecialty}
                      onChange={(e) => setAssistantSpecialty(e.target.value)}
                      placeholder="مثال: ملاكمة وكيك بوكسينج"
                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddAssistant(false)}
                      className="px-4 py-2 text-xs font-semibold bg-zinc-100 border border-zinc-300 text-zinc-700 rounded-lg hover:bg-zinc-200"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={creatingAssistant}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-lg disabled:opacity-50"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {creatingAssistant ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب الآن'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assistant Coach Profile, Photo Upload & Downloadable ID Card Modal */}
      {viewingAssistantUid && (() => {
        const assistant = assistantCoaches.find((a) => a.uid === viewingAssistantUid);
        if (!assistant) return null;
        const cardCode = getAssistantCoachCardCode(assistant);
        const specialtyText =
          assistant.specialty?.trim() || 'كيك بوكسينج · كونغ فو · ملاكمة · MMA';
        const loginId = assistant.loginUsername || assistant.email;
        const shareText = `مرحباً كابتن ${assistant.fullName}\nبيانات حسابك كمدرب في أكاديمية البوب:\nرقم الكارنيه: ${cardCode}\nرابط الدخول: ${window.location.origin}\nمن خانة «دخول المدرب»:\nاسم المستخدم: ${loginId}\nكلمة المرور: ${assistant.loginPasswordNote || '(كما أُرسلت لك)'}`;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            onClick={() => setViewingAssistantUid(null)}
          >
            <div
              className="w-full max-w-4xl max-h-[94vh] overflow-y-auto bg-[#F8F8F6] border border-zinc-300 rounded-2xl shadow-2xl my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Top Bar */}
              <div className="sticky top-0 z-20 px-5 py-4 bg-[#111315] text-white flex items-center justify-between gap-3 border-b border-zinc-800">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#D4A843]/15 border border-[#D4A843]/40 flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5 text-[#D4A843]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold truncate">
                      الملف الشخصي وكارنيه المدرب: {assistant.fullName}
                    </h3>
                    <p className="text-[11px] text-[#D4A843] truncate">
                      يمكنك إضافة أو تغيير الصورة، تعديل البيانات، وتنزيل صورة الكارنيه
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingAssistantUid(null)}
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg shrink-0"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                {/* Full-Width Printable/Downloadable National-ID Card */}
                <AcademyIdCard
                  variant="coach"
                  cardSubtitle="رقم المدرب"
                  memberCode={cardCode}
                  holderName={assistant.fullName}
                  photoUrl={assistant.photoUrl}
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
                    await updateUserProfilePhoto(assistant.uid, nextPhotoUrl);
                    showNotice(
                      nextPhotoUrl
                        ? `تم حفظ صورة المدرب «${assistant.fullName}» في الكارنيه بنجاح`
                        : `تمت إزالة صورة المدرب «${assistant.fullName}»`
                    );
                  }}
                />

                {/* Edit Assistant Coach Profile Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAssistantProfileError('');
                    setSavingAssistantProfile(true);
                    try {
                      await coachUpdateAssistantCoachProfile(assistant.uid, {
                        fullName: editAssistantName,
                        phone: editAssistantPhone,
                        specialty: editAssistantSpecialty,
                        cardCode: editAssistantCardCode,
                      });
                      showNotice(
                        `تم حفظ تعديلات الملف الشخصي والكارنيه للمدرب «${editAssistantName.trim()}».`
                      );
                    } catch (err) {
                      setAssistantProfileError(
                        err instanceof Error
                          ? err.message
                          : 'تعذر حفظ تعديلات الملف الشخصي.'
                      );
                    } finally {
                      setSavingAssistantProfile(false);
                    }
                  }}
                  className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#111315]">
                        تعديل بيانات الملف الشخصي والكارنيه
                      </h4>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        التغييرات تظهر فوراً على الكارنيه وحساب المدرب.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200 rounded">
                      صلاحية الكتالوج فقط
                    </span>
                  </div>

                  {assistantProfileError && (
                    <div className="p-3 bg-red-50 border border-red-200 text-[#B91C1C] rounded-lg text-xs font-semibold">
                      {assistantProfileError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        الاسم الكامل
                      </label>
                      <input
                        type="text"
                        required
                        value={editAssistantName}
                        onChange={(e) => setEditAssistantName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        رقم الهاتف
                      </label>
                      <input
                        type="tel"
                        required
                        dir="ltr"
                        value={editAssistantPhone}
                        onChange={(e) => setEditAssistantPhone(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        التخصص / اللعبة (تظهر على الكارنيه)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={editAssistantSpecialty}
                        onChange={(e) => setEditAssistantSpecialty(e.target.value)}
                        placeholder="مثال: ملاكمة · كيك بوكسينج"
                        className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        رقم الكارنيه
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={24}
                        value={editAssistantCardCode}
                        onChange={(e) => setEditAssistantCardCode(e.target.value)}
                        placeholder="ALB-C-1001"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#111315] text-right"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="text-xs text-zinc-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>
                        المستخدم:{' '}
                        <strong className="font-mono text-[#111315]" dir="ltr">
                          {loginId}
                        </strong>
                      </span>
                      {assistant.loginPasswordNote && (
                        <span>
                          كلمة المرور:{' '}
                          <strong className="font-mono text-[#111315]" dir="ltr">
                            {assistant.loginPasswordNote}
                          </strong>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={buildParentWhatsAppHref(assistant.phone, shareText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white rounded-lg"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>إرسال البيانات واتساب</span>
                      </a>
                      <button
                        type="submit"
                        disabled={savingAssistantProfile}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-[#1E3A8A] hover:bg-[#172554] text-white rounded-lg disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {savingAssistantProfile ? 'جاري الحفظ...' : 'حفظ بيانات الملف والكارنيه'}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
