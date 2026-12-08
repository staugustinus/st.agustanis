import { CHAPTER_QUESTIONS } from '../data/chapterQuestions';
import { DEFAULT_GAMES_CONFIG, DEFAULT_QUIZ_POINTS } from '../data/defaultConfig';
import {
  EXTRA_COMPETITIONS,
  EXTRA_QUESTION_MAP,
  POINTS_PER_HARD_QUIZ_CORRECT,
  POINTS_PER_MEDIUM_QUIZ_CORRECT,
} from '../data/extraCompetitions';
import {
  buildReadingPlan,
  DEFAULT_COMPETITION_END_DATE,
  formatNumber,
  formatReadingRange,
  getChapterKey,
  getDayPlan,
  getDaysBetweenInclusive,
  getTodayDateString,
  GOSPEL_ORDER,
  TOTAL_GOSPEL_CHAPTERS,
} from '../data/readingPlan';
import type {
  AppConfig,
  ChapterRef,
  CompetitionConfig,
  DayPlan,
  ExtraQuizConfigItem,
  GameConfigItem,
  GameId,
  GamesConfig,
  GospelKey,
  Language,
  QuizPointsConfig,
  UserAccount,
} from '../types';

export const MAX_QUESTIONS_PER_QUIZ = 10;
export const POINTS_PER_CHAPTER = 10;
export const POINTS_PER_DAY_COMPLETION = 5;
export const POINTS_PER_QUIZ_CORRECT = 10;
export const POINTS_PER_COMPETITION_CORRECT = 10;
export const POINTS_PER_GAME_WIN = 15;
export const REGISTRATION_BONUS_POINTS = 10;

export function getEffectiveQuizPoints(config?: AppConfig): QuizPointsConfig {
  return {
    gospelQuizPoints:
      Number(config?.quizPoints?.gospelQuizPoints) > 0
        ? Number(config?.quizPoints?.gospelQuizPoints)
        : DEFAULT_QUIZ_POINTS.gospelQuizPoints,
    hardQuizPoints:
      Number(config?.quizPoints?.hardQuizPoints) > 0
        ? Number(config?.quizPoints?.hardQuizPoints)
        : DEFAULT_QUIZ_POINTS.hardQuizPoints,
    competitionQuizPoints:
      Number(config?.quizPoints?.competitionQuizPoints) > 0
        ? Number(config?.quizPoints?.competitionQuizPoints)
        : Number(config?.competition?.pointsPerQuestion) > 0
        ? Number(config?.competition?.pointsPerQuestion)
        : DEFAULT_QUIZ_POINTS.competitionQuizPoints,
  };
}

export function getEffectiveExtraQuizzes(config?: AppConfig): ExtraQuizConfigItem[] {
  if (Array.isArray(config?.extraQuizzes) && config.extraQuizzes.length > 0) {
    return config.extraQuizzes;
  }
  return EXTRA_COMPETITIONS.map((q) => ({
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    enabled: true,
    pointsPerQuestion:
      q.difficulty === 'medium'
        ? POINTS_PER_MEDIUM_QUIZ_CORRECT
        : POINTS_PER_HARD_QUIZ_CORRECT,
    titleAr: q.titleAr,
    titleEn: q.titleEn,
    subtitleAr: q.subtitleAr,
    subtitleEn: q.subtitleEn,
    questions: q.questions,
  }));
}

export function getEffectiveGamesConfig(config?: AppConfig): GamesConfig {
  const baseItems = DEFAULT_GAMES_CONFIG.items;
  const incomingItems = config?.games?.items;
  const mergedMap = new Map<GameId, GameConfigItem>();
  for (const item of baseItems) {
    mergedMap.set(item.id, { ...item });
  }
  if (Array.isArray(incomingItems)) {
    for (const inc of incomingItems) {
      const existing = mergedMap.get(inc.id);
      if (existing) {
        mergedMap.set(inc.id, {
          ...existing,
          ...inc,
          dailyLimit: Math.max(0, Math.min(20, Number(inc.dailyLimit ?? existing.dailyLimit))),
          rewardPoints: Math.max(1, Math.min(100, Number(inc.rewardPoints ?? existing.rewardPoints))),
          targetScore: Math.max(1, Math.min(5000, Number(inc.targetScore ?? existing.targetScore))),
          durationSeconds: Math.max(10, Math.min(300, Number(inc.durationSeconds ?? existing.durationSeconds))),
        });
      }
    }
  }
  return {
    showBeirutVerses: config?.games?.showBeirutVerses !== false,
    items: Array.from(mergedMap.values()),
  };
}

export function getGamePlayKey(gameId: GameId, dateStr = getTodayDateString()): string {
  return `${dateStr}__${gameId}`;
}

export function getGamePlaysToday(
  user: Partial<UserAccount> | null | undefined,
  gameId: GameId,
  dateStr = getTodayDateString()
): number {
  const key = getGamePlayKey(gameId, dateStr);
  const val = user?.dailyGamePlays?.[key];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
}

export interface PointsBreakdown {
  completedChapters: number;
  readingPoints: number;
  chapterQuizCorrectCount: number;
  chapterQuizPoints: number;
  readingWithQuestionsPoints: number;
  extraQuizCorrectCount: number;
  extraQuizPoints: number;
  quizCorrectCount: number;
  quizPoints: number;
  competitionCorrectCount: number;
  competitionPoints: number;
  competitionsTotalPoints: number;
  gameWins: number;
  gamePoints: number;
  bonusPoints: number;
  totalPoints: number;
}

export function calculateUserPointsBreakdown(
  user: Partial<UserAccount>,
  config?: AppConfig
): PointsBreakdown {
  const startDate =
    user.planStartDate || config?.lentStartDate || getTodayDateString();
  const endDate = config?.lentEndDate || DEFAULT_COMPETITION_END_DATE;
  const totalDays = getDaysBetweenInclusive(startDate, endDate);
  const plan = buildReadingPlan(totalDays);

  const completedDaysList = Array.isArray(user.completedDays)
    ? user.completedDays.filter((d) => typeof d === 'number' && d >= 1 && d <= totalDays)
    : [];
  const completedSet = new Set(completedDaysList);

  const completedChapterKeys = new Set<string>();
  for (const d of completedSet) {
    for (const ref of getDayPlan(d, plan).readings) {
      completedChapterKeys.add(getChapterKey(ref.book, ref.chapter));
    }
  }
  for (const [k, passed] of Object.entries(user.passedChapters || {})) {
    if (passed) completedChapterKeys.add(k);
  }

  const completedChapters = Math.min(TOTAL_GOSPEL_CHAPTERS, completedChapterKeys.size);
  const readingPoints =
    completedChapters * POINTS_PER_CHAPTER +
    completedSet.size * POINTS_PER_DAY_COMPLETION;

  const qPtsCfg = getEffectiveQuizPoints(config);
  const extraQuizList = getEffectiveExtraQuizzes(config);
  const extraLookup = new Map<string, { correctIndex: number; pts: number }>();
  for (const eq of extraQuizList) {
    const pts = Number(eq.pointsPerQuestion) > 0 ? Number(eq.pointsPerQuestion) : qPtsCfg.hardQuizPoints;
    for (const q of eq.questions || []) {
      extraLookup.set(q.id, { correctIndex: q.correctIndex, pts });
    }
  }

  let chapterQuizCorrectCount = 0;
  let chapterQuizPoints = 0;
  let extraQuizCorrectCount = 0;
  let extraQuizPoints = 0;
  for (const [key, selectedIdx] of Object.entries(user.quizAnswers || {})) {
    if (typeof selectedIdx !== 'number') continue;
    const override = config?.chapterQuestionOverrides?.[key];
    const chapterQ = override || CHAPTER_QUESTIONS[key];
    if (chapterQ && !override?.disabled && selectedIdx === chapterQ.correctIndex) {
      chapterQuizCorrectCount++;
      chapterQuizPoints += qPtsCfg.gospelQuizPoints;
      continue;
    }
    const extraCustomQ = extraLookup.get(key);
    if (extraCustomQ) {
      if (selectedIdx === extraCustomQ.correctIndex) {
        extraQuizCorrectCount++;
        extraQuizPoints += extraCustomQ.pts;
      }
      continue;
    }
    const extraQ = EXTRA_QUESTION_MAP[key];
    if (extraQ && selectedIdx === extraQ.correctIndex) {
      extraQuizCorrectCount++;
      extraQuizPoints += key.startsWith('gk_m')
        ? POINTS_PER_MEDIUM_QUIZ_CORRECT
        : qPtsCfg.hardQuizPoints;
    }
  }

  const quizCorrectCount = chapterQuizCorrectCount + extraQuizCorrectCount;
  const quizPoints = chapterQuizPoints + extraQuizPoints;

  let competitionCorrectCount = 0;
  for (const q of config?.competition?.questions || []) {
    const selectedIdx = user.competitionAnswers?.[q.id];
    if (typeof selectedIdx === 'number' && selectedIdx === q.correctIndex) {
      competitionCorrectCount++;
    }
  }
  const competitionPoints = competitionCorrectCount * qPtsCfg.competitionQuizPoints;
  const readingWithQuestionsPoints = readingPoints + chapterQuizPoints;
  const competitionsTotalPoints = extraQuizPoints + competitionPoints;

  const gameWins = Math.max(0, Math.min(5000, Math.floor(Number(user.gameWins) || 0)));
  const rawGamePts =
    typeof user.gamePoints === 'number' && Number.isFinite(user.gamePoints)
      ? Math.floor(user.gamePoints)
      : gameWins * POINTS_PER_GAME_WIN;
  const gamePoints = Math.max(0, Math.min(100000, rawGamePts));
  const bonusPoints = Math.max(
    0,
    Math.min(10, Math.floor(Number(user.registrationBonus) || 0))
  );

  const totalPoints = Math.min(
    200000,
    readingPoints + quizPoints + competitionPoints + gamePoints + bonusPoints
  );

  return {
    completedChapters,
    readingPoints,
    chapterQuizCorrectCount,
    chapterQuizPoints,
    readingWithQuestionsPoints,
    extraQuizCorrectCount,
    extraQuizPoints,
    quizCorrectCount,
    quizPoints,
    competitionCorrectCount,
    competitionPoints,
    competitionsTotalPoints,
    gameWins,
    gamePoints,
    bonusPoints,
    totalPoints,
  };
}

export type QuizCategory = 'gospel' | 'general' | 'bible';

export interface QuizQuestionItem {
  id: string;
  source: 'gospel' | 'custom';
  book?: GospelKey;
  chapter?: number;
  day?: number;
  refLabelAr: string;
  refLabelEn: string;
  questionAr: string;
  questionEn: string;
  optionsAr: string[];
  optionsEn: string[];
  correctIndex: number;
  pointsReward: number;
}

export interface DividedQuiz {
  id: string;
  index: number;
  source: 'gospel' | 'custom';
  category: QuizCategory;
  difficulty: 'standard' | 'medium' | 'very_hard';
  pointsPerQuestion: number;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  dayStart: number;
  dayEnd: number;
  hasRemainingChapters: boolean;
  questions: QuizQuestionItem[];
}

export function buildDividedCompetitions(params: {
  readingPlan: DayPlan[];
  lentEndDate: string;
  passedChapters: Record<string, boolean>;
  completedDays: number[];
  competitionConfig?: CompetitionConfig;
  appConfig?: AppConfig;
  lang: Language;
}): {
  remainingDaysCount: number;
  remainingChaptersCount: number;
  quizzes: DividedQuiz[];
} {
  const {
    readingPlan,
    lentEndDate,
    passedChapters,
    completedDays,
    competitionConfig,
    appConfig,
    lang,
  } = params;

  const qPtsCfg = getEffectiveQuizPoints(appConfig);
  const today = getTodayDateString();
  const remainingDaysCount =
    today > lentEndDate ? 0 : getDaysBetweenInclusive(today, lentEndDate);

  const completedDaysSet = new Set(completedDays);
  const completedKeys = new Set<string>();
  for (const d of completedDaysSet) {
    for (const ref of getDayPlan(d, readingPlan).readings) {
      completedKeys.add(getChapterKey(ref.book, ref.chapter));
    }
  }
  for (const [k, passed] of Object.entries(passedChapters)) {
    if (passed) completedKeys.add(k);
  }
  const remainingChaptersCount = Math.max(0, TOTAL_GOSPEL_CHAPTERS - completedKeys.size);

  // Flatten all reading plan chapters with their day number
  const planEntries: { day: number; ref: ChapterRef }[] = [];
  for (const dayPlan of readingPlan) {
    for (const ref of dayPlan.readings) {
      planEntries.push({ day: dayPlan.day, ref });
    }
  }

  // Group into competitions dynamically by days & chapters, strictly <= 10 questions per quiz
  const quizzes: DividedQuiz[] = [];
  let bucket: { day: number; ref: ChapterRef }[] = [];

  const flushBucket = () => {
    if (bucket.length === 0) return;
    const idx = quizzes.length + 1;
    const dayStart = bucket[0].day;
    const dayEnd = bucket[bucket.length - 1].day;
    const refs = bucket.map((b) => b.ref);
    const rangeAr = formatReadingRange(refs, 'ar');
    const rangeEn = formatReadingRange(refs, 'en');
    const hasRemaining = bucket.some(
      (b) => !completedKeys.has(getChapterKey(b.ref.book, b.ref.chapter))
    );

    const questions: QuizQuestionItem[] = bucket
      .map((item) => {
        const key = getChapterKey(item.ref.book, item.ref.chapter);
        const override = appConfig?.chapterQuestionOverrides?.[key];
        if (override?.disabled) return null;
        const q = override || CHAPTER_QUESTIONS[key];
        if (!q) return null;
        const meta = GOSPEL_ORDER.find((g) => g.key === item.ref.book)!;
        return {
          id: key,
          source: 'gospel' as const,
          book: item.ref.book,
          chapter: item.ref.chapter,
          day: item.day,
          refLabelAr: `${meta.shortAr} ${formatNumber(item.ref.chapter, 'ar')}`,
          refLabelEn: `${meta.nameEn} ${item.ref.chapter}`,
          questionAr: q.questionAr,
          questionEn: q.questionEn,
          optionsAr: q.optionsAr,
          optionsEn: q.optionsEn,
          correctIndex: q.correctIndex,
          pointsReward: qPtsCfg.gospelQuizPoints,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (questions.length > 0) {
      const daysLabelAr =
        dayStart === dayEnd
          ? `اليوم ${formatNumber(dayStart, 'ar')}`
          : `الأيام ${formatNumber(dayStart, 'ar')}–${formatNumber(dayEnd, 'ar')}`;
      const daysLabelEn =
        dayStart === dayEnd ? `Day ${dayStart}` : `Days ${dayStart}–${dayEnd}`;

      quizzes.push({
        id: `gospel_quiz_${idx}`,
        index: idx,
        source: 'gospel',
        category: 'gospel',
        difficulty: 'standard',
        pointsPerQuestion: qPtsCfg.gospelQuizPoints,
        titleAr: `مسابقة ${formatNumber(idx, 'ar')}: ${rangeAr}`,
        titleEn: `Quiz ${idx}: ${rangeEn}`,
        subtitleAr: `${daysLabelAr} · ${formatNumber(questions.length, 'ar')} أسئلة من الأصحاحات`,
        subtitleEn: `${daysLabelEn} · ${questions.length} chapter questions`,
        dayStart,
        dayEnd,
        hasRemainingChapters: hasRemaining,
        questions,
      });
    }
    bucket = [];
  };

  let cursor = 0;
  while (cursor < planEntries.length) {
    const currentItem = planEntries[cursor];
    const sameDayEntries: { day: number; ref: ChapterRef }[] = [];
    while (cursor < planEntries.length && planEntries[cursor].day === currentItem.day) {
      sameDayEntries.push(planEntries[cursor]);
      cursor++;
    }

    if (sameDayEntries.length > MAX_QUESTIONS_PER_QUIZ) {
      flushBucket();
      for (let i = 0; i < sameDayEntries.length; i += MAX_QUESTIONS_PER_QUIZ) {
        bucket = sameDayEntries.slice(i, i + MAX_QUESTIONS_PER_QUIZ);
        flushBucket();
      }
      continue;
    }

    if (bucket.length + sameDayEntries.length > MAX_QUESTIONS_PER_QUIZ) {
      flushBucket();
    }
    bucket.push(...sameDayEntries);
  }
  flushBucket();

  // Custom Servant/Admin competition questions, chunked <= 10 questions per quiz
  if (competitionConfig?.enabled && (competitionConfig.questions || []).length > 0) {
    const validCustom = competitionConfig.questions.filter(
      (q) => (q.questionAr && q.questionAr.trim()) || (q.questionEn && q.questionEn.trim())
    );
    for (let i = 0; i < validCustom.length; i += MAX_QUESTIONS_PER_QUIZ) {
      const chunk = validCustom.slice(i, i + MAX_QUESTIONS_PER_QUIZ);
      const idx = quizzes.length + 1;
      const partNum = Math.floor(i / MAX_QUESTIONS_PER_QUIZ) + 1;
      const customBaseTitleAr = competitionConfig.titleAr || 'مسابقة الخدام';
      const customBaseTitleEn = competitionConfig.titleEn || 'Fellowship Competition';
      quizzes.push({
        id: `custom_quiz_${partNum}`,
        index: idx,
        source: 'custom',
        category: 'gospel',
        difficulty: 'standard',
        pointsPerQuestion: qPtsCfg.competitionQuizPoints,
        titleAr:
          validCustom.length > MAX_QUESTIONS_PER_QUIZ
            ? `${customBaseTitleAr} (جزء ${formatNumber(partNum, 'ar')})`
            : customBaseTitleAr,
        titleEn:
          validCustom.length > MAX_QUESTIONS_PER_QUIZ
            ? `${customBaseTitleEn} (Part ${partNum})`
            : customBaseTitleEn,
        subtitleAr: `${formatNumber(chunk.length, 'ar')} أسئلة من الخدام`,
        subtitleEn: `${chunk.length} servant questions`,
        dayStart: 1,
        dayEnd: readingPlan.length,
        hasRemainingChapters: true,
        questions: chunk.map((q) => ({
          id: q.id,
          source: 'custom' as const,
          refLabelAr: lang === 'ar' ? 'مسابقة الخدام' : 'Fellowship',
          refLabelEn: 'Fellowship',
          questionAr: q.questionAr,
          questionEn: q.questionEn,
          optionsAr: q.optionsAr,
          optionsEn: q.optionsEn,
          correctIndex: q.correctIndex,
          pointsReward: qPtsCfg.competitionQuizPoints,
        })),
      });
    }
  }

  // General Knowledge & General Bible Competitions (editable by Servants!)
  const extraQuizzes = getEffectiveExtraQuizzes(appConfig);
  for (const extra of extraQuizzes) {
    if (extra.enabled === false) continue;
    const validQuestions = (extra.questions || [])
      .filter((q) => (q.questionAr && q.questionAr.trim()) || (q.questionEn && q.questionEn.trim()))
      .slice(0, MAX_QUESTIONS_PER_QUIZ);
    if (validQuestions.length === 0) continue;

    const idx = quizzes.length + 1;
    const perQuestionPts =
      Number(extra.pointsPerQuestion) > 0
        ? Number(extra.pointsPerQuestion)
        : qPtsCfg.hardQuizPoints;

    quizzes.push({
      id: extra.id,
      index: idx,
      source: 'gospel', // Stored in user.quizAnswers map
      category: extra.category,
      difficulty: extra.difficulty,
      pointsPerQuestion: perQuestionPts,
      titleAr: extra.titleAr,
      titleEn: extra.titleEn,
      subtitleAr: extra.subtitleAr,
      subtitleEn: extra.subtitleEn,
      dayStart: 1,
      dayEnd: readingPlan.length,
      hasRemainingChapters: true,
      questions: validQuestions.map((q) => ({
        id: q.id,
        source: 'gospel' as const,
        refLabelAr:
          extra.category === 'general'
            ? extra.difficulty === 'very_hard'
              ? 'معلومات عامة · صعب جداً جداً'
              : extra.difficulty === 'medium'
              ? 'معلومات عامة · متوسط'
              : 'معلومات عامة'
            : extra.difficulty === 'very_hard'
            ? 'الكتاب المقدس · صعب جداً جداً'
            : extra.difficulty === 'medium'
            ? 'الكتاب المقدس · متوسط'
            : 'الكتاب المقدس',
        refLabelEn:
          extra.category === 'general'
            ? extra.difficulty === 'very_hard'
              ? 'General Knowledge · Ultra Hard'
              : extra.difficulty === 'medium'
              ? 'General Knowledge · Medium'
              : 'General Knowledge'
            : extra.difficulty === 'very_hard'
            ? 'Bible Trivia · Ultra Hard'
            : extra.difficulty === 'medium'
            ? 'Bible Trivia · Medium'
            : 'Bible Trivia',
        questionAr: q.questionAr,
        questionEn: q.questionEn,
        optionsAr: q.optionsAr,
        optionsEn: q.optionsEn,
        correctIndex: q.correctIndex,
        pointsReward: perQuestionPts,
      })),
    });
  }

  return {
    remainingDaysCount,
    remainingChaptersCount,
    quizzes,
  };
}
