import React from 'react';
import { Award, Globe, LogOut, Moon, Settings, Sun, Volume2, VolumeX } from 'lucide-react';
import type { HeroIconKey, Language, LogoShape, ThemeMode } from '../types';
import { HeroSymbol } from './HeroSymbol';

interface HeaderProps {
  lang: Language;
  theme: ThemeMode;
  christmasTheme: boolean;
  musicPlaying: boolean;
  familyName: string;
  userName?: string | null;
  isServant?: boolean;
  logoDataUrl: string | null;
  heroIcon: HeroIconKey;
  logoShape?: LogoShape;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onToggleMusic: () => void;
  onOpenServant?: () => void;
  onOpenAdmin: () => void;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  theme,
  christmasTheme,
  musicPlaying,
  familyName,
  isServant = false,
  logoDataUrl,
  heroIcon,
  logoShape = 'rounded',
  onToggleLang,
  onToggleTheme,
  onToggleMusic,
  onOpenServant,
  onOpenAdmin,
  onLogout,
}) => {
  const logoRadiusClass =
    logoShape === 'circle'
      ? 'rounded-full'
      : logoShape === 'square'
      ? 'rounded-none'
      : 'app-control';

  return (
    <header
      data-el="header"
      className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-white/10 bg-[#FAF7F4]/95 dark:bg-[#181214]/95 backdrop-blur-md"
    >
      {christmasTheme && <div aria-hidden="true" className="h-1 w-full xmas-tricolor-bar" />}
      <div className="max-w-5xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
        {/* Zone 1: Family Logo + Name */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 ${logoRadiusClass} overflow-hidden border border-stone-200 dark:border-white/15 bg-white dark:bg-[#261C20] flex items-center justify-center`}
          >
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={familyName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-[var(--accent)] flex items-center justify-center">
                <HeroSymbol icon={heroIcon} className="w-5 h-5" filled />
              </span>
            )}
          </div>

          <div data-el="header-text" className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-100 truncate">
              {familyName}
            </p>
          </div>
        </div>

        {/* Zone 2: Quick Action Controls */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Servant Panel Button (Shown only to promoted Servants) */}
          {isServant && onOpenServant && (
            <button
              type="button"
              onClick={onOpenServant}
              aria-label={lang === 'ar' ? 'لوحة الخادم' : 'Servant Panel'}
              title={lang === 'ar' ? 'لوحة الخادم' : 'Servant Panel'}
              className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-2.5 py-1 app-control border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ar' ? 'لوحة الخادم' : 'Servant'}</span>
            </button>
          )}

          {/* Calm Background Music Toggle */}
          <button
            type="button"
            onClick={onToggleMusic}
            aria-pressed={musicPlaying}
            aria-label={
              musicPlaying
                ? lang === 'ar'
                  ? 'إيقاف الموسيقى الهادئة'
                  : 'Pause calm music'
                : lang === 'ar'
                ? 'تشغيل الموسيقى الهادئة'
                : 'Play calm music'
            }
            title={
              musicPlaying
                ? lang === 'ar'
                  ? 'إيقاف الموسيقى الهادئة'
                  : 'Pause calm music'
                : lang === 'ar'
                ? 'تشغيل موسيقى هادئة'
                : 'Play calm music'
            }
            className={`min-h-[34px] min-w-[34px] sm:min-h-[38px] px-2 sm:px-2.5 py-1 app-control border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              musicPlaying
                ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200'
            }`}
          >
            {musicPlaying ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {lang === 'ar' ? 'موسيقى' : 'Music'}
            </span>
          </button>

          {/* Compact Language Toggle */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            title={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            className="min-h-[32px] sm:min-h-[34px] px-2 py-1 app-control border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-[11px] font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Globe className="w-3 h-3 text-[var(--accent)]" />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark'
                ? lang === 'ar'
                  ? 'التبديل للوضع الفاتح'
                  : 'Switch to light mode'
                : lang === 'ar'
                ? 'التبديل للوضع الداكن'
                : 'Switch to dark mode'
            }
            className="min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] app-control border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            aria-label={lang === 'ar' ? 'إعدادات المطورين' : 'Developer Settings'}
            title={lang === 'ar' ? 'إعدادات المطورين' : 'Developer Settings'}
            className={
              isServant
                ? 'min-h-[34px] sm:min-h-[38px] px-2 sm:px-2.5 py-1 app-control border border-[var(--accent)]/40 bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white text-[var(--accent)] text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]'
                : 'min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] app-control border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]'
            }
          >
            <Settings className={isServant ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4'} />
            {isServant && (
              <span>{lang === 'ar' ? 'إعدادات المطورين' : 'Dev Settings'}</span>
            )}
          </button>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              aria-label={lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              title={lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              className="min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] app-control border border-stone-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-700 dark:text-stone-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Festive Tri-Color Garland Lights Strand (Red, Green & Gold) */}
      {christmasTheme && (
        <div
          aria-hidden="true"
          className="pointer-events-none max-w-5xl mx-auto px-4 flex items-center justify-between h-2 overflow-hidden"
        >
          {Array.from({ length: 24 }, (_, i) => {
            const colors = ['#DC2626', '#16A34A', '#FBBF24', '#EF4444', '#22C55E', '#FDE047'];
            const c = colors[i % colors.length];
            return (
              <span
                key={i}
                className="w-1.5 h-1.5 rounded-full xmas-light"
                style={{
                  backgroundColor: c,
                  boxShadow: `0 0 7px ${c}`,
                  animationDelay: `${(i % 6) * 0.4}s`,
                }}
              />
            );
          })}
        </div>
      )}
    </header>
  );
};
