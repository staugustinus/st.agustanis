import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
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

interface ShepherdRunnerGameProps {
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

interface RunnerEntity {
  id: number;
  x: number;
  y: number;
  kind: 'rock' | 'star' | 'lantern';
  w: number;
  h: number;
}

const CANVAS_W = 340;
const CANVAS_H = 260;
const GROUND_Y = 212;
const PLAYER_X = 64;
const GRAVITY = 1080;
const JUMP_VY = -435;

export const ShepherdRunnerGame: React.FC<ShepherdRunnerGameProps> = ({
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
  const roundSeconds = Math.max(10, gameConfig.durationSeconds || 35);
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
  const playerYRef = useRef<number>(GROUND_Y);
  const playerVyRef = useRef<number>(0);
  const jumpsUsedRef = useRef<number>(0);
  const invulnTimerRef = useRef<number>(0);
  const entitiesRef = useRef<RunnerEntity[]>([]);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const timeRef = useRef(roundSeconds);
  const lastDisplayedTimeRef = useRef(roundSeconds);
  const toneTimersRef = useRef<number[]>([]);
  const spawnTimerRef = useRef(0);
  const scrollOffsetRef = useRef(0);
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

  const triggerJump = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING') return;
    if (jumpsUsedRef.current < 2) {
      playerVyRef.current = JUMP_VY * (jumpsUsedRef.current === 1 ? 0.9 : 1);
      jumpsUsedRef.current += 1;
      playTone(jumpsUsedRef.current === 1 ? 440 : 580, 0.07, 'triangle');
    }
  }, [playTone]);

  const drawScene = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      // Bethlehem twilight sky
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      if (theme === 'dark') {
        grad.addColorStop(0, '#0B132B');
        grad.addColorStop(1, '#1C2541');
      } else {
        grad.addColorStop(0, '#1E293B');
        grad.addColorStop(1, '#3730A3');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let i = 0; i < 18; i++) {
        const bx = (((i * 67 + 23) - scrollOffsetRef.current * 0.15) % CANVAS_W + CANVAS_W) % CANVAS_W;
        const by = ((i * 31 + 11) % 120) + 10;
        ctx.beginPath();
        ctx.arc(bx, by, (i % 2) + 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Guiding Bethlehem Star in top-right
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const r = p % 2 === 0 ? 11 : 4;
        const ang = (p * Math.PI) / 4;
        const px = CANVAS_W - 44 + Math.cos(ang) * r;
        const py = 36 + Math.sin(ang) * r;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Distant hills parallax
      ctx.fillStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      for (let x = 0; x <= CANVAS_W + 20; x += 40) {
        const h = Math.sin((x + scrollOffsetRef.current * 0.3) * 0.025) * 16 + 28;
        ctx.lineTo(x, GROUND_Y - h);
      }
      ctx.lineTo(CANVAS_W, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Ground path
      ctx.fillStyle = '#78350F';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(0, GROUND_Y, CANVAS_W, 5);

      // Road pebbles parallax
      ctx.fillStyle = '#92400E';
      for (let i = 0; i < 10; i++) {
        const rx = (((i * 45) - scrollOffsetRef.current) % CANVAS_W + CANVAS_W) % CANVAS_W;
        ctx.fillRect(rx, GROUND_Y + 14 + (i % 3) * 8, 10, 3);
      }

      // Obstacles & Collectibles
      for (const ent of entitiesRef.current) {
        ctx.save();
        ctx.translate(ent.x, ent.y);
        if (ent.kind === 'rock') {
          // Desert rock / thorn obstacle
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-14, 0);
          ctx.lineTo(-9, -18);
          ctx.lineTo(1, -24);
          ctx.lineTo(12, -14);
          ctx.lineTo(15, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (ent.kind === 'star') {
          ctx.fillStyle = '#FBBF24';
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let p = 0; p < 10; p++) {
            const r = p % 2 === 0 ? 12 : 5;
            const ang = (p * Math.PI) / 5 - Math.PI / 2;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Glowing Lantern (+20)
          ctx.fillStyle = '#F59E0B';
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(-8, -12, 16, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(0, -1, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Shepherd Lamb Runner
      const blinkHide = invulnTimerRef.current > 0 && Math.floor(invulnTimerRef.current * 14) % 2 === 0;
      if (!blinkHide) {
        const py = playerYRef.current;
        ctx.save();
        ctx.translate(PLAYER_X, py);

        // Shadow on ground
        const distFromGround = Math.max(0, GROUND_Y - py);
        const shadowScale = Math.max(0.35, 1 - distFromGround / 160);
        ctx.save();
        ctx.translate(0, distFromGround);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 16 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Fluffy body
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(-2, -16, 15, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Legs running animation
        const stride = py >= GROUND_Y - 1 ? Math.sin(scrollOffsetRef.current * 0.14) * 5 : 4;
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-8, -6);
        ctx.lineTo(-8 - stride, 0);
        ctx.moveTo(4, -6);
        ctx.lineTo(4 + stride, 0);
        ctx.stroke();

        // Head
        ctx.fillStyle = '#FCE9DC';
        ctx.beginPath();
        ctx.arc(11, -22, 8.5, 0, Math.PI * 2);
        ctx.fill();
        // Ear
        ctx.fillStyle = '#F5D6C3';
        ctx.beginPath();
        ctx.ellipse(5, -24, 4.5, 2.5, -0.5, 0, Math.PI * 2);
        ctx.fill();
        // Eye
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(13.5, -23.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
        // Little red festive scarf
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(4, -15, 12, 3.5);

        ctx.restore();
      }
    },
    [theme]
  );

  const startGame = useCallback(() => {
    if (dailyLimit === 0 || playsToday >= dailyLimit) return;
    const allowed = onConsumePlay();
    if (!allowed) return;

    stopLoop();
    playerYRef.current = GROUND_Y;
    playerVyRef.current = 0;
    jumpsUsedRef.current = 0;
    invulnTimerRef.current = 0;
    entitiesRef.current = [];
    scoreRef.current = 0;
    livesRef.current = 3;
    timeRef.current = roundSeconds;
    lastDisplayedTimeRef.current = roundSeconds;
    spawnTimerRef.current = 0.5;
    scrollOffsetRef.current = 0;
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

      if (invulnTimerRef.current > 0) {
        invulnTimerRef.current = Math.max(0, invulnTimerRef.current - dt);
      }

      const speed = 185 + Math.min(85, scoreRef.current * 0.55);
      scrollOffsetRef.current += speed * dt;

      // Player physics
      playerVyRef.current += GRAVITY * dt;
      playerYRef.current += playerVyRef.current * dt;
      if (playerYRef.current >= GROUND_Y) {
        playerYRef.current = GROUND_Y;
        playerVyRef.current = 0;
        jumpsUsedRef.current = 0;
      }

      // Spawn obstacles & stars
      spawnTimerRef.current -= dt;
      if (spawnTimerRef.current <= 0) {
        spawnTimerRef.current = 0.72 + Math.random() * 0.55;
        const r = Math.random();
        if (r < 0.42) {
          entitiesRef.current.push({
            id: nextIdRef.current++,
            x: CANVAS_W + 24,
            y: GROUND_Y,
            kind: 'rock',
            w: 24,
            h: 22,
          });
        } else if (r < 0.82) {
          const high = Math.random() > 0.45;
          entitiesRef.current.push({
            id: nextIdRef.current++,
            x: CANVAS_W + 24,
            y: high ? GROUND_Y - 72 : GROUND_Y - 26,
            kind: 'star',
            w: 22,
            h: 22,
          });
        } else {
          entitiesRef.current.push({
            id: nextIdRef.current++,
            x: CANVAS_W + 24,
            y: GROUND_Y - 62,
            kind: 'lantern',
            w: 18,
            h: 24,
          });
        }
      }

      // Update entities & check collisions
      const playerCenterY = playerYRef.current - 14;
      const nextEntities: RunnerEntity[] = [];
      let roundEnded: 'WON' | 'LOST' | null = null;

      for (const ent of entitiesRef.current) {
        ent.x -= speed * dt;

        const entCenterY = ent.kind === 'rock' ? ent.y - 10 : ent.y;
        const hitX = Math.abs(ent.x - PLAYER_X) < 22;
        const hitY = Math.abs(entCenterY - playerCenterY) < 20;

        if (hitX && hitY) {
          if (ent.kind === 'star') {
            scoreRef.current += 10;
            setScore(scoreRef.current);
            playTone(698.46, 0.08, 'triangle');
          } else if (ent.kind === 'lantern') {
            scoreRef.current += 20;
            setScore(scoreRef.current);
            playTone(932.33, 0.11, 'sine');
          } else if (invulnTimerRef.current <= 0) {
            livesRef.current = Math.max(0, livesRef.current - 1);
            setLives(livesRef.current);
            invulnTimerRef.current = 1.1;
            playTone(180, 0.16, 'sawtooth');
          }

          if (scoreRef.current >= targetScoreRef.current) {
            roundEnded = 'WON';
          } else if (livesRef.current <= 0) {
            roundEnded = 'LOST';
          }
          if (ent.kind !== 'rock') continue;
        }

        if (ent.x > -30) {
          nextEntities.push(ent);
        }
      }
      entitiesRef.current = nextEntities;

      if (!roundEnded && timeRef.current <= 0) {
        roundEnded = scoreRef.current >= targetScoreRef.current ? 'WON' : 'LOST';
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) drawScene(ctx);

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
        playTone(165, 0.22, 'sine');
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
    if (ctx) drawScene(ctx);
    return () => stopLoop();
  }, [drawScene, stopLoop]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, triggerJump]);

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
      <div className="relative mx-auto w-full max-w-[340px] min-h-[290px] app-card overflow-hidden border border-stone-200 dark:border-white/15 bg-slate-900 shadow-lg flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={() => triggerJump()}
          className="w-full h-full block touch-none cursor-pointer"
        />

        {gameState !== 'PLAYING' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3 overflow-y-auto">
            {gameState === 'TITLE_MENU' && (
              <>
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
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
                    <span>{lang === 'ar' ? 'ابدأ الجري' : 'Start Run'}</span>
                  </button>
                )}
              </>
            )}

            {gameState === 'WON' && (
              <>
                <div className="flex items-center gap-2 text-emerald-300">
                  <Trophy className="w-5 h-5" />
                  <h3 className="text-base font-extrabold">
                    {lang === 'ar' ? 'وصلت لبيت لحم بنجاح! 🎉' : 'Reached Bethlehem! 🎉'}
                  </h3>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {lang === 'ar'
                    ? `أحرزت ${formatNumber(score, 'ar')} نقطة وتم إضافة +${formatNumber(rewardPoints, 'ar')} نقطة لترتيبك في لوحة المتسابقين!`
                    : `Scored ${score} and earned +${rewardPoints} Leaderboard points!`}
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
                    {lang === 'ar' ? 'انتهت الجولة!' : 'Run Ended!'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {lang === 'ar'
                      ? `أحرزت ${formatNumber(score, 'ar')} من ${formatNumber(targetScore, 'ar')} نقطة.`
                      : `Scored ${score} of ${targetScore} points.`}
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

      {/* Jump Button + Stats */}
      <div className="max-w-[340px] mx-auto space-y-2.5">
        <button
          type="button"
          onPointerDown={() => triggerJump()}
          className="w-full min-h-[50px] app-control border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white active:scale-[0.98] text-[var(--accent)] font-extrabold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer select-none touch-none"
        >
          <ArrowUp className="w-5 h-5" />
          <span>{lang === 'ar' ? 'اقفز (قفز مزدوج متاح)' : 'Jump (Double Jump Ready)'}</span>
        </button>

        <p className="text-center text-xs text-stone-500 dark:text-stone-400 tabular-nums">
          {lang === 'ar'
            ? `محاولات اليوم: ${formatNumber(playsToday, 'ar')}/${formatNumber(dailyLimit, 'ar')} · إجمالي الفوز: ${formatNumber(totalWins, 'ar')}`
            : `Today's plays: ${playsToday}/${dailyLimit} · Total wins: ${totalWins}`}
        </p>
      </div>
    </div>
  );
};
