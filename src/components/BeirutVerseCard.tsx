import React from 'react';
import { BookOpen } from 'lucide-react';
import type { BeirutBibleVerse } from '../data/beirutVerses';
import type { Language } from '../types';

interface BeirutVerseCardProps {
  verse: BeirutBibleVerse;
  outcome: 'win' | 'loss';
  lang: Language;
}

export const BeirutVerseCard: React.FC<BeirutVerseCardProps> = ({
  verse,
  outcome,
  lang,
}) => {
  const isWin = outcome === 'win';
  return (
    <div
      className={`w-full rounded-xl border p-3 text-start space-y-1.5 ${
        isWin
          ? 'bg-emerald-950/60 border-emerald-400/35 text-emerald-50'
          : 'bg-slate-900/80 border-amber-400/35 text-amber-50'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
        <span
          className={`inline-flex items-center gap-1 ${
            isWin ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'ar'
              ? 'الكتاب المقدس · الطبعة البيروتية'
              : 'Holy Bible · Beirut (Van Dyck)'}
          </span>
        </span>
        <span className="text-white/75 shrink-0">
          {lang === 'ar' ? verse.refAr : verse.refEn}
        </span>
      </div>
      <p className="text-xs leading-relaxed font-semibold text-white">
        {lang === 'ar' ? verse.textAr : verse.textEn}
      </p>
    </div>
  );
};
