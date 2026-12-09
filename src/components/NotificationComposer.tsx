import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Info,
  Megaphone,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatNumber } from '../data/readingPlan';
import type {
  AppConfig,
  AppNotification,
  Language,
  NotificationTargetType,
  NotificationTone,
  UserAccount,
} from '../types';
import { calculateUserPointsBreakdown } from '../utils/pointsAndQuizzes';

interface NotificationComposerProps {
  lang: Language;
  users: UserAccount[];
  config: AppConfig;
  notifications: AppNotification[];
  preselectedUserId?: string | null;
  onSendNotification?: (input: {
    targetType: NotificationTargetType;
    targetUser?: UserAccount | null;
    titleAr: string;
    titleEn?: string;
    messageAr: string;
    messageEn?: string;
    tone: NotificationTone;
  }) => Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }>;
  onDeleteNotification?: (
    notificationId: string
  ) => Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }>;
  onNotify: (msg: string) => void;
}

export const NotificationComposer: React.FC<NotificationComposerProps> = ({
  lang,
  users,
  config,
  notifications,
  preselectedUserId,
  onSendNotification,
  onDeleteNotification,
  onNotify,
}) => {
  const [targetType, setTargetType] = useState<NotificationTargetType>('all');
  const [selectedUserKey, setSelectedUserKey] = useState<string>('');
  const [userFilter, setUserFilter] = useState('');
  const [tone, setTone] = useState<NotificationTone>('info');
  const [titleAr, setTitleAr] = useState('');
  const [messageAr, setMessageAr] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedUserId) {
      setTargetType('user');
      setSelectedUserKey(preselectedUserId);
    }
  }, [preselectedUserId]);

  const userEntries = useMemo(() => {
    return users
      .map((u) => {
        const key = u.cloudId || u.id;
        const pts = calculateUserPointsBreakdown(u, config);
        return { user: u, key, pts };
      })
      .sort((a, b) => a.user.fullName.localeCompare(b.user.fullName, lang === 'ar' ? 'ar' : 'en'));
  }, [users, config, lang]);

  const filteredUsers = useMemo(() => {
    const q = userFilter.trim().toLowerCase();
    if (!q) return userEntries;
    return userEntries.filter((entry) => entry.user.fullName.toLowerCase().includes(q));
  }, [userEntries, userFilter]);

  const selectedEntry = useMemo(
    () => userEntries.find((entry) => entry.key === selectedUserKey) || null,
    [userEntries, selectedUserKey]
  );

  const applyTemplate = (preset: 'competition' | 'encouragement' | 'frozen') => {
    if (preset === 'competition') {
      setTone('info');
      setTitleAr('تذكير بمسابقة الأسبوع');
      setMessageAr(
        'لا تنسوا الدخول لقسم المسابقات والألعاب لجمع نقاط جديدة اليوم والمنافسة على المراكز الأولى!'
      );
    } else if (preset === 'encouragement') {
      setTone('celebration');
      setTitleAr('تشجيع واستمرار رائع');
      setMessageAr(
        'سعداء جداً بالتزامك واجتهادك في القراءة اليومية، استمر معنا خطوة بخطوة حتى نهاية الصوم!'
      );
    } else {
      setTone('warning');
      setTitleAr('توضيح بخصوص النقاط المجمّدة');
      setMessageAr(
        'قراءاتك التي سبقت التاريخ محفوظة بالكامل ولن تضيع، وتُضاف تلقائياً لحسابك كل يوم في موعده حسب خطة السير يوم بيوم.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendNotification) return;

    const cleanMsg = messageAr.trim();
    const cleanTitle =
      titleAr.trim() ||
      (targetType === 'user'
        ? lang === 'ar'
          ? 'رسالة خاصة لك'
          : 'Personal Message'
        : lang === 'ar'
        ? 'تنبيه عام للأسرة'
        : 'Fellowship Announcement');

    if (!cleanMsg) {
      onNotify(
        lang === 'ar' ? 'اكتب نص التنبيه أولاً' : 'Please write the notification message first'
      );
      return;
    }
    if (targetType === 'user' && !selectedEntry) {
      onNotify(
        lang === 'ar'
          ? 'اختر الشخص المستهدف أولاً لإرسال التنبيه الفردي'
          : 'Please select a recipient for the individual alert'
      );
      return;
    }

    setSending(true);
    try {
      const res = await onSendNotification({
        targetType,
        targetUser: targetType === 'user' ? selectedEntry?.user : null,
        titleAr: cleanTitle,
        messageAr: cleanMsg,
        tone,
      });
      if (res.ok && res.syncedToCloud) {
        onNotify(
          targetType === 'user'
            ? lang === 'ar'
              ? `تم إرسال التنبيه الفردي إلى "${selectedEntry?.user.fullName}"`
              : `Sent personal alert to "${selectedEntry?.user.fullName}"`
            : lang === 'ar'
            ? 'تم إرسال التنبيه الجماعي لجميع المسجلين'
            : 'Broadcast alert sent to all users'
        );
        setTitleAr('');
        setMessageAr('');
      } else {
        onNotify(
          lang === 'ar'
            ? 'تعذّر مزامنة التنبيه مع السحابة، تأكد من صلاحية الخادم أو الاتصال'
            : 'Could not sync notification to cloud right now'
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!onDeleteNotification) return;
    setDeletingId(id);
    try {
      const res = await onDeleteNotification(id);
      if (res.ok && res.syncedToCloud) {
        onNotify(lang === 'ar' ? 'تم حذف التنبيه' : 'Notification deleted');
      } else {
        onNotify(
          lang === 'ar' ? 'تعذّر حذف التنبيه حالياً' : 'Could not delete notification'
        );
      }
    } finally {
      setDeletingId(null);
    }
  };

  const formatTime = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Info note about automatic frozen-points explanation */}
      <div className="p-3.5 app-control border border-sky-300/70 dark:border-sky-500/35 bg-sky-50/75 dark:bg-sky-950/25 text-xs text-sky-900 dark:text-sky-100 leading-relaxed flex items-start gap-2.5">
        <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block">
            {lang === 'ar'
              ? 'تنبيه النقاط المجمّدة يصل تلقائياً لأصحابه:'
              : 'Frozen-points notice is delivered automatically:'}
          </span>
          <span>
            {lang === 'ar'
              ? 'أي شخص لديه نقاط مجمّدة يظهر له تلقائياً تنبيه واضح في نافذة التنبيهات أعلى "قول اليوم" يشرح له أن نقاطه محفوظة وستُضاف يومياً في موعدها، ولا يظهر أي ذكر للنقاط المجمّدة في قائمة الترتيب. يمكنك هنا إرسال تنبيهات إضافية جماعية أو فردية.'
              : 'Anyone with held points automatically sees a dedicated explanation alert in the Notifications box above Today’s Quote, while the leaderboard stays clean. Use this panel to send additional broadcast or personal alerts.'}
          </span>
        </div>
      </div>

      {/* Composer Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 app-control border border-stone-200 dark:border-white/10 bg-stone-50/80 dark:bg-black/20 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="text-sm font-extrabold text-stone-900 dark:text-white">
            {lang === 'ar' ? 'إرسال تنبيه جديد' : 'Send New Notification'}
          </h3>
        </div>

        {/* Broadcast vs Individual Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTargetType('all')}
            className={`p-3 app-control border text-start flex items-center gap-2.5 cursor-pointer transition-colors ${
              targetType === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-stone-900 dark:text-white'
                : 'border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 text-stone-600 dark:text-stone-300'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                targetType === 'all'
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-500'
              }`}
            >
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold">
                {lang === 'ar' ? 'تنبيه جماعي (للكل)' : 'Broadcast (Everyone)'}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? 'يصل فوراً لجميع المسجلين في الموقع'
                  : 'Reaches all registered participants'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTargetType('user')}
            className={`p-3 app-control border text-start flex items-center gap-2.5 cursor-pointer transition-colors ${
              targetType === 'user'
                ? 'border-violet-600 bg-violet-50/80 dark:bg-violet-950/30 text-stone-900 dark:text-white'
                : 'border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 text-stone-600 dark:text-stone-300'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                targetType === 'user'
                  ? 'bg-violet-600 text-white'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-500'
              }`}
            >
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold">
                {lang === 'ar' ? 'تنبيه فردي (لشخص محدد)' : 'Individual (Specific User)'}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                {lang === 'ar'
                  ? 'يظهر للشخص المختار فقط دون غيره'
                  : 'Visible only to the chosen participant'}
              </div>
            </div>
          </button>
        </div>

        {/* Specific User Picker */}
        {targetType === 'user' && (
          <div className="p-3 rounded-xl border border-violet-300/70 dark:border-violet-500/35 bg-white dark:bg-black/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-stone-800 dark:text-stone-200">
                {lang === 'ar' ? 'اختر الشخص المستهدف:' : 'Choose recipient:'}
              </label>
              {selectedEntry && (
                <span className="px-2 py-0.5 rounded-md bg-violet-600 text-white text-[11px] font-bold">
                  {lang === 'ar'
                    ? `المختار: ${selectedEntry.user.fullName}`
                    : `Selected: ${selectedEntry.user.fullName}`}
                </span>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث بالاسم...' : 'Search by name...'}
                className="w-full min-h-[36px] ps-8 pe-3 app-control border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-black/25 text-xs text-stone-900 dark:text-white"
              />
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 pe-1">
              {filteredUsers.length === 0 ? (
                <p className="text-xs text-stone-400 text-center py-3">
                  {lang === 'ar' ? 'لا يوجد مسجلون مطابقون' : 'No matching users'}
                </p>
              ) : (
                filteredUsers.map((entry) => {
                  const isChosen = entry.key === selectedUserKey;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => setSelectedUserKey(entry.key)}
                      className={`w-full px-3 py-2 rounded-lg border text-start flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                        isChosen
                          ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-900 dark:text-violet-100 font-bold'
                          : 'border-stone-200/80 dark:border-white/10 bg-stone-50/70 dark:bg-white/5 hover:bg-stone-100 dark:hover:bg-white/10 text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      <span className="truncate">{entry.user.fullName}</span>
                      <span className="flex items-center gap-1.5 shrink-0 text-[10px] tabular-nums">
                        {entry.pts.frozenPoints > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold">
                            {lang === 'ar'
                              ? `${formatNumber(entry.pts.frozenPoints, 'ar')} مجمّدة`
                              : `${entry.pts.frozenPoints} held`}
                          </span>
                        )}
                        <span className="text-stone-500 dark:text-stone-400">
                          {formatNumber(entry.pts.totalPoints, lang)}{' '}
                          {lang === 'ar' ? 'ن' : 'pts'}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Quick Fill Templates & Tone */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
              {lang === 'ar' ? 'النوع:' : 'Tone:'}
            </span>
            {(
              [
                { key: 'info', labelAr: 'توضيح', labelEn: 'Info', Icon: Info },
                { key: 'warning', labelAr: 'تنبيه هام', labelEn: 'Important', Icon: AlertTriangle },
                { key: 'celebration', labelAr: 'تشجيع', labelEn: 'Praise', Icon: Sparkles },
              ] as const
            ).map(({ key, labelAr, labelEn, Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTone(key)}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  tone === key
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 text-stone-700 dark:text-stone-300'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{lang === 'ar' ? labelAr : labelEn}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
              {lang === 'ar' ? 'قوالب سريعة:' : 'Templates:'}
            </span>
            <button
              type="button"
              onClick={() => applyTemplate('frozen')}
              className="min-h-[28px] px-2 py-0.5 rounded-lg border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 text-[10px] font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              {lang === 'ar' ? 'شرح النقاط المجمّدة' : 'Held points note'}
            </button>
            <button
              type="button"
              onClick={() => applyTemplate('competition')}
              className="min-h-[28px] px-2 py-0.5 rounded-lg border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 text-[10px] font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              {lang === 'ar' ? 'تذكير بالمسابقة' : 'Competition reminder'}
            </button>
            <button
              type="button"
              onClick={() => applyTemplate('encouragement')}
              className="min-h-[28px] px-2 py-0.5 rounded-lg border border-stone-200 dark:border-white/15 bg-white dark:bg-white/5 hover:bg-stone-100 text-[10px] font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              {lang === 'ar' ? 'تشجيع' : 'Encouragement'}
            </button>
          </div>
        </div>

        {/* Inputs */}
        <div className="space-y-2.5">
          <input
            type="text"
            dir="rtl"
            maxLength={160}
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'عنوان التنبيه (اختياري — مثلاً: تنبيه هام أو رسالة تشجيع)'
                : 'Notification title (optional)'
            }
            className="w-full min-h-[40px] px-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs sm:text-sm font-bold text-stone-900 dark:text-white"
          />
          <textarea
            dir="rtl"
            rows={3}
            maxLength={1000}
            value={messageAr}
            onChange={(e) => setMessageAr(e.target.value)}
            placeholder={
              targetType === 'user'
                ? lang === 'ar'
                  ? 'اكتب رسالتك الخاصة التي ستصل لهذا الشخص فقط...'
                  : 'Write the personal alert message for this user...'
                : lang === 'ar'
                ? 'اكتب التنبيه الجماعي الذي سيصل لجميع المسجلين أعلى قول اليوم...'
                : 'Write the broadcast alert for all participants...'
            }
            className="w-full p-3 app-control border border-stone-300 dark:border-white/15 bg-white dark:bg-black/30 text-xs sm:text-sm text-stone-900 dark:text-white"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || !onSendNotification}
            className="min-h-[42px] px-5 py-2 app-control bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-55 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>
              {sending
                ? lang === 'ar'
                  ? 'جارٍ الإرسال...'
                  : 'Sending...'
                : targetType === 'user'
                ? lang === 'ar'
                  ? 'إرسال التنبيه الفردي الآن'
                  : 'Send Individual Alert'
                : lang === 'ar'
                ? 'إرسال التنبيه الجماعي للكل'
                : 'Send Broadcast Alert'}
            </span>
          </button>
        </div>
      </form>

      {/* Sent Notifications Log */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-white">
            {lang === 'ar'
              ? `سجل التنبيهات المرسلة (${formatNumber(notifications.length, 'ar')})`
              : `Sent Notifications (${notifications.length})`}
          </h4>
        </div>

        {notifications.length === 0 ? (
          <div className="p-6 text-center app-control border border-dashed border-stone-300 dark:border-white/15 text-xs text-stone-500 dark:text-stone-400">
            {lang === 'ar'
              ? 'لم يتم إرسال أي تنبيهات يدوية بعد.'
              : 'No custom notifications sent yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3 app-control border border-stone-200 dark:border-white/10 bg-white dark:bg-black/20 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${
                        n.targetType === 'user'
                          ? 'bg-violet-600 text-white'
                          : 'bg-[var(--accent)] text-white'
                      }`}
                    >
                      {n.targetType === 'user' ? (
                        <>
                          <UserCheck className="w-3 h-3" />
                          <span>
                            {lang === 'ar'
                              ? `فردي إلى: ${n.targetUserName || 'مشارك'}`
                              : `To: ${n.targetUserName || 'User'}`}
                          </span>
                        </>
                      ) : (
                        <>
                          <Megaphone className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'جماعي للكل' : 'Broadcast'}</span>
                        </>
                      )}
                    </span>
                    <span className="text-xs font-extrabold text-stone-900 dark:text-white">
                      {n.titleAr || n.titleEn}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-line">
                    {n.messageAr || n.messageEn}
                  </p>
                  <div className="text-[10px] text-stone-400 dark:text-stone-500 flex flex-wrap gap-2">
                    <span>
                      {lang === 'ar' ? `بواسطة: ${n.senderName}` : `By: ${n.senderName}`}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">{formatTime(n.createdAt)}</span>
                  </div>
                </div>

                {onDeleteNotification && (
                  <button
                    type="button"
                    disabled={deletingId === n.id}
                    onClick={() => void handleDelete(n.id)}
                    aria-label={lang === 'ar' ? 'حذف التنبيه' : 'Delete notification'}
                    className="min-w-[34px] min-h-[34px] app-control border border-red-200 dark:border-red-500/30 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
