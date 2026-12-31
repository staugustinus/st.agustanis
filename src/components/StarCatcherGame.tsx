import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Gamepad2,
  Heart,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { pickRandomBeirutVerse, type BeirutBibleVerse } from '../data/beirutVerses';
import { formatNumber } from '../data/readingPlan';
import type { GameConfigItem, Language, ThemeMode } from '../types';
import { BeirutVerseCard } from './BeirutVerseCard';

interface StarCatcherGameProps {
  lang: Language;
  theme: ThemeMode;
  totalWins: number;
  gameConfig: GameConfigItem;
  playsToday: number;
  showBeirutVerses: boolean;
  onConsumePlay: () => boolean;
  onWinRound: (bonusPoints: number) => void;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'WON' | 'LOST';

interface FallingItem {
  id: number;
  x: number;
  y: number;
  vy: number;
  kind: 'star' | 'scroll' | 'cloud';
  radius: number;
  rot: number;
}

const CANVAS_W = 340;
const CANVAS_H = 340;

export const StarCatcherGame: React.FC<StarCatcherGameProps> = ({
  lang,
  theme,
  totalWins,
  gameConfig,
  playsToday,
  showBeirutVerses,
  onConsumePlay,
  onWinRound,
}) => {
  const targetScore = Math.max(20, gameConfig.targetScore || 100);
  const roundSeconds = Math.max(10, gameConfig.durationSeconds || 30);
  const rewardPoints = Math.max(1, gameConfig.rewardPoints || 15);
  const dailyLimit = Math.max(0, gameConfig.dailyLimit ?? 1);
  const limitReached = dailyLimit === 0 || playsToday >= dailyLimit;

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(roundSeconds);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [resultVerse, setResultVerse] = useState<BeirutBibleVerse | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const playerXRef = useRef<number>(CANVAS_W / 2);
  const itemsRef = useRef<FallingItem[]>([]);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const timeRef = useRef(roundSeconds);
  const lastDisplayedTimeRef = useRef(roundSeconds);
  const toneTimersRef = useRef<number[]>([]);
  const spawnAccumRef = useRef(0);
  const nextIdRef = useRef(1);
  const gameStateRef = useRef<GameState>('TITLE_MENU');
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (gameState === 'TITLE_MENU') {
      setTimeLeft(roundSeconds);
      timeRef.current = roundSeconds;
      lastDisplayedTimeRef.current = roundSeconds;
    }
  }, [gameState, roundSeconds]);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onWinRef = useRef(onWinRound);
  onWinRef.current = onWinRound;
  const rewardPointsRef = useRef(rewardPoints);
  rewardPointsRef.current = rewardPoints;
  const targetScoreRef = useRef(targetScore);
  targetScoreRef.current = targetScore;

  const playTone = useCallback((freq: number, duration = 0.09, type: OscillatorType = 'sine') => {
    if (!soundEnabledRef.current) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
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
      // Ignore Web Audio errors on restricted devices
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    for (const id of toneTimersRef.current) {
      window.clearTimeout(id);
    }
    toneTimersRef.current = [];
  }, []);

  const drawScene = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      if (theme === 'dark') {
        grad.addColorStop(0, '#0F172A');
        grad.addColorStop(1, '#1E1B4B');
      } else {
        grad.addColorStop(0, '#1E293B');
        grad.addColorStop(1, '#312E81');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let i = 0; i < 16; i++) {
        const bx = ((i * 73 + 19) % (CANVAS_W - 20)) + 10;
        const by = ((i * 47 + 13) % (CANVAS_H - 90)) + 12;
        ctx.beginPath();
        ctx.arc(bx, by, (i % 2) + 1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(CANVAS_W / 2, CANVAS_H + 14, CANVAS_W * 0.72, 46, 0, Math.PI, 0, true);
      ctx.fill();

      for (const item of itemsRef.current) {
        ctx.save();
        ctx.translate(item.x, item.y);
        ctx.rotate(item.rot);
        if (item.kind === 'star') {
          ctx.fillStyle = '#FBBF24';
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let p = 0; p < 8; p++) {
            const r = p % 2 === 0 ? 13 : 5.5;
            const ang = (p * Math.PI) / 4;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (item.kind === 'scroll') {
          ctx.fillStyle = '#DC2626';
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(-10, -12, 20, 24, 4);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(0, 6);
          ctx.moveTo(-4.5, -1.5);
          ctx.lineTo(4.5, -1.5);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(-6, 2, 8, 0, Math.PI * 2);
          ctx.arc(6, 2, 8, 0, Math.PI * 2);
          ctx.arc(0, -4, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FCA5A5';
          ctx.beginPath();
          ctx.moveTo(1, -3);
          ctx.lineTo(-3, 2);
          ctx.lineTo(0, 2);
          ctx.lineTo(-2, 7);
          ctx.lineTo(4, 0.5);
          ctx.lineTo(1, 0.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      const px = playerXRef.current;
      const py = CANVAS_H - 34;
      ctx.save();
      ctx.translate(px, py);

      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-24, -6);
      ctx.lineTo(24, -6);
      ctx.lineTo(18, 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -12, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5D6C3';
      ctx.beginPath();
      ctx.ellipse(-11, -13, 4.5, 2.5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(11, -13, 4.5, 2.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCE9DC';
      ctx.beginPath();
      ctx.arc(0, -11, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(-2.7, -12, 1.3, 0, Math.PI * 2);
      ctx.arc(2.7, -12, 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },
    [theme]
  );

  const startGame = useCallback(() => {
    if (dailyLimit === 0 || playsToday >= dailyLimit) return;
    const allowed = onConsumePlay();
    if (!allowed) return;

    stopLoop();
    playerXRef.current = CANVAS_W / 2;
    itemsRef.current = [];
    scoreRef.current = 0;
    livesRef.current = 3;
    timeRef.current = roundSeconds;
    lastDisplayedTimeRef.current = roundSeconds;
    spawnAccumRef.current = 0;
    gameStateRef.current = 'PLAYING';
    setScore(0);
    setLives(3);
    setTimeLeft(roundSeconds);
    setResultVerse(null);
    setGameState('PLAYING');

    let lastTs = performance.now();

    const tick = (now: number) => {
      if (gameStateRef.current !== 'PLAYING') return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      timeRef.current = Math.max(0, timeRef.current - dt);
      const ceilSec = Math.ceil(timeRef.current);
      if (ceilSec !== lastDisplayedTimeRef.current) {
        lastDisplayedTimeRef.current = ceilSec;
        setTimeLeft(ceilSec);
      }

      const moveSpeed = 270;
      if (keysRef.current.left) {
        playerXRef.current = Math.max(28, playerXRef.current - moveSpeed * dt);
      }
      if (keysRef.current.right) {
        playerXRef.current = Math.min(CANVAS_W - 28, playerXRef.current + moveSpeed * dt);
      }

      spawnAccumRef.current += dt;
      if (spawnAccumRef.current >= 0.46) {
        spawnAccumRef.current = 0;
        const r = Math.random();
        const kind: FallingItem['kind'] =
          r < 0.56 ? 'star' : r < 0.75 ? 'scroll' : 'cloud';
        itemsRef.current.push({
          id: nextIdRef.current++,
          x: 24 + Math.random() * (CANVAS_W - 48),
          y: -18,
          vy: kind === 'cloud' ? 145 + Math.random() * 65 : 130 + Math.random() * 65,
          kind,
          radius: 15,
          rot: 0,
        });
      }

      const catchY = CANVAS_H - 36;
      const nextItems: FallingItem[] = [];
      let roundEnded: 'WON' | 'LOST' | null = null;

      for (const item of itemsRef.current) {
        item.y += item.vy * dt;
        item.rot += (item.kind === 'cloud' ? 0.4 : 1.2) * dt;

        const hitX = Math.abs(item.x - playerXRef.current) < 30;
        const hitY = Math.abs(item.y - catchY) < 22;

        if (hitX && hitY) {
          if (item.kind === 'star') {
            scoreRef.current += 10;
            setScore(scoreRef.current);
            playTone(660, 0.08, 'triangle');
          } else if (item.kind === 'scroll') {
            scoreRef.current += 20;
            setScore(scoreRef.current);
            playTone(880, 0.11, 'sine');
          } else {
            livesRef.current = Math.max(0, livesRef.current - 1);
            setLives(livesRef.current);
            playTone(210, 0.14, 'sawtooth');
          }

          if (scoreRef.current >= targetScoreRef.current) {
            roundEnded = 'WON';
          } else if (livesRef.current <= 0) {
            roundEnded = 'LOST';
          }
          continue;
        }

        if (item.y < CANVAS_H + 24) {
          nextItems.push(item);
        }
      }

      itemsRef.current = nextItems;

      if (!roundEnded && timeRef.current <= 0) {
        roundEnded = scoreRef.current >= targetScoreRef.current ? 'WON' : 'LOST';
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        drawScene(ctx);
      }

      if (roundEnded === 'WON') {
        gameStateRef.current = 'WON';
        setResultVerse((prev) => pickRandomBeirutVerse('win', prev?.id));
        setGameState('WON');
        stopLoop();
        playTone(523.25, 0.09, 'triangle');
        toneTimersRef.current = [
          window.setTimeout(() => playTone(659.25, 0.09, 'triangle'), 90),
          window.setTimeout(() => playTone(783.99, 0.16, 'triangle'), 180),
        ];
        onWinRef.current(rewardPointsRef.current);
        return;
      }

      if (roundEnded === 'LOST') {
        gameStateRef.current = 'LOST';
        setResultVerse((prev) => pickRandomBeirutVerse('loss', prev?.id));
        setGameState('LOST');
        playTone(180, 0.22, 'sine');
        stopLoop();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [dailyLimit, drawScene, onConsumePlay, playTone, playsToday, roundSeconds, stopLoop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      drawScene(ctx);
    }
    return () => stopLoop();
  }, [drawScene, stopLoop]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      keysRef.current = { left: false, right: false };
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameState]);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameStateRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    playerXRef.current = Math.max(28, Math.min(CANVAS_W - 28, relX));
  };

  return (
    <div className="space-y-4">
      {/* Compact HUD Bar */}
      <div className="app-card border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-black/25 p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
        <div className="flex items-center gap-3">
          <span className="text-amber-600 dark:text-amber-400">
            {lang === 'ar'
              ? `النقاط: ${formatNumber(score, 'ar')} / ${formatNumber(targetScore, 'ar')}`
              : `Score: ${score} / ${targetScore}`}
          </span>
          <span className="text-stone-400" aria-hidden="true">·</span>
          <span className="text-stone-700 dark:text-stone-200">
            {lang === 'ar' ? `${formatNumber(timeLeft, 'ar')} ث` : `${timeLeft}s`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5" aria-label={lang === 'ar' ? 'القلوب' : 'Lives'}>
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${
                  i < lives ? 'text-rose-500 fill-rose-500' : 'text-stone-300 dark:text-stone-700'
                }`}
              />
            ))}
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
      </div>

      {/* Canvas Arena */}
      <div className="relative mx-auto w-full max-w-[340px] min-h-[340px] app-card overflow-hidden border border-stone-200 dark:border-white/15 bg-slate-900 shadow-lg flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handleCanvasPointer}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              handleCanvasPointer(e);
            }
          }}
          className="w-full h-full block touch-none cursor-crosshair"
        />

        {gameState !== 'PLAYING' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3 overflow-y-auto">
            {gameState === 'TITLE_MENU' && (
              <>
                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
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
                      ? `الهدف: ${formatNumber(targetScore, 'ar')} نقطة في ${formatNumber(roundSeconds, 'ar')} ث · الجائزة +${formatNumber(rewardPoints, 'ar')} نقطة`
                      : `Goal: ${targetScore} pts in ${roundSeconds}s · Reward +${rewardPoints} pts`}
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
                          : `Limit: ${dailyLimit} play/day · Try another game today or come back tomorrow!`}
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
                    <span>{lang === 'ar' ? 'ابدأ اللعبة' : 'Start Game'}</span>
                  </button>
                )}
              </>
            )}

            {gameState === 'WON' && (
              <>
                <div className="flex items-center gap-2 text-emerald-300">
                  <Trophy className="w-5 h-5" />
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? 'مبروك! فزت بالجولة 🎉' : 'Victory! Round Won 🎉'}
                  </h3>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {lang === 'ar'
                    ? `أحرزت ${formatNumber(score, 'ar')} نقطة وتم إضافة +${formatNumber(rewardPoints, 'ar')} نقطة لترتيبك في لوحة المتسابقين!`
                    : `You scored ${score} and earned +${rewardPoints} points on the Leaderboard!`}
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
                    {lang === 'ar' ? 'انتهت الجولة!' : 'Round Over!'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {lang === 'ar'
                      ? `جمعت ${formatNumber(score, 'ar')} من ${formatNumber(targetScore, 'ar')} نقطة.`
                      : `You collected ${score} of ${targetScore} points.`}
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

      {/* Tactile Mobile Left / Right Controls + Total Wins Stat */}
      <div className="max-w-[340px] mx-auto space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5" dir="ltr">
          <button
            type="button"
            onPointerDown={() => {
              keysRef.current.left = true;
            }}
            onPointerUp={() => {
              keysRef.current.left = false;
            }}
            onPointerLeave={() => {
              keysRef.current.left = false;
            }}
            onPointerCancel={() => {
              keysRef.current.left = false;
            }}
            aria-label={lang === 'ar' ? 'تحرك يساراً' : 'Move Left'}
            className="min-h-[48px] app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 active:bg-[var(--accent-soft)] flex items-center justify-center text-stone-700 dark:text-stone-200 cursor-pointer select-none touch-none"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => {
              keysRef.current.right = true;
            }}
            onPointerUp={() => {
              keysRef.current.right = false;
            }}
            onPointerLeave={() => {
              keysRef.current.right = false;
            }}
            onPointerCancel={() => {
              keysRef.current.right = false;
            }}
            aria-label={lang === 'ar' ? 'تحرك يميناً' : 'Move Right'}
            className="min-h-[48px] app-control border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 active:bg-[var(--accent-soft)] flex items-center justify-center text-stone-700 dark:text-stone-200 cursor-pointer select-none touch-none"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <p className="text-center text-xs text-stone-500 dark:text-stone-400 tabular-nums">
          {lang === 'ar'
            ? `محاولات اليوم: ${formatNumber(playsToday, 'ar')}/${formatNumber(dailyLimit, 'ar')} · إجمالي الفوز: ${formatNumber(totalWins, 'ar')}`
            : `Today's plays: ${playsToday}/${dailyLimit} · Total wins: ${totalWins}`}
        </p>
      </div>
    </div>
  );
};
