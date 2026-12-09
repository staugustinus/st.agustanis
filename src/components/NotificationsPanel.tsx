import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  Info,
  Megaphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { formatNumber } from '../data/readingPlan';
import type { AppNotification, Language, UserAccount } from '../types';

interface NotificationsPanelProps {
  lang: Language;
  activeUser: UserAccount;
  notifications: AppNotification[];
  frozenPoints: number;
  frozenChaptersCount: number;
  frozenDaysCount: number;
  calendarMaxDay: number;
}

interface DisplayNotificationItem {
  id: string;
  scope: 'auto_frozen' | 'user' | 'all';
  tone: 'info' | 'warning' | 'celebration';
  title: string;
  message: string;
  senderLabel: string;
  createdAt?: number;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  lang,
  activeUser,
  notifications,
  frozenPoints,
  frozenChaptersCount,
  frozenDaysCount,
  calendarMaxDay,
}) => {
  const storageKey = `yalla_dismissed_notifs_${activeUser.cloudId || activeUser.id}`;
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedIds(parsed.filter((x): x is string => typeof x === 'string'));
          return;
        }
      }
      setDismissedIds([]);
    } catch {
      setDismissedIds([]);
    }
  }, [storageKey]);

  const persistDismissed = (nextIds: string[]) => {
    setDismissedIds(nextIds);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextIds.slice(-100)));
    } catch {
      // Ignore storage quota errors
    }
  };

  const itemsForUser = useMemo<DisplayNotificationItem[]>(() => {
    const list: DisplayNotificationItem[] = [];

    if (frozenPoints > 0) {
      const autoId = `auto_frozen_${frozenPoints}_${frozenChaptersCount}_${calendarMaxDay}`;
      list.push({
        id: autoId,
        scope: 'auto_frozen',
        tone: 'warning',
        title:
          lang === 'ar'
            ? 'تنبيه هام بخصوص نقاطك المجمّدة مؤقتاً'
            : 'Important Note About Your Preserved Points',
        message:
          lang === 'ar'
            ? `أهلاً ${activeUser.fullName} — لأن نظام المسابقة أصبح يسير يوم بيوم حسب التاريخ، فإن القراءات والأسئلة التي أتممتها مسبقاً قبل موعدها (${formatNumber(
                frozenChaptersCount,
                'ar'
              )} أصحاحات في ${formatNumber(
                frozenDaysCount || 1,
                'ar'
              )} يوم قادم = ${formatNumber(
                frozenPoints,
                'ar'
              )} نقطة) محفوظة لك بالكامل ولن تضيع. يظهر حالياً في الترتيب نقاطك حتى اليوم ${formatNumber(
                calendarMaxDay,
                'ar'
              )} فقط، وسيتم فك وتفعيل باقي النقاط تلقائياً كل يوم في موعده بدون أي مجهود إضافي.`
            : `Hi ${activeUser.fullName} — because daily calendar pacing is now active, readings and quizzes you completed ahead of schedule (${frozenChaptersCount} chapters across ${
                frozenDaysCount || 1
              } upcoming day(s) = ${frozenPoints} pts) are safely preserved. Your leaderboard total currently counts through Day ${calendarMaxDay}, and those remaining points will unlock automatically on each scheduled date.`,
        senderLabel: lang === 'ar' ? 'إدارة المسابقة' : 'Fellowship Team',
      });
    }

    const activeCloudId = activeUser.cloudId;
    const activeId = activeUser.id;

    for (const n of notifications) {
      const isTargetedToMe =
        n.targetType === 'user' &&
        ((Boolean(n.targetUserCloudId) &&
          Boolean(activeCloudId) &&
          n.targetUserCloudId === activeCloudId) ||
          (Boolean(n.targetUserId) && n.targetUserId === activeId));

      if (n.targetType !== 'all' && !isTargetedToMe) {
        continue;
      }

      const title =
        lang === 'ar'
          ? n.titleAr || n.titleEn || 'تنبيه'
          : n.titleEn || n.titleAr || 'Notification';
      const message =
        lang === 'ar'
          ? n.messageAr || n.messageEn || ''
          : n.messageEn || n.messageAr || '';

      if (!message.trim()) continue;

      list.push({
        id: n.id,
        scope: n.targetType === 'user' ? 'user' : 'all',
        tone: n.tone || 'info',
        title,
        message,
        senderLabel: n.senderName || (lang === 'ar' ? 'الخادم' : 'Servant'),
        createdAt: n.createdAt,
      });
    }

    return list;
  }, [
    activeUser.cloudId,
    activeUser.fullName,
    activeUser.id,
    calendarMaxDay,
    frozenChaptersCount,
    frozenDaysCount,
    frozenPoints,
    lang,
    notifications,
  ]);

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);
  const unreadItems = useMemo(
    () => itemsForUser.filter((item) => !dismissedSet.has(item.id)),
    [itemsForUser, dismissedSet]
  );
  const readItems = useMemo(
    () => itemsForUser.filter((item) => dismissedSet.has(item.id)),
    [itemsForUser, dismissedSet]
  );

  const visibleItems = showArchived ? itemsForUser : unreadItems;

  const formatTimeLabel = (ts?: number) => {
    if (!ts) return null;
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return null;
    }
  };

  const handleMarkRead = (id: string) => {
    if (dismissedSet.has(id)) return;
    persistDismissed([...dismissedIds, id]);
  };

  const handleMarkAllRead = () => {
    const next = Array.from(new Set([...dismissedIds, ...unreadItems.map((i) => i.id)]));
    persistDismissed(next);
  };

  return (
    <section
      aria-label={lang === 'ar' ? 'التنبيهات' : 'Notifications'}
      className="app-card border border-stone-200 dark:border-white/10 bg-white dark:bg-[#22191C] p-4 sm:p-5 space-y-3"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-white">
                {lang === 'ar' ? 'التنبيهات' : 'Notifications'}
              </h2>
              {unreadItems.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[var(--accent)] text-white text-[11px] font-extrabold tabular-nums">
                  {formatNumber(unreadItems.length, lang)}{' '}
                  {lang === 'ar' ? 'جديد' : 'new'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {unreadItems.length > 1 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="min-h-[32px] px-2.5 py-1 app-control border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-[11px] font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}</span>
            </button>
          )}
          {readItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((s) => !s)}
              className="min-h-[32px] px-2.5 py-1 app-control border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-[11px] font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1 cursor-pointer"
            >
              <span>
                {showArchived
                  ? lang === 'ar'
                    ? 'إخفاء المقروءة'
                    : 'Hide read'
                  : lang === 'ar'
                  ? `السابقة (${formatNumber(readItems.length, 'ar')})`
                  : `Earlier (${readItems.length})`}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  showArchived ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Empty State or Notifications List */}
      {visibleItems.length === 0 ? (
        <div className="px-3 py-2.5 rounded-xl bg-stone-50/90 dark:bg-black/20 border border-stone-200/70 dark:border-white/10 text-xs text-stone-500 dark:text-stone-400 flex items-center justify-between gap-2">
          <span>
            {itemsForUser.length === 0
              ? lang === 'ar'
                ? 'لا توجد تنبيهات جديدة حالياً — ستظهر هنا تنبيهات الخدام والرسائل الخاصة بك.'
                : 'No notifications right now — fellowship & personal alerts will appear here.'
              : lang === 'ar'
              ? 'اطّلعت على جميع التنبيهات الحالية.'
              : 'You have read all current notifications.'}
          </span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const isRead = dismissedSet.has(item.id);
            const timeLabel = formatTimeLabel(item.createdAt);

            const toneContainerClass =
              item.scope === 'auto_frozen' || item.tone === 'warning'
                ? 'border-amber-300/80 dark:border-amber-500/40 bg-amber-50/75 dark:bg-amber-950/25'
                : item.tone === 'celebration'
                ? 'border-emerald-300/80 dark:border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-950/25'
                : item.scope === 'user'
                ? 'border-violet-300/80 dark:border-violet-500/40 bg-violet-50/70 dark:bg-violet-950/25'
                : 'border-sky-300/75 dark:border-sky-500/35 bg-sky-50/65 dark:bg-sky-950/20';

            const scopeBadgeClass =
              item.scope === 'auto_frozen'
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                : item.scope === 'user'
                ? 'bg-violet-600 text-white'
                : 'bg-[var(--accent)] text-white';

            const ToneIcon =
              item.scope === 'auto_frozen' || item.tone === 'warning'
                ? AlertTriangle
                : item.tone === 'celebration'
                ? Sparkles
                : item.scope === 'user'
                ? UserCheck
                : Info;

            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border transition-opacity space-y-2 ${toneContainerClass} ${
                  isRead ? 'opacity-70' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <ToneIcon className="w-4 h-4 shrink-0 text-stone-700 dark:text-stone-200" />
                    <span className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-white">
                      {item.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${scopeBadgeClass}`}
                    >
                      {item.scope === 'user' ? (
                        <>
                          <UserCheck className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'تنبيه خاص لك' : 'Personal'}</span>
                        </>
                      ) : item.scope === 'auto_frozen' ? (
                        <>
                          <AlertTriangle className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'تنبيه حسابك' : 'Account Notice'}</span>
                        </>
                      ) : (
                        <>
                          <Megaphone className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'تنبيه للجميع' : 'Broadcast'}</span>
                        </>
                      )}
                    </span>
                  </div>

                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(item.id)}
                      className="min-h-[28px] px-2.5 py-0.5 app-control border border-stone-300/80 dark:border-white/15 bg-white/85 dark:bg-black/30 hover:bg-white dark:hover:bg-black/50 text-[11px] font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Check className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'تمت القراءة' : 'Got it'}</span>
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm leading-relaxed text-stone-700 dark:text-stone-200 whitespace-pre-line">
                  {item.message}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-stone-400">
                  <span>
                    {lang === 'ar'
                      ? `من: ${item.senderLabel}`
                      : `From: ${item.senderLabel}`}
                  </span>
                  {timeLabel && <span className="tabular-nums">{timeLabel}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
