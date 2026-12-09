export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';
export type GospelKey = 'matthew' | 'mark' | 'luke' | 'john';
export type HeroIconKey = 'heart' | 'cross' | 'star' | 'flame' | 'book' | 'sun';
export type RadiusPreset = 'sharp' | 'soft' | 'rounded';
export type CardStylePreset = 'bordered' | 'elevated' | 'flat';
export type HeroIconSize = 'sm' | 'md' | 'lg';
export type ProgressStyle = 'journey' | 'heart';
export type FontPreset = 'cairo' | 'tajawal' | 'almarai' | 'amiri' | 'rubik';

export interface GospelBook {
  nameAr: string;
  shortAr: string;
  nameEn: string;
  chapters: string[][];
}

export type GospelsDataset = Record<GospelKey, GospelBook>;

export interface ChapterRef {
  book: GospelKey;
  chapter: number; // 1-indexed
}

export interface ChapterQuestion {
  questionAr: string;
  optionsAr: string[];
  questionEn: string;
  optionsEn: string[];
  correctIndex: number;
}

export interface DayPlan {
  day: number; // 1..43
  week: number; // 1..7
  readings: ChapterRef[];
}

export interface FatherQuote {
  day: number; // 1..43
  textAr: string;
  textEn: string;
  saintAr: string;
  saintEn: string;
}

export interface WeeklyPractice {
  id: string;
  week: number; // 1..7
  textAr: string;
  textEn: string;
}

export interface CopyFields {
  familyName: string;
  heroTitle: string;
  heroSubtitle: string;
  heartProgressCaption: string;
  pwaTitle: string;
  pwaDesc: string;
  pwaInstallBtn: string;
  progressTitle: string;
  streakTitle: string;
  streakLabel: string;
  completedDaysLabel: string;
  gospelSectionTitle: string;
  gospelEditionLabel: string;
  markReadBtn: string;
  markReadDoneBtn: string;
  quoteSectionTitle: string;
  practicesSectionTitle: string;
  encouragementMsg: string;
  authWelcomeTitle: string;
  authWelcomeSubtitle: string;
}

export interface CustomCopy {
  ar: CopyFields;
  en: CopyFields;
}

export type ParticipantRole = 'member' | 'servant';

export type PageSectionId = 'hero' | 'progress' | 'gospels' | 'quotePractices' | 'competition';
export type HeroLogoPosition = 'side' | 'top' | 'banner';
export type HeroArrangement = 'welcome-first' | 'journey-first';
export type LogoShape = 'rounded' | 'circle' | 'square';
export type CardsArrangement = 'two-column' | 'stacked' | 'compact';

export interface LayoutSettings {
  heroLogoPosition: HeroLogoPosition;
  heroArrangement: HeroArrangement;
  logoShape: LogoShape;
  logoSize: HeroIconSize;
  cardsArrangement: CardsArrangement;
}

export interface ElementColorsConfig {
  headerBg?: string;
  headerText?: string;
  heroBg?: string;
  heroNameColor?: string;
  heroSubtitleColor?: string;
  progressBg?: string;
  progressText?: string;
  progressBarColor?: string;
  readerBg?: string;
  readerText?: string;
  quoteBg?: string;
  quoteText?: string;
  practicesBg?: string;
  practicesText?: string;
  competitionBg?: string;
  competitionText?: string;
  footerBg?: string;
  footerText?: string;
}

export interface CompetitionQuestion {
  id: string;
  questionAr: string;
  questionEn: string;
  optionsAr: string[];
  optionsEn: string[];
  correctIndex: number;
}

export interface CompetitionConfig {
  enabled: boolean;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  rewardAr?: string;
  rewardEn?: string;
  pointsPerQuestion?: number;
  questions: CompetitionQuestion[];
}

export type GameId = 'star_catcher' | 'shepherd_runner' | 'nativity_memory';

export interface GameConfigItem {
  id: GameId;
  enabled: boolean;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  dailyLimit: number; // default 1 play per day per game
  rewardPoints: number; // leaderboard points on win
  targetScore: number; // target points or pairs to win
  durationSeconds: number;
}

export interface GamesConfig {
  showBeirutVerses: boolean;
  items: GameConfigItem[];
}

export interface ExtraQuizConfigItem {
  id: string;
  category: 'general' | 'bible';
  difficulty: 'standard' | 'medium' | 'very_hard';
  enabled: boolean;
  pointsPerQuestion: number;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  questions: CompetitionQuestion[];
}

export interface ChapterQuestionOverride {
  questionAr: string;
  optionsAr: string[];
  questionEn: string;
  optionsEn: string[];
  correctIndex: number;
  disabled?: boolean;
}

export interface QuizPointsConfig {
  gospelQuizPoints: number;
  hardQuizPoints: number;
  competitionQuizPoints: number;
}

export type NotificationTargetType = 'all' | 'user';
export type NotificationTone = 'info' | 'warning' | 'celebration';

export interface AppNotification {
  id: string;
  targetType: NotificationTargetType;
  targetUserId?: string;
  targetUserCloudId?: string;
  targetUserName?: string;
  titleAr: string;
  titleEn?: string;
  messageAr: string;
  messageEn?: string;
  tone: NotificationTone;
  senderName: string;
  createdAt: number;
}

export interface AppConfig {
  logoDataUrl: string | null;
  accentColor: string;
  lightCanvasColor: string;
  darkCanvasColor: string;
  lightTextColor?: string;
  darkTextColor?: string;
  fontPreset?: FontPreset;
  radiusPreset: RadiusPreset;
  cardStyle: CardStylePreset;
  heroIcon: HeroIconKey;
  heroIconSize: HeroIconSize;
  progressStyle?: ProgressStyle;
  sectionOrder?: PageSectionId[];
  layoutSettings?: LayoutSettings;
  elementColors?: ElementColorsConfig;
  journeyMigrated?: boolean;
  updatedAt?: number;
  lentStartDate: string; // YYYY-MM-DD (default 2026-11-25)
  lentEndDate: string; // YYYY-MM-DD (default 2027-01-06)
  startNov25Migrated?: boolean;
  sequentialLock: boolean;
  dailyCalendarLock?: boolean;
  christmasTheme?: boolean;
  adminPinEnabled: boolean;
  adminPin: string;
  pin2027Migrated?: boolean;
  copy: CustomCopy;
  quotes: FatherQuote[];
  practices: WeeklyPractice[];
  competition?: CompetitionConfig;
  games?: GamesConfig;
  extraQuizzes?: ExtraQuizConfigItem[];
  medGkMigrated?: boolean;
  onePointPerQuizMigrated?: boolean;
  chapterQuestionOverrides?: Record<string, ChapterQuestionOverride>;
  quizPoints?: QuizPointsConfig;
  notifications?: AppNotification[];
}

export interface UserAccount {
  id: string;
  cloudId?: string;
  fullName: string;
  pin: string; // 4-digit ASCII string (local session convenience)
  pinHash?: string; // SHA-256 hex hash stored in Firestore
  role?: ParticipantRole;
  currentDay: number;
  completedDays: number[];
  passedChapters?: Record<string, boolean>;
  checkedPractices: Record<string, boolean>;
  competitionAnswers?: Record<string, number>;
  quizAnswers?: Record<string, number>;
  dailyGamePlays?: Record<string, number>;
  gameWins?: number;
  gamePoints?: number;
  registrationBonus?: number;
  points?: number;
  readerFontSize: number;
  planStartDate?: string; // YYYY-MM-DD when user joined
  createdAt: string;
  updatedAt?: number;
  deleted?: boolean;
  deletedAt?: number;
  deletedBy?: string;
}

export interface AppState {
  lang: Language;
  theme: ThemeMode;
  activeUserId: string | null;
  users: Record<string, UserAccount>;
  pwaBannerDismissed: boolean;
  config: AppConfig;
}
