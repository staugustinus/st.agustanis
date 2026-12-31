import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  DEFAULT_CONFIG,
  DEFAULT_ELEMENT_COLORS,
  DEFAULT_GAMES_CONFIG,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_QUIZ_POINTS,
  DEFAULT_SECTION_ORDER,
} from '../data/defaultConfig';
import {
  buildReadingPlan,
  computeMaxUnlockedDay,
  computeSuggestedDay,
  DEFAULT_COMPETITION_END_DATE,
  DEFAULT_COMPETITION_START_DATE,
  getChapterDay,
  getChapterKey,
  getDayPlan,
  getDaysBetweenInclusive,
  getEffectiveStartDate,
  getPreviousChapter,
  getTodayDateString,
  TOTAL_GOSPEL_CHAPTERS,
} from '../data/readingPlan';
import {
  backfillParticipantsSummaryInCloud,
  createParticipantInCloud,
  deleteParticipantInCloud,
  fetchAllParticipantsOnce,
  fetchParticipantsSummaryOnce,
  getParticipantDocId,
  hashParticipantPin,
  isVerifiedAdminUser,
  lookupParticipantInCloud,
  promoteParticipantRoleInCloud,
  publishAppConfigToCloud,
  publishNotificationsToCloud,
  publishServantContentToCloud,
  reconcileParticipantPointsInCloud,
  settleParticipantToCalendarDayInCloud,
  signInDeveloperWithGoogle,
  signOutDeveloperGoogle,
  subscribeAdminAuth,
  subscribeAllParticipants,
  subscribeAppConfig,
  subscribeParticipantSelf,
  syncParticipantProgressToCloud,
} from '../firebase';
import type {
  AppConfig,
  AppNotification,
  AppState,
  ElementColorsConfig,
  GameId,
  GospelKey,
  Language,
  NotificationTargetType,
  NotificationTone,
  PageSectionId,
  ParticipantRole,
  ThemeMode,
  UserAccount,
} from '../types';
import { isValidTripleName, normalizeDigits, normalizeNameKey } from '../utils/digits';
import {
  calculateUserPointsBreakdown,
  getEffectiveCalendarProgress,
  getEffectiveExtraQuizzes,
  getEffectiveGamesConfig,
  getEffectiveQuizPoints,
  getGamePlayKey,
  getGamePlaysToday,
  POINTS_PER_GAME_WIN,
  REGISTRATION_BONUS_POINTS,
} from '../utils/pointsAndQuizzes';

const STORAGE_KEY = 'yalla_negahaz_state_v2';
const LEGACY_STORAGE_KEY = 'yalla_negahaz_state_v1';

function mergeConfig(
  base: AppConfig,
  incoming?: Partial<AppConfig> | null
): AppConfig {
  if (!incoming) {
    return {
      ...base,
      pin2027Migrated: true,
      journeyMigrated: true,
      startNov25Migrated: true,
      onePointPerQuizMigrated: true,
    };
  }
  const needsOnePointQuizMigration = !incoming.onePointPerQuizMigrated;
  const rawPin = incoming.adminPin ? normalizeDigits(incoming.adminPin).replace(/\s+/g, '') : '';
  const needs2027Upgrade = !incoming.pin2027Migrated && (!rawPin || rawPin === '1234');
  const needsNov25Start =
    !incoming.startNov25Migrated &&
    (!incoming.lentStartDate || incoming.lentStartDate === '2026-11-26');
  const oldArCaption = 'يمتلئ القلب تدريجياً حتى يكتمل في نهاية الصوم';
  const oldEnCaption = 'The heart fills day by day until Lent is complete';
  const nextArCopy = { ...base.copy.ar, ...(incoming.copy?.ar || {}) };
  const nextEnCopy = { ...base.copy.en, ...(incoming.copy?.en || {}) };
  if (!incoming.journeyMigrated) {
    if (nextArCopy.heartProgressCaption === oldArCaption) {
      nextArCopy.heartProgressCaption = base.copy.ar.heartProgressCaption;
    }
    if (nextEnCopy.heartProgressCaption === oldEnCaption) {
      nextEnCopy.heartProgressCaption = base.copy.en.heartProgressCaption;
    }
  }
  return {
    ...base,
    ...incoming,
    lentStartDate: needsNov25Start
      ? DEFAULT_COMPETITION_START_DATE
      : incoming.lentStartDate || DEFAULT_COMPETITION_START_DATE,
    startNov25Migrated: true,
    dailyCalendarLock:
      incoming.dailyCalendarLock !== undefined ? incoming.dailyCalendarLock : true,
    christmasTheme: incoming.christmasTheme !== undefined ? incoming.christmasTheme : true,
    progressStyle: !incoming.journeyMigrated ? 'journey' : incoming.progressStyle || 'journey',
    journeyMigrated: true,
    sectionOrder: normalizeSectionOrder(incoming.sectionOrder || base.sectionOrder),
    layoutSettings: {
      ...DEFAULT_LAYOUT_SETTINGS,
      ...(base.layoutSettings || {}),
      ...(incoming.layoutSettings || {}),
    },
    elementColors: {
      ...DEFAULT_ELEMENT_COLORS,
      ...(incoming.elementColors || {}),
    },
    adminPinEnabled: true,
    adminPin: needs2027Upgrade ? '2027' : rawPin || base.adminPin,
    pin2027Migrated: true,
    copy: {
      ar: nextArCopy,
      en: nextEnCopy,
    },
    quotes:
      Array.isArray(incoming.quotes) && incoming.quotes.length > 0
        ? incoming.quotes
        : base.quotes,
    practices:
      Array.isArray(incoming.practices) && incoming.practices.length > 0
        ? incoming.practices
        : base.practices,
    competition: incoming.competition
      ? {
          ...(base.competition || {
            enabled: false,
            titleAr: 'مسابقة صوم الميلاد',
            titleEn: 'Nativity Fast Competition',
            descriptionAr: '',
            descriptionEn: '',
            rewardAr: '',
            rewardEn: '',
            pointsPerQuestion: 1,
            questions: [],
          }),
          ...incoming.competition,
          pointsPerQuestion: needsOnePointQuizMigration
            ? 1
            : incoming.competition.pointsPerQuestion,
          questions: Array.isArray(incoming.competition.questions)
            ? incoming.competition.questions
            : base.competition?.questions || [],
        }
      : base.competition,
    games: incoming.games
      ? getEffectiveGamesConfig({ ...base, games: incoming.games })
      : base.games || DEFAULT_GAMES_CONFIG,
    extraQuizzes: (() => {
      const resolved = Array.isArray(incoming.extraQuizzes)
        ? incoming.extraQuizzes
        : base.extraQuizzes || getEffectiveExtraQuizzes();
      const servantDeletedMed =
        Boolean(incoming.medGkMigrated || base.medGkMigrated) ||
        (typeof window !== 'undefined' &&
          localStorage.getItem('yalla_servant_deleted_med_gk') === '1');
      const withMed =
        !servantDeletedMed && !resolved.some((q) => q.id.startsWith('gk_med_'))
          ? [
              ...resolved,
              ...getEffectiveExtraQuizzes().filter((q) => q.id.startsWith('gk_med_')),
            ]
          : resolved;
      return needsOnePointQuizMigration
        ? withMed.map((eq) => ({ ...eq, pointsPerQuestion: 1 }))
        : withMed;
    })(),
    medGkMigrated: Boolean(incoming.medGkMigrated || base.medGkMigrated),
    onePointPerQuizMigrated: true,
    chapterQuestionOverrides:
      incoming.chapterQuestionOverrides !== undefined
        ? incoming.chapterQuestionOverrides
        : base.chapterQuestionOverrides || {},
    quizPoints: needsOnePointQuizMigration
      ? DEFAULT_QUIZ_POINTS
      : incoming.quizPoints
      ? getEffectiveQuizPoints({ ...base, quizPoints: incoming.quizPoints })
      : base.quizPoints || DEFAULT_QUIZ_POINTS,
    notifications: Array.isArray(incoming.notifications)
      ? incoming.notifications
      : base.notifications || [],
  };
}

const KNOWN_SECTIONS: PageSectionId[] = [
  'hero',
  'progress',
  'gospels',
  'quotePractices',
  'competition',
];

function normalizeSectionOrder(order?: PageSectionId[]): PageSectionId[] {
  const out: PageSectionId[] = [];
  for (const id of order || []) {
    if (KNOWN_SECTIONS.includes(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  for (const id of DEFAULT_SECTION_ORDER) {
    if (!out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

function createInitialState(): AppState {
  const defaultState: AppState = {
    lang: 'ar',
    theme: 'dark',
    activeUserId: null,
    users: {},
    pwaBannerDismissed: false,
    config: DEFAULT_CONFIG,
  };

  if (typeof window === 'undefined') return defaultState;

  let importedConfig: Partial<AppConfig> | null = null;
  try {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#cfg=')) {
      const encoded = hash.slice(5);
      const bin = atob(encoded);
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      const jsonStr = new TextDecoder().decode(bytes);
      const parsedCfg = JSON.parse(jsonStr) as Partial<AppConfig>;
      if (parsedCfg && typeof parsedCfg === 'object') {
        const sanitized: Partial<AppConfig> = { ...parsedCfg };
        delete sanitized.adminPin;
        if (typeof sanitized.logoDataUrl === 'string') {
          const trimmedLogo = sanitized.logoDataUrl.trim();
          const safeLogo =
            trimmedLogo === '' ||
            /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(trimmedLogo) ||
            /^https:\/\//i.test(trimmedLogo);
          if (!safeLogo) {
            delete sanitized.logoDataUrl;
          }
        }
        importedConfig = sanitized;
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch {
    importedConfig = null;
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<AppState>;
      let mergedCfg = mergeConfig(DEFAULT_CONFIG, parsed.config);
      mergedCfg = mergeConfig(mergedCfg, importedConfig);
      const rawUsers = parsed.users || {};
      const recalculatedUsers: Record<string, UserAccount> = {};
      for (const [uid, u] of Object.entries(rawUsers)) {
        const pts = calculateUserPointsBreakdown(u, mergedCfg);
        recalculatedUsers[uid] = {
          ...u,
          points: pts.totalPoints,
        };
      }
      return {
        ...defaultState,
        ...parsed,
        users: recalculatedUsers,
        activeUserId: parsed.activeUserId && recalculatedUsers[parsed.activeUserId] ? parsed.activeUserId : null,
        config: mergedCfg,
      };
    }

    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsedLegacy = JSON.parse(legacy) as { lang?: Language; theme?: ThemeMode; config?: Partial<AppConfig> };
      let mergedCfg = mergeConfig(DEFAULT_CONFIG, parsedLegacy.config);
      mergedCfg = mergeConfig(mergedCfg, importedConfig);
      return {
        ...defaultState,
        lang: parsedLegacy.lang || 'ar',
        theme: parsedLegacy.theme || 'dark',
        config: mergedCfg,
      };
    }
  } catch {
    // ignore storage errors
  }

  if (importedConfig) {
    return {
      ...defaultState,
      config: mergeConfig(DEFAULT_CONFIG, importedConfig),
    };
  }

  return defaultState;
}

function darkenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#B91C1C';
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 0xff) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 0xff) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 0xff) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(220, 38, 38, ${alpha})`;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function useAppState(monitoringOpen = false, leaderboardOpen = false) {
  const [state, setState] = useState<AppState>(createInitialState);
  const [adminUser, setAdminUser] = useState<FirebaseUser | null>(null);
  const [cloudUsers, setCloudUsers] = useState<UserAccount[]>([]);
  const [summaryUsers, setSummaryUsers] = useState<UserAccount[]>([]);
  const [todayDateStr, setTodayDateStr] = useState<string>(() => getTodayDateString());

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayDateString();
      setTodayDateStr((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(syncToday, 60 * 1000);
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'hidden') syncToday();
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;

  const syncTimerRef = useRef<number | null>(null);
  const pendingSyncRef = useRef<{ user: UserAccount; needsSummary: boolean } | null>(null);
  const lastSummaryFetchAtRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Listen to Firebase Admin Google authentication state
  useEffect(() => {
    return subscribeAdminAuth((user) => {
      setAdminUser(user);
    });
  }, []);

  const isAdminVerified = useMemo(() => isVerifiedAdminUser(adminUser), [adminUser]);

  // Live Firestore listener on app_config/main: pushes any developer edit to all users in real time
  useEffect(() => {
    return subscribeAppConfig((remote) => {
      const remoteTs = typeof remote.updatedAt === 'number' ? remote.updatedAt : 0;
      if (remoteTs <= 0) return;

      setState((prev) => {
        const localTs = typeof prev.config.updatedAt === 'number' ? prev.config.updatedAt : 0;
        if (remoteTs < localTs) return prev;
        // Preserve local adminPin (never stored in Firestore)
        const merged = mergeConfig(prev.config, {
          ...remote,
          adminPin: prev.config.adminPin,
          adminPinEnabled: prev.config.adminPinEnabled,
        });
        const nextCfg = {
          ...merged,
          updatedAt: remoteTs,
        };
        const nextUsers: Record<string, UserAccount> = {};
        for (const [uid, u] of Object.entries(prev.users)) {
          nextUsers[uid] = {
            ...u,
            points: calculateUserPointsBreakdown(u, nextCfg).totalPoints,
          };
        }
        return {
          ...prev,
          users: nextUsers,
          config: nextCfg,
        };
      });
    });
  }, []);

  // Only listen live to all participants when verified admin actually opens the monitoring panel
  useEffect(() => {
    if (!isAdminVerified || !monitoringOpen) {
      return;
    }
    return subscribeAllParticipants((usersList) => {
      setCloudUsers(usersList);
    });
  }, [isAdminVerified, monitoringOpen]);

  // Clear admin cloud list on sign-out
  useEffect(() => {
    if (!isAdminVerified) {
      setCloudUsers([]);
    }
  }, [isAdminVerified]);

  // Backfill sharded summary buckets & reconcile old participant points whenever Admin views cloud users
  useEffect(() => {
    if (!isAdminVerified || !monitoringOpen || cloudUsers.length === 0) return;
    void backfillParticipantsSummaryInCloud(cloudUsers, stateRef.current.config);
    void reconcileParticipantPointsInCloud(cloudUsers, stateRef.current.config);
  }, [isAdminVerified, monitoringOpen, cloudUsers]);

  const activeUser: UserAccount | null = useMemo(() => {
    if (!state.activeUserId) return null;
    return state.users[state.activeUserId] || null;
  }, [state.activeUserId, state.users]);

  const isServant = activeUser?.role === 'servant';
  const canViewAllUsers = isAdminVerified || isServant;

  // Listen to live role updates, account deletion & external settlement for the currently signed-in participant
  useEffect(() => {
    const cloudId = activeUser?.cloudId;
    const userId = activeUser?.id;
    if (!cloudId || !userId) return;
    return subscribeParticipantSelf(cloudId, ({ role, deleted, remoteProgressPatch }) => {
      setState((prev) => {
        const current = prev.users[userId];
        if (!current) return prev;
        if (deleted) {
          const nextUsers = { ...prev.users };
          delete nextUsers[userId];
          return {
            ...prev,
            activeUserId: prev.activeUserId === userId ? null : prev.activeUserId,
            users: nextUsers,
          };
        }
        const roleChanged = (current.role || 'member') !== role;
        const wasSettledRemotely = Boolean(
          remoteProgressPatch &&
            remoteProgressPatch.updatedAt > (current.updatedAt || 0) + 1500 &&
            (remoteProgressPatch.completedDays.length < (current.completedDays || []).length ||
              (typeof remoteProgressPatch.points === 'number' &&
                typeof current.points === 'number' &&
                remoteProgressPatch.points < current.points))
        );
        if (!roleChanged && !wasSettledRemotely) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [userId]: {
              ...current,
              role,
              ...(wasSettledRemotely && remoteProgressPatch
                ? {
                    currentDay: remoteProgressPatch.currentDay,
                    completedDays: remoteProgressPatch.completedDays,
                    passedChapters: remoteProgressPatch.passedChapters,
                    quizAnswers: remoteProgressPatch.quizAnswers,
                    points: remoteProgressPatch.points ?? current.points,
                    updatedAt: remoteProgressPatch.updatedAt,
                  }
                : {}),
            },
          },
        };
      });
    });
  }, [activeUser?.cloudId, activeUser?.id]);

  const summaryCountRef = useRef(0);
  summaryCountRef.current = summaryUsers.length;

  // Fetch sharded progress summary when Servant/Admin opens monitoring OR any user opens Leaderboard drawer (15s cooldown)
  useEffect(() => {
    const shouldFetch = leaderboardOpen || (canViewAllUsers && monitoringOpen);
    if (!shouldFetch) {
      return;
    }
    const now = Date.now();
    if (now - lastSummaryFetchAtRef.current < 15000 && summaryCountRef.current > 0) {
      return;
    }
    let cancelled = false;
    lastSummaryFetchAtRef.current = now;
    void fetchParticipantsSummaryOnce().then((res) => {
      if (!cancelled && res.ok) {
        setSummaryUsers(res.users);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [canViewAllUsers, monitoringOpen, leaderboardOpen]);

  const refreshLeaderboard = useCallback(async (): Promise<boolean> => {
    const sumRes = await fetchParticipantsSummaryOnce();
    if (sumRes.ok) {
      lastSummaryFetchAtRef.current = Date.now();
      setSummaryUsers(sumRes.users);
    }
    return sumRes.ok;
  }, []);

  const refreshCloudUsers = useCallback(async (): Promise<boolean> => {
    if (isAdminVerified) {
      const [allRes, sumRes] = await Promise.all([
        fetchAllParticipantsOnce(),
        fetchParticipantsSummaryOnce(),
      ]);
      if (allRes.ok) {
        setCloudUsers(allRes.users);
      }
      if (sumRes.ok) {
        lastSummaryFetchAtRef.current = Date.now();
        setSummaryUsers(sumRes.users);
      }
      return allRes.ok;
    }
    if (isServant) {
      return refreshLeaderboard();
    }
    return false;
  }, [isAdminVerified, isServant, refreshLeaderboard]);

  // Fallback static public/config.json sync when newer
  useEffect(() => {
    let active = true;
    const syncRemoteConfig = async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}config.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const remote = (await res.json()) as Partial<AppConfig>;
        if (!active || !remote || typeof remote !== 'object') return;
        const remoteTs = typeof remote.updatedAt === 'number' ? remote.updatedAt : 0;
        if (remoteTs <= 0) return;

        setState((prev) => {
          const localTs = typeof prev.config.updatedAt === 'number' ? prev.config.updatedAt : 0;
          if (remoteTs <= localTs) return prev;
          return {
            ...prev,
            config: {
              ...mergeConfig(prev.config, remote),
              updatedAt: remoteTs,
            },
          };
        });
      } catch {
        // Offline or unavailable; keep local config cleanly
      }
    };

    syncRemoteConfig();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncRemoteConfig();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = state.lang;
    root.dir = state.lang === 'ar' ? 'rtl' : 'ltr';

    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const {
      accentColor,
      lightCanvasColor,
      darkCanvasColor,
      lightTextColor,
      darkTextColor,
      fontPreset,
      radiusPreset,
      cardStyle,
    } = state.config;
    root.style.setProperty('--accent', accentColor);
    root.style.setProperty('--accent-hover', darkenHex(accentColor, 0.16));
    root.style.setProperty('--accent-soft', hexToRgba(accentColor, 0.14));
    root.style.setProperty('--accent-glow', hexToRgba(accentColor, 0.28));
    root.style.setProperty('--canvas-light', lightCanvasColor);
    root.style.setProperty('--canvas-dark', darkCanvasColor);

    if (lightTextColor && lightTextColor.trim()) {
      root.style.setProperty('--text-light', lightTextColor.trim());
      root.setAttribute('data-custom-light-text', 'true');
    } else {
      root.style.setProperty('--text-light', '#1C1718');
      root.removeAttribute('data-custom-light-text');
    }

    if (darkTextColor && darkTextColor.trim()) {
      root.style.setProperty('--text-dark', darkTextColor.trim());
      root.setAttribute('data-custom-dark-text', 'true');
    } else {
      root.style.setProperty('--text-dark', '#F8F4F4');
      root.removeAttribute('data-custom-dark-text');
    }

    const activeFont = fontPreset || 'cairo';
    const fontStack =
      activeFont === 'tajawal'
        ? state.lang === 'en'
          ? "'DM Sans', 'Tajawal', system-ui, sans-serif"
          : "'Tajawal', 'DM Sans', system-ui, sans-serif"
        : activeFont === 'almarai'
        ? state.lang === 'en'
          ? "'Outfit', 'Almarai', system-ui, sans-serif"
          : "'Almarai', 'Outfit', system-ui, sans-serif"
        : activeFont === 'amiri'
        ? state.lang === 'en'
          ? "'Lora', 'Amiri', Georgia, serif"
          : "'Amiri', 'Lora', Georgia, serif"
        : activeFont === 'rubik'
        ? state.lang === 'en'
          ? "'Manrope', 'Rubik', system-ui, sans-serif"
          : "'Rubik', 'Manrope', system-ui, sans-serif"
        : state.lang === 'en'
        ? "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif"
        : "'Cairo', 'Plus Jakarta Sans', system-ui, sans-serif";
    root.style.setProperty('--font-ui', fontStack);

    const cardRadius =
      radiusPreset === 'sharp' ? '0.375rem' : radiusPreset === 'rounded' ? '1.75rem' : '1.125rem';
    const controlRadius =
      radiusPreset === 'sharp' ? '0.25rem' : radiusPreset === 'rounded' ? '1rem' : '0.75rem';
    root.style.setProperty('--radius-card', cardRadius);
    root.style.setProperty('--radius-control', controlRadius);
    root.setAttribute('data-card-style', cardStyle || 'bordered');
    root.setAttribute('data-christmas', state.config.christmasTheme !== false ? 'true' : 'false');

    const elColors: ElementColorsConfig = state.config.elementColors || {};
    const elColorBindings: [keyof ElementColorsConfig, string, string][] = [
      ['headerBg', '--el-header-bg', 'data-has-el-header-bg'],
      ['headerText', '--el-header-text', 'data-has-el-header-text'],
      ['heroBg', '--el-hero-bg', 'data-has-el-hero-bg'],
      ['heroNameColor', '--el-hero-name', 'data-has-el-hero-name'],
      ['heroSubtitleColor', '--el-hero-sub', 'data-has-el-hero-sub'],
      ['progressBg', '--el-progress-bg', 'data-has-el-progress-bg'],
      ['progressText', '--el-progress-text', 'data-has-el-progress-text'],
      ['progressBarColor', '--el-progress-bar', 'data-has-el-progress-bar'],
      ['readerBg', '--el-reader-bg', 'data-has-el-reader-bg'],
      ['readerText', '--el-reader-text', 'data-has-el-reader-text'],
      ['quoteBg', '--el-quote-bg', 'data-has-el-quote-bg'],
      ['quoteText', '--el-quote-text', 'data-has-el-quote-text'],
      ['practicesBg', '--el-practices-bg', 'data-has-el-practices-bg'],
      ['practicesText', '--el-practices-text', 'data-has-el-practices-text'],
      ['competitionBg', '--el-competition-bg', 'data-has-el-competition-bg'],
      ['competitionText', '--el-competition-text', 'data-has-el-competition-text'],
      ['footerBg', '--el-footer-bg', 'data-has-el-footer-bg'],
      ['footerText', '--el-footer-text', 'data-has-el-footer-text'],
    ];
    for (const [key, cssVar, attr] of elColorBindings) {
      const val = elColors[key]?.trim();
      if (val) {
        root.style.setProperty(cssVar, val);
        root.setAttribute(attr, 'true');
      } else {
        root.style.removeProperty(cssVar);
        root.removeAttribute(attr);
      }
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? darkCanvasColor : lightCanvasColor);
    }
  }, [state.lang, state.theme, state.config]);

  // Ensure active participant always syncs back up to Firestore (including legacy local-only users)
  useEffect(() => {
    if (!activeUser) return;
    const ensureCloudRecord = async () => {
      const nameKey = normalizeNameKey(activeUser.fullName);
      const docId = activeUser.cloudId || (await getParticipantDocId(nameKey));
      const pinHash =
        activeUser.pinHash ||
        (activeUser.pin ? await hashParticipantPin(nameKey, activeUser.pin) : '');
      if (!pinHash) return;

      const hasStarted =
        (activeUser.completedDays?.length || 0) > 0 ||
        Object.values(activeUser.passedChapters || {}).some(Boolean);
      const effectiveStart = getEffectiveStartDate(stateRef.current.config.lentStartDate);
      const nextPlanStartDate = !hasStarted
        ? effectiveStart
        : activeUser.planStartDate || effectiveStart;

      const enrichedBase: UserAccount = {
        ...activeUser,
        cloudId: docId,
        pinHash,
        planStartDate: nextPlanStartDate,
      };
      const recalculatedPts = calculateUserPointsBreakdown(
        enrichedBase,
        stateRef.current.config
      ).totalPoints;
      const enriched: UserAccount = {
        ...enrichedBase,
        points: recalculatedPts,
      };

      if (
        !activeUser.cloudId ||
        !activeUser.pinHash ||
        activeUser.planStartDate !== nextPlanStartDate ||
        activeUser.points !== recalculatedPts
      ) {
        setState((prev) => {
          if (!prev.users[activeUser.id]) return prev;
          return {
            ...prev,
            users: {
              ...prev.users,
              [activeUser.id]: {
                ...prev.users[activeUser.id],
                cloudId: docId,
                pinHash,
                planStartDate: nextPlanStartDate,
                points: recalculatedPts,
              },
            },
          };
        });
      }
      await syncParticipantProgressToCloud(enriched, stateRef.current.config);
    };
    void ensureCloudRecord();
  }, [activeUser?.id]);

  const flushPendingCloudSync = useCallback(() => {
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const pending = pendingSyncRef.current;
    if (!pending) return;
    pendingSyncRef.current = null;
    void syncParticipantProgressToCloud(pending.user, stateRef.current.config, {
      skipSummary: !pending.needsSummary,
      skipPreRead: true,
    });
  }, []);

  const scheduleCloudSync = useCallback(
    (user: UserAccount, needsSummary = true, immediate = false) => {
      const prevNeedsSummary = pendingSyncRef.current?.needsSummary || false;
      pendingSyncRef.current = {
        user,
        needsSummary: prevNeedsSummary || needsSummary,
      };
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      if (immediate) {
        flushPendingCloudSync();
        return;
      }
      syncTimerRef.current = window.setTimeout(() => {
        flushPendingCloudSync();
      }, 1200);
    },
    [flushPendingCloudSync]
  );

  // Flush any queued progress write immediately if the user backgrounds or closes the tab/PWA
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingCloudSync();
      }
    };
    const onPageHide = () => {
      flushPendingCloudSync();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      flushPendingCloudSync();
    };
  }, [flushPendingCloudSync]);

  const registerUser = useCallback(
    async (rawName: string, rawPin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isValidTripleName(rawName)) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'يرجى كتابة الاسم ثلاثي (٣ كلمات على الأقل)'
              : 'Please enter a full triple name (at least 3 words)',
        };
      }
      const cleanPin = normalizeDigits(rawPin).replace(/\D/g, '');
      if (!/^\d{4}$/.test(cleanPin)) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'كلمة المرور يجب أن تكون ٤ أرقام'
              : 'Password must be exactly 4 digits',
        };
      }

      const id = normalizeNameKey(rawName);
      if (stateRef.current.users[id]) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'هذا الاسم مسجّل بالفعل، اختر "دخول لحسابي" وأدخل كلمة المرور'
              : 'This name is already registered. Switch to Sign In and enter your PIN.',
        };
      }

      const cloudLookup = await lookupParticipantInCloud(id);
      if (cloudLookup.exists) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'هذا الاسم مسجّل بالفعل، اختر "دخول لحسابي" وأدخل كلمة المرور'
              : 'This name is already registered. Switch to Sign In and enter your PIN.',
        };
      }

      const pinHash = await hashParticipantPin(id, cleanPin);
      const nowIso = new Date().toISOString();
      const effectiveStart = getEffectiveStartDate(stateRef.current.config.lentStartDate);
      const newUser: UserAccount = {
        id,
        cloudId: cloudLookup.docId,
        fullName: rawName.trim().replace(/\s+/g, ' '),
        pin: cleanPin,
        pinHash,
        role: 'member',
        currentDay: 1,
        completedDays: [],
        passedChapters: {},
        checkedPractices: {},
        competitionAnswers: {},
        quizAnswers: {},
        dailyGamePlays: {},
        gameWins: 0,
        gamePoints: 0,
        registrationBonus: REGISTRATION_BONUS_POINTS,
        points: REGISTRATION_BONUS_POINTS,
        readerFontSize: 21,
        planStartDate: effectiveStart,
        createdAt: nowIso,
        updatedAt: Date.now(),
      };

      setState((prev) => ({
        ...prev,
        activeUserId: id,
        users: {
          ...prev.users,
          [id]: newUser,
        },
      }));

      setSummaryUsers((prev) => {
        if (prev.length === 0) return prev;
        const exists = prev.some((u) => u.id === newUser.id);
        return exists
          ? prev.map((u) => (u.id === newUser.id ? { ...u, ...newUser } : u))
          : [...prev, newUser];
      });

      await createParticipantInCloud(newUser, pinHash, stateRef.current.config);
      return { ok: true };
    },
    []
  );

  const loginUser = useCallback(
    async (rawName: string, rawPin: string): Promise<{ ok: boolean; error?: string }> => {
      const id = normalizeNameKey(rawName);
      const cleanPin = normalizeDigits(rawPin).replace(/\D/g, '');
      const pinHash = await hashParticipantPin(id, cleanPin);
      const localExisting = stateRef.current.users[id];

      const cloudLookup = await lookupParticipantInCloud(id);
      if (cloudLookup.exists && cloudLookup.data) {
        if (cloudLookup.data.pinHash !== pinHash) {
          return {
            ok: false,
            error:
              stateRef.current.lang === 'ar'
                ? 'كلمة المرور (٤ أرقام) غير صحيحة'
                : 'Incorrect 4-digit PIN',
          };
        }

        const localTs = localExisting?.updatedAt || 0;
        const cloudTs = cloudLookup.data.updatedAt || 0;
        const useLocalProgress = Boolean(localExisting && localTs > cloudTs);

        const mergedUser: UserAccount = {
          id,
          cloudId: cloudLookup.docId,
          fullName: cloudLookup.data.fullName || localExisting?.fullName || rawName.trim(),
          pin: cleanPin,
          pinHash,
          role: cloudLookup.data.role || localExisting?.role || 'member',
          currentDay: useLocalProgress ? localExisting!.currentDay : cloudLookup.data.currentDay || 1,
          completedDays: useLocalProgress
            ? localExisting!.completedDays
            : cloudLookup.data.completedDays || [],
          passedChapters: useLocalProgress
            ? localExisting!.passedChapters || {}
            : cloudLookup.data.passedChapters || {},
          checkedPractices: useLocalProgress
            ? localExisting!.checkedPractices || {}
            : cloudLookup.data.checkedPractices || {},
          competitionAnswers: useLocalProgress
            ? localExisting!.competitionAnswers || {}
            : cloudLookup.data.competitionAnswers || {},
          quizAnswers: useLocalProgress
            ? localExisting!.quizAnswers || {}
            : cloudLookup.data.quizAnswers || {},
          dailyGamePlays: useLocalProgress
            ? localExisting!.dailyGamePlays || {}
            : cloudLookup.data.dailyGamePlays || {},
          gameWins: useLocalProgress
            ? localExisting!.gameWins || 0
            : cloudLookup.data.gameWins || 0,
          gamePoints: useLocalProgress
            ? localExisting!.gamePoints || 0
            : cloudLookup.data.gamePoints || 0,
          registrationBonus:
            typeof cloudLookup.data.registrationBonus === 'number'
              ? cloudLookup.data.registrationBonus
              : localExisting?.registrationBonus || 0,
          points: useLocalProgress
            ? localExisting!.points
            : cloudLookup.data.points,
          readerFontSize: useLocalProgress
            ? localExisting!.readerFontSize || 21
            : cloudLookup.data.readerFontSize || 21,
          planStartDate:
            cloudLookup.data.planStartDate ||
            localExisting?.planStartDate ||
            getEffectiveStartDate(stateRef.current.config.lentStartDate),
          createdAt: cloudLookup.data.createdAt || localExisting?.createdAt || new Date().toISOString(),
          updatedAt: Math.max(localTs, cloudTs),
        };

        setState((prev) => ({
          ...prev,
          activeUserId: id,
          users: {
            ...prev.users,
            [id]: mergedUser,
          },
        }));

        if (useLocalProgress) {
          void syncParticipantProgressToCloud(mergedUser, stateRef.current.config);
        }
        return { ok: true };
      }

      if (
        cloudLookup.deletedPreviously ||
        (!cloudLookup.exists && !cloudLookup.offlineOrError && Boolean(localExisting?.cloudId))
      ) {
        if (localExisting) {
          setState((prev) => {
            const nextUsers = { ...prev.users };
            delete nextUsers[id];
            return {
              ...prev,
              activeUserId: prev.activeUserId === id ? null : prev.activeUserId,
              users: nextUsers,
            };
          });
        }
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'تم حذف هذا الحساب من قِبل الخدام أو المطورين. يمكنك التسجيل بحساب جديد.'
              : 'This account was deleted by servants or developers. You may register a new account.',
        };
      }

      if (!localExisting) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'لا يوجد حساب بهذا الاسم الثلاثي، تأكد من الاسم أو أنشئ حساباً جديداً'
              : 'No account found with this name. Check spelling or create a new account.',
        };
      }

      if (localExisting.pin !== cleanPin) {
        return {
          ok: false,
          error:
            stateRef.current.lang === 'ar'
              ? 'كلمة المرور (٤ أرقام) غير صحيحة'
              : 'Incorrect 4-digit PIN',
        };
      }

      const upgradedUser: UserAccount = {
        ...localExisting,
        cloudId: cloudLookup.docId,
        pinHash,
      };
      setState((prev) => ({
        ...prev,
        activeUserId: id,
        users: {
          ...prev.users,
          [id]: upgradedUser,
        },
      }));

      if (!cloudLookup.offlineOrError) {
        await createParticipantInCloud(upgradedUser, pinHash, stateRef.current.config);
      }
      return { ok: true };
    },
    []
  );

  const logoutUser = useCallback(() => {
    flushPendingCloudSync();
    setState((prev) => ({ ...prev, activeUserId: null }));
  }, [flushPendingCloudSync]);

  const toggleLang = useCallback(() => {
    setState((prev) => ({ ...prev, lang: prev.lang === 'ar' ? 'en' : 'ar' }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const completedDays = activeUser?.completedDays || [];
  const passedChapters = activeUser?.passedChapters || {};
  const checkedPractices = activeUser?.checkedPractices || {};
  const readerFontSize = activeUser?.readerFontSize || 21;

  const userStartDate = activeUser?.planStartDate || state.config.lentStartDate || getTodayDateString();
  const lentEndDate = state.config.lentEndDate || DEFAULT_COMPETITION_END_DATE;

  const totalDays = useMemo(
    () => getDaysBetweenInclusive(userStartDate, lentEndDate),
    [userStartDate, lentEndDate]
  );

  const readingPlan = useMemo(() => buildReadingPlan(totalDays), [totalDays]);

  const dailyCalendarLockEnabled = state.config.dailyCalendarLock !== false;
  const enforceDayLock = state.config.sequentialLock || dailyCalendarLockEnabled;

  const calendarMaxDay = useMemo(() => {
    void todayDateStr;
    return computeSuggestedDay(userStartDate, totalDays);
  }, [userStartDate, totalDays, todayDateStr]);

  const maxUnlockedDay = useMemo(() => {
    const seqMax = state.config.sequentialLock
      ? computeMaxUnlockedDay(completedDays, totalDays)
      : totalDays;
    const calMax = dailyCalendarLockEnabled ? calendarMaxDay : totalDays;
    return Math.min(seqMax, calMax);
  }, [
    completedDays,
    state.config.sequentialLock,
    dailyCalendarLockEnabled,
    totalDays,
    calendarMaxDay,
  ]);

  const currentDay = useMemo(() => {
    const raw = activeUser?.currentDay || 1;
    const clampedTotal = Math.min(raw, totalDays);
    return enforceDayLock ? Math.min(clampedTotal, maxUnlockedDay) : clampedTotal;
  }, [activeUser?.currentDay, enforceDayLock, maxUnlockedDay, totalDays]);

  const updateActiveUser = useCallback(
    (
      updater: (u: UserAccount) => UserAccount,
      options?: { syncSummary?: boolean; immediate?: boolean }
    ) => {
      const syncSummary = options?.syncSummary !== false;
      const immediate = Boolean(options?.immediate);
      const currState = stateRef.current;
      const activeId = currState.activeUserId;
      if (!activeId || !currState.users[activeId]) return;

      const base = currState.users[activeId];
      const nextUser = updater(base);
      const pts = calculateUserPointsBreakdown(nextUser, currState.config);
      const updated: UserAccount = {
        ...nextUser,
        gameWins: pts.gameWins,
        gamePoints: pts.gamePoints,
        points: pts.totalPoints,
        updatedAt: Date.now(),
      };

      stateRef.current = {
        ...currState,
        users: {
          ...currState.users,
          [activeId]: updated,
        },
      };

      setState((prev) => {
        if (!prev.activeUserId || !prev.users[prev.activeUserId]) return prev;
        const freshNext = updater(prev.users[prev.activeUserId]);
        const freshPts = calculateUserPointsBreakdown(freshNext, prev.config);
        return {
          ...prev,
          users: {
            ...prev.users,
            [prev.activeUserId]: {
              ...freshNext,
              gameWins: freshPts.gameWins,
              gamePoints: freshPts.gamePoints,
              points: freshPts.totalPoints,
              updatedAt: updated.updatedAt,
            },
          },
        };
      });

      scheduleCloudSync(updated, syncSummary, immediate);

      if (syncSummary) {
        setSummaryUsers((prev) => {
          if (prev.length === 0) return prev;
          const exists = prev.some((u) => u.id === updated.id);
          return exists
            ? prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u))
            : [...prev, updated];
        });
      }
    },
    [scheduleCloudSync]
  );

  const setCurrentDay = useCallback(
    (day: number): boolean => {
      const clamped = Math.max(1, Math.min(totalDays, day));
      if (enforceDayLock && clamped > maxUnlockedDay) {
        return false;
      }
      updateActiveUser((u) => ({ ...u, currentDay: clamped }), { syncSummary: false });
      return true;
    },
    [enforceDayLock, maxUnlockedDay, totalDays, updateActiveUser]
  );

  const markChapterPassed = useCallback(
    (book: GospelKey, chapter: number) => {
      const key = getChapterKey(book, chapter);
      updateActiveUser(
        (u) => ({
          ...u,
          passedChapters: {
            ...(u.passedChapters || {}),
            [key]: true,
          },
        }),
        { syncSummary: true, immediate: true }
      );
    },
    [updateActiveUser]
  );

  const isChapterUnlocked = useCallback(
    (book: GospelKey, chapter: number): boolean => {
      const chDay = getChapterDay(book, chapter, readingPlan);
      if (enforceDayLock && chDay > maxUnlockedDay) return false;
      if (!state.config.sequentialLock) return true;
      const prev = getPreviousChapter(book, chapter);
      if (!prev) return true;
      const prevKey = getChapterKey(prev.book, prev.chapter);
      const prevDay = getChapterDay(prev.book, prev.chapter, readingPlan);
      return Boolean(passedChapters[prevKey] || completedDays.includes(prevDay));
    },
    [
      enforceDayLock,
      state.config.sequentialLock,
      readingPlan,
      maxUnlockedDay,
      passedChapters,
      completedDays,
    ]
  );

  const toggleDayCompleted = useCallback(
    (day: number): { ok: boolean; missingQuizzes?: boolean } => {
      const alreadyDone = completedDays.includes(day);
      if (!alreadyDone && dailyCalendarLockEnabled && day > calendarMaxDay) {
        return { ok: false };
      }
      if (!alreadyDone && state.config.sequentialLock) {
        const dayReadings = getDayPlan(day, readingPlan).readings;
        const missing = dayReadings.some(
          (r) => !passedChapters[getChapterKey(r.book, r.chapter)]
        );
        if (missing) {
          return { ok: false, missingQuizzes: true };
        }
      }

      updateActiveUser(
        (u) => {
          const exists = u.completedDays.includes(day);
          const nextDays = exists
            ? u.completedDays.filter((d) => d !== day)
            : [...u.completedDays, day].sort((a, b) => a - b);
          const nextSeqMax = state.config.sequentialLock
            ? computeMaxUnlockedDay(nextDays, totalDays)
            : totalDays;
          const nextCalMax = dailyCalendarLockEnabled ? calendarMaxDay : totalDays;
          const nextMax = Math.min(nextSeqMax, nextCalMax);
          return {
            ...u,
            completedDays: nextDays,
            currentDay: Math.min(u.currentDay, nextMax),
          };
        },
        { syncSummary: true, immediate: true }
      );
      return { ok: true };
    },
    [
      completedDays,
      passedChapters,
      readingPlan,
      state.config.sequentialLock,
      dailyCalendarLockEnabled,
      calendarMaxDay,
      totalDays,
      updateActiveUser,
    ]
  );

  const togglePractice = useCallback(
    (practiceId: string) => {
      updateActiveUser((u) => ({
        ...u,
        checkedPractices: {
          ...u.checkedPractices,
          [practiceId]: !u.checkedPractices[practiceId],
        },
      }));
    },
    [updateActiveUser]
  );

  const answerCompetitionQuestion = useCallback(
    (questionId: string, optionIndex: number) => {
      updateActiveUser(
        (u) => {
          if (typeof u.competitionAnswers?.[questionId] === 'number') return u;
          return {
            ...u,
            competitionAnswers: {
              ...(u.competitionAnswers || {}),
              [questionId]: optionIndex,
            },
          };
        },
        { syncSummary: true, immediate: true }
      );
    },
    [updateActiveUser]
  );

  const answerQuizQuestion = useCallback(
    (questionKey: string, optionIndex: number) => {
      updateActiveUser(
        (u) => {
          if (typeof u.quizAnswers?.[questionKey] === 'number') return u;
          return {
            ...u,
            quizAnswers: {
              ...(u.quizAnswers || {}),
              [questionKey]: optionIndex,
            },
          };
        },
        { syncSummary: true, immediate: true }
      );
    },
    [updateActiveUser]
  );

  const consumeGamePlay = useCallback(
    (gameId: GameId): boolean => {
      const currentState = stateRef.current;
      const curUser = currentState.activeUserId
        ? currentState.users[currentState.activeUserId]
        : null;
      if (!curUser) return false;
      const effectiveGames = getEffectiveGamesConfig(currentState.config);
      const gameCfg = effectiveGames.items.find((g) => g.id === gameId);
      if (!gameCfg || !gameCfg.enabled) return false;
      const today = getTodayDateString();
      const playsToday = getGamePlaysToday(curUser, gameId, today);
      if (playsToday >= gameCfg.dailyLimit) {
        return false;
      }
      const playKey = getGamePlayKey(gameId, today);
      updateActiveUser(
        (u) => {
          const prevMap = { ...(u.dailyGamePlays || {}) };
          prevMap[playKey] = (prevMap[playKey] || 0) + 1;
          const entries = Object.entries(prevMap)
            .sort(([a], [b]) => {
              const dateA = a.slice(-10);
              const dateB = b.slice(-10);
              return dateA < dateB ? -1 : dateA > dateB ? 1 : a.localeCompare(b);
            })
            .slice(-60);
          return {
            ...u,
            dailyGamePlays: Object.fromEntries(entries),
          };
        },
        { syncSummary: false, immediate: true }
      );
      return true;
    },
    [updateActiveUser]
  );

  const recordGameWin = useCallback(
    (bonusPoints = POINTS_PER_GAME_WIN) => {
      const safeBonus = Math.max(1, Math.min(100, Math.floor(bonusPoints)));
      updateActiveUser(
        (u) => {
          const nextWins = Math.min(5000, (u.gameWins || 0) + 1);
          const currentGamePts = Math.max(
            0,
            Number(u.gamePoints) || (u.gameWins || 0) * POINTS_PER_GAME_WIN
          );
          const nextGamePts = Math.min(100000, currentGamePts + safeBonus);
          return {
            ...u,
            gameWins: nextWins,
            gamePoints: nextGamePts,
          };
        },
        { syncSummary: true, immediate: true }
      );
    },
    [updateActiveUser]
  );

  const setReaderFontSize = useCallback(
    (size: number) => {
      const clamped = Math.max(16, Math.min(30, size));
      updateActiveUser((u) => ({ ...u, readerFontSize: clamped }), { syncSummary: false });
    },
    [updateActiveUser]
  );

  const jumpToToday = useCallback(() => {
    const todayDay = computeSuggestedDay(userStartDate, totalDays);
    const targetDay = enforceDayLock
      ? Math.min(todayDay, maxUnlockedDay)
      : todayDay;
    updateActiveUser((u) => ({ ...u, currentDay: targetDay }), { syncSummary: false });
    return { targetDay, wasCapped: enforceDayLock && todayDay > maxUnlockedDay };
  }, [userStartDate, totalDays, enforceDayLock, maxUnlockedDay, updateActiveUser]);

  const dismissPwaBanner = useCallback(() => {
    setState((prev) => ({ ...prev, pwaBannerDismissed: true }));
  }, []);

  const saveConfig = useCallback(
    async (
      nextConfig: AppConfig
    ): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> => {
      const stamped: AppConfig = {
        ...nextConfig,
        updatedAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        config: stamped,
      }));

      const isServantUser = activeUser?.role === 'servant';
      if (!isAdminVerified && !isServantUser) {
        return { ok: true, syncedToCloud: false, error: 'not-admin-auth' };
      }

      const cloudRes = await publishAppConfigToCloud(
        stamped,
        !isAdminVerified ? activeUser?.cloudId : undefined
      );
      if (cloudRes.ok && cloudRes.updatedAt) {
        setState((prev) => ({
          ...prev,
          config: {
            ...prev.config,
            updatedAt: cloudRes.updatedAt,
          },
        }));
      }
      return {
        ok: true,
        syncedToCloud: cloudRes.ok,
        error: cloudRes.error,
      };
    },
    [isAdminVerified, activeUser?.role, activeUser?.cloudId]
  );

  const importConfig = useCallback(
    async (incoming: Partial<AppConfig>) => {
      const merged = {
        ...mergeConfig(stateRef.current.config, incoming),
        updatedAt: Date.now(),
      };
      setState((prev) => ({
        ...prev,
        config: merged,
      }));
      const isServantUser = activeUser?.role === 'servant';
      if (isAdminVerified || isServantUser) {
        await publishAppConfigToCloud(
          merged,
          !isAdminVerified ? activeUser?.cloudId : undefined
        );
      }
    },
    [isAdminVerified, activeUser?.role, activeUser?.cloudId]
  );

  const resetConfigToDefaults = useCallback(async () => {
    const resetCfg: AppConfig = {
      ...DEFAULT_CONFIG,
      updatedAt: Date.now(),
    };
    setState((prev) => ({ ...prev, config: resetCfg }));
    const isServantUser = activeUser?.role === 'servant';
    if (isAdminVerified || isServantUser) {
      await publishAppConfigToCloud(
        resetCfg,
        !isAdminVerified ? activeUser?.cloudId : undefined
      );
    }
  }, [isAdminVerified, activeUser?.role, activeUser?.cloudId]);

  const saveServantContent = useCallback(
    async (
      nextConfig: AppConfig
    ): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> => {
      const servantDocId = activeUser?.cloudId;
      const now = Date.now();
      const updatedCfg: AppConfig = {
        ...stateRef.current.config,
        quotes: nextConfig.quotes,
        practices: nextConfig.practices,
        competition: nextConfig.competition,
        games: nextConfig.games || stateRef.current.config.games,
        extraQuizzes: nextConfig.extraQuizzes || stateRef.current.config.extraQuizzes,
        medGkMigrated:
          nextConfig.medGkMigrated ?? stateRef.current.config.medGkMigrated,
        onePointPerQuizMigrated: true,
        chapterQuestionOverrides:
          nextConfig.chapterQuestionOverrides ?? stateRef.current.config.chapterQuestionOverrides,
        quizPoints: nextConfig.quizPoints || stateRef.current.config.quizPoints,
        lentStartDate: nextConfig.lentStartDate,
        lentEndDate: nextConfig.lentEndDate,
        accentColor: nextConfig.accentColor,
        lightCanvasColor: nextConfig.lightCanvasColor,
        darkCanvasColor: nextConfig.darkCanvasColor,
        lightTextColor: nextConfig.lightTextColor || '',
        darkTextColor: nextConfig.darkTextColor || '',
        fontPreset: nextConfig.fontPreset || 'cairo',
        radiusPreset: nextConfig.radiusPreset,
        cardStyle: nextConfig.cardStyle,
        heroIcon: nextConfig.heroIcon,
        heroIconSize: nextConfig.heroIconSize,
        progressStyle: nextConfig.progressStyle || 'journey',
        sectionOrder: normalizeSectionOrder(nextConfig.sectionOrder),
        layoutSettings: {
          ...DEFAULT_LAYOUT_SETTINGS,
          ...(nextConfig.layoutSettings || {}),
        },
        elementColors: nextConfig.elementColors || {},
        christmasTheme: nextConfig.christmasTheme !== false,
        dailyCalendarLock:
          nextConfig.dailyCalendarLock !== undefined
            ? nextConfig.dailyCalendarLock
            : stateRef.current.config.dailyCalendarLock,
        notifications:
          nextConfig.notifications !== undefined
            ? nextConfig.notifications
            : stateRef.current.config.notifications || [],
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        config: updatedCfg,
      }));

      if (isAdminVerified) {
        const adminRes = await publishAppConfigToCloud(updatedCfg);
        return { ok: true, syncedToCloud: adminRes.ok, error: adminRes.error };
      }

      if (!servantDocId || activeUser?.role !== 'servant') {
        return { ok: false, syncedToCloud: false, error: 'not-servant' };
      }

      const cloudRes = await publishServantContentToCloud(servantDocId, updatedCfg);
      if (cloudRes.ok && cloudRes.updatedAt) {
        setState((prev) => ({
          ...prev,
          config: {
            ...prev.config,
            updatedAt: cloudRes.updatedAt,
          },
        }));
      }
      return {
        ok: true,
        syncedToCloud: cloudRes.ok,
        error: cloudRes.error,
      };
    },
    [activeUser?.cloudId, activeUser?.role, isAdminVerified]
  );

  const sendAppNotification = useCallback(
    async (input: {
      targetType: NotificationTargetType;
      targetUser?: UserAccount | null;
      titleAr: string;
      titleEn?: string;
      messageAr: string;
      messageEn?: string;
      tone: NotificationTone;
    }): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> => {
      const canSend = isAdminVerified || activeUser?.role === 'servant';
      if (!canSend) {
        return { ok: false, syncedToCloud: false, error: 'not-authorized' };
      }
      if (input.targetType === 'user' && !input.targetUser) {
        return { ok: false, syncedToCloud: false, error: 'missing-target-user' };
      }
      const now = Date.now();
      const senderLabel =
        activeUser?.fullName ||
        (isAdminVerified
          ? stateRef.current.lang === 'ar'
            ? 'المطور'
            : 'Developer'
          : stateRef.current.lang === 'ar'
          ? 'الخادم'
          : 'Servant');

      const newNotif: AppNotification = {
        id: `notif_${now}_${Math.random().toString(36).slice(2, 7)}`,
        targetType: input.targetType,
        ...(input.targetType === 'user' && input.targetUser
          ? {
              targetUserId: input.targetUser.id,
              ...(input.targetUser.cloudId
                ? { targetUserCloudId: input.targetUser.cloudId }
                : {}),
              targetUserName: input.targetUser.fullName,
            }
          : {}),
        titleAr: input.titleAr.trim(),
        titleEn: (input.titleEn || input.titleAr).trim(),
        messageAr: input.messageAr.trim(),
        messageEn: (input.messageEn || input.messageAr).trim(),
        tone: input.tone,
        senderName: senderLabel,
        createdAt: now,
      };

      const existing = stateRef.current.config.notifications || [];
      const nextList = [newNotif, ...existing].slice(0, 60);
      const nextCfg: AppConfig = {
        ...stateRef.current.config,
        notifications: nextList,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          notifications: nextList,
          updatedAt: now,
        },
      }));

      const cloudRes = await publishNotificationsToCloud(
        nextList,
        nextCfg,
        !isAdminVerified ? activeUser?.cloudId : undefined
      );
      if (cloudRes.ok && cloudRes.updatedAt) {
        setState((prev) => ({
          ...prev,
          config: {
            ...prev.config,
            updatedAt: cloudRes.updatedAt,
          },
        }));
      }
      return {
        ok: true,
        syncedToCloud: cloudRes.ok,
        error: cloudRes.error,
      };
    },
    [activeUser?.cloudId, activeUser?.fullName, activeUser?.role, isAdminVerified]
  );

  const deleteAppNotification = useCallback(
    async (
      notificationId: string
    ): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> => {
      const canDelete = isAdminVerified || activeUser?.role === 'servant';
      if (!canDelete) {
        return { ok: false, syncedToCloud: false, error: 'not-authorized' };
      }
      const now = Date.now();
      const existing = stateRef.current.config.notifications || [];
      const nextList = existing.filter((n) => n.id !== notificationId);
      const nextCfg: AppConfig = {
        ...stateRef.current.config,
        notifications: nextList,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        config: {
          ...prev.config,
          notifications: nextList,
          updatedAt: now,
        },
      }));

      const cloudRes = await publishNotificationsToCloud(
        nextList,
        nextCfg,
        !isAdminVerified ? activeUser?.cloudId : undefined
      );
      return {
        ok: true,
        syncedToCloud: cloudRes.ok,
        error: cloudRes.error,
      };
    },
    [activeUser?.cloudId, activeUser?.role, isAdminVerified]
  );

  const deleteParticipantAccount = useCallback(
    async (targetUser: UserAccount): Promise<{ ok: boolean; error?: string }> => {
      const servantDocId = activeUser?.cloudId;
      const canDelete = isAdminVerified || activeUser?.role === 'servant';
      if (!canDelete) {
        return { ok: false, error: 'not-authorized' };
      }
      if (!isAdminVerified && servantDocId && targetUser.cloudId === servantDocId) {
        return { ok: false, error: 'cannot-delete-self' };
      }
      if (targetUser.id === stateRef.current.activeUserId) {
        return { ok: false, error: 'cannot-delete-self' };
      }

      const res = await deleteParticipantInCloud({
        targetUser,
        actorIsAdmin: isAdminVerified,
        servantDocId,
      });
      if (!res.ok) return res;

      setState((prev) => {
        const nextUsers = { ...prev.users };
        delete nextUsers[targetUser.id];
        return {
          ...prev,
          users: nextUsers,
        };
      });
      setCloudUsers((prev) =>
        prev.filter((u) => u.id !== targetUser.id && u.cloudId !== targetUser.cloudId)
      );
      setSummaryUsers((prev) =>
        prev.filter((u) => u.id !== targetUser.id && u.cloudId !== targetUser.cloudId)
      );
      return { ok: true };
    },
    [activeUser?.cloudId, activeUser?.role, isAdminVerified]
  );

  const promoteParticipantRole = useCallback(
    async (
      user: UserAccount,
      nextRole: ParticipantRole
    ): Promise<{ ok: boolean; error?: string }> => {
      const res = await promoteParticipantRoleInCloud(
        user,
        nextRole,
        stateRef.current.config
      );
      if (!res.ok) return res;

      const now = Date.now();
      setState((prev) => {
        if (!prev.users[user.id]) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [user.id]: {
              ...prev.users[user.id],
              role: nextRole,
              updatedAt: now,
            },
          },
        };
      });
      setCloudUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: nextRole, updatedAt: now } : u))
      );
      setSummaryUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: nextRole, updatedAt: now } : u))
      );
      return { ok: true };
    },
    []
  );

  const settleParticipantToCalendarDay = useCallback(
    async (
      targetUser: UserAccount
    ): Promise<{ ok: boolean; error?: string }> => {
      const servantRoleActive = activeUser?.role === 'servant';
      if (!isAdminVerified && !servantRoleActive) {
        return { ok: false, error: 'not-authorized' };
      }
      const res = await settleParticipantToCalendarDayInCloud({
        targetUser,
        config: stateRef.current.config,
      });
      if (!res.ok || !res.settledUser) {
        return { ok: false, error: res.error || 'settle-failed' };
      }
      const updated = res.settledUser;
      setState((prev) => {
        if (!prev.users[targetUser.id]) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [targetUser.id]: {
              ...prev.users[targetUser.id],
              currentDay: updated.currentDay,
              completedDays: updated.completedDays,
              passedChapters: updated.passedChapters,
              quizAnswers: updated.quizAnswers,
              points: updated.points,
              updatedAt: updated.updatedAt,
            },
          },
        };
      });
      setCloudUsers((prev) =>
        prev.map((u) =>
          u.id === targetUser.id || (targetUser.cloudId && u.cloudId === targetUser.cloudId)
            ? { ...u, ...updated, pin: u.pin || '' }
            : u
        )
      );
      setSummaryUsers((prev) =>
        prev.map((u) =>
          u.id === targetUser.id || (targetUser.cloudId && u.cloudId === targetUser.cloudId)
            ? { ...u, ...updated, pin: u.pin || '' }
            : u
        )
      );
      return { ok: true };
    },
    [activeUser?.role, isAdminVerified]
  );

  // Merge local state.users + summaryUsers + cloudUsers (all devices)
  const allKnownUsers: UserAccount[] = useMemo(() => {
    const mergedMap = new Map<string, UserAccount>();
    for (const u of Object.values(state.users)) {
      mergedMap.set(u.id, u);
    }
    for (const su of summaryUsers) {
      const localMatch = mergedMap.get(su.id);
      if (!localMatch || (su.updatedAt || 0) >= (localMatch.updatedAt || 0)) {
        mergedMap.set(su.id, {
          ...localMatch,
          ...su,
          pin: localMatch?.pin || '',
        });
      }
    }
    for (const cu of cloudUsers) {
      const localMatch = mergedMap.get(cu.id);
      if (!localMatch || (cu.updatedAt || 0) >= (localMatch.updatedAt || 0)) {
        mergedMap.set(cu.id, {
          ...localMatch,
          ...cu,
          pin: localMatch?.pin || '',
        });
      }
    }
    return Array.from(mergedMap.values());
  }, [state.users, summaryUsers, cloudUsers]);

  const stats = useMemo(() => {
    const cal = activeUser
      ? getEffectiveCalendarProgress(activeUser, state.config)
      : null;
    const breakdown = activeUser
      ? calculateUserPointsBreakdown(activeUser, state.config)
      : null;
    const effectiveDays = cal ? cal.effectiveCompletedDays : completedDays.filter((d) => d >= 1 && d <= totalDays);
    const completedSet = new Set(effectiveDays);
    const completedChapters = breakdown
      ? breakdown.completedChapters
      : 0;
    const percent = Math.round((completedChapters / TOTAL_GOSPEL_CHAPTERS) * 100);

    const sorted = [...completedSet].sort((a, b) => a - b);
    let currentStreak = 0;
    if (sorted.length > 0) {
      let anchor = sorted[sorted.length - 1];
      if (completedSet.has(currentDay)) {
        anchor = currentDay;
      }
      let cursor = anchor;
      while (cursor >= 1 && completedSet.has(cursor)) {
        currentStreak++;
        cursor--;
      }
    }

    return {
      completedDaysCount: completedSet.size,
      completedChapters,
      totalChapters: TOTAL_GOSPEL_CHAPTERS,
      percent,
      streak: currentStreak,
      frozenPoints: breakdown?.frozenPoints || 0,
      frozenDaysCount: breakdown?.frozenDaysCount || 0,
      frozenChaptersCount: breakdown?.frozenChaptersCount || 0,
      aheadDaysCount: breakdown?.aheadDaysCount || 0,
    };
  }, [activeUser, state.config, completedDays, currentDay, totalDays]);

  return {
    state,
    activeUser,
    adminUser,
    isAdminVerified,
    allKnownUsers,
    cloudUsersCount: cloudUsers.length,
    userStartDate,
    lentEndDate,
    totalDays,
    readingPlan,
    currentDay,
    completedDays,
    passedChapters,
    checkedPractices,
    readerFontSize,
    maxUnlockedDay,
    calendarMaxDay,
    dailyCalendarLock: dailyCalendarLockEnabled,
    stats,
    registerUser,
    loginUser,
    logoutUser,
    signInDeveloperGoogle: signInDeveloperWithGoogle,
    signOutDeveloperGoogle,
    toggleLang,
    toggleTheme,
    setCurrentDay,
    markChapterPassed,
    isChapterUnlocked,
    toggleDayCompleted,
    togglePractice,
    answerCompetitionQuestion,
    answerQuizQuestion,
    consumeGamePlay,
    recordGameWin,
    setReaderFontSize,
    dismissPwaBanner,
    saveConfig,
    saveServantContent,
    sendAppNotification,
    deleteAppNotification,
    deleteParticipantAccount,
    settleParticipantToCalendarDay,
    promoteParticipantRole,
    importConfig,
    resetConfigToDefaults,
    jumpToToday,
    refreshCloudUsers,
    refreshLeaderboard,
  };
}
