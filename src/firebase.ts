import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  updateDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  buildReadingPlan,
  DEFAULT_COMPETITION_END_DATE,
  getChapterKey,
  getDayPlan,
  getDaysBetweenInclusive,
  getTodayDateString,
  TOTAL_GOSPEL_CHAPTERS,
} from './data/readingPlan';
import {
  DEFAULT_GAMES_CONFIG,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_QUIZ_POINTS,
  DEFAULT_SECTION_ORDER,
} from './data/defaultConfig';
import type {
  AppConfig,
  AppNotification,
  ChapterQuestionOverride,
  CompetitionConfig,
  ElementColorsConfig,
  ExtraQuizConfigItem,
  GamesConfig,
  LayoutSettings,
  PageSectionId,
  ParticipantRole,
  QuizPointsConfig,
  UserAccount,
} from './types';
import { normalizeNameKey } from './utils/digits';
import {
  buildSettledToCalendarDayPatch,
  calculateUserPointsBreakdown,
  getEffectiveCalendarProgress,
  getEffectiveExtraQuizzes,
  getEffectiveGamesConfig,
  getEffectiveQuizPoints,
} from './utils/pointsAndQuizzes';

export const ADMIN_EMAIL = 'thomasgawdat3@gmail.com';

const app = initializeApp(firebaseConfig);
function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  const isTransientOffline =
    errInfo.error.includes('code=unavailable') ||
    errInfo.error.includes('client is offline') ||
    errInfo.error.includes('Failed to get document because the client is offline');
  if (isTransientOffline) {
    console.warn('Firestore Offline/Transient Notice: ', JSON.stringify(errInfo));
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  return errInfo;
}

// Connection health test required on boot
async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore client is currently offline; operating with local cache.');
    }
  }
}
void testConnection();

export function isVerifiedAdminUser(user: FirebaseUser | null): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic 64-char hex digest if subtle crypto unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < data.length; i++) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= data[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part = ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(4);
  return part.slice(0, 64);
}

export async function getParticipantDocId(nameKey: string): Promise<string> {
  const hash = await sha256Hex(`yalla_negahaz_user:${nameKey}`);
  return `p_${hash.slice(0, 32)}`;
}

export async function hashParticipantPin(nameKey: string, cleanPin: string): Promise<string> {
  return sha256Hex(`yalla_negahaz_pin:${nameKey}:${cleanPin}`);
}

export function subscribeAdminAuth(cb: (user: FirebaseUser | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInDeveloperWithGoogle(): Promise<{
  ok: boolean;
  user?: FirebaseUser;
  errorCode?: string;
  errorMessage?: string;
}> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { ok: true, user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: code, errorMessage: message };
  }
}

export async function signOutDeveloperGoogle(): Promise<void> {
  await signOut(auth);
}

export function subscribeAppConfig(
  onUpdate: (remote: Partial<AppConfig>) => void
): Unsubscribe {
  const ref = doc(db, 'app_config', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const remote: Partial<AppConfig> = {
        ...(data as Partial<AppConfig>),
        logoDataUrl:
          typeof data.logoDataUrl === 'string' && data.logoDataUrl.length > 0
            ? data.logoDataUrl
            : null,
      };
      onUpdate(remote);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'app_config/main');
    }
  );
}

function sanitizeCompetition(comp?: CompetitionConfig): CompetitionConfig {
  return {
    enabled: Boolean(comp?.enabled),
    titleAr: String(comp?.titleAr || 'مسابقة صوم الميلاد').slice(0, 160),
    titleEn: String(comp?.titleEn || 'Nativity Fast Competition').slice(0, 160),
    descriptionAr: String(
      comp?.descriptionAr || 'أجب عن أسئلة المسابقة التي يضعها خدام الأسرة.'
    ).slice(0, 600),
    descriptionEn: String(
      comp?.descriptionEn || 'Answer the fellowship competition questions prepared by the servants.'
    ).slice(0, 600),
    rewardAr: String(comp?.rewardAr || '').slice(0, 200),
    rewardEn: String(comp?.rewardEn || '').slice(0, 200),
    pointsPerQuestion: Math.max(
      1,
      Math.min(200, Math.floor(Number(comp?.pointsPerQuestion) || 1))
    ),
    questions: (comp?.questions || []).slice(0, 60).map((q, idx) => ({
      id: String(q.id || `q_${idx + 1}`).slice(0, 64),
      questionAr: String(q.questionAr || '').slice(0, 300),
      questionEn: String(q.questionEn || '').slice(0, 300),
      optionsAr: (q.optionsAr || []).slice(0, 5).map((o) => String(o || '').slice(0, 160)),
      optionsEn: (q.optionsEn || []).slice(0, 5).map((o) => String(o || '').slice(0, 160)),
      correctIndex: Math.max(0, Math.min(4, Number(q.correctIndex) || 0)),
    })),
  };
}

function sanitizeGamesConfig(games?: GamesConfig): GamesConfig {
  const effective = getEffectiveGamesConfig({ games } as AppConfig);
  return {
    showBeirutVerses: games?.showBeirutVerses !== false,
    items: (effective.items || DEFAULT_GAMES_CONFIG.items).slice(0, 10).map((item) => ({
      id: item.id,
      enabled: Boolean(item.enabled),
      titleAr: String(item.titleAr || '').slice(0, 120),
      titleEn: String(item.titleEn || '').slice(0, 120),
      descriptionAr: String(item.descriptionAr || '').slice(0, 300),
      descriptionEn: String(item.descriptionEn || '').slice(0, 300),
      dailyLimit: Math.max(0, Math.min(20, Math.floor(Number(item.dailyLimit ?? 1)))),
      rewardPoints: Math.max(1, Math.min(100, Math.floor(Number(item.rewardPoints || 15)))),
      targetScore: Math.max(1, Math.min(5000, Math.floor(Number(item.targetScore || 100)))),
      durationSeconds: Math.max(10, Math.min(300, Math.floor(Number(item.durationSeconds || 45)))),
    })),
  };
}

function sanitizeExtraQuizzes(extraQuizzes?: ExtraQuizConfigItem[]): ExtraQuizConfigItem[] {
  const source = Array.isArray(extraQuizzes)
    ? extraQuizzes
    : getEffectiveExtraQuizzes();
  return source.slice(0, 30).map((eq, idx) => ({
    id: String(eq.id || `extra_${idx + 1}`).slice(0, 64),
    category: eq.category === 'general' ? 'general' : 'bible',
    difficulty:
      eq.difficulty === 'standard'
        ? 'standard'
        : eq.difficulty === 'medium'
        ? 'medium'
        : 'very_hard',
    enabled: eq.enabled !== false,
    pointsPerQuestion: Math.max(1, Math.min(200, Math.floor(Number(eq.pointsPerQuestion) || 1))),
    titleAr: String(eq.titleAr || '').slice(0, 160),
    titleEn: String(eq.titleEn || '').slice(0, 160),
    subtitleAr: String(eq.subtitleAr || '').slice(0, 240),
    subtitleEn: String(eq.subtitleEn || '').slice(0, 240),
    questions: (eq.questions || []).slice(0, 10).map((q, qIdx) => ({
      id: String(q.id || `eq_${idx + 1}_${qIdx + 1}`).slice(0, 64),
      questionAr: String(q.questionAr || '').slice(0, 300),
      questionEn: String(q.questionEn || '').slice(0, 300),
      optionsAr: (q.optionsAr || []).slice(0, 5).map((o) => String(o || '').slice(0, 160)),
      optionsEn: (q.optionsEn || []).slice(0, 5).map((o) => String(o || '').slice(0, 160)),
      correctIndex: Math.max(0, Math.min(4, Number(q.correctIndex) || 0)),
    })),
  }));
}

function sanitizeChapterOverrides(
  overrides?: Record<string, ChapterQuestionOverride>
): Record<string, ChapterQuestionOverride> {
  const out: Record<string, ChapterQuestionOverride> = {};
  if (!overrides || typeof overrides !== 'object') return out;
  for (const [k, v] of Object.entries(overrides).slice(0, 95)) {
    if (!v || typeof v !== 'object') continue;
    out[k.slice(0, 40)] = {
      questionAr: String(v.questionAr || '').slice(0, 300),
      questionEn: String(v.questionEn || '').slice(0, 300),
      optionsAr: (v.optionsAr || []).slice(0, 4).map((o) => String(o || '').slice(0, 160)),
      optionsEn: (v.optionsEn || []).slice(0, 4).map((o) => String(o || '').slice(0, 160)),
      correctIndex: Math.max(0, Math.min(3, Number(v.correctIndex) || 0)),
      disabled: Boolean(v.disabled),
    };
  }
  return out;
}

function sanitizeQuizPoints(qp?: QuizPointsConfig): QuizPointsConfig {
  const eff = getEffectiveQuizPoints({ quizPoints: qp } as AppConfig);
  return {
    gospelQuizPoints: Math.max(1, Math.min(200, Math.floor(Number(eff.gospelQuizPoints || DEFAULT_QUIZ_POINTS.gospelQuizPoints)))),
    hardQuizPoints: Math.max(1, Math.min(200, Math.floor(Number(eff.hardQuizPoints || DEFAULT_QUIZ_POINTS.hardQuizPoints)))),
    competitionQuizPoints: Math.max(1, Math.min(200, Math.floor(Number(eff.competitionQuizPoints || DEFAULT_QUIZ_POINTS.competitionQuizPoints)))),
  };
}

function sanitizeNotifications(list?: AppNotification[]): AppNotification[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item === 'object' && typeof item.messageAr === 'string')
    .slice(0, 60)
    .map((item, idx) => ({
      id: String(item.id || `notif_${Date.now()}_${idx}`).slice(0, 64),
      targetType: item.targetType === 'user' ? 'user' : 'all',
      ...(item.targetType === 'user' && item.targetUserId
        ? { targetUserId: String(item.targetUserId).slice(0, 128) }
        : {}),
      ...(item.targetType === 'user' && item.targetUserCloudId
        ? { targetUserCloudId: String(item.targetUserCloudId).slice(0, 128) }
        : {}),
      ...(item.targetType === 'user' && item.targetUserName
        ? { targetUserName: String(item.targetUserName).slice(0, 120) }
        : {}),
      titleAr: String(item.titleAr || '').slice(0, 160),
      titleEn: String(item.titleEn || '').slice(0, 160),
      messageAr: String(item.messageAr || '').slice(0, 1000),
      messageEn: String(item.messageEn || '').slice(0, 1000),
      tone:
        item.tone === 'warning' || item.tone === 'celebration' ? item.tone : 'info',
      senderName: String(item.senderName || 'الخادم').slice(0, 120),
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
    }));
}

function sanitizeDailyGamePlays(plays?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!plays || typeof plays !== 'object') return out;
  const entries = Object.entries(plays)
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => {
      const dateA = a.slice(-10);
      const dateB = b.slice(-10);
      return dateA < dateB ? -1 : dateA > dateB ? 1 : a.localeCompare(b);
    })
    .slice(-120);
  for (const [k, v] of entries) {
    out[k.slice(0, 48)] = Math.min(100, Math.floor(v));
  }
  return out;
}

const VALID_SECTIONS: PageSectionId[] = [
  'hero',
  'progress',
  'gospels',
  'quotePractices',
  'competition',
];

function sanitizeSectionOrder(order?: PageSectionId[]): PageSectionId[] {
  const result: PageSectionId[] = [];
  for (const id of order || []) {
    if (VALID_SECTIONS.includes(id) && !result.includes(id)) {
      result.push(id);
    }
  }
  for (const id of DEFAULT_SECTION_ORDER) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

function sanitizeLayoutSettings(layout?: Partial<LayoutSettings>): LayoutSettings {
  return {
    heroLogoPosition:
      layout?.heroLogoPosition === 'top' || layout?.heroLogoPosition === 'banner'
        ? layout.heroLogoPosition
        : DEFAULT_LAYOUT_SETTINGS.heroLogoPosition,
    heroArrangement:
      layout?.heroArrangement === 'journey-first'
        ? 'journey-first'
        : DEFAULT_LAYOUT_SETTINGS.heroArrangement,
    logoShape:
      layout?.logoShape === 'circle' || layout?.logoShape === 'square'
        ? layout.logoShape
        : DEFAULT_LAYOUT_SETTINGS.logoShape,
    logoSize:
      layout?.logoSize === 'sm' || layout?.logoSize === 'lg'
        ? layout.logoSize
        : DEFAULT_LAYOUT_SETTINGS.logoSize,
    cardsArrangement:
      layout?.cardsArrangement === 'stacked' || layout?.cardsArrangement === 'compact'
        ? layout.cardsArrangement
        : DEFAULT_LAYOUT_SETTINGS.cardsArrangement,
  };
}

const ELEMENT_COLOR_KEYS: (keyof ElementColorsConfig)[] = [
  'headerBg',
  'headerText',
  'heroBg',
  'heroNameColor',
  'heroSubtitleColor',
  'progressBg',
  'progressText',
  'progressBarColor',
  'readerBg',
  'readerText',
  'quoteBg',
  'quoteText',
  'practicesBg',
  'practicesText',
  'competitionBg',
  'competitionText',
  'footerBg',
  'footerText',
];

function sanitizeElementColors(colors?: ElementColorsConfig): ElementColorsConfig {
  const out: ElementColorsConfig = {};
  if (!colors) return out;
  for (const key of ELEMENT_COLOR_KEYS) {
    const val = colors[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = val.trim().slice(0, 20);
    }
  }
  return out;
}

export async function publishAppConfigToCloud(
  config: AppConfig,
  servantDocId?: string
): Promise<{ ok: boolean; updatedAt?: number; error?: string }> {
  const currentUser = auth.currentUser;
  const adminVerified = isVerifiedAdminUser(currentUser);
  const resolvedServantId = !adminVerified && servantDocId ? servantDocId.slice(0, 128) : '';
  if (!adminVerified && !resolvedServantId) {
    return { ok: false, error: 'not-admin-auth' };
  }

  const now = Date.now();
  const logoStr = typeof config.logoDataUrl === 'string' ? config.logoDataUrl : '';
  if (logoStr.length > 220000) {
    return { ok: false, error: 'logo-too-large' };
  }

  const payload = {
    logoDataUrl: logoStr,
    accentColor: (config.accentColor || '#DC2626').slice(0, 20),
    lightCanvasColor: (config.lightCanvasColor || '#FAF7F4').slice(0, 20),
    darkCanvasColor: (config.darkCanvasColor || '#181214').slice(0, 20),
    lightTextColor: (config.lightTextColor || '').slice(0, 20),
    darkTextColor: (config.darkTextColor || '').slice(0, 20),
    fontPreset: config.fontPreset || 'cairo',
    radiusPreset: config.radiusPreset || 'soft',
    cardStyle: config.cardStyle || 'bordered',
    heroIcon: config.heroIcon || 'heart',
    heroIconSize: config.heroIconSize || 'md',
    progressStyle: config.progressStyle || 'journey',
    sectionOrder: sanitizeSectionOrder(config.sectionOrder),
    layoutSettings: sanitizeLayoutSettings(config.layoutSettings),
    elementColors: sanitizeElementColors(config.elementColors),
    journeyMigrated: true,
    pin2027Migrated: true,
    lentStartDate: (config.lentStartDate || getTodayDateString()).slice(0, 20),
    lentEndDate: (config.lentEndDate || DEFAULT_COMPETITION_END_DATE).slice(0, 20),
    sequentialLock: Boolean(config.sequentialLock),
    dailyCalendarLock: config.dailyCalendarLock !== false,
    christmasTheme: config.christmasTheme !== false,
    copy: config.copy,
    quotes: (config.quotes || []).slice(0, 60),
    practices: (config.practices || []).slice(0, 100),
    competition: sanitizeCompetition(config.competition),
    games: sanitizeGamesConfig(config.games),
    extraQuizzes: sanitizeExtraQuizzes(config.extraQuizzes),
    medGkMigrated: Boolean(config.medGkMigrated),
    onePointPerQuizMigrated: true,
    chapterQuestionOverrides: sanitizeChapterOverrides(config.chapterQuestionOverrides),
    quizPoints: sanitizeQuizPoints(config.quizPoints),
    notifications: sanitizeNotifications(config.notifications),
    updatedAt: now,
    updatedBy: adminVerified ? currentUser!.uid : resolvedServantId,
  };

  try {
    await setDoc(doc(db, 'app_config', 'main'), payload);
    return { ok: true, updatedAt: now };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, 'app_config/main');
    return { ok: false, error: info.error };
  }
}

export async function publishServantContentToCloud(
  servantDocId: string,
  config: AppConfig
): Promise<{ ok: boolean; updatedAt?: number; error?: string }> {
  if (!servantDocId) {
    return { ok: false, error: 'missing-servant-id' };
  }
  const now = Date.now();
  const ref = doc(db, 'app_config', 'main');
  const patch = {
    quotes: (config.quotes || []).slice(0, 60),
    practices: (config.practices || []).slice(0, 100),
    competition: sanitizeCompetition(config.competition),
    games: sanitizeGamesConfig(config.games),
    extraQuizzes: sanitizeExtraQuizzes(config.extraQuizzes),
    medGkMigrated: Boolean(config.medGkMigrated),
    onePointPerQuizMigrated: true,
    chapterQuestionOverrides: sanitizeChapterOverrides(config.chapterQuestionOverrides),
    quizPoints: sanitizeQuizPoints(config.quizPoints),
    notifications: sanitizeNotifications(config.notifications),
    lentStartDate: (config.lentStartDate || getTodayDateString()).slice(0, 20),
    lentEndDate: (config.lentEndDate || DEFAULT_COMPETITION_END_DATE).slice(0, 20),
    accentColor: (config.accentColor || '#DC2626').slice(0, 20),
    lightCanvasColor: (config.lightCanvasColor || '#FAF7F4').slice(0, 20),
    darkCanvasColor: (config.darkCanvasColor || '#181214').slice(0, 20),
    lightTextColor: (config.lightTextColor || '').slice(0, 20),
    darkTextColor: (config.darkTextColor || '').slice(0, 20),
    fontPreset: config.fontPreset || 'cairo',
    radiusPreset: config.radiusPreset || 'soft',
    cardStyle: config.cardStyle || 'bordered',
    heroIcon: config.heroIcon || 'heart',
    heroIconSize: config.heroIconSize || 'md',
    progressStyle: config.progressStyle || 'journey',
    sectionOrder: sanitizeSectionOrder(config.sectionOrder),
    layoutSettings: sanitizeLayoutSettings(config.layoutSettings),
    elementColors: sanitizeElementColors(config.elementColors),
    dailyCalendarLock: config.dailyCalendarLock !== false,
    christmasTheme: config.christmasTheme !== false,
    updatedAt: now,
    updatedBy: servantDocId.slice(0, 128),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return publishAppConfigToCloud(config, servantDocId);
    }
    await updateDoc(ref, patch);
    return { ok: true, updatedAt: now };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.UPDATE, 'app_config/main');
    return { ok: false, error: info.error };
  }
}

export async function publishNotificationsToCloud(
  notifications: AppNotification[],
  fullConfig: AppConfig,
  servantDocId?: string
): Promise<{ ok: boolean; updatedAt?: number; error?: string }> {
  const currentUser = auth.currentUser;
  const adminVerified = isVerifiedAdminUser(currentUser);
  const resolvedServantId = !adminVerified && servantDocId ? servantDocId.slice(0, 128) : '';
  if (!adminVerified && !resolvedServantId) {
    return { ok: false, error: 'not-authorized' };
  }

  const sanitized = sanitizeNotifications(notifications);
  const now = Date.now();
  const ref = doc(db, 'app_config', 'main');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return publishAppConfigToCloud(
        { ...fullConfig, notifications: sanitized },
        resolvedServantId || undefined
      );
    }
    await updateDoc(ref, {
      notifications: sanitized,
      updatedAt: now,
      updatedBy: adminVerified ? currentUser!.uid : resolvedServantId,
    });
    return { ok: true, updatedAt: now };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.UPDATE, 'app_config/main');
    return { ok: false, error: info.error };
  }
}

function computeParticipantProgressFields(
  user: UserAccount,
  config: AppConfig
): { completedChapters: number; percent: number; streak: number } {
  const cal = getEffectiveCalendarProgress(user, config);
  const completedSet = new Set(cal.effectiveCompletedDays);
  const completedChaptersClamped = Math.min(
    TOTAL_GOSPEL_CHAPTERS,
    Math.max(0, cal.effectiveChapterKeys.size)
  );
  const percent = Math.min(
    100,
    Math.max(0, Math.round((completedChaptersClamped / TOTAL_GOSPEL_CHAPTERS) * 100))
  );

  const sorted = [...completedSet].sort((a, b) => a - b);
  let streak = 0;
  if (sorted.length > 0) {
    const effectiveCurrent = cal.dailyCalendarLockEnabled
      ? Math.min(user.currentDay || 1, cal.calendarMaxDay)
      : user.currentDay;
    let anchor = sorted[sorted.length - 1];
    if (completedSet.has(effectiveCurrent)) {
      anchor = effectiveCurrent;
    }
    let cursor = anchor;
    while (cursor >= 1 && completedSet.has(cursor)) {
      streak++;
      cursor--;
    }
  }

  return {
    completedChapters: completedChaptersClamped,
    percent,
    streak,
  };
}

export async function lookupParticipantInCloud(
  nameKey: string
): Promise<{
  exists: boolean;
  deletedPreviously?: boolean;
  offlineOrError?: boolean;
  docId: string;
  data?: {
    id: string;
    fullName: string;
    pinHash: string;
    role?: ParticipantRole;
    currentDay: number;
    completedDays: number[];
    passedChapters: Record<string, boolean>;
    checkedPractices: Record<string, boolean>;
    competitionAnswers?: Record<string, number>;
    quizAnswers?: Record<string, number>;
    dailyGamePlays?: Record<string, number>;
    gameWins?: number;
    gamePoints?: number;
    registrationBonus?: number;
    points?: number;
    readerFontSize: number;
    planStartDate: string;
    createdAt: string;
    updatedAt: number;
  };
}> {
  const docId = await getParticipantDocId(nameKey);
  try {
    const snap = await getDoc(doc(db, 'participants', docId));
    if (!snap.exists()) {
      return { exists: false, docId };
    }
    const raw = snap.data() as Record<string, unknown>;
    if (raw.deleted === true) {
      return { exists: false, deletedPreviously: true, docId };
    }
    return {
      exists: true,
      docId,
      data: raw as {
        id: string;
        fullName: string;
        pinHash: string;
        role?: ParticipantRole;
        currentDay: number;
        completedDays: number[];
        passedChapters: Record<string, boolean>;
        checkedPractices: Record<string, boolean>;
        competitionAnswers?: Record<string, number>;
        quizAnswers?: Record<string, number>;
        dailyGamePlays?: Record<string, number>;
        gameWins?: number;
        gamePoints?: number;
        registrationBonus?: number;
        points?: number;
        readerFontSize: number;
        planStartDate: string;
        createdAt: string;
        updatedAt: number;
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `participants/${docId}`);
    return { exists: false, offlineOrError: true, docId };
  }
}

function buildSummaryEntry(user: UserAccount, docId: string, config: AppConfig) {
  const metrics = computeParticipantProgressFields(user, config);
  const pts = calculateUserPointsBreakdown(user, config);
  return {
    id: docId,
    fullName: user.fullName.slice(0, 120),
    role: user.role === 'servant' ? 'servant' : 'member',
    currentDay: Math.max(1, Math.min(200, user.currentDay || 1)),
    completedDays: (user.completedDays || [])
      .filter((d) => typeof d === 'number' && Number.isFinite(d))
      .slice(0, 200),
    passedChapters: user.passedChapters || {},
    checkedPractices: user.checkedPractices || {},
    competitionAnswers: user.competitionAnswers || {},
    quizAnswers: user.quizAnswers || {},
    gameWins: pts.gameWins,
    gamePoints: pts.gamePoints,
    registrationBonus: pts.bonusPoints,
    points: pts.totalPoints,
    planStartDate: (user.planStartDate || getTodayDateString()).slice(0, 20),
    completedChapters: metrics.completedChapters,
    percent: metrics.percent,
    streak: metrics.streak,
    createdAt: (user.createdAt || new Date().toISOString()).slice(0, 40),
    updatedAt: user.updatedAt || Date.now(),
  };
}

const SUMMARY_SHARD_COUNT = 32;
const ALL_SUMMARY_SHARD_IDS: string[] = Array.from(
  { length: SUMMARY_SHARD_COUNT },
  (_, i) => `shard_${String(i).padStart(2, '0')}`
);

export function getSummaryShardId(docId: string): string {
  const hexPrefix = docId.startsWith('p_') ? docId.slice(2, 4) : '';
  const parsed = /^[0-9a-fA-F]{2}$/.test(hexPrefix)
    ? parseInt(hexPrefix, 16)
    : Array.from(docId).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const idx = Math.abs(parsed) % SUMMARY_SHARD_COUNT;
  return `shard_${String(idx).padStart(2, '0')}`;
}

function isFirestoreNotFoundError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'not-found' ||
    msg.includes('No document to update') ||
    msg.includes('NOT_FOUND')
  );
}

export async function upsertParticipantSummaryInCloud(
  user: UserAccount,
  config: AppConfig
): Promise<void> {
  const nameKey = normalizeNameKey(user.fullName);
  const docId = user.cloudId || (await getParticipantDocId(nameKey));
  const shardId = getSummaryShardId(docId);
  const summaryRef = doc(db, 'participants_summary', shardId);
  const entry = buildSummaryEntry(user, docId, config);
  const now = Date.now();
  try {
    await updateDoc(summaryRef, {
      [`entries.${docId}`]: entry,
      updatedAt: now,
    });
  } catch (err) {
    if (isFirestoreNotFoundError(err)) {
      try {
        await setDoc(summaryRef, {
          entries: { [docId]: entry },
          updatedAt: now,
        });
        return;
      } catch (createErr) {
        try {
          await updateDoc(summaryRef, {
            [`entries.${docId}`]: entry,
            updatedAt: now,
          });
          return;
        } catch {
          handleFirestoreError(createErr, OperationType.WRITE, `participants_summary/${shardId}`);
        }
      }
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, `participants_summary/${shardId}`);
  }
}

export async function backfillParticipantsSummaryInCloud(
  users: UserAccount[],
  config: AppConfig
): Promise<void> {
  if (users.length === 0) return;

  const grouped = new Map<string, { docId: string; user: UserAccount }[]>();
  for (const u of users) {
    const nameKey = normalizeNameKey(u.fullName);
    const docId = u.cloudId || (await getParticipantDocId(nameKey));
    const shardId = getSummaryShardId(docId);
    const bucket = grouped.get(shardId) || [];
    bucket.push({ docId, user: u });
    grouped.set(shardId, bucket);
  }

  for (const [shardId, bucket] of grouped.entries()) {
    const summaryRef = doc(db, 'participants_summary', shardId);
    try {
      const snap = await getDoc(summaryRef);
      const existingEntries = snap.exists()
        ? ((snap.data()?.entries as Record<string, Record<string, unknown>>) || {})
        : {};
      const dotUpdates: Record<string, unknown> = {};
      const initialEntries: Record<string, Record<string, unknown>> = {};
      let changedCount = 0;

      for (const { docId, user } of bucket) {
        const prev = existingEntries[docId];
        const prevTs = typeof prev?.updatedAt === 'number' ? prev.updatedAt : 0;
        const curTs = user.updatedAt || 0;
        const entry = buildSummaryEntry(user, docId, config);
        const prevPts = typeof prev?.points === 'number' ? prev.points : -1;
        if (
          !prev ||
          curTs > prevTs ||
          prev.role !== (user.role || 'member') ||
          prevPts !== entry.points
        ) {
          dotUpdates[`entries.${docId}`] = entry;
          initialEntries[docId] = entry;
          changedCount++;
        }
      }

      if (changedCount === 0 && snap.exists()) continue;

      const now = Date.now();
      if (!snap.exists()) {
        await setDoc(summaryRef, {
          entries: initialEntries,
          updatedAt: now,
        });
      } else {
        await updateDoc(summaryRef, {
          ...dotUpdates,
          updatedAt: now,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `participants_summary/${shardId}`);
    }
  }
}

export async function reconcileParticipantPointsInCloud(
  users: UserAccount[],
  config: AppConfig
): Promise<number> {
  if (!isVerifiedAdminUser(auth.currentUser) || users.length === 0) return 0;
  let updatedCount = 0;
  for (const u of users) {
    const docId = u.cloudId || (await getParticipantDocId(normalizeNameKey(u.fullName)));
    const pts = calculateUserPointsBreakdown(u, config);
    const metrics = computeParticipantProgressFields(u, config);
    if (
      typeof u.points === 'number' &&
      u.points === pts.totalPoints
    ) {
      continue;
    }
    try {
      await updateDoc(doc(db, 'participants', docId), {
        points: pts.totalPoints,
        gameWins: pts.gameWins,
        gamePoints: pts.gamePoints,
        completedChapters: metrics.completedChapters,
        percent: metrics.percent,
        streak: metrics.streak,
        updatedAt: Date.now(),
      });
      updatedCount++;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `participants/${docId}`);
    }
  }
  return updatedCount;
}

export async function settleParticipantToCalendarDayInCloud(params: {
  targetUser: UserAccount;
  config: AppConfig;
}): Promise<{ ok: boolean; settledUser?: UserAccount; error?: string }> {
  const { targetUser, config } = params;
  const nameKey = normalizeNameKey(targetUser.fullName);
  const docId = targetUser.cloudId || (await getParticipantDocId(nameKey));
  const now = Date.now();
  const patch = buildSettledToCalendarDayPatch(targetUser, config);
  const settledUser: UserAccount = {
    ...targetUser,
    cloudId: docId,
    currentDay: patch.currentDay,
    completedDays: patch.completedDays,
    passedChapters: patch.passedChapters,
    quizAnswers: patch.quizAnswers,
    updatedAt: now,
  };
  const metrics = computeParticipantProgressFields(settledUser, config);
  const pts = calculateUserPointsBreakdown(settledUser, config);
  settledUser.points = pts.totalPoints;

  try {
    const participantRef = doc(db, 'participants', docId);
    const snap = await getDoc(participantRef);
    if (snap.exists() && snap.data()?.deleted !== true) {
      await updateDoc(participantRef, {
        currentDay: settledUser.currentDay,
        completedDays: settledUser.completedDays,
        passedChapters: settledUser.passedChapters,
        quizAnswers: settledUser.quizAnswers,
        completedChapters: metrics.completedChapters,
        percent: metrics.percent,
        streak: metrics.streak,
        points: pts.totalPoints,
        updatedAt: now,
      });
    }
    await upsertParticipantSummaryInCloud(settledUser, config);
    return { ok: true, settledUser };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.UPDATE, `participants/${docId}`);
    return { ok: false, error: info.error };
  }
}

export async function createParticipantInCloud(
  user: UserAccount,
  pinHash: string,
  config: AppConfig
): Promise<boolean> {
  const nameKey = normalizeNameKey(user.fullName);
  const docId = user.cloudId || (await getParticipantDocId(nameKey));
  const metrics = computeParticipantProgressFields(user, config);
  const pts = calculateUserPointsBreakdown(user, config);
  const now = Date.now();
  const payload = {
    id: docId,
    fullName: user.fullName.slice(0, 120),
    pinHash,
    role: 'member' as const,
    currentDay: Math.max(1, Math.min(200, user.currentDay || 1)),
    completedDays: (user.completedDays || [])
      .filter((d) => typeof d === 'number' && Number.isFinite(d))
      .slice(0, 200),
    passedChapters: user.passedChapters || {},
    checkedPractices: user.checkedPractices || {},
    competitionAnswers: user.competitionAnswers || {},
    quizAnswers: user.quizAnswers || {},
    dailyGamePlays: sanitizeDailyGamePlays(user.dailyGamePlays),
    gameWins: pts.gameWins,
    gamePoints: pts.gamePoints,
    registrationBonus: pts.bonusPoints,
    points: pts.totalPoints,
    readerFontSize: Math.max(12, Math.min(40, user.readerFontSize || 21)),
    planStartDate: (user.planStartDate || getTodayDateString()).slice(0, 20),
    completedChapters: metrics.completedChapters,
    percent: metrics.percent,
    streak: metrics.streak,
    createdAt: (user.createdAt || new Date().toISOString()).slice(0, 40),
    updatedAt: now,
    deleted: false,
  };

  try {
    await setDoc(doc(db, 'participants', docId), payload);
    void upsertParticipantSummaryInCloud({ ...user, cloudId: docId, role: 'member', updatedAt: now }, config);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `participants/${docId}`);
    return false;
  }
}

export async function syncParticipantProgressToCloud(
  user: UserAccount,
  config: AppConfig,
  options?: { skipSummary?: boolean; skipPreRead?: boolean }
): Promise<void> {
  const { skipSummary = false, skipPreRead = false } = options || {};
  const nameKey = normalizeNameKey(user.fullName);
  const docId = user.cloudId || (await getParticipantDocId(nameKey));
  const ref = doc(db, 'participants', docId);
  const metrics = computeParticipantProgressFields(user, config);
  const pts = calculateUserPointsBreakdown(user, config);
  const now = Date.now();

  const updatePayload: Record<string, unknown> = {
    currentDay: Math.max(1, Math.min(200, user.currentDay || 1)),
    completedDays: (user.completedDays || [])
      .filter((d) => typeof d === 'number' && Number.isFinite(d))
      .slice(0, 200),
    passedChapters: user.passedChapters || {},
    checkedPractices: user.checkedPractices || {},
    competitionAnswers: user.competitionAnswers || {},
    quizAnswers: user.quizAnswers || {},
    dailyGamePlays: sanitizeDailyGamePlays(user.dailyGamePlays),
    gameWins: pts.gameWins,
    gamePoints: pts.gamePoints,
    points: pts.totalPoints,
    readerFontSize: Math.max(12, Math.min(40, user.readerFontSize || 21)),
    completedChapters: metrics.completedChapters,
    percent: metrics.percent,
    streak: metrics.streak,
    updatedAt: now,
  };

  try {
    if (skipPreRead) {
      try {
        await updateDoc(ref, updatePayload);
        if (!skipSummary) {
          void upsertParticipantSummaryInCloud({ ...user, cloudId: docId, updatedAt: now }, config);
        }
        return;
      } catch (fastErr) {
        if (!isFirestoreNotFoundError(fastErr)) {
          throw fastErr;
        }
        const pinHash =
          user.pinHash || (user.pin ? await hashParticipantPin(nameKey, user.pin) : '');
        if (!pinHash) return;
        await createParticipantInCloud(user, pinHash, config);
        return;
      }
    }

    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const pinHash =
        user.pinHash || (user.pin ? await hashParticipantPin(nameKey, user.pin) : '');
      if (!pinHash) return;
      await createParticipantInCloud(user, pinHash, config);
      return;
    }

    const existingData = existingSnap.data() as {
      completedDays?: unknown[];
      planStartDate?: string;
      deleted?: boolean;
    };
    if (existingData?.deleted === true) {
      return;
    }
    const existingCompletedCount = Array.isArray(existingData?.completedDays)
      ? existingData.completedDays.length
      : 0;

    if (
      existingCompletedCount === 0 &&
      (user.completedDays || []).length === 0 &&
      user.planStartDate &&
      existingData?.planStartDate !== user.planStartDate
    ) {
      updatePayload.planStartDate = user.planStartDate.slice(0, 20);
    }

    await updateDoc(ref, updatePayload);
    if (!skipSummary) {
      void upsertParticipantSummaryInCloud({ ...user, cloudId: docId, updatedAt: now }, config);
    }
  } catch (err: unknown) {
    handleFirestoreError(err, OperationType.UPDATE, `participants/${docId}`);
  }
}

export async function deleteParticipantInCloud(params: {
  targetUser: UserAccount;
  actorIsAdmin: boolean;
  servantDocId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { targetUser, actorIsAdmin, servantDocId } = params;
  const nameKey = normalizeNameKey(targetUser.fullName);
  const docId = targetUser.cloudId || (await getParticipantDocId(nameKey));
  const now = Date.now();
  const shardId = getSummaryShardId(docId);

  try {
    // 1. Delete from sharded leaderboard summary (and legacy main if present)
    try {
      await updateDoc(doc(db, 'participants_summary', shardId), {
        [`entries.${docId}`]: deleteField(),
        updatedAt: now,
      });
    } catch (shardErr) {
      if (!isFirestoreNotFoundError(shardErr)) {
        handleFirestoreError(shardErr, OperationType.UPDATE, `participants_summary/${shardId}`);
      }
    }
    try {
      await updateDoc(doc(db, 'participants_summary', 'main'), {
        [`entries.${docId}`]: deleteField(),
        updatedAt: now,
      });
    } catch {
      // Ignore if legacy summary doc does not exist
    }

    // 2. Delete or soft-wipe participant doc depending on authority
    const participantRef = doc(db, 'participants', docId);
    if (actorIsAdmin && isVerifiedAdminUser(auth.currentUser)) {
      await deleteDoc(participantRef);
      return { ok: true };
    }

    if (!servantDocId || servantDocId === docId) {
      return { ok: false, error: 'not-authorized-or-self' };
    }

    const snap = await getDoc(participantRef);
    if (!snap.exists()) {
      return { ok: true };
    }

    await updateDoc(participantRef, {
      deleted: true,
      deletedAt: now,
      deletedBy: servantDocId.slice(0, 128),
      fullName: 'حساب محذوف',
      pinHash: 'deleted_account_0000',
      role: 'member',
      points: 0,
      gameWins: 0,
      gamePoints: 0,
      registrationBonus: 0,
      dailyGamePlays: {},
      completedDays: [],
      passedChapters: {},
      checkedPractices: {},
      competitionAnswers: {},
      quizAnswers: {},
      completedChapters: 0,
      percent: 0,
      streak: 0,
      updatedAt: now,
    });
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.DELETE, `participants/${docId}`);
    return { ok: false, error: info.error };
  }
}

export async function promoteParticipantRoleInCloud(
  user: UserAccount,
  nextRole: ParticipantRole,
  config: AppConfig
): Promise<{ ok: boolean; error?: string }> {
  const currentUser = auth.currentUser;
  if (!isVerifiedAdminUser(currentUser)) {
    return { ok: false, error: 'not-admin-auth' };
  }
  const nameKey = normalizeNameKey(user.fullName);
  const docId = user.cloudId || (await getParticipantDocId(nameKey));
  const ref = doc(db, 'participants', docId);
  const now = Date.now();

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const pinHash =
        user.pinHash || (user.pin ? await hashParticipantPin(nameKey, user.pin) : '');
      if (!pinHash) return { ok: false, error: 'missing-pin-hash' };
      const metrics = computeParticipantProgressFields(user, config);
      const pts = calculateUserPointsBreakdown(user, config);
      await setDoc(ref, {
        id: docId,
        fullName: user.fullName.slice(0, 120),
        pinHash,
        role: nextRole,
        currentDay: Math.max(1, Math.min(200, user.currentDay || 1)),
        completedDays: (user.completedDays || []).slice(0, 200),
        passedChapters: user.passedChapters || {},
        checkedPractices: user.checkedPractices || {},
        competitionAnswers: user.competitionAnswers || {},
        quizAnswers: user.quizAnswers || {},
        gameWins: pts.gameWins,
        gamePoints: pts.gamePoints,
        registrationBonus: pts.bonusPoints,
        points: pts.totalPoints,
        readerFontSize: Math.max(12, Math.min(40, user.readerFontSize || 21)),
        planStartDate: (user.planStartDate || getTodayDateString()).slice(0, 20),
        completedChapters: metrics.completedChapters,
        percent: metrics.percent,
        streak: metrics.streak,
        createdAt: (user.createdAt || new Date().toISOString()).slice(0, 40),
        updatedAt: now,
      });
    } else {
      await updateDoc(ref, {
        role: nextRole,
        updatedAt: now,
      });
    }
    await upsertParticipantSummaryInCloud(
      { ...user, cloudId: docId, role: nextRole, updatedAt: now },
      config
    );
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.UPDATE, `participants/${docId}`);
    return { ok: false, error: info.error };
  }
}

export function subscribeParticipantSelf(
  docId: string,
  onUpdate: (patch: {
    role: ParticipantRole;
    deleted?: boolean;
    remoteProgressPatch?: {
      currentDay: number;
      completedDays: number[];
      passedChapters: Record<string, boolean>;
      quizAnswers: Record<string, number>;
      points?: number;
      updatedAt: number;
    };
  }) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'participants', docId),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const role: ParticipantRole = data.role === 'servant' ? 'servant' : 'member';
      const updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : 0;
      const remoteProgressPatch =
        updatedAt > 0
          ? {
              currentDay: typeof data.currentDay === 'number' ? data.currentDay : 1,
              completedDays: Array.isArray(data.completedDays)
                ? (data.completedDays as number[])
                : [],
              passedChapters:
                data.passedChapters && typeof data.passedChapters === 'object'
                  ? (data.passedChapters as Record<string, boolean>)
                  : {},
              quizAnswers:
                data.quizAnswers && typeof data.quizAnswers === 'object'
                  ? (data.quizAnswers as Record<string, number>)
                  : {},
              points: typeof data.points === 'number' ? data.points : undefined,
              updatedAt,
            }
          : undefined;
      onUpdate({ role, deleted: data.deleted === true, remoteProgressPatch });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `participants/${docId}`);
    }
  );
}

function mapParticipantDoc(id: string, data: Record<string, unknown>): UserAccount {
  const fullName = String(data.fullName || '');
  return {
    id: normalizeNameKey(fullName) || id,
    cloudId: id,
    fullName,
    pin: '',
    pinHash: typeof data.pinHash === 'string' ? data.pinHash : undefined,
    role: data.role === 'servant' ? 'servant' : 'member',
    currentDay: typeof data.currentDay === 'number' ? data.currentDay : 1,
    completedDays: Array.isArray(data.completedDays)
      ? (data.completedDays as number[])
      : [],
    passedChapters:
      data.passedChapters && typeof data.passedChapters === 'object'
        ? (data.passedChapters as Record<string, boolean>)
        : {},
    checkedPractices:
      data.checkedPractices && typeof data.checkedPractices === 'object'
        ? (data.checkedPractices as Record<string, boolean>)
        : {},
    competitionAnswers:
      data.competitionAnswers && typeof data.competitionAnswers === 'object'
        ? (data.competitionAnswers as Record<string, number>)
        : {},
    quizAnswers:
      data.quizAnswers && typeof data.quizAnswers === 'object'
        ? (data.quizAnswers as Record<string, number>)
        : {},
    dailyGamePlays:
      data.dailyGamePlays && typeof data.dailyGamePlays === 'object'
        ? (data.dailyGamePlays as Record<string, number>)
        : {},
    gameWins: typeof data.gameWins === 'number' ? data.gameWins : 0,
    gamePoints: typeof data.gamePoints === 'number' ? data.gamePoints : 0,
    registrationBonus:
      typeof data.registrationBonus === 'number' ? data.registrationBonus : 0,
    points: typeof data.points === 'number' ? data.points : undefined,
    readerFontSize:
      typeof data.readerFontSize === 'number' ? data.readerFontSize : 21,
    planStartDate:
      typeof data.planStartDate === 'string' ? data.planStartDate : undefined,
    createdAt:
      typeof data.createdAt === 'string'
        ? data.createdAt
        : new Date().toISOString(),
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : undefined,
    deleted: data.deleted === true,
  };
}

export function subscribeAllParticipants(
  onUsers: (users: UserAccount[]) => void
): Unsubscribe {
  const colRef = collection(db, 'participants');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: UserAccount[] = snapshot.docs
        .map((d) => mapParticipantDoc(d.id, d.data() as Record<string, unknown>))
        .filter((u) => !u.deleted);
      onUsers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'participants');
    }
  );
}

export async function fetchAllParticipantsOnce(): Promise<{
  ok: boolean;
  users: UserAccount[];
}> {
  try {
    const snapshot = await getDocs(collection(db, 'participants'));
    const list: UserAccount[] = snapshot.docs
      .map((d) => mapParticipantDoc(d.id, d.data() as Record<string, unknown>))
      .filter((u) => !u.deleted);
    return { ok: true, users: list };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'participants');
    return { ok: false, users: [] };
  }
}

export function subscribeParticipantsSummary(
  onUsers: (users: UserAccount[]) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'participants_summary', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onUsers([]);
        return;
      }
      const entries = (snap.data()?.entries as Record<string, Record<string, unknown>>) || {};
      const list = Object.entries(entries)
        .map(([docId, entry]) => mapParticipantDoc(docId, entry))
        .filter((u) => !u.deleted);
      onUsers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'participants_summary/main');
    }
  );
}

export async function fetchParticipantsSummaryOnce(): Promise<{
  ok: boolean;
  users: UserAccount[];
}> {
  try {
    const idsToFetch = ['main', ...ALL_SUMMARY_SHARD_IDS];
    const snaps = await Promise.all(
      idsToFetch.map((id) => getDoc(doc(db, 'participants_summary', id)))
    );
    const mergedMap = new Map<string, Record<string, unknown>>();

    for (const snap of snaps) {
      if (!snap.exists()) continue;
      const entries = (snap.data()?.entries as Record<string, Record<string, unknown>>) || {};
      for (const [docId, entry] of Object.entries(entries)) {
        if (!entry || entry.deleted === true) continue;
        const prev = mergedMap.get(docId);
        const prevTs = typeof prev?.updatedAt === 'number' ? prev.updatedAt : 0;
        const nextTs = typeof entry?.updatedAt === 'number' ? entry.updatedAt : 0;
        if (!prev || nextTs >= prevTs) {
          mergedMap.set(docId, entry);
        }
      }
    }

    const list = Array.from(mergedMap.entries())
      .map(([docId, entry]) => mapParticipantDoc(docId, entry))
      .filter((u) => !u.deleted);
    return { ok: true, users: list };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'participants_summary');
    return { ok: false, users: [] };
  }
}
