import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  Cloud,
  Download,
  Gamepad2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Snowflake,
  Sparkles,
  Trash2,
  Trophy,
  Type,
  Users,
  X,
} from 'lucide-react';
import { CHAPTER_QUESTIONS } from '../data/chapterQuestions';
import {
  buildReadingPlan,
  DEFAULT_COMPETITION_END_DATE,
  formatDateReadable,
  formatNumber,
  getChapterKey,
  getDayPlan,
  getDaysBetweenInclusive,
  GOSPEL_ORDER,
  TOTAL_GOSPEL_CHAPTERS,
  TOTAL_LENT_DAYS,
} from '../data/readingPlan';
import type {
  AppConfig,
  CardStylePreset,
  ChapterQuestionOverride,
  CompetitionConfig,
  CompetitionQuestion,
  ExtraQuizConfigItem,
  FontPreset,
  GameConfigItem,
  GameId,
  GospelKey,
  HeroIconKey,
  HeroIconSize,
  Language,
  NotificationTargetType,
  NotificationTone,
  ProgressStyle,
  QuizPointsConfig,
  RadiusPreset,
  UserAccount,
} from '../types';
import {
  calculateUserPointsBreakdown,
  getEffectiveCalendarProgress,
  getEffectiveExtraQuizzes,
  getEffectiveGamesConfig,
  getEffectiveQuizPoints,
} from '../utils/pointsAndQuizzes';
import { CustomizationStudio } from './CustomizationStudio';
import { HeroSymbol } from './HeroSymbol';
import { NotificationComposer } from './NotificationComposer';
import { ParticipantFullProgressView } from './ParticipantFullProgressView';

interface ServantPanelProps {
  isOpen: boolean;
  lang: Language;
  config: AppConfig;
  users: UserAccount[];
  activeUserId: string | null;
  servantName: string;
  onRefreshUsers?: () => Promise<boolean>;
  onDeleteUser?: (user: UserAccount) => Promise<{ ok: boolean; error?: string }>;
  onSettleUser?: (user: UserAccount) => Promise<{ ok: boolean; error?: string }>;
  onSendNotification?: (input: {
    targetType: NotificationTargetType;
    targetUser?: UserAccount | null;
    titleAr: string;
    titleEn?: string;
    messageAr: string;
    messageEn?: string;
    tone: NotificationTone;
  }) => Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }>;
  onDeleteNotification?: (
    notificationId: string
  ) => Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }>;
  onClose: () => void;
  onSaveServantContent: (
    nextConfig: AppConfig
  ) => Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }>;
  onNotify: (msg: string) => void;
}

type ServantTab =
  | 'competition'
  | 'games'
  | 'appearance'
  | 'quotes'
  | 'practices'
  | 'notifications'
  | 'users';
type CompSubTab = 'fellowship' | 'extra' | 'chapters';

const ACCENT_PRESETS = [
  { nameAr: 'أحمر كريسماس', nameEn: 'Christmas Red', hex: '#DC2626' },
  { nameAr: 'أخضر صنوبري', nameEn: 'Pine Green', hex: '#15803D' },
  { nameAr: 'ذهبي احتفالي', nameEn: 'Festive Gold', hex: '#D97706' },
  { nameAr: 'قرمزي داكن', nameEn: 'Deep Crimson', hex: '#B91C1C' },
  { nameAr: 'عنّابي ملكي', nameEn: 'Royal Burgundy', hex: '#9F1239' },
  { nameAr: 'نيلي عميق', nameEn: 'Deep Indigo', hex: '#4338CA' },
];

const CHRISTMAS_MULTI_THEMES = [
  {
    id: 'xmas-classic',
    nameAr: 'أحمر + أخضر + ذهبي',
    nameEn: 'Red + Green + Gold',
    accentColor: '#DC2626',
    darkCanvasColor: '#131A15',
    lightCanvasColor: '#FAF7F2',
    swatches: ['#DC2626', '#15803D', '#FBBF24'],
  },
  {
    id: 'xmas-evergreen',
    nameAr: 'أخضر صنوبري + ذهبي',
    nameEn: 'Evergreen + Gold',
    accentColor: '#15803D',
    darkCanvasColor: '#101914',
    lightCanvasColor: '#F5FAF6',
    swatches: ['#15803D', '#D97706', '#DC2626'],
  },
  {
    id: 'xmas-gold',
    nameAr: 'ذهبي ملكي + أحمر',
    nameEn: 'Royal Gold + Red',
    accentColor: '#B45309',
    darkCanvasColor: '#1A1410',
    lightCanvasColor: '#FDFBF6',
    swatches: ['#D97706', '#DC2626', '#15803D'],
  },
];

const FONT_PRESETS: {
  key: FontPreset;
  nameAr: string;
  nameEn: string;
  sampleFont: string;
}[] = [
  { key: 'cairo', nameAr: 'القاهرة (Cairo) — افتراضي', nameEn: 'Cairo + Plus Jakarta', sampleFont: "'Cairo', sans-serif" },
  { key: 'tajawal', nameAr: 'تجوّل (Tajawal) — حديث', nameEn: 'Tajawal + DM Sans', sampleFont: "'Tajawal', sans-serif" },
  { key: 'almarai', nameAr: 'المراعي (Almarai) — واضح', nameEn: 'Almarai + Outfit', sampleFont: "'Almarai', sans-serif" },
  { key: 'amiri', nameAr: 'أميري (Amiri) — كتابي كلاسيكي', nameEn: 'Amiri + Lora Serif', sampleFont: "'Amiri', serif" },
  { key: 'rubik', nameAr: 'روبيك (Rubik) — ناعم', nameEn: 'Rubik + Manrope', sampleFont: "'Rubik', sans-serif" },
];

const DARK_TEXT_PRESETS = [
  { nameAr: 'افتراضي', nameEn: 'Default', hex: '' },
  { nameAr: 'أبيض ناصع', nameEn: 'Pure White', hex: '#FFFFFF' },
  { nameAr: 'ذهبي ناعم', nameEn: 'Soft Gold', hex: '#FDE68A' },
  { nameAr: 'أخضر فاتح', nameEn: 'Mint Glow', hex: '#BBF7D0' },
];

const LIGHT_TEXT_PRESETS = [
  { nameAr: 'افتراضي', nameEn: 'Default', hex: '' },
  { nameAr: 'عنّابي داكن', nameEn: 'Burgundy Ink', hex: '#7F1D1D' },
  { nameAr: 'أخضر داكن', nameEn: 'Forest Ink', hex: '#14532D' },
  { nameAr: 'كحلي عميق', nameEn: 'Deep Navy', hex: '#1E3A8A' },
];

const HERO_ICONS: { key: HeroIconKey; labelAr: string; labelEn: string }[] = [
  { key: 'heart', labelAr: 'قلب', labelEn: 'Heart' },
  { key: 'cross', labelAr: 'صليب', labelEn: 'Cross' },
  { key: 'star', labelAr: 'نجمة', labelEn: 'Star' },
  { key: 'flame', labelAr: 'شمعة', labelEn: 'Candle' },
  { key: 'book', labelAr: 'إنجيل', labelEn: 'Book' },
  { key: 'sun', labelAr: 'نور', labelEn: 'Light' },
];

const EMPTY_COMPETITION: CompetitionConfig = {
  enabled: false,
  titleAr: 'مسابقة صوم الميلاد',
  titleEn: 'Nativity Fast Competition',
  descriptionAr: 'أجب عن أسئلة المسابقة التي يضعها خدام الأسرة.',
  descriptionEn: 'Answer the fellowship competition questions prepared by the servants.',
  rewardAr: '',
  rewardEn: '',
  questions: [],
};

export const ServantPanel: React.FC<ServantPanelProps> = ({
  isOpen,
  lang,
  config,
  users,
  activeUserId,
  servantName,
  onRefreshUsers,
  onDeleteUser,
  onSettleUser,
  onSendNotification,
  onDeleteNotification,
  onClose,
  onSaveServantContent,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<ServantTab>('competition');
  const [notifyTargetKey, setNotifyTargetKey] = useState<string | null>(null);
  const [compSubTab, setCompSubTab] = useState<CompSubTab>('fellowship');
  const [selectedExtraQuizIdx, setSelectedExtraQuizIdx] = useState(0);
  const [selectedChapterBook, setSelectedChapterBook] = useState<GospelKey>('matthew');
  const [selectedChapterNum, setSelectedChapterNum] = useState(1);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmSettleKey, setConfirmSettleKey] = useState<string | null>(null);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [onlyAheadFilter, setOnlyAheadFilter] = useState(false);
  const [draft, setDraft] = useState<AppConfig>(config);
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [userSearch, setUserSearch] = useState('');
  const [userSort, setUserSort] = useState<
    'points' | 'reading' | 'competitions' | 'games' | 'progress' | 'recent' | 'name'
  >('progress');
  const [showPointsSources, setShowPointsSources] = useState(true);
  const [expandedUserIds, setExpandedUserIds] = useState<Record<string, boolean>>({});
  const [visibleUsersCount, setVisibleUsersCount] = useState(50);
  const [refreshingUsers, setRefreshingUsers] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDraft({
        ...config,
        competition: config.competition || EMPTY_COMPETITION,
        games: getEffectiveGamesConfig(config),
        extraQuizzes: getEffectiveExtraQuizzes(config),
        chapterQuestionOverrides: { ...(config.chapterQuestionOverrides || {}) },
        quizPoints: getEffectiveQuizPoints(config),
      });
      setHasChanges(false);
      setExpandedUserIds({});
      setVisibleUsersCount(50);
      setConfirmDeleteKey(null);
      setDeletingKey(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, config]);

  if (!isOpen) return null;

  const updateDraft = (updater: (prev: AppConfig) => AppConfig) => {
    setDraft((prev) => updater(prev));
    setHasChanges(true);
  };

  const comp: CompetitionConfig = draft.competition || EMPTY_COMPETITION;
  const effectiveGames = getEffectiveGamesConfig(draft);
  const effectiveExtraQuizzes = getEffectiveExtraQuizzes(draft);
  const effectiveQuizPoints = getEffectiveQuizPoints(draft);

  const updateCompetition = (patch: Partial<CompetitionConfig>) => {
    updateDraft((prev) => ({
      ...prev,
      competition: {
        ...(prev.competition || EMPTY_COMPETITION),
        ...patch,
      },
    }));
  };

  const updateQuizPoints = (patch: Partial<QuizPointsConfig>) => {
    updateDraft((prev) => ({
      ...prev,
      quizPoints: {
        ...getEffectiveQuizPoints(prev),
        ...patch,
      },
    }));
  };

  const updateGamesConfig = (patch: { showBeirutVerses?: boolean; items?: GameConfigItem[] }) => {
    updateDraft((prev) => ({
      ...prev,
      games: {
        ...getEffectiveGamesConfig(prev),
        ...patch,
      },
    }));
  };

  const updateSingleGame = (gameId: GameId, patch: Partial<GameConfigItem>) => {
    const cur = getEffectiveGamesConfig(draft);
    updateGamesConfig({
      items: cur.items.map((g) => (g.id === gameId ? { ...g, ...patch } : g)),
    });
  };

  const updateExtraQuizList = (nextList: ExtraQuizConfigItem[]) => {
    updateDraft((prev) => ({
      ...prev,
      extraQuizzes: nextList,
    }));
  };

  const updateExtraQuizAt = (idx: number, patch: Partial<ExtraQuizConfigItem>) => {
    const list = [...effectiveExtraQuizzes];
    if (!list[idx]) return;
    list[idx] = { ...list[idx], ...patch };
    updateExtraQuizList(list);
  };

  const addExtraQuizSet = () => {
    const newId = `extra_custom_${Date.now()}`;
    const newSet: ExtraQuizConfigItem = {
      id: newId,
      category: 'bible',
      difficulty: 'very_hard',
      enabled: true,
      pointsPerQuestion: effectiveQuizPoints.hardQuizPoints,
      titleAr: 'مسابقة جديدة من الخدام',
      titleEn: 'New Servant Quiz',
      subtitleAr: 'مسابقة اختيار من متعدد',
      subtitleEn: 'Multiple-choice quiz',
      questions: [
        {
          id: `${newId}_q1`,
          questionAr: 'اكتب نص السؤال الأول هنا...',
          questionEn: 'Write first question here...',
          optionsAr: ['الاختيار ١', 'الاختيار ٢', 'الاختيار ٣', 'الاختيار ٤'],
          optionsEn: ['Option 1', 'Option 2', 'Option 3', 'Option 4'],
          correctIndex: 0,
        },
      ],
    };
    const nextList = [...effectiveExtraQuizzes, newSet];
    updateExtraQuizList(nextList);
    setSelectedExtraQuizIdx(nextList.length - 1);
  };

  const deleteExtraQuizAt = (idx: number) => {
    if (effectiveExtraQuizzes.length <= 1) return;
    const removed = effectiveExtraQuizzes[idx];
    const nextList = effectiveExtraQuizzes.filter((_, i) => i !== idx);
    const deletedAllMed = Boolean(
      removed?.id.startsWith('gk_med_') &&
      !nextList.some((q) => q.id.startsWith('gk_med_'))
    );
    if (deletedAllMed && typeof window !== 'undefined') {
      try {
        localStorage.setItem('yalla_servant_deleted_med_gk', '1');
      } catch {
        // ignore storage errors
      }
    }
    updateDraft((prev) => ({
      ...prev,
      extraQuizzes: nextList,
      ...(deletedAllMed ? { medGkMigrated: true } : {}),
    }));
    setSelectedExtraQuizIdx((prev) => Math.max(0, Math.min(nextList.length - 1, prev)));
  };

  const addCompetitionQuestion = () => {
    const newQ: CompetitionQuestion = {
      id: `comp_${Date.now()}`,
      questionAr: '',
      questionEn: '',
      optionsAr: ['', '', '', ''],
      optionsEn: ['', '', '', ''],
      correctIndex: 0,
    };
    updateCompetition({
      enabled: true,
      questions: [...comp.questions, newQ],
    });
  };

  const updateCompetitionQuestion = (
    id: string,
    patch: Partial<CompetitionQuestion>
  ) => {
    updateCompetition({
      questions: comp.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    });
  };

  const deleteCompetitionQuestion = (id: string) => {
    updateCompetition({
      questions: comp.questions.filter((q) => q.id !== id),
    });
  };

  const quoteForDay = draft.quotes.find((q) => q.day === selectedDay) || {
    day: selectedDay,
    textAr: '',
    textEn: '',
    saintAr: '',
    saintEn: '',
  };

  const updateQuoteForDay = (patch: Partial<typeof quoteForDay>) => {
    updateDraft((prev) => {
      const exists = prev.quotes.some((q) => q.day === selectedDay);
      const nextQuotes = exists
        ? prev.quotes.map((q) => (q.day === selectedDay ? { ...q, ...patch } : q))
        : [...prev.quotes, { ...quoteForDay, ...patch }].sort((a, b) => a.day - b.day);
      return { ...prev, quotes: nextQuotes };
    });
  };

  const deleteQuoteForDay = () => {
    updateDraft((prev) => ({
      ...prev,
      quotes: prev.quotes.filter((q) => q.day !== selectedDay),
    }));
  };

  const practicesForWeek = draft.practices.filter((p) => p.week === selectedWeek);

  const addPracticeToWeek = () => {
    const newId = `w${selectedWeek}-${Date.now()}`;
    updateDraft((prev) => ({
      ...prev,
      practices: [
        ...prev.practices,
        {
          id: newId,
          week: selectedWeek,
          textAr: 'تدريب روحي جديد للأسبوع',
          textEn: 'New weekly spiritual practice',
        },
      ],
    }));
  };

  const updatePractice = (id: string, patch: { textAr?: string; textEn?: string }) => {
    updateDraft((prev) => ({
      ...prev,
      practices: prev.practices.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const deletePractice = (id: string) => {
    updateDraft((prev) => ({
      ...prev,
      practices: prev.practices.filter((p) => p.id !== id),
    }));
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await onSaveServantContent({
        ...draft,
        notifications: config.notifications || [],
      });
      setHasChanges(false);
      if (res.syncedToCloud) {
        onNotify(
          lang === 'ar'
            ? 'تم حفظ ونشر التعديلات (المسابقة والمظهر والمحتوى) للجميع'
            : 'Saved & published live to all participants'
        );
        onClose();
      } else {
        onNotify(
          lang === 'ar'
            ? 'تم الحفظ محلياً، تعذّر النشر السحابي حالياً — تأكد من الاتصال بالإنترنت'
            : 'Saved locally — cloud sync failed, check your connection'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const competitionQuestions = (comp.questions || []).filter(
    (q) => q.questionAr?.trim() || q.questionEn?.trim()
  );

  // Full participant progress rows
  const userRows = users.map((u) => {
    const cal = getEffectiveCalendarProgress(u, draft);
    const startDate = cal.startDate;
    const userTotalDays = cal.totalDays;
    const completedSet = new Set(cal.effectiveCompletedDays);
    const completedChapterKeys = cal.effectiveChapterKeys;
    const pointsBreakdown = calculateUserPointsBreakdown(u, draft);
    const completedChapters = pointsBreakdown.completedChapters;
    const percent = Math.round((completedChapters / TOTAL_GOSPEL_CHAPTERS) * 100);
    const passedQuizzesCount = Object.values(u.passedChapters || {}).filter(Boolean).length;
    const practicesDone = Object.values(u.checkedPractices || {}).filter(Boolean).length;

    let compCorrect = 0;
    for (const q of competitionQuestions) {
      if (u.competitionAnswers?.[q.id] === q.correctIndex) {
        compCorrect++;
      }
    }

    const gospelBreakdown = GOSPEL_ORDER.map((g) => {
      let done = 0;
      for (let ch = 1; ch <= g.chaptersCount; ch++) {
        if (completedChapterKeys.has(getChapterKey(g.key, ch))) {
          done++;
        }
      }
      return {
        key: g.key,
        nameAr: g.shortAr,
        nameEn: g.nameEn,
        done,
        total: g.chaptersCount,
      };
    });

    const sortedDays = [...completedSet].sort((a, b) => a - b);
    let streak = 0;
    if (sortedDays.length > 0) {
      let cursor = sortedDays[sortedDays.length - 1];
      while (cursor >= 1 && completedSet.has(cursor)) {
        streak++;
        cursor--;
      }
    }

    return {
      user: u,
      startDate,
      userTotalDays,
      completedDaysList: sortedDays,
      completedDaysCount: completedSet.size,
      completedChapters,
      percent,
      passedQuizzesCount,
      practicesDone,
      compCorrect,
      gospelBreakdown,
      streak,
      pointsBreakdown,
      arrivedBethlehem: completedSet.size >= userTotalDays || percent >= 100,
    };
  });

  const aheadUsersCount = userRows.filter(
    (r) => r.pointsBreakdown.isAheadOfSchedule
  ).length;

  const filteredUserRows = userRows
    .filter(
      (row) =>
        row.user.fullName.toLowerCase().includes(userSearch.trim().toLowerCase()) &&
        (!onlyAheadFilter || row.pointsBreakdown.isAheadOfSchedule)
    )
    .sort((a, b) => {
      if (userSort === 'points') {
        return (
          b.pointsBreakdown.totalPoints - a.pointsBreakdown.totalPoints ||
          b.percent - a.percent
        );
      }
      if (userSort === 'reading') {
        return (
          b.pointsBreakdown.readingWithQuestionsPoints -
            a.pointsBreakdown.readingWithQuestionsPoints ||
          b.pointsBreakdown.totalPoints - a.pointsBreakdown.totalPoints
        );
      }
      if (userSort === 'competitions') {
        return (
          b.pointsBreakdown.competitionsTotalPoints -
            a.pointsBreakdown.competitionsTotalPoints ||
          b.pointsBreakdown.totalPoints - a.pointsBreakdown.totalPoints
        );
      }
      if (userSort === 'games') {
        return (
          b.pointsBreakdown.gamePoints - a.pointsBreakdown.gamePoints ||
          b.pointsBreakdown.totalPoints - a.pointsBreakdown.totalPoints
        );
      }
      if (userSort === 'progress') {
        return b.percent - a.percent || b.completedDaysCount - a.completedDaysCount;
      }
      if (userSort === 'name') {
        return a.user.fullName.localeCompare(b.user.fullName, lang === 'ar' ? 'ar' : 'en');
      }
      return b.user.createdAt.localeCompare(a.user.createdAt);
    });

  const averagePercent =
    userRows.length > 0
      ? Math.round(userRows.reduce((sum, r) => sum + r.percent, 0) / userRows.length)
      : 0;
  const completedAllCount = userRows.filter((r) => r.arrivedBethlehem).length;

  const handleExportUsersCsv = () => {
    const header = [
      'الاسم الثلاثي',
      'الرتبة',
      'تاريخ التسجيل',
      'إجمالي النقاط',
      'نقاط القراءة والأسئلة',
      'نقاط المسابقات',
      'نقاط الألعاب',
      'بونص التسجيل',
      'الأيام المكتملة',
      'إجمالي أيام الخطة',
      'الأصحاحات المقروءة',
      'الأسئلة المحلولة',
      'نسبة الإنجاز %',
      'نتيجة المسابقة',
      'أيام متتالية',
    ].join(',');
    const sanitizeCsvCell = (val: unknown) => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = filteredUserRows.map((r) =>
      [
        sanitizeCsvCell(r.user.fullName),
        r.user.role === 'servant' ? 'خادم' : 'مشارك',
        r.startDate,
        r.pointsBreakdown.totalPoints,
        r.pointsBreakdown.readingWithQuestionsPoints,
        r.pointsBreakdown.competitionsTotalPoints,
        r.pointsBreakdown.gamePoints,
        r.pointsBreakdown.bonusPoints,
        r.completedDaysCount,
        r.userTotalDays,
        r.completedChapters,
        r.passedQuizzesCount,
        r.percent,
        `${r.compCorrect}/${competitionQuestions.length}`,
        r.streak,
      ].join(',')
    );
    const bom = '\uFEFF';
    const blob = new Blob([bom + [header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yalla-negahaz-servant-report.csv';
    a.click();
    URL.revokeObjectURL(url);
    onNotify(lang === 'ar' ? 'تم تصدير تقرير المتابعة (CSV)' : 'Progress report CSV downloaded');
  };

  const tabs: { key: ServantTab; labelAr: string; labelEn: string; icon: React.ReactNode }[] = [
    { key: 'competition', labelAr: 'إدارة المسابقات', labelEn: 'Competitions', icon: <Trophy className="w-4 h-4" /> },
    { key: 'games', labelAr: 'إدارة الألعاب', labelEn: 'Games', icon: <Gamepad2 className="w-4 h-4" /> },
    { key: 'appearance', labelAr: 'الألوان والخطوط والأشكال', labelEn: 'Colors, Fonts & Shapes', icon: <Palette className="w-4 h-4" /> },
    { key: 'quotes', labelAr: 'الأقوال اليومية', labelEn: 'Daily Quotes', icon: <Sparkles className="w-4 h-4" /> },
    { key: 'practices', labelAr: 'التداريب الأسبوعية', labelEn: 'Weekly Tasks', icon: <Award className="w-4 h-4" /> },
    { key: 'notifications', labelAr: 'التنبيهات', labelEn: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    {
      key: 'users',
      labelAr: `المسجلون (${formatNumber(users.length, 'ar')})`,
      labelEn: `Users (${users.length})`,
      icon: <Users className="w-4 h-4" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'لوحة الخادم' : 'Servant Panel'}
    >
      <div className="w-full max-w-3xl max-h-[92vh] sm:max-h-[88vh] flex flex-col app-card rounded-b-none sm:rounded-b-[var(--radius-card)] bg-white dark:bg-[#1E1619] border border-stone-200 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-stone-900 dark:text-white">
                {lang === 'ar' ? 'لوحة الخادم' : 'Servant Panel'}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                {lang === 'ar' ? 'رتبة: خادم' : 'Role: Servant'}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {lang === 'ar'
                ? `مرحباً ${servantName} — يمكنك كتابة المسابقة وتعديل الأقوال والتداريب ومتابعة كل المسجلين`
                : `Welcome ${servantName} — manage competitions, quotes, weekly tasks, and track all participants`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="min-w-[40px] min-h-[40px] app-control hover:bg-stone-100 dark:hover:bg-white/10 text-stone-500 dark:text-stone-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-stone-200 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto shrink-0 bg-stone-50/60 dark:bg-black/20">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[38px] px-3 py-1.5 app-control text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-white/10'
              }`}
            >
              {tab.icon}
              <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {/* Tab 1: Full Competitions & Quizzes Editor */}
          {activeTab === 'competition' && (
            <div className="space-y-5">
              {/* Sub-Navigation inside Competitions */}
              <div className="grid grid-cols-3 gap-1.5 p-1 app-control bg-stone-100 dark:bg-black/25 border border-stone-200 dark:border-white/10">
                {(
                  [
                    { id: 'fellowship', ar: 'مسابقة الأسرة الخاصة', en: 'Fellowship Quiz' },
                    { id: 'extra', ar: `المسابقات العامة (${formatNumber(effectiveExtraQuizzes.length, 'ar')})`, en: `Trivia (${effectiveExtraQuizzes.length})` },
                    { id: 'chapters', ar: 'أسئلة الأناجيل والنقاط', en: 'Chapters & Points' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCompSubTab(sub.id)}
                    className={`min-h-[36px] px-2 py-1 app-control text-[11px] font-bold transition-colors truncate cursor-pointer ${
                      compSubTab === sub.id
                        ? 'bg-white dark:bg-[#2A1F23] text-[var(--accent)] shadow-sm'
                        : 'text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {lang === 'ar' ? sub.ar : sub.en}
                  </button>
                ))}
              </div>

              {compSubTab === 'fellowship' && (
              <div className="space-y-5">
              {/* Enable / Disable Toggle */}
              <div className="p-4 app-control border border-[var(--accent)]/30 bg-[var(--accent-soft)]/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Trophy className="w-5 h-5 text-[var(--accent)] shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-stone-900 dark:text-white">
                      {lang === 'ar' ? 'تفعيل عرض المسابقة للجميع' : 'Show Competition to All Users'}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      {lang === 'ar'
                        ? 'عند التفعيل ستظهر المسابقة في الصفحة الرئيسية لكل المسجلين'
                        : 'When enabled, the competition appears on the main page for everyone'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateCompetition({ enabled: !comp.enabled })}
                  className={`min-h-[36px] px-3.5 app-control text-xs font-bold cursor-pointer transition-colors shrink-0 ${
                    comp.enabled
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {comp.enabled
                    ? lang === 'ar'
                      ? 'مفعّلة'
                      : 'Active'
                    : lang === 'ar'
                    ? 'مُخفاة'
                    : 'Hidden'}
                </button>
              </div>

              {/* Title, Reward & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'عنوان المسابقة (عربي)' : 'Competition Title (Arabic)'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={comp.titleAr}
                    onChange={(e) => updateCompetition({ titleAr: e.target.value })}
                    placeholder="مسابقة صوم الميلاد..."
                    className="w-full min-h-[40px] px-3 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-sm text-stone-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'عنوان المسابقة (إنجليزي)' : 'Competition Title (English)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={comp.titleEn}
                    onChange={(e) => updateCompetition({ titleEn: e.target.value })}
                    placeholder="Nativity Fast Competition..."
                    className="w-full min-h-[40px] px-3 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-sm text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'وصف المسابقة (عربي)' : 'Description (Arabic)'}
                  </label>
                  <textarea
                    dir="rtl"
                    rows={2}
                    value={comp.descriptionAr}
                    onChange={(e) => updateCompetition({ descriptionAr: e.target.value })}
                    placeholder="اكتب نبذة أو شروط المسابقة..."
                    className="w-full p-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-sm text-stone-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'وصف المسابقة (إنجليزي)' : 'Description (English)'}
                  </label>
                  <textarea
                    dir="ltr"
                    rows={2}
                    value={comp.descriptionEn}
                    onChange={(e) => updateCompetition({ descriptionEn: e.target.value })}
                    placeholder="Competition instructions..."
                    className="w-full p-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-sm text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'الجائزة / المكافأة (اختياري - عربي)' : 'Reward Badge (Optional - AR)'}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={comp.rewardAr || ''}
                    onChange={(e) => updateCompetition({ rewardAr: e.target.value })}
                    placeholder="مثال: هدية للفائزين في عيد الميلاد"
                    className="w-full min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-xs text-stone-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'الجائزة / المكافأة (اختياري - إنجليزي)' : 'Reward Badge (Optional - EN)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={comp.rewardEn || ''}
                    onChange={(e) => updateCompetition({ rewardEn: e.target.value })}
                    placeholder="e.g. Christmas prize for winners"
                    className="w-full min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-xs text-stone-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Questions Builder */}
              <div className="pt-3 border-t border-stone-200 dark:border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                    {lang === 'ar'
                      ? `أسئلة المسابقة (${formatNumber(comp.questions.length, 'ar')})`
                      : `Competition Questions (${comp.questions.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={addCompetitionQuestion}
                    className="min-h-[36px] px-3 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'إضافة سؤال جديد' : 'Add Question'}</span>
                  </button>
                </div>

                {comp.questions.length === 0 ? (
                  <div className="p-6 text-center app-control border border-dashed border-stone-300 dark:border-white/15 text-xs text-stone-500 dark:text-stone-400">
                    {lang === 'ar'
                      ? 'لا توجد أسئلة بعد — اضغط "إضافة سؤال جديد" لبدء كتابة المسابقة.'
                      : 'No questions yet — click "Add Question" to start building the competition.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {comp.questions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[var(--accent)]">
                            {lang === 'ar'
                              ? `السؤال ${formatNumber(idx + 1, 'ar')}`
                              : `Question ${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteCompetitionQuestion(q.id)}
                            className="min-h-[30px] px-2.5 app-control text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'حذف' : 'Delete'}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            dir="rtl"
                            value={q.questionAr}
                            onChange={(e) =>
                              updateCompetitionQuestion(q.id, { questionAr: e.target.value })
                            }
                            placeholder="نص السؤال بالعربية..."
                            className="min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs sm:text-sm text-stone-900 dark:text-white"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={q.questionEn}
                            onChange={(e) =>
                              updateCompetitionQuestion(q.id, { questionEn: e.target.value })
                            }
                            placeholder="Question in English (optional)..."
                            className="min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs sm:text-sm text-stone-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-2">
                          <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
                            {lang === 'ar'
                              ? 'الاختيارات (اضغط علامة الصح بجانب الإجابة الصحيحة):'
                              : 'Options (click the check icon next to the correct answer):'}
                          </div>
                          {[0, 1, 2, 3].map((optIdx) => {
                            const isCorrect = q.correctIndex === optIdx;
                            return (
                              <div key={optIdx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCompetitionQuestion(q.id, { correctIndex: optIdx })
                                  }
                                  title={lang === 'ar' ? 'تحديد كإجابة صحيحة' : 'Mark as correct'}
                                  className={`min-w-[34px] min-h-[34px] app-control border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                    isCorrect
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-stone-400 hover:text-emerald-600'
                                  }`}
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={q.optionsAr[optIdx] || ''}
                                  onChange={(e) => {
                                    const nextOpts = [...(q.optionsAr || ['', '', '', ''])];
                                    nextOpts[optIdx] = e.target.value;
                                    updateCompetitionQuestion(q.id, { optionsAr: nextOpts });
                                  }}
                                  placeholder={`اختيار ${formatNumber(optIdx + 1, 'ar')} (عربي)`}
                                  className="flex-1 min-w-[140px] min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={q.optionsEn[optIdx] || ''}
                                  onChange={(e) => {
                                    const nextOpts = [...(q.optionsEn || ['', '', '', ''])];
                                    nextOpts[optIdx] = e.target.value;
                                    updateCompetitionQuestion(q.id, { optionsEn: nextOpts });
                                  }}
                                  placeholder={`Option ${optIdx + 1} (EN)`}
                                  className="flex-1 min-w-[140px] min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
              )}

              {/* Sub-tab B: General Knowledge & General Bible Quizzes Editor */}
              {compSubTab === 'extra' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
                      {lang === 'ar'
                        ? 'تعديل مسابقات المعلومات العامة ومسابقات الكتاب المقدس أو إضافة مسابقة جديدة:'
                        : 'Edit General Knowledge & Bible Trivia quizzes or add new ones:'}
                    </span>
                    <button
                      type="button"
                      onClick={addExtraQuizSet}
                      className="min-h-[34px] px-3 app-control bg-[var(--accent)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'إضافة مسابقة جديدة' : 'Add New Quiz'}</span>
                    </button>
                  </div>

                  {/* Selector pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {effectiveExtraQuizzes.map((eq, idx) => (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => setSelectedExtraQuizIdx(idx)}
                        className={`min-h-[34px] px-3 py-1 app-control border text-xs font-bold transition-colors cursor-pointer ${
                          selectedExtraQuizIdx === idx
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/20 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {lang === 'ar' ? eq.titleAr : eq.titleEn}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const activeEq = effectiveExtraQuizzes[selectedExtraQuizIdx];
                    if (!activeEq) return null;
                    return (
                      <div className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateExtraQuizAt(selectedExtraQuizIdx, { enabled: !activeEq.enabled })
                              }
                              className={`min-h-[32px] px-3 app-control text-xs font-bold cursor-pointer ${
                                activeEq.enabled !== false
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-stone-300 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {activeEq.enabled !== false
                                ? lang === 'ar'
                                  ? 'مفعّلة'
                                  : 'Enabled'
                                : lang === 'ar'
                                ? 'مخفية'
                                : 'Hidden'}
                            </button>
                            <select
                              value={activeEq.category}
                              onChange={(e) =>
                                updateExtraQuizAt(selectedExtraQuizIdx, {
                                  category: e.target.value === 'general' ? 'general' : 'bible',
                                })
                              }
                              className="min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-800 dark:text-stone-100"
                            >
                              <option value="general">{lang === 'ar' ? 'معلومات عامة' : 'General Knowledge'}</option>
                              <option value="bible">{lang === 'ar' ? 'الكتاب المقدس' : 'Bible Trivia'}</option>
                            </select>
                            <select
                              value={activeEq.difficulty}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateExtraQuizAt(selectedExtraQuizIdx, {
                                  difficulty:
                                    val === 'standard'
                                      ? 'standard'
                                      : val === 'medium'
                                      ? 'medium'
                                      : 'very_hard',
                                });
                              }}
                              className="min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-800 dark:text-stone-100"
                            >
                              <option value="very_hard">{lang === 'ar' ? 'صعب جداً جداً' : 'Ultra Hard'}</option>
                              <option value="medium">{lang === 'ar' ? 'متوسط' : 'Medium'}</option>
                              <option value="standard">{lang === 'ar' ? 'عادي' : 'Standard'}</option>
                            </select>
                          </div>

                          {effectiveExtraQuizzes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => deleteExtraQuizAt(selectedExtraQuizIdx)}
                              className="min-h-[32px] px-2.5 app-control text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'حذف المسابقة' : 'Delete Quiz'}</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            dir="rtl"
                            value={activeEq.titleAr}
                            onChange={(e) =>
                              updateExtraQuizAt(selectedExtraQuizIdx, { titleAr: e.target.value })
                            }
                            placeholder="عنوان المسابقة بالعربية"
                            className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={activeEq.titleEn}
                            onChange={(e) =>
                              updateExtraQuizAt(selectedExtraQuizIdx, { titleEn: e.target.value })
                            }
                            placeholder="Quiz Title (EN)"
                            className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                          />
                          <input
                            type="text"
                            dir="rtl"
                            value={activeEq.subtitleAr}
                            onChange={(e) =>
                              updateExtraQuizAt(selectedExtraQuizIdx, { subtitleAr: e.target.value })
                            }
                            placeholder="الوصف الفرعي بالعربية"
                            className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                          />
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-stone-600 dark:text-stone-300 whitespace-nowrap">
                              {lang === 'ar' ? 'نقاط السؤال:' : 'Pts/Q:'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={200}
                              value={activeEq.pointsPerQuestion}
                              onChange={(e) =>
                                updateExtraQuizAt(selectedExtraQuizIdx, {
                                  pointsPerQuestion: Math.max(1, Math.min(200, Number(e.target.value) || 1)),
                                })
                              }
                              className="w-24 min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-white/10">
                          <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                            {lang === 'ar'
                              ? `الأسئلة (${formatNumber(activeEq.questions.length, 'ar')}/١٠)`
                              : `Questions (${activeEq.questions.length}/10)`}
                          </span>
                          {activeEq.questions.length < 10 && (
                            <button
                              type="button"
                              onClick={() => {
                                const newQ: CompetitionQuestion = {
                                  id: `${activeEq.id}_q_${Date.now()}`,
                                  questionAr: '',
                                  questionEn: '',
                                  optionsAr: ['', '', '', ''],
                                  optionsEn: ['', '', '', ''],
                                  correctIndex: 0,
                                };
                                updateExtraQuizAt(selectedExtraQuizIdx, {
                                  questions: [...activeEq.questions, newQ],
                                });
                              }}
                              className="min-h-[32px] px-3 app-control bg-[var(--accent)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{lang === 'ar' ? 'إضافة سؤال' : 'Add Question'}</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {activeEq.questions.map((q, qIdx) => (
                            <div
                              key={q.id}
                              className="p-3 app-control border border-stone-200 dark:border-white/10 bg-white dark:bg-black/25 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[var(--accent)]">
                                  {lang === 'ar' ? `سؤال ${formatNumber(qIdx + 1, 'ar')}` : `Q${qIdx + 1}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateExtraQuizAt(selectedExtraQuizIdx, {
                                      questions: activeEq.questions.filter((item) => item.id !== q.id),
                                    })
                                  }
                                  className="text-xs text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{lang === 'ar' ? 'حذف' : 'Delete'}</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={q.questionAr}
                                  onChange={(e) => {
                                    const nextQs = activeEq.questions.map((item) =>
                                      item.id === q.id ? { ...item, questionAr: e.target.value } : item
                                    );
                                    updateExtraQuizAt(selectedExtraQuizIdx, { questions: nextQs });
                                  }}
                                  placeholder="نص السؤال بالعربية"
                                  className="min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={q.questionEn}
                                  onChange={(e) => {
                                    const nextQs = activeEq.questions.map((item) =>
                                      item.id === q.id ? { ...item, questionEn: e.target.value } : item
                                    );
                                    updateExtraQuizAt(selectedExtraQuizIdx, { questions: nextQs });
                                  }}
                                  placeholder="Question (EN)"
                                  className="min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                />
                              </div>
                              {[0, 1, 2, 3].map((optIdx) => (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextQs = activeEq.questions.map((item) =>
                                        item.id === q.id ? { ...item, correctIndex: optIdx } : item
                                      );
                                      updateExtraQuizAt(selectedExtraQuizIdx, { questions: nextQs });
                                    }}
                                    className={`min-w-[28px] min-h-[28px] app-control border flex items-center justify-center shrink-0 cursor-pointer ${
                                      q.correctIndex === optIdx
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-stone-400'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <input
                                    type="text"
                                    dir="rtl"
                                    value={q.optionsAr[optIdx] || ''}
                                    onChange={(e) => {
                                      const nextQs = activeEq.questions.map((item) => {
                                        if (item.id !== q.id) return item;
                                        const opts = [...(item.optionsAr || ['', '', '', ''])];
                                        opts[optIdx] = e.target.value;
                                        return { ...item, optionsAr: opts };
                                      });
                                      updateExtraQuizAt(selectedExtraQuizIdx, { questions: nextQs });
                                    }}
                                    placeholder={`اختيار ${formatNumber(optIdx + 1, 'ar')}`}
                                    className="flex-1 min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                  />
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={q.optionsEn[optIdx] || ''}
                                    onChange={(e) => {
                                      const nextQs = activeEq.questions.map((item) => {
                                        if (item.id !== q.id) return item;
                                        const opts = [...(item.optionsEn || ['', '', '', ''])];
                                        opts[optIdx] = e.target.value;
                                        return { ...item, optionsEn: opts };
                                      });
                                      updateExtraQuizAt(selectedExtraQuizIdx, { questions: nextQs });
                                    }}
                                    placeholder={`Option ${optIdx + 1}`}
                                    className="flex-1 min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                                  />
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Sub-tab C: Gospel Chapter Questions & Quiz Points */}
              {compSubTab === 'chapters' && (
                <div className="space-y-5">
                  <div className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-3">
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                        {lang === 'ar' ? 'نقاط الإجابة الصحيحة لكل مسابقة' : 'Points Per Correct Answer'}
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {lang === 'ar'
                          ? 'الافتراضي: نقطة واحدة لكل سؤال (أي ١٠ نقاط للمسابقة المكونة من ١٠ أسئلة).'
                          : 'Default: 1 point per question (10 points for a 10-question competition).'}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'أسئلة الأصحاحات:' : 'Gospel Quiz Pts:'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={effectiveQuizPoints.gospelQuizPoints}
                          onChange={(e) =>
                            updateQuizPoints({
                              gospelQuizPoints: Math.max(1, Math.min(200, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-sm font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'المسابقات الصعبة:' : 'Hard Trivia Pts:'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={effectiveQuizPoints.hardQuizPoints}
                          onChange={(e) =>
                            updateQuizPoints({
                              hardQuizPoints: Math.max(1, Math.min(200, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-sm font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'مسابقة الخدام:' : 'Servant Comp Pts:'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={effectiveQuizPoints.competitionQuizPoints}
                          onChange={(e) =>
                            updateQuizPoints({
                              competitionQuizPoints: Math.max(1, Math.min(200, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-sm font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Per-Chapter Question Editor */}
                  {(() => {
                    const bookMeta =
                      GOSPEL_ORDER.find((g) => g.key === selectedChapterBook) || GOSPEL_ORDER[0];
                    const safeChapter = Math.max(1, Math.min(bookMeta.chaptersCount, selectedChapterNum));
                    const chKey = getChapterKey(selectedChapterBook, safeChapter);
                    const baseQ = CHAPTER_QUESTIONS[chKey];
                    const overrideQ = draft.chapterQuestionOverrides?.[chKey];
                    const currentQ: ChapterQuestionOverride = overrideQ || {
                      questionAr: baseQ?.questionAr || '',
                      questionEn: baseQ?.questionEn || '',
                      optionsAr: baseQ?.optionsAr || ['', '', ''],
                      optionsEn: baseQ?.optionsEn || ['', '', ''],
                      correctIndex: baseQ?.correctIndex || 0,
                      disabled: false,
                    };

                    const saveChapterOverride = (patch: Partial<ChapterQuestionOverride>) => {
                      updateDraft((prev) => ({
                        ...prev,
                        chapterQuestionOverrides: {
                          ...(prev.chapterQuestionOverrides || {}),
                          [chKey]: {
                            ...currentQ,
                            ...patch,
                          },
                        },
                      }));
                    };

                    const resetChapterOverride = () => {
                      updateDraft((prev) => {
                        const next = { ...(prev.chapterQuestionOverrides || {}) };
                        delete next[chKey];
                        return { ...prev, chapterQuestionOverrides: next };
                      });
                    };

                    return (
                      <div className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-bold text-stone-900 dark:text-white">
                            <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                            <span>
                              {lang === 'ar' ? 'تعديل سؤال أصحاح من الأناجيل' : 'Edit Gospel Chapter Question'}
                            </span>
                          </div>
                          {overrideQ && (
                            <button
                              type="button"
                              onClick={resetChapterOverride}
                              className="min-h-[30px] px-2.5 app-control border border-stone-300 dark:border-white/15 text-xs font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{lang === 'ar' ? 'استعادة الافتراضي' : 'Reset Default'}</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={selectedChapterBook}
                            onChange={(e) => {
                              setSelectedChapterBook(e.target.value as GospelKey);
                              setSelectedChapterNum(1);
                            }}
                            className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                          >
                            {GOSPEL_ORDER.map((g) => (
                              <option key={g.key} value={g.key}>
                                {lang === 'ar' ? g.nameAr : g.nameEn}
                              </option>
                            ))}
                          </select>
                          <select
                            value={safeChapter}
                            onChange={(e) => setSelectedChapterNum(Number(e.target.value))}
                            className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                          >
                            {Array.from({ length: bookMeta.chaptersCount }, (_, i) => i + 1).map((c) => (
                              <option key={c} value={c}>
                                {lang === 'ar' ? `الأصحاح ${formatNumber(c, 'ar')}` : `Chapter ${c}`}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            dir="rtl"
                            value={currentQ.questionAr}
                            onChange={(e) => saveChapterOverride({ questionAr: e.target.value })}
                            placeholder="نص سؤال الأصحاح بالعربية"
                            className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={currentQ.questionEn}
                            onChange={(e) => saveChapterOverride({ questionEn: e.target.value })}
                            placeholder="Chapter question (EN)"
                            className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                          />
                        </div>

                        {[0, 1, 2].map((optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => saveChapterOverride({ correctIndex: optIdx })}
                              className={`min-w-[30px] min-h-[30px] app-control border flex items-center justify-center shrink-0 cursor-pointer ${
                                currentQ.correctIndex === optIdx
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-stone-400'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              dir="rtl"
                              value={currentQ.optionsAr[optIdx] || ''}
                              onChange={(e) => {
                                const nextOpts = [...(currentQ.optionsAr || ['', '', ''])];
                                nextOpts[optIdx] = e.target.value;
                                saveChapterOverride({ optionsAr: nextOpts });
                              }}
                              placeholder={`اختيار ${formatNumber(optIdx + 1, 'ar')}`}
                              className="flex-1 min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={currentQ.optionsEn[optIdx] || ''}
                              onChange={(e) => {
                                const nextOpts = [...(currentQ.optionsEn || ['', '', ''])];
                                nextOpts[optIdx] = e.target.value;
                                saveChapterOverride({ optionsEn: nextOpts });
                              }}
                              placeholder={`Option ${optIdx + 1}`}
                              className="flex-1 min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Games Management Editor (Servants ONLY) */}
          {activeTab === 'games' && (
            <div className="space-y-5">
              {/* Toggle Beirut Verses on Win & Loss */}
              <div className="p-4 app-control border border-[var(--accent)]/30 bg-[var(--accent-soft)]/35 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-stone-900 dark:text-white">
                    {lang === 'ar'
                      ? 'عرض آية من الكتاب المقدس (الطبعة البيروتية) عند الفوز والخسارة'
                      : 'Show Beirut Bible Verse on Game Win & Loss'}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    {lang === 'ar'
                      ? 'تظهر آية مشجعة من الطبعة البيروتية بعد نهاية كل جولة في الألعاب الثلاثة'
                      : 'Displays an encouraging Van Dyck Beirut verse at the end of every round'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateGamesConfig({ showBeirutVerses: !effectiveGames.showBeirutVerses })
                  }
                  className={`min-h-[36px] px-3.5 app-control text-xs font-bold cursor-pointer shrink-0 ${
                    effectiveGames.showBeirutVerses
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {effectiveGames.showBeirutVerses
                    ? lang === 'ar'
                      ? 'مفعّل'
                      : 'On'
                    : lang === 'ar'
                    ? 'مخفي'
                    : 'Off'}
                </button>
              </div>

              {/* Per-Game Cards */}
              <div className="space-y-4">
                {effectiveGames.items.map((gItem) => (
                  <div
                    key={gItem.id}
                    className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Gamepad2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span className="text-sm font-extrabold text-stone-900 dark:text-white">
                          {lang === 'ar' ? gItem.titleAr : gItem.titleEn}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSingleGame(gItem.id, { enabled: !gItem.enabled })}
                        className={`min-h-[32px] px-3 app-control text-xs font-bold cursor-pointer ${
                          gItem.enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stone-300 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {gItem.enabled
                          ? lang === 'ar'
                            ? 'مفعّلة'
                            : 'Enabled'
                          : lang === 'ar'
                          ? 'موقوفة'
                          : 'Paused'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        dir="rtl"
                        value={gItem.titleAr}
                        onChange={(e) => updateSingleGame(gItem.id, { titleAr: e.target.value })}
                        placeholder="اسم اللعبة بالعربية"
                        className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={gItem.titleEn}
                        onChange={(e) => updateSingleGame(gItem.id, { titleEn: e.target.value })}
                        placeholder="Game Title (EN)"
                        className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        value={gItem.descriptionAr}
                        onChange={(e) => updateSingleGame(gItem.id, { descriptionAr: e.target.value })}
                        placeholder="وصف اللعبة بالعربية"
                        className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={gItem.descriptionEn}
                        onChange={(e) => updateSingleGame(gItem.id, { descriptionEn: e.target.value })}
                        placeholder="Description (EN)"
                        className="min-h-[36px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'الحد اليومي (مرة/يوم)' : 'Daily Limit'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={gItem.dailyLimit}
                          onChange={(e) =>
                            updateSingleGame(gItem.id, {
                              dailyLimit: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'نقاط الفوز' : 'Win Points'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={gItem.rewardPoints}
                          onChange={(e) =>
                            updateSingleGame(gItem.id, {
                              rewardPoints: Math.max(1, Math.min(100, Number(e.target.value) || 15)),
                            })
                          }
                          className="w-full min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar'
                            ? gItem.id === 'nativity_memory'
                              ? 'عدد الأزواج'
                              : 'الهدف للفوز'
                            : 'Target Score'}
                        </label>
                        <input
                          type="number"
                          min={4}
                          max={5000}
                          value={gItem.targetScore}
                          onChange={(e) =>
                            updateSingleGame(gItem.id, {
                              targetScore: Math.max(4, Math.min(5000, Number(e.target.value) || 100)),
                            })
                          }
                          className="w-full min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300">
                          {lang === 'ar' ? 'الوقت (ثانية)' : 'Duration (s)'}
                        </label>
                        <input
                          type="number"
                          min={15}
                          max={300}
                          value={gItem.durationSeconds}
                          onChange={(e) =>
                            updateSingleGame(gItem.id, {
                              durationSeconds: Math.max(15, Math.min(300, Number(e.target.value) || 45)),
                            })
                          }
                          className="w-full min-h-[34px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 2: Colors, Fonts, Text Colors & Shapes */}
          {activeTab === 'appearance' && (
            <div className="space-y-6">
              {/* Font Family Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-[var(--accent)]" />
                  <label className="text-sm font-bold text-stone-800 dark:text-stone-100">
                    {lang === 'ar' ? 'نوع الخط العام للموقع' : 'Site Font Family'}
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FONT_PRESETS.map((fp) => {
                    const isSelected = (draft.fontPreset || 'cairo') === fp.key;
                    return (
                      <button
                        key={fp.key}
                        type="button"
                        onClick={() => updateDraft((p) => ({ ...p, fontPreset: fp.key }))}
                        style={{ fontFamily: fp.sampleFont }}
                        className={`min-h-[46px] px-3.5 py-2 app-control border text-start flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'border-stone-200 dark:border-white/10 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className="text-sm font-bold">
                          {lang === 'ar' ? fp.nameAr : fp.nameEn}
                        </span>
                        <span className="text-xs opacity-80">أبجد · Abc</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font / Text Colors */}
              <div className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-4">
                <div className="text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'ألوان الخط (النصوص)' : 'Font / Text Colors'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Dark mode font color */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                      {lang === 'ar' ? 'لون الخط في الوضع الداكن' : 'Dark Mode Text Color'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DARK_TEXT_PRESETS.map((preset) => {
                        const active = (draft.darkTextColor || '').toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.nameEn}
                            type="button"
                            onClick={() =>
                              updateDraft((p) => ({ ...p, darkTextColor: preset.hex }))
                            }
                            className={`min-h-[32px] px-2.5 py-1 app-control border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {preset.hex && (
                              <span
                                className="w-3 h-3 rounded-full border border-stone-400"
                                style={{ backgroundColor: preset.hex }}
                              />
                            )}
                            <span>{lang === 'ar' ? preset.nameAr : preset.nameEn}</span>
                          </button>
                        );
                      })}
                      <label className="min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 flex items-center gap-1.5 cursor-pointer text-[11px] font-bold">
                        <input
                          type="color"
                          value={draft.darkTextColor || '#F8F4F4'}
                          onChange={(e) =>
                            updateDraft((p) => ({ ...p, darkTextColor: e.target.value }))
                          }
                          className="w-4 h-4 border-0 bg-transparent cursor-pointer"
                        />
                        <span>{lang === 'ar' ? 'مخصص' : 'Custom'}</span>
                      </label>
                    </div>
                  </div>

                  {/* Light mode font color */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                      {lang === 'ar' ? 'لون الخط في الوضع الفاتح' : 'Light Mode Text Color'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {LIGHT_TEXT_PRESETS.map((preset) => {
                        const active = (draft.lightTextColor || '').toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.nameEn}
                            type="button"
                            onClick={() =>
                              updateDraft((p) => ({ ...p, lightTextColor: preset.hex }))
                            }
                            className={`min-h-[32px] px-2.5 py-1 app-control border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {preset.hex && (
                              <span
                                className="w-3 h-3 rounded-full border border-stone-300"
                                style={{ backgroundColor: preset.hex }}
                              />
                            )}
                            <span>{lang === 'ar' ? preset.nameAr : preset.nameEn}</span>
                          </button>
                        );
                      })}
                      <label className="min-h-[32px] px-2 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 flex items-center gap-1.5 cursor-pointer text-[11px] font-bold">
                        <input
                          type="color"
                          value={draft.lightTextColor || '#1C1718'}
                          onChange={(e) =>
                            updateDraft((p) => ({ ...p, lightTextColor: e.target.value }))
                          }
                          className="w-4 h-4 border-0 bg-transparent cursor-pointer"
                        />
                        <span>{lang === 'ar' ? 'مخصص' : 'Custom'}</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Christmas Theme Toggle & Palettes */}
              <div className="p-4 app-control border border-[var(--accent)]/30 bg-[var(--accent-soft)]/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Snowflake className="w-5 h-5 text-[var(--accent)] shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-stone-900 dark:text-white">
                      {lang === 'ar'
                        ? 'ثيم الكريسماس (ثلج وزينة وألوان احتفالية)'
                        : 'Christmas Theme (Snow & Garland)'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      christmasTheme: p.christmasTheme === false ? true : false,
                    }))
                  }
                  className={`min-h-[34px] px-3.5 app-control text-xs font-bold cursor-pointer transition-colors shrink-0 ${
                    draft.christmasTheme !== false
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {draft.christmasTheme !== false
                    ? lang === 'ar'
                      ? 'مفعّل'
                      : 'On'
                    : lang === 'ar'
                    ? 'مُغلق'
                    : 'Off'}
                </button>
              </div>

              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar'
                    ? 'باقات ألوان متكاملة (أخضر + أحمر + ذهبي)'
                    : 'Theme Color Palettes'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {CHRISTMAS_MULTI_THEMES.map((combo) => {
                    const isSelected =
                      draft.christmasTheme !== false &&
                      draft.accentColor.toLowerCase() === combo.accentColor.toLowerCase() &&
                      draft.darkCanvasColor.toLowerCase() === combo.darkCanvasColor.toLowerCase();
                    return (
                      <button
                        key={combo.id}
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            christmasTheme: true,
                            accentColor: combo.accentColor,
                            darkCanvasColor: combo.darkCanvasColor,
                            lightCanvasColor: combo.lightCanvasColor,
                          }))
                        }
                        className={`p-3 app-control border text-start space-y-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-stone-200 dark:border-white/10 hover:bg-stone-100 dark:hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {combo.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-4 h-4 rounded-full border border-white/40"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="text-xs font-bold text-stone-800 dark:text-stone-100">
                          {lang === 'ar' ? combo.nameAr : combo.nameEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accent Color */}
              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'اللون الرئيسي (Accent Color)' : 'Primary Accent Color'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, accentColor: preset.hex }))}
                      className={`min-h-[36px] px-3 py-1.5 app-control border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                        draft.accentColor.toLowerCase() === preset.hex.toLowerCase()
                          ? 'border-stone-900 dark:border-white bg-stone-100 dark:bg-white/10 text-stone-900 dark:text-white'
                          : 'border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{lang === 'ar' ? preset.nameAr : preset.nameEn}</span>
                    </button>
                  ))}
                  <label className="min-h-[36px] px-3 py-1.5 app-control border border-stone-200 dark:border-white/10 text-xs font-semibold flex items-center gap-2 cursor-pointer">
                    <input
                      type="color"
                      value={draft.accentColor}
                      onChange={(e) => updateDraft((p) => ({ ...p, accentColor: e.target.value }))}
                      className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                    />
                    <span className="text-stone-700 dark:text-stone-300">
                      {lang === 'ar' ? 'لون مخصص' : 'Custom'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Background Canvas Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'لون خلفية الوضع الداكن' : 'Dark Background Color'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.darkCanvasColor}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, darkCanvasColor: e.target.value }))
                      }
                      className="w-10 h-10 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, darkCanvasColor: '#181214' }))}
                      className="text-xs font-semibold text-stone-500 hover:text-[var(--accent)] cursor-pointer"
                    >
                      {lang === 'ar' ? 'افتراضي' : 'Default'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300">
                    {lang === 'ar' ? 'لون خلفية الوضع الفاتح' : 'Light Background Color'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.lightCanvasColor}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, lightCanvasColor: e.target.value }))
                      }
                      className="w-10 h-10 rounded-lg border border-stone-300 dark:border-white/15 bg-transparent cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, lightCanvasColor: '#FAF7F4' }))}
                      className="text-xs font-semibold text-stone-500 hover:text-[var(--accent)] cursor-pointer"
                    >
                      {lang === 'ar' ? 'افتراضي' : 'Default'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Shapes: Radius, Card Style, Hero Icon, Progress Style & Size */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'شكل واستدارة الحواف' : 'Corner Radius Shape'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['sharp', lang === 'ar' ? 'حادة' : 'Sharp'],
                      ['soft', lang === 'ar' ? 'ناعمة' : 'Soft'],
                      ['rounded', lang === 'ar' ? 'دائرية' : 'Rounded'],
                    ] as [RadiusPreset, string][]
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, radiusPreset: preset }))}
                      className={`min-h-[40px] app-control border text-xs font-bold cursor-pointer transition-colors ${
                        draft.radiusPreset === preset
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'نمط شكل البطاقات' : 'Card Surface Style'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['bordered', lang === 'ar' ? 'بحدود ناعمة' : 'Bordered'],
                      ['elevated', lang === 'ar' ? 'بظل بارز' : 'Elevated'],
                      ['flat', lang === 'ar' ? 'مسطّح' : 'Flat'],
                    ] as [CardStylePreset, string][]
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, cardStyle: preset }))}
                      className={`min-h-[40px] app-control border text-xs font-bold cursor-pointer transition-colors ${
                        draft.cardStyle === preset
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'شكل الأيقونة الرئيسية' : 'Primary Hero Shape'}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {HERO_ICONS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, heroIcon: item.key }))}
                      className={`min-h-[54px] p-2 app-control border flex flex-col items-center justify-center gap-1 text-xs font-bold cursor-pointer transition-colors ${
                        draft.heroIcon === item.key
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/5'
                      }`}
                    >
                      <HeroSymbol icon={item.key} className="w-5 h-5" filled />
                      <span>{lang === 'ar' ? item.labelAr : item.labelEn}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'شكل عرض التقدّم الرئيسي' : 'Main Progress Display Shape'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['journey', lang === 'ar' ? 'الطريق إلى بيت لحم' : 'Road to Bethlehem'],
                      ['heart', lang === 'ar' ? 'قلب التقدّم الكلاسيكي' : 'Classic Filling Heart'],
                    ] as [ProgressStyle, string][]
                  ).map(([styleKey, label]) => (
                    <button
                      key={styleKey}
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({ ...p, progressStyle: styleKey, journeyMigrated: true }))
                      }
                      className={`min-h-[40px] px-3 app-control border text-xs font-bold cursor-pointer transition-colors ${
                        (draft.progressStyle || 'journey') === styleKey
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-stone-800 dark:text-stone-100">
                  {lang === 'ar' ? 'حجم عرض التقدّم' : 'Progress Display Size'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['sm', lang === 'ar' ? 'صغير' : 'Small'],
                      ['md', lang === 'ar' ? 'متوسط' : 'Medium'],
                      ['lg', lang === 'ar' ? 'كبير' : 'Large'],
                    ] as [HeroIconSize, string][]
                  ).map(([sz, label]) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, heroIconSize: sz }))}
                      className={`min-h-[40px] app-control border text-xs font-bold cursor-pointer transition-colors ${
                        draft.heroIconSize === sz
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <CustomizationStudio lang={lang} draft={draft} updateDraft={updateDraft} />
            </div>
          )}

          {/* Tab 2: Patristic Quotes Editor */}
          {activeTab === 'quotes' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                  {lang === 'ar'
                    ? 'تعديل أقوال الآباء اليومية (٤٣ يوماً)'
                    : 'Edit Daily Patristic Quotes (43 Days)'}
                </h3>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-stone-500 dark:text-stone-400">
                    {lang === 'ar' ? 'اليوم:' : 'Day:'}
                  </label>
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                  >
                    {Array.from({ length: TOTAL_LENT_DAYS }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {lang === 'ar' ? `اليوم ${formatNumber(d, 'ar')}` : `Day ${d}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-3">
                <textarea
                  dir="rtl"
                  rows={3}
                  placeholder="نص القول بالعربية..."
                  value={quoteForDay.textAr}
                  onChange={(e) => updateQuoteForDay({ textAr: e.target.value })}
                  className="w-full p-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-sm text-stone-900 dark:text-white"
                />
                <textarea
                  dir="ltr"
                  rows={2}
                  placeholder="Quote text in English..."
                  value={quoteForDay.textEn}
                  onChange={(e) => updateQuoteForDay({ textEn: e.target.value })}
                  className="w-full p-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-sm text-stone-900 dark:text-white"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="اسم القديس (عربي)"
                    value={quoteForDay.saintAr}
                    onChange={(e) => updateQuoteForDay({ saintAr: e.target.value })}
                    className="min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="Saint Name (English)"
                    value={quoteForDay.saintEn}
                    onChange={(e) => updateQuoteForDay({ saintEn: e.target.value })}
                    className="min-h-[38px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={deleteQuoteForDay}
                    className="min-h-[34px] px-3 app-control text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حذف قول هذا اليوم' : 'Delete Quote'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Weekly Practices Editor */}
          {activeTab === 'practices' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                  {lang === 'ar' ? 'تعديل التداريب الأسبوعية' : 'Manage Weekly Practices'}
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedWeek}
                    onChange={(e) => setSelectedWeek(Number(e.target.value))}
                    className="min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/30 text-xs font-bold text-stone-900 dark:text-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((w) => (
                      <option key={w} value={w}>
                        {lang === 'ar' ? `الأسبوع ${formatNumber(w, 'ar')}` : `Week ${w}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addPracticeToWeek}
                    className="min-h-[36px] px-3 app-control bg-[var(--accent)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إضافة تدريب' : 'Add Practice'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {practicesForWeek.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 app-control border border-stone-200 dark:border-white/10 bg-stone-50/70 dark:bg-black/20 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="rtl"
                        value={p.textAr}
                        onChange={(e) => updatePractice(p.id, { textAr: e.target.value })}
                        className="flex-1 min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => deletePractice(p.id)}
                        aria-label="Delete practice"
                        className="min-w-[36px] min-h-[36px] app-control text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={p.textEn}
                      onChange={(e) => updatePractice(p.id, { textEn: e.target.value })}
                      className="w-full min-h-[36px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs text-stone-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <NotificationComposer
              lang={lang}
              users={users}
              config={draft}
              notifications={config.notifications || []}
              preselectedUserId={notifyTargetKey}
              onSendNotification={onSendNotification}
              onDeleteNotification={onDeleteNotification}
              onNotify={onNotify}
            />
          )}

          {/* Tab 4: Registered Users & Progress */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              <div className="p-2.5 px-3.5 app-control border border-emerald-300/70 dark:border-emerald-700/40 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? `متصل بالسحابة — يعرض تقدم كل المسجلين (${formatNumber(userRows.length, 'ar')})`
                      : `Cloud live — showing all ${userRows.length} registered users`}
                  </span>
                </span>
                {onRefreshUsers && (
                  <button
                    type="button"
                    disabled={refreshingUsers}
                    onClick={async () => {
                      setRefreshingUsers(true);
                      const ok = await onRefreshUsers();
                      setRefreshingUsers(false);
                      onNotify(
                        ok
                          ? lang === 'ar'
                            ? 'تم تحديث قائمة تقدم المسجلين'
                            : 'Participants progress refreshed'
                          : lang === 'ar'
                          ? 'تعذّر تحديث القائمة'
                          : 'Could not refresh list'
                      );
                    }}
                    className="min-h-[30px] px-2.5 py-1 app-control border border-emerald-400/50 dark:border-emerald-600/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${refreshingUsers ? 'animate-spin' : ''}`} />
                    <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
                  </button>
                )}
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 app-control border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/20 text-center">
                  <div className="text-xl sm:text-2xl font-extrabold text-stone-900 dark:text-white tabular-nums">
                    {formatNumber(userRows.length, lang)}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    {lang === 'ar' ? 'إجمالي المسجلين' : 'Total Registered'}
                  </div>
                </div>
                <div className="p-3 app-control border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/20 text-center">
                  <div className="text-xl sm:text-2xl font-extrabold text-[var(--accent)] tabular-nums">
                    {formatNumber(averagePercent, lang)}%
                  </div>
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    {lang === 'ar' ? 'متوسط التقدّم' : 'Avg. Progress'}
                  </div>
                </div>
                <div className="p-3 app-control border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/20 text-center">
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatNumber(completedAllCount, lang)}
                  </div>
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    {lang === 'ar' ? 'وصلوا بيت لحم' : 'Completed 100%'}
                  </div>
                </div>
              </div>

              {/* Search, Sort & Export */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={lang === 'ar' ? 'ابحث بالاسم الثلاثي...' : 'Search by name...'}
                    className="w-full min-h-[38px] ps-9 pe-3 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-xs sm:text-sm text-stone-900 dark:text-white"
                  />
                </div>

                <select
                  value={userSort}
                  onChange={(e) =>
                    setUserSort(
                      e.target.value as
                        | 'points'
                        | 'reading'
                        | 'competitions'
                        | 'games'
                        | 'progress'
                        | 'recent'
                        | 'name'
                    )
                  }
                  className="min-h-[38px] px-2.5 app-control border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-xs font-bold text-stone-800 dark:text-stone-200"
                >
                  <option value="progress">
                    {lang === 'ar' ? 'ترتيب: الأعلى تقدماً' : 'Sort: Top Progress'}
                  </option>
                  <option value="points">
                    {lang === 'ar' ? 'ترتيب: الأعلى نقاطاً' : 'Sort: Total Points'}
                  </option>
                  <option value="reading">
                    {lang === 'ar' ? 'ترتيب: نقاط القراءة والأسئلة' : 'Sort: Reading Points'}
                  </option>
                  <option value="competitions">
                    {lang === 'ar' ? 'ترتيب: نقاط المسابقات' : 'Sort: Competition Points'}
                  </option>
                  <option value="games">
                    {lang === 'ar' ? 'ترتيب: نقاط الألعاب' : 'Sort: Game Points'}
                  </option>
                  <option value="recent">
                    {lang === 'ar' ? 'ترتيب: الأحدث تسجيلاً' : 'Sort: Most Recent'}
                  </option>
                  <option value="name">
                    {lang === 'ar' ? 'ترتيب: أبجدياً' : 'Sort: Name'}
                  </option>
                </select>

                {(aheadUsersCount > 0 || onlyAheadFilter) && (
                  <button
                    type="button"
                    onClick={() => setOnlyAheadFilter((v) => !v)}
                    aria-pressed={onlyAheadFilter}
                    className={`min-h-[38px] px-3 app-control border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      onlyAheadFilter
                        ? 'border-amber-500 bg-amber-500 text-white'
                        : 'border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar'
                        ? `سابقو التاريخ (${formatNumber(aheadUsersCount, 'ar')})`
                        : `Ahead of Date (${aheadUsersCount})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowPointsSources((s) => !s)}
                  aria-pressed={showPointsSources}
                  className={`min-h-[38px] px-3 app-control border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showPointsSources
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : 'border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'مصادر النقاط' : 'Points Sources'}</span>
                </button>

                {userRows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportUsersCsv}
                    className="min-h-[38px] px-3 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
                  </button>
                )}
              </div>

              {filteredUserRows.length === 0 ? (
                <div className="p-8 text-center app-control border border-dashed border-stone-300 dark:border-white/15 text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                  {lang === 'ar'
                    ? 'لا توجد نتائج مطابقة أو لم تتم مزامنة المسجلين بعد.'
                    : 'No matching users found yet.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredUserRows.slice(0, visibleUsersCount).map((row) => {
                    const rowKey = row.user.cloudId || row.user.id;
                    const isActive = row.user.id === activeUserId;
                    const isDetailOpen = Boolean(expandedUserIds[rowKey]);
                    const isRowServant = row.user.role === 'servant';
                    const lastUpdatedLabel = row.user.updatedAt
                      ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
                          day: 'numeric',
                          month: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                        }).format(new Date(row.user.updatedAt))
                      : null;

                    return (
                      <div
                        key={rowKey}
                        className={`p-3.5 sm:p-4 app-control border space-y-2.5 ${
                          isActive
                            ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/50'
                            : row.pointsBreakdown.isAheadOfSchedule
                            ? 'border-amber-400/70 dark:border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/15'
                            : 'border-stone-200 dark:border-white/10 bg-stone-50/80 dark:bg-black/20'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm sm:text-base font-bold text-stone-900 dark:text-white">
                                {row.user.fullName}
                              </span>
                              {isRowServant && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                  {lang === 'ar' ? 'خادم' : 'Servant'}
                                </span>
                              )}
                              {isActive && (
                                <span className="px-2 py-0.5 rounded-md bg-[var(--accent)] text-white text-[10px] font-bold">
                                  {lang === 'ar' ? 'أنت' : 'You'}
                                </span>
                              )}
                              {row.arrivedBethlehem && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold">
                                  {lang === 'ar' ? 'وصل بيت لحم' : 'Bethlehem'}
                                </span>
                              )}
                              {row.pointsBreakdown.isAheadOfSchedule && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-bold flex items-center gap-1 tabular-nums">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>
                                    {lang === 'ar'
                                      ? row.pointsBreakdown.aheadDaysCount > 0
                                        ? `سابق التاريخ بـ ${formatNumber(row.pointsBreakdown.aheadDaysCount, 'ar')} يوم · ${formatNumber(row.pointsBreakdown.frozenPoints, 'ar')} ن مجمّدة`
                                        : `تقدم مستقبلي · ${formatNumber(row.pointsBreakdown.frozenPoints, 'ar')} ن مجمّدة`
                                      : row.pointsBreakdown.aheadDaysCount > 0
                                      ? `${row.pointsBreakdown.aheadDaysCount}d ahead · ${row.pointsBreakdown.frozenPoints} pts held`
                                      : `Future progress · ${row.pointsBreakdown.frozenPoints} pts held`}
                                  </span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                              {lang === 'ar'
                                ? `تاريخ الانضمام: ${formatDateReadable(row.startDate, 'ar')} · الخطة: ${formatNumber(
                                    row.userTotalDays,
                                    'ar'
                                  )} يوماً · اليوم الفعلي: ${formatNumber(row.pointsBreakdown.calendarMaxDay, 'ar')}`
                                : `Joined: ${formatDateReadable(row.startDate, 'en')} · Plan: ${row.userTotalDays}d · Today: Day ${row.pointsBreakdown.calendarMaxDay}`}
                            </div>
                          </div>

                          <div className="text-end tabular-nums flex flex-wrap items-center gap-1.5">
                            {onSendNotification && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifyTargetKey(rowKey);
                                  setActiveTab('notifications');
                                }}
                                className="min-h-[30px] px-2 py-1 app-control border border-violet-300 dark:border-violet-500/40 bg-violet-50 dark:bg-violet-950/30 hover:bg-violet-100 dark:hover:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Bell className="w-3 h-3" />
                                <span>{lang === 'ar' ? 'إرسال تنبيه' : 'Alert'}</span>
                              </button>
                            )}
                            {onSettleUser && row.pointsBreakdown.isAheadOfSchedule && (
                              confirmSettleKey === rowKey ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={settlingKey === rowKey}
                                    onClick={async () => {
                                      setSettlingKey(rowKey);
                                      const res = await onSettleUser(row.user);
                                      setSettlingKey(null);
                                      setConfirmSettleKey(null);
                                      onNotify(
                                        res.ok
                                          ? lang === 'ar'
                                            ? `تمت تسوية تقدم "${row.user.fullName}" ليوم التاريخ الفعلي`
                                            : `Settled "${row.user.fullName}" to today's calendar day`
                                          : lang === 'ar'
                                          ? 'تعذّر تسوية التقدم حالياً'
                                          : 'Could not settle progress'
                                      );
                                    }}
                                    className="min-h-[30px] px-2 py-1 app-control bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {settlingKey === rowKey
                                      ? lang === 'ar'
                                        ? 'جارٍ التسوية...'
                                        : 'Settling...'
                                      : lang === 'ar'
                                      ? 'تأكيد التسوية'
                                      : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmSettleKey(null)}
                                    className="min-h-[30px] px-2 py-1 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmSettleKey(rowKey)}
                                  className="min-h-[30px] px-2 py-1 app-control border border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{lang === 'ar' ? 'تسوية ليوم التاريخ' : 'Settle to Today'}</span>
                                </button>
                              )
                            )}
                            {onDeleteUser && !isActive && (
                              confirmDeleteKey === rowKey ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingKey === rowKey}
                                    onClick={async () => {
                                      setDeletingKey(rowKey);
                                      const res = await onDeleteUser(row.user);
                                      setDeletingKey(null);
                                      setConfirmDeleteKey(null);
                                      onNotify(
                                        res.ok
                                          ? lang === 'ar'
                                            ? `تم حذف حساب "${row.user.fullName}"`
                                            : `Deleted account "${row.user.fullName}"`
                                          : lang === 'ar'
                                          ? 'تعذّر حذف الحساب حالياً'
                                          : 'Could not delete account'
                                      );
                                    }}
                                    className="min-h-[30px] px-2 py-1 app-control bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingKey === rowKey
                                      ? lang === 'ar'
                                        ? 'جارٍ الحذف...'
                                        : 'Deleting...'
                                      : lang === 'ar'
                                      ? 'تأكيد الحذف'
                                      : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="min-h-[30px] px-2 py-1 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
                                  >
                                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(rowKey)}
                                  className="min-h-[30px] px-2 py-1 app-control border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>{lang === 'ar' ? 'حذف الحساب' : 'Delete'}</span>
                                </button>
                              )
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 text-xs font-extrabold">
                              {formatNumber(row.pointsBreakdown.totalPoints, lang)}{' '}
                              {lang === 'ar' ? 'نقطة' : 'pts'}
                            </span>
                            <span className="text-lg font-extrabold text-[var(--accent)]">
                              {formatNumber(row.percent, lang)}%
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedUserIds((prev) => ({
                                  ...prev,
                                  [rowKey]: !prev[rowKey],
                                }))
                              }
                              aria-expanded={isDetailOpen}
                              className="min-h-[30px] px-2 py-1 app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-[11px] font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1 cursor-pointer"
                            >
                              <span>{lang === 'ar' ? 'التقرير الكامل' : 'Full Progress'}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isDetailOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              row.arrivedBethlehem ? 'bg-emerald-500' : 'bg-[var(--accent)]'
                            }`}
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px] text-stone-600 dark:text-stone-300 tabular-nums pt-0.5">
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'الأيام: ' : 'Days: '}
                            </span>
                            <span className="font-bold">
                              {formatNumber(row.completedDaysCount, lang)} / {formatNumber(row.userTotalDays, lang)}
                            </span>
                          </div>
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'الأصحاحات: ' : 'Chapters: '}
                            </span>
                            <span className="font-bold">
                              {formatNumber(row.completedChapters, lang)} / {formatNumber(TOTAL_GOSPEL_CHAPTERS, lang)}
                            </span>
                          </div>
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'الأسئلة: ' : 'Quizzes: '}
                            </span>
                            <span className="font-bold">
                              {formatNumber(row.passedQuizzesCount, lang)} / {formatNumber(TOTAL_GOSPEL_CHAPTERS, lang)}
                            </span>
                          </div>
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'المسابقة: ' : 'Comp: '}
                            </span>
                            <span className="font-bold">
                              {formatNumber(row.compCorrect, lang)} / {formatNumber(competitionQuestions.length, lang)}
                            </span>
                          </div>
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'التداريب: ' : 'Tasks: '}
                            </span>
                            <span className="font-bold">{formatNumber(row.practicesDone, lang)}</span>
                          </div>
                          <div>
                            <span className="text-stone-400 dark:text-stone-500">
                              {lang === 'ar' ? 'التتابع: ' : 'Streak: '}
                            </span>
                            <span className="font-bold">
                              {formatNumber(row.streak, lang)} {lang === 'ar' ? 'يوم' : 'd'}
                            </span>
                          </div>
                        </div>

                        {(showPointsSources || isDetailOpen) && (
                          <div className="pt-2 border-t border-stone-200/70 dark:border-white/10 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
                              <span>
                                {lang === 'ar' ? 'تفصيل مصادر النقاط:' : 'Points breakdown by source:'}
                              </span>
                              <span className="text-amber-700 dark:text-amber-300 tabular-nums">
                                {lang === 'ar'
                                  ? `الإجمالي: ${formatNumber(row.pointsBreakdown.totalPoints, 'ar')} نقطة`
                                  : `Total: ${row.pointsBreakdown.totalPoints} pts`}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                              <div className="p-2 rounded-lg bg-sky-50/90 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/40">
                                <div className="flex items-center gap-1 font-bold text-sky-800 dark:text-sky-200">
                                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                                  <span>{lang === 'ar' ? 'القراءة وأسئلتها' : 'Reading & Quizzes'}</span>
                                </div>
                                <div className="text-sm font-extrabold text-sky-900 dark:text-sky-100 mt-0.5">
                                  {formatNumber(row.pointsBreakdown.readingWithQuestionsPoints, lang)}{' '}
                                  <span className="text-[10px] font-semibold">
                                    {lang === 'ar' ? 'نقطة' : 'pts'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-sky-700/90 dark:text-sky-300/80 mt-0.5">
                                  {lang === 'ar'
                                    ? `قراءة: ${formatNumber(row.pointsBreakdown.readingPoints, 'ar')} · أسئلة: ${formatNumber(row.pointsBreakdown.chapterQuizPoints, 'ar')}`
                                    : `Read: ${row.pointsBreakdown.readingPoints} · Q: ${row.pointsBreakdown.chapterQuizPoints}`}
                                </div>
                              </div>

                              <div className="p-2 rounded-lg bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/40">
                                <div className="flex items-center gap-1 font-bold text-amber-800 dark:text-amber-200">
                                  <Trophy className="w-3.5 h-3.5 shrink-0" />
                                  <span>{lang === 'ar' ? 'المسابقات' : 'Competitions'}</span>
                                </div>
                                <div className="text-sm font-extrabold text-amber-900 dark:text-amber-100 mt-0.5">
                                  {formatNumber(row.pointsBreakdown.competitionsTotalPoints, lang)}{' '}
                                  <span className="text-[10px] font-semibold">
                                    {lang === 'ar' ? 'نقطة' : 'pts'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-amber-700/90 dark:text-amber-300/80 mt-0.5">
                                  {lang === 'ar'
                                    ? `${formatNumber(
                                        row.pointsBreakdown.extraQuizCorrectCount +
                                          row.pointsBreakdown.competitionCorrectCount,
                                        'ar'
                                      )} إجابة صحيحة`
                                    : `${
                                        row.pointsBreakdown.extraQuizCorrectCount +
                                        row.pointsBreakdown.competitionCorrectCount
                                      } correct`}
                                </div>
                              </div>

                              <div className="p-2 rounded-lg bg-emerald-50/90 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/40">
                                <div className="flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-200">
                                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{lang === 'ar' ? 'الألعاب' : 'Games'}</span>
                                </div>
                                <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-100 mt-0.5">
                                  {formatNumber(row.pointsBreakdown.gamePoints, lang)}{' '}
                                  <span className="text-[10px] font-semibold">
                                    {lang === 'ar' ? 'نقطة' : 'pts'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-emerald-700/90 dark:text-emerald-300/80 mt-0.5">
                                  {lang === 'ar'
                                    ? `${formatNumber(row.pointsBreakdown.gameWins, 'ar')} مرات فوز`
                                    : `${row.pointsBreakdown.gameWins} wins`}
                                </div>
                              </div>

                              <div className="p-2 rounded-lg bg-purple-50/90 dark:bg-purple-950/25 border border-purple-200/80 dark:border-purple-800/40">
                                <div className="flex items-center gap-1 font-bold text-purple-800 dark:text-purple-200">
                                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                  <span>{lang === 'ar' ? 'بونص التسجيل' : 'Welcome Bonus'}</span>
                                </div>
                                <div className="text-sm font-extrabold text-purple-900 dark:text-purple-100 mt-0.5">
                                  {formatNumber(row.pointsBreakdown.bonusPoints, lang)}{' '}
                                  <span className="text-[10px] font-semibold">
                                    {lang === 'ar' ? 'نقطة' : 'pts'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-purple-700/90 dark:text-purple-300/80 mt-0.5">
                                  {row.pointsBreakdown.bonusPoints > 0
                                    ? lang === 'ar'
                                      ? 'مكافأة أول تسجيل'
                                      : 'First sign-up'
                                    : lang === 'ar'
                                    ? 'غير مُحتسب'
                                    : 'Not granted'}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {isDetailOpen && (
                          <div className="pt-2.5 mt-1 border-t border-stone-200/80 dark:border-white/10">
                            <ParticipantFullProgressView
                              user={row.user}
                              config={draft}
                              lang={lang}
                              startDate={row.startDate}
                              userTotalDays={row.userTotalDays}
                              lastUpdatedLabel={lastUpdatedLabel}
                              onSettleUser={onSettleUser}
                              onNotify={onNotify}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {filteredUserRows.length > visibleUsersCount && (
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibleUsersCount((c) => c + 50)}
                        className="min-h-[38px] px-4 py-1.5 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        {lang === 'ar'
                          ? `عرض المزيد (${formatNumber(Math.min(50, filteredUserRows.length - visibleUsersCount), 'ar')} من ${formatNumber(filteredUserRows.length - visibleUsersCount, 'ar')} متبقٍ)`
                          : `Show ${Math.min(50, filteredUserRows.length - visibleUsersCount)} more (${filteredUserRows.length - visibleUsersCount} left)`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleUsersCount(filteredUserRows.length)}
                        className="min-h-[38px] px-3 py-1.5 app-control border border-stone-200 dark:border-white/10 text-xs font-semibold text-stone-500 dark:text-stone-400 hover:text-[var(--accent)] cursor-pointer"
                      >
                        {lang === 'ar' ? 'عرض الكل' : 'Show all'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200 dark:border-white/10 bg-stone-50/90 dark:bg-black/30 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-stone-500 dark:text-stone-400">
            {hasChanges
              ? lang === 'ar'
                ? 'لديك تعديلات غير محفوظة'
                : 'Unsaved changes'
              : lang === 'ar'
              ? 'كل التعديلات محفوظة'
              : 'All changes saved'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 app-control border border-stone-300 dark:border-white/15 text-xs sm:text-sm font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10 cursor-pointer"
            >
              {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-[42px] px-5 py-2 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-65 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? lang === 'ar'
                    ? 'جارٍ النشر...'
                    : 'Publishing...'
                  : lang === 'ar'
                  ? 'حفظ ونشر للجميع'
                  : 'Save & Publish'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
