import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { pickRandomBeirutVerse, type BeirutBibleVerse } from '../data/beirutVerses';
import { formatNumber } from '../data/readingPlan';
import type { GameConfigItem, Language } from '../types';
import { BeirutVerseCard } from './BeirutVerseCard';

interface NativityMemoryGameProps {
  lang: Language;
  totalWins: number;
  gameConfig: GameConfigItem;
  playsToday: number;
  showBeirutVerses: boolean;
  onConsumePlay: () => boolean;
  onWinRound: (bonusPoints: number) => void;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'WON' | 'LOST';

interface CardSymbol {
  key: string;
  labelAr: string;
  labelEn: string;
  colorClass: string;
  renderIcon: () => React.ReactNode;
}

interface MemoryCard {
  uid: number;
  symbolKey: string;
  flipped: boolean;
  matched: boolean;
}

const SYMBOLS: CardSymbol[] = [
  {
    key: 'star',
    labelAr: 'نجمة',
    labelEn: 'Star',
    colorClass: 'text-amber-400',
    renderIcon: () => <Star className="w-6 h-6 fill-current" />,
  },
  {
    key: 'gospel',
    labelAr: 'الإنجيل',
    labelEn: 'Gospel',
    colorClass: 'text-rose-400',
    renderIcon: () => <BookOpen className="w-6 h-6" />,
  },
  {
    key: 'candle',
    labelAr: 'شمعة',
    labelEn: 'Candle',
    colorClass: 'text-orange-400',
    renderIcon: () => <Flame className="w-6 h-6 fill-current" />,
  },
  {
    key: 'heart',
    labelAr: 'محبة',
    labelEn: 'Love',
    colorClass: 'text-red-400',
    renderIcon: () => <Heart className="w-6 h-6 fill-current" />,
  },
  {
    key: 'crown',
    labelAr: 'المذود',
    labelEn: 'Manger',
    colorClass: 'text-yellow-300',
    renderIcon: () => <Crown className="w-6 h-6" />,
  },
  {
    key: 'harp',
    labelAr: 'تسبحة',
    labelEn: 'Hymn',
    colorClass: 'text-sky-400',
    renderIcon: () => <Music className="w-6 h-6" />,
  },
  {
    key: 'sun',
    labelAr: 'النور',
    labelEn: 'Light',
    colorClass: 'text-amber-300',
    renderIcon: () => <Sun className="w-6 h-6" />,
  },
  {
    key: 'sparkle',
    labelAr: 'فرح',
    labelEn: 'Joy',
    colorClass: 'text-emerald-400',
    renderIcon: () => <Sparkles className="w-6 h-6" />,
  },
];

function createShuffledDeck(pairsCount: number): MemoryCard[] {
  const chosen = SYMBOLS.slice(0, Math.max(2, Math.min(8, pairsCount)));
  const doubled = [...chosen, ...chosen];
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((sym, idx) => ({
    uid: idx,
    symbolKey: sym.key,
    flipped: false,
    matched: false,
  }));
}

export const NativityMemoryGame: React.FC<NativityMemoryGameProps> = ({
  lang,
  totalWins,
  gameConfig,
  playsToday,
  showBeirutVerses,
  onConsumePlay,
  onWinRound,
}) => {
  const targetPairs = Math.max(4, Math.min(8, gameConfig.targetScore || 8));
  const roundSeconds = Math.max(15, gameConfig.durationSeconds || 45);
  const rewardPoints = Math.max(1, gameConfig.rewardPoints || 15);
  const dailyLimit = Math.max(0, gameConfig.dailyLimit ?? 1);
  const limitReached = dailyLimit === 0 || playsToday >= dailyLimit;

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [cards, setCards] = useState<MemoryCard[]>(() => createShuffledDeck(targetPairs));
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [moves, setMoves] = useState(0);
  const [timeLeft, setTimeLeft] = useState(roundSeconds);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [resultVerse, setResultVerse] = useState<BeirutBibleVerse | null>(null);

  const lockBoardRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);
  const toneTimersRef = useRef<number[]>([]);
  const timeLeftRef = useRef(roundSeconds);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onWinRef = useRef(onWinRound);
  onWinRef.current = onWinRound;
  const rewardPointsRef = useRef(rewardPoints);
  rewardPointsRef.current = rewardPoints;

  useEffect(() => {
    if (gameState === 'TITLE_MENU') {
      setTimeLeft(roundSeconds);
      timeLeftRef.current = roundSeconds;
      setCards(createShuffledDeck(targetPairs));
    }
  }, [gameState, roundSeconds, targetPairs]);

  const playTone = useCallback((freq: number, duration = 0.08, type: OscillatorType = 'sine') => {
    if (!soundEnabledRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Ignore Web Audio errors
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    for (const id of toneTimersRef.current) {
      window.clearTimeout(id);
    }
    toneTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const startGame = useCallback(() => {
    if (dailyLimit === 0 || playsToday >= dailyLimit) return;
    const allowed = onConsumePlay();
    if (!allowed) return;

    clearTimers();
    lockBoardRef.current = false;
    timeLeftRef.current = roundSeconds;
    setCards(createShuffledDeck(targetPairs));
    setSelectedIndices([]);
    setMatchedPairs(0);
    setMoves(0);
    setTimeLeft(roundSeconds);
    setResultVerse(null);
    setGameState('PLAYING');

    timerRef.current = window.setInterval(() => {
      const next = timeLeftRef.current - 1;
      if (next <= 0) {
        timeLeftRef.current = 0;
        clearTimers();
        setTimeLeft(0);
        setResultVerse((v) => pickRandomBeirutVerse('loss', v?.id));
        setGameState('LOST');
        playTone(170, 0.22, 'sine');
        return;
      }
      timeLeftRef.current = next;
      setTimeLeft(next);
    }, 1000);
  }, [clearTimers, dailyLimit, onConsumePlay, playTone, playsToday, roundSeconds, targetPairs]);

  const handleCardClick = (idx: number) => {
    if (gameState !== 'PLAYING' || lockBoardRef.current) return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;

    playTone(520, 0.05, 'triangle');
    const nextCards = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    setCards(nextCards);

    if (selectedIndices.length === 0) {
      setSelectedIndices([idx]);
      return;
    }

    const firstIdx = selectedIndices[0];
    setSelectedIndices([]);
    setMoves((m) => m + 1);

    if (nextCards[firstIdx].symbolKey === nextCards[idx].symbolKey) {
      // Match!
      const matchedDeck = nextCards.map((c, i) =>
        i === firstIdx || i === idx ? { ...c, matched: true } : c
      );
      setCards(matchedDeck);
      const nextMatches = matchedPairs + 1;
      setMatchedPairs(nextMatches);
      playTone(783.99, 0.1, 'sine');

      if (nextMatches >= targetPairs) {
        clearTimers();
        setResultVerse((v) => pickRandomBeirutVerse('win', v?.id));
        setGameState('WON');
        playTone(523.25, 0.09, 'triangle');
        toneTimersRef.current = [
          window.setTimeout(() => playTone(659.25, 0.09, 'triangle'), 90),
          window.setTimeout(() => playTone(783.99, 0.16, 'triangle'), 180),
        ];
        onWinRef.current(rewardPointsRef.current);
      }
    } else {
      // Mismatch: flip back after 620ms
      lockBoardRef.current = true;
      playTone(240, 0.09, 'sine');
      mismatchTimerRef.current = window.setTimeout(() => {
        setCards((curr) =>
          curr.map((c, i) =>
            i === firstIdx || i === idx ? { ...c, flipped: false } : c
          )
        );
        lockBoardRef.current = false;
      }, 620);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact HUD */}
      <div className="app-card border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
        <div className="flex items-center gap-3">
          <span className="text-amber-600 dark:text-amber-400">
            {lang === 'ar'
              ? `الأزواج: ${formatNumber(matchedPairs, 'ar')} / ${formatNumber(targetPairs, 'ar')}`
              : `Pairs: ${matchedPairs} / ${targetPairs}`}
          </span>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-stone-700 dark:text-stone-200">
            {lang === 'ar' ? `${formatNumber(timeLeft, 'ar')} ث` : `${timeLeft}s`}
          </span>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-stone-500 dark:text-stone-400">
            {lang === 'ar' ? `${formatNumber(moves, 'ar')} حركة` : `${moves} moves`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          aria-label={soundEnabled ? 'Mute game audio' : 'Unmute game audio'}
          className="w-8 h-8 rounded-lg flex items-center justify-center border border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:text-[var(--accent)] cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* 4x4 Puzzle Board */}
      <div className="relative mx-auto w-full max-w-[340px] min-h-[340px] app-card overflow-hidden border border-stone-200 dark:border-white/15 bg-slate-900 p-3 shadow-lg flex items-center justify-center">
        <div className="grid grid-cols-4 gap-2 w-full">
          {cards.map((card, idx) => {
            const sym = SYMBOLS.find((s) => s.key === card.symbolKey) || SYMBOLS[0];
            const isRevealed = card.flipped || card.matched;
            return (
              <button
                key={card.uid}
                type="button"
                disabled={gameState !== 'PLAYING' || isRevealed}
                onClick={() => handleCardClick(idx)}
                aria-label={
                  isRevealed
                    ? lang === 'ar'
                      ? sym.labelAr
                      : sym.labelEn
                    : lang === 'ar'
                    ? 'بطاقة مقلوبة'
                    : 'Hidden card'
                }
                className={`aspect-square min-h-[64px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all duration-200 cursor-pointer select-none ${
                  card.matched
                    ? 'bg-emerald-950/70 border-emerald-400/60 scale-95'
                    : isRevealed
                    ? 'bg-slate-800 border-amber-400/70'
                    : 'bg-gradient-to-br from-slate-800 to-indigo-950 border-white/15 hover:border-amber-400/60 active:scale-95'
                }`}
              >
                {isRevealed ? (
                  <>
                    <span className={sym.colorClass}>{sym.renderIcon()}</span>
                    <span className="text-[9px] font-bold text-slate-200 leading-none">
                      {lang === 'ar' ? sym.labelAr : sym.labelEn}
                    </span>
                  </>
                ) : (
                  <Star className="w-4 h-4 text-amber-400/35" />
                )}
              </button>
            );
          })}
        </div>

        {/* Overlay States */}
        {gameState !== 'PLAYING' && (
          <div className="absolute inset-0 bg-slate-950/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3 overflow-y-auto">
            {gameState === 'TITLE_MENU' && (
              <>
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-white">
                    {lang === 'ar' ? gameConfig.titleAr : gameConfig.titleEn}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lang === 'ar' ? gameConfig.descriptionAr : gameConfig.descriptionEn}
                  </p>
                  <p className="text-[11px] font-bold text-amber-300 tabular-nums">
                    {lang === 'ar'
                      ? `الهدف: ${formatNumber(targetPairs, 'ar')} أزواج في ${formatNumber(roundSeconds, 'ar')} ث · الجائزة +${formatNumber(rewardPoints, 'ar')} نقطة`
                      : `Goal: ${targetPairs} pairs in ${roundSeconds}s · Reward +${rewardPoints} pts`}
                  </p>
                </div>

                {limitReached ? (
                  <div className="w-full rounded-xl border border-amber-400/35 bg-amber-950/50 p-3 space-y-1 text-xs text-amber-100">
                    <div className="flex items-center justify-center gap-1.5 font-extrabold text-amber-300">
                      <Clock className="w-4 h-4" />
                      <span>
                        {dailyLimit === 0
                          ? lang === 'ar'
                            ? 'اللعبة موقوفة مؤقتاً من الخدام'
                            : 'Game paused by servants'
                          : lang === 'ar'
                          ? 'لعبت محاولتك اليوم في هذه اللعبة!'
                          : 'Daily limit reached for this game!'}
                      </span>
                    </div>
                    {dailyLimit > 0 && (
                      <p className="text-[11px] text-amber-200/85">
                        {lang === 'ar'
                          ? `الحد المسموح: ${formatNumber(dailyLimit, 'ar')} مرة في اليوم · جرّب الألعاب الأخرى أو عد غداً!`
                          : `Limit: ${dailyLimit} play/day · Try another game today or return tomorrow!`}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[44px] px-6 py-2.5 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{lang === 'ar' ? 'ابدأ التحدي' : 'Start Puzzle'}</span>
                  </button>
                )}
              </>
            )}

            {gameState === 'WON' && (
              <>
                <div className="flex items-center gap-2 text-emerald-300">
                  <Trophy className="w-5 h-5" />
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? 'أحسنت! ذاكرة قوية 🎉' : 'Well Done! All Matched 🎉'}
                  </h3>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {lang === 'ar'
                    ? `أنهيت التحدي في ${formatNumber(moves, 'ar')} حركة وتم إضافة +${formatNumber(rewardPoints, 'ar')} نقطة لترتيبك!`
                    : `Finished in ${moves} moves and earned +${rewardPoints} Leaderboard points!`}
                </p>

                {showBeirutVerses && resultVerse && (
                  <BeirutVerseCard verse={resultVerse} outcome="win" lang={lang} />
                )}

                {limitReached ? (
                  <p className="text-[11px] font-bold text-amber-300">
                    {lang === 'ar'
                      ? `اكتملت محاولات اليوم (${formatNumber(playsToday, 'ar')}/${formatNumber(dailyLimit, 'ar')}) · جرّب الألعاب الأخرى!`
                      : `Today's plays used (${playsToday}/${dailyLimit}) · Try another game!`}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[40px] px-5 py-2 app-control bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'العب تاني' : 'Play Again'}</span>
                  </button>
                )}
              </>
            )}

            {gameState === 'LOST' && (
              <>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-rose-300">
                    {lang === 'ar' ? 'انتهى الوقت!' : 'Time’s Up!'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {lang === 'ar'
                      ? `طابقت ${formatNumber(matchedPairs, 'ar')} من ${formatNumber(targetPairs, 'ar')} أزواج.`
                      : `Matched ${matchedPairs} of ${targetPairs} pairs.`}
                  </p>
                </div>

                {showBeirutVerses && resultVerse && (
                  <BeirutVerseCard verse={resultVerse} outcome="loss" lang={lang} />
                )}

                {limitReached ? (
                  <p className="text-[11px] font-bold text-amber-300">
                    {lang === 'ar'
                      ? `اكتملت محاولات اليوم (${formatNumber(playsToday, 'ar')}/${formatNumber(dailyLimit, 'ar')}) · جرّب لعبة أخرى اليوم أو عد غداً!`
                      : `Today's plays used (${playsToday}/${dailyLimit}) · Try another game or return tomorrow!`}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[40px] px-5 py-2 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'حاول تاني' : 'Play Again'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <p className="text-center text-xs text-stone-500 dark:text-stone-400 tabular-nums">
        {lang === 'ar'
          ? `محاولات اليوم: ${formatNumber(playsToday, 'ar')}/${formatNumber(dailyLimit, 'ar')} · إجمالي الفوز: ${formatNumber(totalWins, 'ar')}`
          : `Today's plays: ${playsToday}/${dailyLimit} · Total wins: ${totalWins}`}
      </p>
    </div>
  );
};
