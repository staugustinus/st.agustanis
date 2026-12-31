import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Gamepad2,
  HelpCircle,
  Lock,
  Medal,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { formatNumber, getTodayDateString } from '../data/readingPlan';
import type {
  AppConfig,
  DayPlan,
  GameId,
  Language,
  ThemeMode,
  UserAccount,
} from '../types';
import {
  buildDividedCompetitions,
  calculateUserPointsBreakdown,
  getEffectiveGamesConfig,
  getGamePlaysToday,
  MAX_QUESTIONS_PER_QUIZ,
  type QuizCategory,
} from '../utils/pointsAndQuizzes';
import { NativityMemoryGame } from './NativityMemoryGame';
import { ShepherdRunnerGame } from './ShepherdRunnerGame';
import { StarCatcherGame } from './StarCatcherGame';

export type SideMenuTab = 'leaderboard' | 'quizzes' | 'game';

interface SideMenuDrawerProps {
  isOpen: boolean;
  initialTab?: SideMenuTab;
  lang: Language;
  theme: ThemeMode;
  config: AppConfig;
  activeUser: UserAccount;
  allUsers: UserAccount[];
  readingPlan: DayPlan[];
  lentEndDate: string;
  passedChapters: Record<string, boolean>;
  completedDays: number[];
  onClose: () => void;
  onRefreshLeaderboard: () => Promise<boolean>;
  onAnswerQuizQuestion: (questionKey: string, optionIndex: number) => void;
  onAnswerCompetitionQuestion: (questionId: string, optionIndex: number) => void;
  onConsumeGamePlay: (gameId: GameId) => boolean;
  onWinGame: (bonusPoints: number) => void;
}

const LEADERBOARD_PAGE_SIZE = 50;

export const SideMenuDrawer: React.FC<SideMenuDrawerProps> = ({
  isOpen,
  initialTab = 'leaderboard',
  lang,
  theme,
  config,
  activeUser,
  allUsers,
  readingPlan,
  lentEndDate,
  passedChapters,
  completedDays,
  onClose,
  onRefreshLeaderboard,
  onAnswerQuizQuestion,
  onAnswerCompetitionQuestion,
  onConsumeGamePlay,
  onWinGame,
}) => {
  const [activeTab, setActiveTab] = useState<SideMenuTab>(initialTab);
  const [visibleCount, setVisibleCount] = useState(LEADERBOARD_PAGE_SIZE);
  const [refreshing, setRefreshing] = useState(false);
  const refreshStorageKey = `yalla_lb_refresh_date_v1:${activeUser.id}`;
  const [lastManualRefreshDate, setLastManualRefreshDate] = useState<string>(() => {
    try {
      return typeof window !== 'undefined'
        ? localStorage.getItem(`yalla_lb_refresh_date_v1:${activeUser.id}`) || ''
        : '';
    } catch {
      return '';
    }
  });
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [quizCategoryFilter, setQuizCategoryFilter] = useState<'all' | QuizCategory>('all');
  const [selectedGameId, setSelectedGameId] = useState<GameId>('star_catcher');
  const [rankClimbNotice, setRankClimbNotice] = useState<string | null>(null);
  const prevRankRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSelectedQuizId(null);
      try {
        setLastManualRefreshDate(localStorage.getItem(refreshStorageKey) || '');
      } catch {
        setLastManualRefreshDate('');
      }
    }
  }, [isOpen, initialTab, refreshStorageKey]);

  const activeUserBreakdown = useMemo(
    () => calculateUserPointsBreakdown(activeUser, config),
    [activeUser, config]
  );

  const rankedUsers = useMemo(() => {
    const list = allUsers.map((u) => {
      const breakdown = calculateUserPointsBreakdown(u, config);
      return {
        user: u,
        points: breakdown.totalPoints,
        completedChapters: breakdown.completedChapters,
        gameWins: breakdown.gameWins,
      };
    });

    list.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.completedChapters !== a.completedChapters) {
        return b.completedChapters - a.completedChapters;
      }
      return a.user.fullName.localeCompare(b.user.fullName, lang === 'ar' ? 'ar' : 'en');
    });

    return list.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }, [allUsers, config, lang]);

  const activeUserRankEntry = useMemo(
    () => rankedUsers.find((r) => r.user.id === activeUser.id),
    [rankedUsers, activeUser.id]
  );

  const gamesConfig = useMemo(() => getEffectiveGamesConfig(config), [config]);
  const enabledGames = useMemo(
    () => gamesConfig.items.filter((g) => g.enabled),
    [gamesConfig.items]
  );

  useEffect(() => {
    if (enabledGames.length > 0 && !enabledGames.some((g) => g.id === selectedGameId)) {
      setSelectedGameId(enabledGames[0].id);
    }
  }, [enabledGames, selectedGameId]);

  const dividedData = useMemo(
    () =>
      buildDividedCompetitions({
        readingPlan,
        lentEndDate,
        passedChapters,
        completedDays,
        competitionConfig: config.competition,
        appConfig: config,
        lang,
      }),
    [readingPlan, lentEndDate, passedChapters, completedDays, config, lang]
  );

  useEffect(() => {
    prevRankRef.current = null;
    setRankClimbNotice(null);
    try {
      setLastManualRefreshDate(
        typeof window !== 'undefined'
          ? localStorage.getItem(`yalla_lb_refresh_date_v1:${activeUser.id}`) || ''
          : ''
      );
    } catch {
      setLastManualRefreshDate('');
    }
  }, [activeUser.id]);

  useEffect(() => {
    const curRank = activeUserRankEntry?.rank;
    if (!curRank) return;
    if (prevRankRef.current !== null && curRank < prevRankRef.current) {
      const msg =
        lang === 'ar'
          ? `صعدت إلى المركز #${formatNumber(curRank, 'ar')} في لوحة المتسابقين!`
          : `You climbed to Rank #${curRank}!`;
      setRankClimbNotice(msg);
      const t = window.setTimeout(() => setRankClimbNotice(null), 4000);
      prevRankRef.current = curRank;
      return () => window.clearTimeout(t);
    }
    prevRankRef.current = curRank;
  }, [activeUserRankEntry?.rank, lang]);

  const activeQuiz = useMemo(
    () => dividedData.quizzes.find((q) => q.id === selectedQuizId) || null,
    [dividedData.quizzes, selectedQuizId]
  );

  if (!isOpen) return null;

  const todayDateStr = getTodayDateString();
  const refreshedToday = lastManualRefreshDate === todayDateStr;

  const handleRefresh = async () => {
    if (refreshing || refreshedToday) return;
    setRefreshing(true);
    try {
      const ok = await onRefreshLeaderboard();
      if (ok) {
        const usedOn = getTodayDateString();
        setLastManualRefreshDate(usedOn);
        try {
          localStorage.setItem(refreshStorageKey, usedOn);
        } catch {
          // ignore storage quota errors
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const getAnswerForQuestion = (qSource: 'gospel' | 'custom', qId: string): number | undefined => {
    if (qSource === 'gospel') {
      return activeUser.quizAnswers?.[qId];
    }
    return activeUser.competitionAnswers?.[qId];
  };

  const handleSelectAnswer = (qSource: 'gospel' | 'custom', qId: string, optionIdx: number) => {
    if (qSource === 'gospel') {
      onAnswerQuizQuestion(qId, optionIdx);
    } else {
      onAnswerCompetitionQuestion(qId, optionIdx);
    }
  };

  const BackChevron = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'القائمة الجانبية للمنافسة والمسابقات' : 'Leaderboard, Quizzes & Game Menu'}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-xs"
      />

      {/* Side Drawer Panel */}
      <aside className="relative z-10 w-full max-w-lg h-full bg-[#FAF7F4] dark:bg-[#1A1316] border-e border-stone-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-stone-200 dark:border-white/10 bg-white/80 dark:bg-[#22191C]/90 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-white truncate">
              {lang === 'ar' ? 'ساحة المنافسة والمسابقات' : 'Arena: Ranks, Quizzes & Game'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {lang === 'ar'
                ? `نقاطك الحالية: ${formatNumber(activeUserBreakdown.totalPoints, 'ar')} نقطة`
                : `Your points: ${activeUserBreakdown.totalPoints} pts`}
              {activeUserRankEntry && (
                <>
                  {' · '}
                  {lang === 'ar'
                    ? `ترتيبك #${formatNumber(activeUserRankEntry.rank, 'ar')}`
                    : `Rank #${activeUserRankEntry.rank}`}
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق القائمة' : 'Close menu'}
            className="min-w-[40px] min-h-[40px] app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Primary Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-stone-200 dark:border-white/10 bg-stone-100/80 dark:bg-black/25 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('leaderboard');
              setSelectedQuizId(null);
            }}
            className={`min-h-[42px] px-2 py-1.5 app-control text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-white/10'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{lang === 'ar' ? 'المتسابقين' : 'Ranks'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quizzes')}
            className={`min-h-[42px] px-2 py-1.5 app-control text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'quizzes'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-white/10'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{lang === 'ar' ? 'المسابقات' : 'Quizzes'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('game');
              setSelectedQuizId(null);
            }}
            className={`min-h-[42px] px-2 py-1.5 app-control text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'game'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-white/10'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{lang === 'ar' ? 'الألعاب' : 'Games'}</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* ================= TAB 1: LEADERBOARD ================= */}
          {activeTab === 'leaderboard' && (
            <div className="space-y-4">
              {/* Pinned User Score Breakdown Card */}
              <div className="app-card border border-[var(--accent)]/30 bg-white dark:bg-[#23191D] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                    <span className="text-sm font-extrabold text-stone-900 dark:text-white truncate">
                      {activeUser.fullName}
                    </span>
                  </div>
                  <span className="text-base font-extrabold text-[var(--accent)] tabular-nums shrink-0">
                    {formatNumber(activeUserBreakdown.totalPoints, lang)}{' '}
                    {lang === 'ar' ? 'نقطة' : 'pts'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-300 tabular-nums">
                  <span>
                    {lang === 'ar'
                      ? `القراءة: ${formatNumber(activeUserBreakdown.readingPoints, 'ar')}`
                      : `Reading: ${activeUserBreakdown.readingPoints}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lang === 'ar'
                      ? `المسابقات: ${formatNumber(
                          activeUserBreakdown.quizPoints + activeUserBreakdown.competitionPoints,
                          'ar'
                        )}`
                      : `Quizzes: ${
                          activeUserBreakdown.quizPoints + activeUserBreakdown.competitionPoints
                        }`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lang === 'ar'
                      ? `الألعاب: ${formatNumber(activeUserBreakdown.gamePoints, 'ar')}`
                      : `Games: ${activeUserBreakdown.gamePoints}`}
                  </span>
                  {activeUserBreakdown.bonusPoints > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {lang === 'ar'
                          ? `بونص التسجيل: +${formatNumber(activeUserBreakdown.bonusPoints, 'ar')}`
                          : `Bonus: +${activeUserBreakdown.bonusPoints}`}
                      </span>
                    </>
                  )}
                </div>

                {rankClimbNotice && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 animate-pulse">
                    <TrendingUp className="w-4 h-4 shrink-0" />
                    <span>{rankClimbNotice}</span>
                  </div>
                )}
              </div>

              {/* Leaderboard Header & Refresh Control */}
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-stone-500 dark:text-stone-400 tabular-nums space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-stone-700 dark:text-stone-200">
                    <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>
                      {lang === 'ar'
                        ? `إجمالي المسجلين: ${formatNumber(rankedUsers.length, 'ar')} متسابق`
                        : `Registered contestants: ${rankedUsers.length}`}
                    </span>
                  </div>
                  <div>
                    {lang === 'ar' ? 'مرتب حسب الأعلى نقاطاً' : 'Sorted by highest points'}
                    {' · '}
                    <span className={refreshedToday ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>
                      {lang === 'ar'
                        ? refreshedToday
                          ? 'التحديث اليدوي: ١/١ اليوم'
                          : 'التحديث اليدوي: مرة يومياً'
                        : refreshedToday
                        ? 'Refresh: 1/1 used today'
                        : 'Refresh: 1/day'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing || refreshedToday}
                  title={
                    refreshedToday
                      ? lang === 'ar'
                        ? 'تم استخدام التحديث اليدوي اليوم — متاح مرة واحدة يومياً'
                        : 'Daily refresh already used today (once per day)'
                      : lang === 'ar'
                      ? 'تحديث قائمة المتسابقين (مرة واحدة يومياً)'
                      : 'Refresh leaderboard (once per day)'
                  }
                  aria-label={lang === 'ar' ? 'تحديث قائمة المتسابقين' : 'Refresh leaderboard'}
                  className={`min-h-[40px] px-3 app-control border text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                    refreshedToday
                      ? 'border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/5 text-stone-400 dark:text-stone-500 cursor-not-allowed'
                      : 'border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200 cursor-pointer'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>
                    {refreshedToday
                      ? lang === 'ar'
                        ? 'تم التحديث اليوم'
                        : 'Updated today'
                      : lang === 'ar'
                      ? 'تحديث'
                      : 'Refresh'}
                  </span>
                </button>
              </div>

              {/* Ranked Contestants List */}
              {rankedUsers.length === 0 ? (
                <div className="p-6 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400 app-card border border-stone-200 dark:border-white/10 bg-white/70 dark:bg-black/20">
                  {lang === 'ar' ? 'لا يوجد متسابقون مسجلون بعد' : 'No contestants registered yet'}
                </div>
              ) : (
                <div className="space-y-2">
                  {rankedUsers.slice(0, visibleCount).map((entry) => {
                    const isSelf = entry.user.id === activeUser.id;
                    const rankBadgeColor =
                      entry.rank === 1
                        ? 'bg-amber-500 text-white'
                        : entry.rank === 2
                        ? 'bg-slate-400 text-white'
                        : entry.rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-200';

                    return (
                      <div
                        key={entry.user.id}
                        className={`p-3 app-control border flex items-center justify-between gap-3 ${
                          isSelf
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                            : 'border-stone-200/80 dark:border-white/10 bg-white dark:bg-[#23191D]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums shrink-0 ${rankBadgeColor}`}
                          >
                            {entry.rank <= 3 ? (
                              <Medal className="w-4 h-4" />
                            ) : (
                              formatNumber(entry.rank, lang)
                            )}
                          </span>

                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-white truncate">
                              {entry.user.fullName}
                              {isSelf && (
                                <span className="text-[var(--accent)] ms-1.5 text-[11px]">
                                  ({lang === 'ar' ? 'أنت' : 'You'})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                              {lang === 'ar'
                                ? `المركز #${formatNumber(entry.rank, 'ar')} · ${formatNumber(entry.completedChapters, 'ar')} أصحاح`
                                : `Rank #${entry.rank} · ${entry.completedChapters} chapters`}
                            </p>
                          </div>
                        </div>

                        <div className="text-end shrink-0 tabular-nums">
                          <p className="text-sm font-extrabold text-[var(--accent)]">
                            {formatNumber(entry.points, lang)}
                          </p>
                          <p className="text-[10px] text-stone-500 dark:text-stone-400">
                            {lang === 'ar' ? 'نقطة' : 'pts'}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  {rankedUsers.length > visibleCount && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + LEADERBOARD_PAGE_SIZE)}
                      className="w-full min-h-[44px] app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
                    >
                      {lang === 'ar'
                        ? `عرض المزيد (${formatNumber(
                            rankedUsers.length - visibleCount,
                            'ar'
                          )} متبقين)`
                        : `Show more (${rankedUsers.length - visibleCount} remaining)`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 2: DIVIDED QUIZZES (<= 10 QUESTIONS EACH) ================= */}
          {activeTab === 'quizzes' && (
            <div className="space-y-4">
              {!activeQuiz ? (
                <>
                  {/* Remaining Days & Chapters Summary */}
                  <div className="app-card border border-stone-200 dark:border-white/10 bg-white dark:bg-[#23191D] p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-stone-800 dark:text-stone-100 tabular-nums">
                      <span>
                        {lang === 'ar'
                          ? `الأيام المتبقية: ${formatNumber(dividedData.remainingDaysCount, 'ar')} يوم`
                          : `Remaining days: ${dividedData.remainingDaysCount}`}
                      </span>
                      <span className="text-[var(--accent)]">
                        {lang === 'ar'
                          ? `الأصحاحات المتبقية: ${formatNumber(dividedData.remainingChaptersCount, 'ar')}`
                          : `Chapters left: ${dividedData.remainingChaptersCount}`}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                      {lang === 'ar'
                        ? `المسابقات مقسّمة على الأصحاحات والأيام، وتضم مسابقات معلومات عامة (متوسط وصعب جداً جداً) ومسابقة الكتاب المقدس (صعب جداً جداً) — كل مسابقة بحد أقصى ${formatNumber(
                            MAX_QUESTIONS_PER_QUIZ,
                            'ar'
                          )} أسئلة اختيار من متعدد، ومتاح حل كل مسابقة مرة واحدة فقط.`
                        : `Quizzes are divided across chapters & days, plus Medium & Ultra-Hard General Knowledge and Bible Trivia rounds (max ${MAX_QUESTIONS_PER_QUIZ} MCQs each). Each competition can only be solved once.`}
                    </p>
                  </div>

                  {/* Interactive Category Filter Bar */}
                  {(() => {
                    const generalCount = dividedData.quizzes.filter((q) => q.category === 'general').length;
                    const bibleCount = dividedData.quizzes.filter((q) => q.category === 'bible').length;
                    const gospelCount = dividedData.quizzes.filter((q) => q.category === 'gospel').length;
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 app-control bg-stone-100 dark:bg-black/25 border border-stone-200/70 dark:border-white/10">
                        {(
                          [
                            { id: 'all', ar: 'الكل', en: 'All' },
                            {
                              id: 'general',
                              ar: `معلومات عامة (${formatNumber(generalCount, 'ar')})`,
                              en: `General (${generalCount})`,
                            },
                            {
                              id: 'bible',
                              ar: `الكتاب المقدس (${formatNumber(bibleCount, 'ar')})`,
                              en: `Bible (${bibleCount})`,
                            },
                            {
                              id: 'gospel',
                              ar: `الأناجيل (${formatNumber(gospelCount, 'ar')})`,
                              en: `Gospels (${gospelCount})`,
                            },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setQuizCategoryFilter(cat.id)}
                            className={`min-h-[36px] px-2 py-1 app-control text-[11px] font-bold transition-colors whitespace-nowrap truncate cursor-pointer ${
                              quizCategoryFilter === cat.id
                                ? 'bg-white dark:bg-[#2A1F23] text-[var(--accent)] shadow-sm'
                                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                            }`}
                          >
                            {lang === 'ar' ? cat.ar : cat.en}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Quiz Rounds List */}
                  <div className="space-y-2.5">
                    {dividedData.quizzes
                      .filter(
                        (quiz) =>
                          quizCategoryFilter === 'all' || quiz.category === quizCategoryFilter
                      )
                      .map((quiz) => {
                      let answered = 0;
                      let correct = 0;
                      for (const q of quiz.questions) {
                        const sel = getAnswerForQuestion(q.source, q.id);
                        if (typeof sel === 'number') {
                          answered++;
                          if (sel === q.correctIndex) correct++;
                        }
                      }
                      const isFinished = quiz.questions.length > 0 && answered >= quiz.questions.length;
                      const isFutureDateLocked =
                        config.dailyCalendarLock !== false &&
                        quiz.id.startsWith('gospel_quiz_') &&
                        quiz.dayStart > activeUserBreakdown.calendarMaxDay &&
                        !isFinished;

                      return (
                        <button
                          key={quiz.id}
                          type="button"
                          disabled={isFinished || isFutureDateLocked}
                          onClick={() => {
                            if (isFinished || isFutureDateLocked) return;
                            setSelectedQuizId(quiz.id);
                          }}
                          className={`w-full text-start p-3.5 app-card border transition-colors flex items-center justify-between gap-3 ${
                            isFinished
                              ? 'bg-stone-100/80 dark:bg-black/25 border-emerald-500/35 opacity-85 cursor-not-allowed'
                              : isFutureDateLocked
                              ? 'bg-stone-100/70 dark:bg-black/20 border-stone-300/70 dark:border-white/10 opacity-75 cursor-not-allowed'
                              : quiz.difficulty === 'very_hard'
                              ? 'bg-white dark:bg-[#23191D] border-amber-500/35 hover:border-[var(--accent)]/60 cursor-pointer'
                              : quiz.difficulty === 'medium'
                              ? 'bg-white dark:bg-[#23191D] border-sky-500/35 hover:border-[var(--accent)]/60 cursor-pointer'
                              : 'bg-white dark:bg-[#23191D] border-stone-200 dark:border-white/10 hover:border-[var(--accent)]/60 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-white truncate">
                                {lang === 'ar' ? quiz.titleAr : quiz.titleEn}
                              </p>
                              {quiz.difficulty === 'medium' && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold shrink-0">
                                  {lang === 'ar' ? 'متوسط' : 'Medium'}
                                </span>
                              )}
                              {quiz.difficulty === 'very_hard' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                                  {lang === 'ar' ? 'صعب جداً جداً' : 'Ultra Hard'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                              {lang === 'ar' ? quiz.subtitleAr : quiz.subtitleEn}
                              {' · '}
                              {isFinished
                                ? lang === 'ar'
                                  ? `النتيجة ${formatNumber(correct, 'ar')}/${formatNumber(quiz.questions.length, 'ar')}`
                                  : `Score ${correct}/${quiz.questions.length}`
                                : isFutureDateLocked
                                ? lang === 'ar'
                                  ? `تفتح في اليوم ${formatNumber(quiz.dayStart, 'ar')}`
                                  : `Unlocks Day ${quiz.dayStart}`
                                : answered > 0
                                ? lang === 'ar'
                                  ? `أجبت ${formatNumber(answered, 'ar')}/${formatNumber(quiz.questions.length, 'ar')}`
                                  : `Answered ${answered}/${quiz.questions.length}`
                                : lang === 'ar'
                                ? 'متاحة مرة واحدة'
                                : '1 attempt only'}
                            </p>
                          </div>

                          <span
                            className={`shrink-0 text-xs font-bold inline-flex items-center gap-1 ${
                              isFinished
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isFutureDateLocked
                                ? 'text-stone-500 dark:text-stone-400'
                                : 'text-[var(--accent)]'
                            }`}
                          >
                            {isFinished ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'تم الحل' : 'Locked'}</span>
                              </>
                            ) : isFutureDateLocked ? (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'لم يحن موعدها' : 'Locked'}</span>
                              </>
                            ) : answered > 0 ? (
                              lang === 'ar' ? (
                                'استكمال'
                              ) : (
                                'Resume'
                              )
                            ) : lang === 'ar' ? (
                              'ابدأ'
                            ) : (
                              'Play'
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* Active Quiz Questions View */
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setSelectedQuizId(null)}
                    className="min-h-[38px] px-3 py-1.5 app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 text-xs font-bold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <BackChevron className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'رجوع لكل المسابقات' : 'Back to all quizzes'}</span>
                  </button>

                  <div className="app-card border border-[var(--accent)]/30 bg-white dark:bg-[#23191D] p-4 space-y-1.5">
                    <h3 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-white">
                      {lang === 'ar' ? activeQuiz.titleAr : activeQuiz.titleEn}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                      {lang === 'ar' ? activeQuiz.subtitleAr : activeQuiz.subtitleEn}
                    </p>
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1 pt-0.5">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'متاح حل كل مسابقة مرة واحدة فقط — كل إجابة تُحفظ فوراً ولا يمكن تغييرها.'
                          : 'One attempt only — every selected answer is final and cannot be changed.'}
                      </span>
                    </p>
                  </div>

                  {(() => {
                    let activeAnswered = 0;
                    let activeCorrect = 0;
                    let activeEarnedPts = 0;
                    for (const q of activeQuiz.questions) {
                      const sel = getAnswerForQuestion(q.source, q.id);
                      if (typeof sel === 'number') {
                        activeAnswered++;
                        if (sel === q.correctIndex) {
                          activeCorrect++;
                          activeEarnedPts += q.pointsReward;
                        }
                      }
                    }
                    const isActiveFinished =
                      activeQuiz.questions.length > 0 &&
                      activeAnswered >= activeQuiz.questions.length;

                    if (!isActiveFinished) return null;
                    return (
                      <div className="app-card border border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/25 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-extrabold text-sm">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {lang === 'ar'
                                ? 'تم حل المسابقة وإغلاقها (مرة واحدة فقط)'
                                : 'Competition completed & locked (1 attempt)'}
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatNumber(activeCorrect, lang)}/{formatNumber(activeQuiz.questions.length, lang)} · +{formatNumber(activeEarnedPts, lang)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedQuizId(null)}
                          className="w-full min-h-[38px] px-3 app-control bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {lang === 'ar' ? 'رجوع لقائمة المسابقات' : 'Back to Competitions'}
                        </button>
                      </div>
                    );
                  })()}

                  <div className="space-y-3.5">
                    {activeQuiz.questions.map((q, qIdx) => {
                      const qText = (lang === 'ar' ? q.questionAr : q.questionEn) || q.questionAr || q.questionEn;
                      const rawPrimary = lang === 'ar' ? q.optionsAr : q.optionsEn;
                      const rawFallback = lang === 'ar' ? q.optionsEn : q.optionsAr;
                      const optCount = Math.max(q.optionsAr?.length || 0, q.optionsEn?.length || 0);
                      const options = Array.from({ length: optCount }, (_, i) => ({
                        text: rawPrimary?.[i]?.trim() || rawFallback?.[i]?.trim() || '',
                        originalIndex: i,
                      })).filter((o) => o.text.length > 0);
                      const selectedIdx = getAnswerForQuestion(q.source, q.id);
                      const isAnswered = typeof selectedIdx === 'number';
                      const isCorrect = isAnswered && selectedIdx === q.correctIndex;
                      const isFutureQuestionLocked =
                        config.dailyCalendarLock !== false &&
                        q.source === 'gospel' &&
                        typeof q.day === 'number' &&
                        q.day > activeUserBreakdown.calendarMaxDay &&
                        !isAnswered;

                      return (
                        <div
                          key={q.id}
                          className={`app-card border p-4 space-y-3 ${
                            isFutureQuestionLocked
                              ? 'border-dashed border-stone-300 dark:border-white/15 bg-stone-50/70 dark:bg-black/20 opacity-80'
                              : 'border-stone-200 dark:border-white/10 bg-white dark:bg-[#23191D]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <span className="text-[11px] font-bold text-[var(--accent)] tabular-nums">
                                {formatNumber(qIdx + 1, lang)} ·{' '}
                                {lang === 'ar' ? q.refLabelAr : q.refLabelEn}
                              </span>
                              <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-white leading-relaxed">
                                {isFutureQuestionLocked
                                  ? lang === 'ar'
                                    ? `سؤال مقفول — يفتح في اليوم ${formatNumber(q.day!, 'ar')} حسب التاريخ`
                                    : `Locked — unlocks on Day ${q.day}`
                                  : qText}
                              </p>
                            </div>
                            {isFutureQuestionLocked ? (
                              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 dark:text-stone-400">
                                <Lock className="w-3.5 h-3.5" />
                              </span>
                            ) : isAnswered && (
                              <span
                                className={`shrink-0 inline-flex items-center gap-1 text-xs font-bold ${
                                  isCorrect
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isCorrect ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>+{formatNumber(q.pointsReward, lang)}</span>
                                  </>
                                ) : (
                                  <XCircle className="w-4 h-4" />
                                )}
                              </span>
                            )}
                          </div>

                          {!isFutureQuestionLocked && (
                            <div className="space-y-2">
                              {options.map(({ text: opt, originalIndex: optIdx }) => {
                                const isSelected = selectedIdx === optIdx;
                                const isRightOpt = optIdx === q.correctIndex;

                                let btnCls =
                                  'border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-black/20 hover:border-[var(--accent)] text-stone-800 dark:text-stone-100';
                                if (isAnswered) {
                                  if (isRightOpt) {
                                    btnCls =
                                      'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-bold';
                                  } else if (isSelected && !isRightOpt) {
                                    btnCls =
                                      'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200 font-bold';
                                  } else {
                                    btnCls =
                                      'border-stone-200/60 dark:border-white/10 opacity-65 text-stone-500 dark:text-stone-400';
                                  }
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    disabled={isAnswered}
                                    onClick={() => handleSelectAnswer(q.source, q.id, optIdx)}
                                    className={`w-full min-h-[44px] px-3 py-2 app-control border text-start text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${btnCls} ${
                                      isAnswered ? 'cursor-default' : 'cursor-pointer'
                                    }`}
                                  >
                                    <span>{opt}</span>
                                    {isAnswered && isRightOpt && (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    )}
                                    {isAnswered && isSelected && !isRightOpt && (
                                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: MINI-GAMES (3 DIFFERENT GAMES, 1 PLAY/DAY EACH) ================= */}
          {activeTab === 'game' && (
            <div className="space-y-4">
              {/* Info Banner */}
              <div className="app-card border border-stone-200 dark:border-white/10 bg-white dark:bg-[#23191D] p-3.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-stone-700 dark:text-stone-200 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? '٣ ألعاب مختلفة — يمكنك لعب كل لعبة مرة واحدة يومياً ومع كل فوز يرتفع ترتيبك!'
                      : '3 unique games — 1 play per day per game. Winning boosts your leaderboard rank!'}
                  </span>
                </div>
              </div>

              {enabledGames.length === 0 ? (
                <div className="p-6 text-center app-card border border-dashed border-stone-300 dark:border-white/15 text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                  {lang === 'ar'
                    ? 'الألعاب مغلقة حالياً من قِبل الخدام.'
                    : 'Mini-games are currently paused by the servants.'}
                </div>
              ) : (
                <>
                  {/* 3-Game Selector Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {enabledGames.map((gItem) => {
                      const playsToday = getGamePlaysToday(activeUser, gItem.id);
                      const isLockedToday = playsToday >= gItem.dailyLimit;
                      const isSelected = selectedGameId === gItem.id;

                      return (
                        <button
                          key={gItem.id}
                          type="button"
                          onClick={() => setSelectedGameId(gItem.id)}
                          className={`p-3 app-control border text-start transition-all cursor-pointer space-y-1.5 ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 shadow-sm'
                              : 'border-stone-200 dark:border-white/10 bg-white dark:bg-[#23191D] hover:border-[var(--accent)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-extrabold text-stone-900 dark:text-white truncate">
                              {lang === 'ar' ? gItem.titleAr : gItem.titleEn}
                            </span>
                            {isLockedToday ? (
                              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            ) : (
                              <Gamepad2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] tabular-nums">
                            <span
                              className={
                                isLockedToday
                                  ? 'text-amber-600 dark:text-amber-400 font-bold'
                                  : 'text-emerald-600 dark:text-emerald-400 font-bold'
                              }
                            >
                              {isLockedToday
                                ? lang === 'ar'
                                  ? 'انتهت محاولة اليوم'
                                  : 'Played today'
                                : lang === 'ar'
                                ? `متاح (${formatNumber(
                                    Math.max(0, gItem.dailyLimit - playsToday),
                                    'ar'
                                  )}/${formatNumber(gItem.dailyLimit, 'ar')})`
                                : `Ready (${Math.max(0, gItem.dailyLimit - playsToday)}/${gItem.dailyLimit})`}
                            </span>
                            <span className="text-[var(--accent)] font-extrabold">
                              +{formatNumber(gItem.rewardPoints, lang)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Game Canvas */}
                  {(() => {
                    const activeGameCfg =
                      enabledGames.find((g) => g.id === selectedGameId) || enabledGames[0];
                    if (!activeGameCfg) return null;
                    const playsToday = getGamePlaysToday(activeUser, activeGameCfg.id);

                    if (activeGameCfg.id === 'star_catcher') {
                      return (
                        <StarCatcherGame
                          key="star_catcher"
                          lang={lang}
                          theme={theme}
                          totalWins={activeUserBreakdown.gameWins}
                          gameConfig={activeGameCfg}
                          playsToday={playsToday}
                          showBeirutVerses={gamesConfig.showBeirutVerses}
                          onConsumePlay={() => onConsumeGamePlay('star_catcher')}
                          onWinRound={onWinGame}
                        />
                      );
                    }

                    if (activeGameCfg.id === 'shepherd_runner') {
                      return (
                        <ShepherdRunnerGame
                          key="shepherd_runner"
                          lang={lang}
                          theme={theme}
                          totalWins={activeUserBreakdown.gameWins}
                          gameConfig={activeGameCfg}
                          playsToday={playsToday}
                          showBeirutVerses={gamesConfig.showBeirutVerses}
                          onConsumePlay={() => onConsumeGamePlay('shepherd_runner')}
                          onWinRound={onWinGame}
                        />
                      );
                    }

                    return (
                      <NativityMemoryGame
                        key="nativity_memory"
                        lang={lang}
                        totalWins={activeUserBreakdown.gameWins}
                        gameConfig={activeGameCfg}
                        playsToday={playsToday}
                        showBeirutVerses={gamesConfig.showBeirutVerses}
                        onConsumePlay={() => onConsumeGamePlay('nativity_memory')}
                        onWinRound={onWinGame}
                      />
                    );
                  })()}
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
