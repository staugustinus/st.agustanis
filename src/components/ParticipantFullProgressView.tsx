import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Gamepad2,
  HeartHandshake,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  buildReadingPlan,
  DEFAULT_COMPETITION_END_DATE,
  formatNumber,
  getChapterKey,
  getDaysBetweenInclusive,
  GOSPEL_ORDER,
  TOTAL_GOSPEL_CHAPTERS,
} from '../data/readingPlan';
import type { AppConfig, Language, UserAccount } from '../types';
import {
  buildDividedCompetitions,
  calculateUserPointsBreakdown,
  getEffectiveCalendarProgress,
  POINTS_PER_CHAPTER,
  POINTS_PER_DAY_COMPLETION,
} from '../utils/pointsAndQuizzes';

interface ParticipantFullProgressViewProps {
  user: UserAccount;
  config: AppConfig;
  lang: Language;
  startDate: string;
  userTotalDays: number;
  lastUpdatedLabel: string | null;
  onSettleUser?: (user: UserAccount) => Promise<{ ok: boolean; error?: string }>;
  onNotify?: (msg: string) => void;
}

export const ParticipantFullProgressView: React.FC<ParticipantFullProgressViewProps> = ({
  user,
  config,
  lang,
  startDate,
  userTotalDays,
  lastUpdatedLabel,
  onSettleUser,
  onNotify,
}) => {
  const [compFilter, setCompFilter] = useState<'solved' | 'all'>('solved');
  const [confirmSettle, setConfirmSettle] = useState(false);
  const [settling, setSettling] = useState(false);

  const endDate = config.lentEndDate || DEFAULT_COMPETITION_END_DATE;

  const {
    completedDaysList,
    effectiveDaysSet,
    futureDaysSet,
    completedChapterKeys,
    futureChapterKeys,
    gospelDetails,
    quizzesSummary,
    solvedQuizzesCount,
    checkedPracticeItems,
    pointsBreakdown,
    gamePlayEntries,
  } = useMemo(() => {
    const safeTotalDays = Math.max(1, userTotalDays || getDaysBetweenInclusive(startDate, endDate));
    const userPlan = buildReadingPlan(safeTotalDays);
    const cal = getEffectiveCalendarProgress(user, config);
    const allCompletedSet = new Set(cal.allCompletedDays);
    const effDaysSet = new Set(cal.effectiveCompletedDays);
    const futDaysSet = new Set(cal.futureCompletedDays);
    const chapterKeys = cal.allChapterKeys;

    const gDetails = GOSPEL_ORDER.map((g) => {
      const chapters: { num: number; isRead: boolean; isFuture: boolean; quizSolved: boolean }[] = [];
      let done = 0;
      for (let ch = 1; ch <= g.chaptersCount; ch++) {
        const key = getChapterKey(g.key, ch);
        const isRead = chapterKeys.has(key);
        const isFuture = cal.futureChapterKeys.has(key);
        const quizSolved =
          Boolean(user.passedChapters?.[key]) ||
          typeof user.quizAnswers?.[key] === 'number';
        if (isRead) done++;
        chapters.push({ num: ch, isRead, isFuture, quizSolved });
      }
      return {
        key: g.key,
        nameAr: g.shortAr,
        nameEn: g.nameEn,
        done,
        total: g.chaptersCount,
        chapters,
      };
    });

    const divided = buildDividedCompetitions({
      readingPlan: userPlan,
      lentEndDate: endDate,
      passedChapters: user.passedChapters || {},
      completedDays: [...allCompletedSet],
      competitionConfig: config.competition,
      appConfig: config,
      lang,
    });

    const qSummary = divided.quizzes.map((quiz) => {
      let answeredCount = 0;
      let correctCount = 0;
      let earnedPts = 0;
      for (const q of quiz.questions) {
        const selected =
          q.source === 'gospel'
            ? user.quizAnswers?.[q.id]
            : user.competitionAnswers?.[q.id];
        if (typeof selected === 'number') {
          answeredCount++;
          if (selected === q.correctIndex) {
            correctCount++;
            earnedPts += q.pointsReward;
          }
        }
      }
      const totalQ = quiz.questions.length;
      const isFinished = totalQ > 0 && answeredCount >= totalQ;
      const hasStarted = answeredCount > 0;
      return {
        id: quiz.id,
        title: lang === 'ar' ? quiz.titleAr : quiz.titleEn,
        category: quiz.category,
        source: quiz.source,
        answeredCount,
        correctCount,
        totalQ,
        earnedPts,
        isFinished,
        hasStarted,
      };
    });

    const solvedCount = qSummary.filter((q) => q.hasStarted).length;

    const checkedPractices = (config.practices || []).filter(
      (p) => Boolean(user.checkedPractices?.[p.id])
    );

    const pts = calculateUserPointsBreakdown(user, config);

    const gPlays = Object.entries(user.dailyGamePlays || {})
      .filter(([, count]) => typeof count === 'number' && count > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 12);

    return {
      completedDaysList: [...allCompletedSet].sort((a, b) => a - b),
      effectiveDaysSet: effDaysSet,
      futureDaysSet: futDaysSet,
      completedChapterKeys: chapterKeys,
      futureChapterKeys: cal.futureChapterKeys,
      gospelDetails: gDetails,
      quizzesSummary: qSummary,
      solvedQuizzesCount: solvedCount,
      checkedPracticeItems: checkedPractices,
      pointsBreakdown: pts,
      gamePlayEntries: gPlays,
    };
  }, [user, config, lang, startDate, endDate, userTotalDays]);

  const visibleQuizzes =
    compFilter === 'solved'
      ? quizzesSummary.filter((q) => q.hasStarted)
      : quizzesSummary;

  const chapterReadOnlyPoints = pointsBreakdown.completedChapters * POINTS_PER_CHAPTER;
  const dayCompletionPoints = pointsBreakdown.completedDaysCount * POINTS_PER_DAY_COMPLETION;

  return (
    <div className="pt-3 mt-1 border-t border-stone-200/80 dark:border-white/10 space-y-4 text-xs">
      {/* Ahead-of-Schedule Alert Banner + Manual Settle Option */}
      {pointsBreakdown.isAheadOfSchedule && (
        <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-600/40 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2 text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-extrabold">
                  {lang === 'ar'
                    ? `سابق للتاريخ الفعلي (سجّل حتى اليوم ${formatNumber(
                        pointsBreakdown.maxRecordedDay,
                        'ar'
                      )} بينما تاريخ اليوم هو ${formatNumber(pointsBreakdown.calendarMaxDay, 'ar')})`
                    : `Ahead of schedule (recorded up to Day ${pointsBreakdown.maxRecordedDay}, today is Day ${pointsBreakdown.calendarMaxDay})`}
                </div>
                <p className="text-[11px] text-amber-800/90 dark:text-amber-200/90 tabular-nums">
                  {lang === 'ar'
                    ? `يتم تلقائياً تجميد +${formatNumber(
                        pointsBreakdown.frozenPoints,
                        'ar'
                      )} نقطة مستقبلية (${formatNumber(
                        pointsBreakdown.frozenChaptersCount,
                        'ar'
                      )} أصحاح · ${formatNumber(
                        pointsBreakdown.frozenDaysCount,
                        'ar'
                      )} أيام · ${formatNumber(
                        pointsBreakdown.frozenChapterQuizCorrectCount,
                        'ar'
                      )} سؤال) وتُفتح تلقائياً في موعدها دون حذف تعبه.`
                    : `+${pointsBreakdown.frozenPoints} future pts (${pointsBreakdown.frozenChaptersCount} ch · ${pointsBreakdown.frozenDaysCount} days · ${pointsBreakdown.frozenChapterQuizCorrectCount} quiz) are held automatically and unlock on schedule.`}
                </p>
              </div>
            </div>

            {onSettleUser && (
              confirmSettle ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={settling}
                    onClick={async () => {
                      setSettling(true);
                      const res = await onSettleUser(user);
                      setSettling(false);
                      setConfirmSettle(false);
                      onNotify?.(
                        res.ok
                          ? lang === 'ar'
                            ? `تمت تسوية تقدم "${user.fullName}" ليوم التاريخ الفعلي`
                            : `Settled "${user.fullName}" to today's calendar day`
                          : lang === 'ar'
                          ? 'تعذّر تسوية التقدم حالياً'
                          : 'Could not settle progress right now'
                      );
                    }}
                    className="min-h-[28px] px-2.5 py-1 app-control bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {settling
                      ? lang === 'ar'
                        ? 'جارٍ التسوية...'
                        : 'Settling...'
                      : lang === 'ar'
                      ? 'تأكيد التسوية وحذف المستقبلية'
                      : 'Confirm Trim'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSettle(false)}
                    className="min-h-[28px] px-2 py-1 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 text-[11px] font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
                  >
                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSettle(true)}
                  className="min-h-[28px] px-2.5 py-1 app-control border border-amber-400/70 bg-white dark:bg-black/25 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>
                    {lang === 'ar' ? 'تسوية يدوية لتاريخ اليوم' : 'Settle to Today'}
                  </span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* 1. Complete Itemized Points Breakdown Ledger */}
      <div className="p-3 rounded-xl bg-white dark:bg-black/25 border border-amber-300/60 dark:border-amber-700/40 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-200">
            <Award className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'كشف النقاط الكامل في كل نشاط'
                : 'Complete Points Breakdown by Activity'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {pointsBreakdown.frozenPoints > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-bold tabular-nums">
                {lang === 'ar'
                  ? `+${formatNumber(pointsBreakdown.frozenPoints, 'ar')} مجمّدة للأيام القادمة`
                  : `+${pointsBreakdown.frozenPoints} held for later`}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-200 font-extrabold tabular-nums">
              {lang === 'ar'
                ? `المُحتسب حالياً: ${formatNumber(pointsBreakdown.totalPoints, 'ar')} نقطة`
                : `Active total: ${pointsBreakdown.totalPoints} pts`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 tabular-nums text-[11px]">
          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'الأصحاحات المقروءة' : 'Chapters Read'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {formatNumber(pointsBreakdown.completedChapters, lang)} × {formatNumber(POINTS_PER_CHAPTER, lang)}
              </div>
            </div>
            <span className="font-extrabold text-sky-700 dark:text-sky-300">
              +{formatNumber(chapterReadOnlyPoints, lang)}
            </span>
          </div>

          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'إتمام أيام القراءة' : 'Days Completed'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {formatNumber(pointsBreakdown.completedDaysCount, lang)} × {formatNumber(POINTS_PER_DAY_COMPLETION, lang)}
              </div>
            </div>
            <span className="font-extrabold text-sky-700 dark:text-sky-300">
              +{formatNumber(dayCompletionPoints, lang)}
            </span>
          </div>

          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'أسئلة القراءة (الأناجيل)' : 'Gospel Quiz Questions'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? `${formatNumber(pointsBreakdown.chapterQuizCorrectCount, 'ar')} إجابة صحيحة`
                  : `${pointsBreakdown.chapterQuizCorrectCount} correct`}
              </div>
            </div>
            <span className="font-extrabold text-sky-700 dark:text-sky-300">
              +{formatNumber(pointsBreakdown.chapterQuizPoints, lang)}
            </span>
          </div>

          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'المسابقات العامة والكتاب المقدس' : 'General & Bible Trivia'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? `${formatNumber(pointsBreakdown.extraQuizCorrectCount, 'ar')} إجابة صحيحة`
                  : `${pointsBreakdown.extraQuizCorrectCount} correct`}
              </div>
            </div>
            <span className="font-extrabold text-amber-700 dark:text-amber-300">
              +{formatNumber(pointsBreakdown.extraQuizPoints, lang)}
            </span>
          </div>

          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'مسابقة الخدام' : 'Fellowship Competition'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? `${formatNumber(pointsBreakdown.competitionCorrectCount, 'ar')} إجابة صحيحة`
                  : `${pointsBreakdown.competitionCorrectCount} correct`}
              </div>
            </div>
            <span className="font-extrabold text-amber-700 dark:text-amber-300">
              +{formatNumber(pointsBreakdown.competitionPoints, lang)}
            </span>
          </div>

          <div className="p-2 rounded-lg bg-stone-50 dark:bg-white/[0.03] border border-stone-200/70 dark:border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-stone-800 dark:text-stone-100">
                {lang === 'ar' ? 'الألعاب وبونص التسجيل' : 'Games & Welcome Bonus'}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? `${formatNumber(pointsBreakdown.gameWins, 'ar')} فوز (${formatNumber(pointsBreakdown.gamePoints, 'ar')}) · بونص (${formatNumber(pointsBreakdown.bonusPoints, 'ar')})`
                  : `${pointsBreakdown.gameWins} wins (${pointsBreakdown.gamePoints}) · Bonus (${pointsBreakdown.bonusPoints})`}
              </div>
            </div>
            <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
              +{formatNumber(pointsBreakdown.gamePoints + pointsBreakdown.bonusPoints, lang)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Exact Chapters Read Across All 4 Gospels */}
      <div className="p-3 rounded-xl bg-white dark:bg-black/25 border border-stone-200/80 dark:border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-extrabold text-stone-800 dark:text-stone-100">
            <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>
              {lang === 'ar'
                ? `تفصيل الأصحاحات المقروءة (${formatNumber(Math.min(TOTAL_GOSPEL_CHAPTERS, completedChapterKeys.size), 'ar')} من ${formatNumber(TOTAL_GOSPEL_CHAPTERS, 'ar')})`
                : `Chapters Read Breakdown (${Math.min(TOTAL_GOSPEL_CHAPTERS, completedChapterKeys.size)} / ${TOTAL_GOSPEL_CHAPTERS})`}
            </span>
          </div>
          <span className="text-[10px] text-stone-500 dark:text-stone-400">
            {futureChapterKeys.size > 0
              ? lang === 'ar'
                ? 'الأخضر = مُحتسب · الأزرق = محفوظ ليوم قادم'
                : 'Green = Active · Blue = Preserved for later'
              : lang === 'ar'
              ? 'الأخضر = مقروء'
              : 'Green = Read'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {gospelDetails.map((g) => {
            const gPct = Math.round((g.done / g.total) * 100);
            return (
              <div
                key={g.key}
                className="p-2.5 rounded-lg bg-stone-50/90 dark:bg-white/[0.03] border border-stone-200/80 dark:border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-stone-800 dark:text-stone-100">
                    {lang === 'ar' ? g.nameAr : g.nameEn}
                  </span>
                  <span className="text-[var(--accent)] tabular-nums">
                    {formatNumber(g.done, lang)} / {formatNumber(g.total, lang)} ({formatNumber(gPct, lang)}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-stone-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${gPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1 tabular-nums">
                  {g.chapters.map((ch) => (
                    <span
                      key={ch.num}
                      title={
                        ch.isFuture
                          ? lang === 'ar'
                            ? `${g.nameAr} ${formatNumber(ch.num, 'ar')}: مقروء ومحفوظ ليوم قادم`
                            : `${g.nameEn} ${ch.num}: Read & preserved for upcoming date`
                          : ch.isRead
                          ? lang === 'ar'
                            ? `${g.nameAr} ${formatNumber(ch.num, 'ar')}: مقروء`
                            : `${g.nameEn} ${ch.num}: Read`
                          : lang === 'ar'
                          ? `${g.nameAr} ${formatNumber(ch.num, 'ar')}: لم يُقرأ بعد`
                          : `${g.nameEn} ${ch.num}: Unread`
                      }
                      className={`w-6 h-5 rounded text-[10px] font-bold flex items-center justify-center ${
                        ch.isFuture
                          ? 'bg-sky-500 text-white'
                          : ch.isRead
                          ? 'bg-emerald-500 text-white'
                          : 'bg-stone-200/75 dark:bg-white/10 text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      {formatNumber(ch.num, lang)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. All Competitions & Scores */}
      <div className="p-3 rounded-xl bg-white dark:bg-black/25 border border-stone-200/80 dark:border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-extrabold text-stone-800 dark:text-stone-100">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {lang === 'ar'
                ? `المسابقات المحلولة (${formatNumber(solvedQuizzesCount, 'ar')} من ${formatNumber(quizzesSummary.length, 'ar')})`
                : `Solved Competitions (${solvedQuizzesCount} of ${quizzesSummary.length})`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCompFilter('solved')}
              className={`min-h-[26px] px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                compFilter === 'solved'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300'
              }`}
            >
              {lang === 'ar'
                ? `المحلولة فقط (${formatNumber(solvedQuizzesCount, 'ar')})`
                : `Solved (${solvedQuizzesCount})`}
            </button>
            <button
              type="button"
              onClick={() => setCompFilter('all')}
              className={`min-h-[26px] px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                compFilter === 'all'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300'
              }`}
            >
              {lang === 'ar'
                ? `كل المسابقات (${formatNumber(quizzesSummary.length, 'ar')})`
                : `All (${quizzesSummary.length})`}
            </button>
          </div>
        </div>

        {visibleQuizzes.length === 0 ? (
          <div className="p-3 rounded-lg bg-stone-50 dark:bg-white/[0.02] border border-dashed border-stone-200 dark:border-white/10 text-center text-[11px] text-stone-500 dark:text-stone-400">
            {lang === 'ar'
              ? 'لم يقم هذا المشارك بحل أي مسابقة بعد.'
              : 'This participant has not solved any competition yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pe-1">
            {visibleQuizzes.map((q) => {
              const catLabel =
                q.source === 'custom'
                  ? lang === 'ar'
                    ? 'مسابقة الخدام'
                    : 'Fellowship'
                  : q.category === 'general'
                  ? lang === 'ar'
                    ? 'معلومات عامة'
                    : 'General'
                  : q.category === 'bible'
                  ? lang === 'ar'
                    ? 'الكتاب المقدس'
                    : 'Bible'
                  : lang === 'ar'
                  ? 'الأناجيل'
                  : 'Gospels';

              return (
                <div
                  key={q.id}
                  className={`p-2.5 rounded-lg border space-y-1 tabular-nums ${
                    q.isFinished
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300/60 dark:border-emerald-800/40'
                      : q.hasStarted
                      ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300/60 dark:border-amber-800/40'
                      : 'bg-stone-50/80 dark:bg-white/[0.02] border-stone-200/70 dark:border-white/10 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-[11px] text-stone-900 dark:text-white leading-snug">
                      {q.title}
                    </span>
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[10px] font-bold text-stone-600 dark:text-stone-300">
                      {catLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-stone-600 dark:text-stone-300 flex items-center gap-1">
                      {q.isFinished && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span>
                        {q.hasStarted
                          ? lang === 'ar'
                            ? `إجابات صحيحة: ${formatNumber(q.correctCount, 'ar')} / ${formatNumber(q.totalQ, 'ar')} (أجاب ${formatNumber(q.answeredCount, 'ar')})`
                            : `Correct: ${q.correctCount}/${q.totalQ} (${q.answeredCount} answered)`
                          : lang === 'ar'
                          ? 'لم يبدأ بعد'
                          : 'Not started'}
                      </span>
                    </span>
                    <span className="font-extrabold text-[var(--accent)]">
                      +{formatNumber(q.earnedPts, lang)}{' '}
                      {lang === 'ar' ? 'نقطة' : 'pts'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Completed Days, Spiritual Practices & Games */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="p-3 rounded-xl bg-white dark:bg-black/25 border border-stone-200/80 dark:border-white/10 space-y-2">
          <div className="flex items-center gap-1.5 font-extrabold text-stone-800 dark:text-stone-100">
            <CalendarCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {lang === 'ar'
                ? `الأيام المكتملة (${formatNumber(completedDaysList.length, 'ar')} من ${formatNumber(userTotalDays, 'ar')})`
                : `Completed Days (${completedDaysList.length}/${userTotalDays})`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1 tabular-nums">
            {completedDaysList.length === 0 ? (
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                {lang === 'ar' ? 'لم يكتمل أي يوم بعد' : 'No completed days yet'}
              </span>
            ) : (
              completedDaysList.map((d) => {
                const isFutureDay = futureDaysSet.has(d) && !effectiveDaysSet.has(d);
                return (
                  <span
                    key={d}
                    title={
                      isFutureDay
                        ? lang === 'ar'
                          ? 'يوم مستقبلي محفوظ لموعده'
                          : 'Future day held for its date'
                        : undefined
                    }
                    className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                      isFutureDay
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {formatNumber(d, lang)}
                  </span>
                );
              })
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-black/25 border border-stone-200/80 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-extrabold text-stone-800 dark:text-stone-100">
              <HeartHandshake className="w-4 h-4 text-rose-500 shrink-0" />
              <span>
                {lang === 'ar'
                  ? `التداريب الروحية المنجزة (${formatNumber(checkedPracticeItems.length, 'ar')})`
                  : `Practices Completed (${checkedPracticeItems.length})`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <Gamepad2 className="w-3.5 h-3.5" />
              {lang === 'ar'
                ? `${formatNumber(pointsBreakdown.gameWins, 'ar')} فوز (${formatNumber(pointsBreakdown.gamePoints, 'ar')} ن)`
                : `${pointsBreakdown.gameWins} wins (${pointsBreakdown.gamePoints} pts)`}
            </span>
          </div>

          {checkedPracticeItems.length === 0 ? (
            <div className="text-[11px] text-stone-500 dark:text-stone-400">
              {lang === 'ar' ? 'لم يحدد أي تدريب روحي بعد' : 'No practices checked yet'}
            </div>
          ) : (
            <ul className="space-y-1 max-h-28 overflow-y-auto text-[11px] text-stone-700 dark:text-stone-300">
              {checkedPracticeItems.map((p) => (
                <li key={p.id} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{lang === 'ar' ? p.textAr : p.textEn}</span>
                </li>
              ))}
            </ul>
          )}

          {gamePlayEntries.length > 0 && (
            <div className="pt-1.5 border-t border-stone-200/70 dark:border-white/10 flex flex-wrap items-center gap-1.5 text-[10px] text-stone-500 dark:text-stone-400 tabular-nums">
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
              <span>{lang === 'ar' ? 'ألعاب اليوم:' : 'Daily plays:'}</span>
              {gamePlayEntries.map(([k, count]) => (
                <span
                  key={k}
                  className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-white/10 font-semibold"
                >
                  {k.replace('__', ' · ')} ({formatNumber(count, lang)})
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {lastUpdatedLabel && (
        <div className="text-end text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
          {lang === 'ar' ? `آخر نشاط مسجّل: ${lastUpdatedLabel}` : `Last active: ${lastUpdatedLabel}`}
        </div>
      )}
    </div>
  );
};
