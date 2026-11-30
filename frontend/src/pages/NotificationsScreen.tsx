import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Bell, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  isRead: boolean;
}

function load(): AppNotification[] {
  try { return JSON.parse(localStorage.getItem('app_notifications') || '[]'); }
  catch { return []; }
}

function save(ns: AppNotification[]) {
  localStorage.setItem('app_notifications', JSON.stringify(ns));
}

export default function NotificationsScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<AppNotification[]>(load);

  const formatTime = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return t('notificationsPage.justNow');
    if (min < 60) return t('notificationsPage.minAgo', { count: min });
    const hrs = Math.floor(min / 60);
    if (hrs < 24) return t('notificationsPage.hrsAgo', { count: hrs });
    const days = Math.floor(hrs / 24);
    return t('notificationsPage.daysAgo', { count: days });
  };

  const markRead = (id: string) =>
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      save(next);
      return next;
    });

  const deleteOne = (id: string) =>
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      save(next);
      return next;
    });

  const clearAll = () => { setNotifications([]); save([]); };

  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen bg-[#F2F4F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">

      {/* Header */}
      <div className="bg-gradient-to-br from-[#1f2125] to-[#1f2125] pt-14 pb-5 flex-shrink-0">
        <div className="flex items-center gap-3 px-4">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-[10px] bg-white/20 flex items-center justify-center flex-shrink-0"
          >
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div className="flex-1">
            <h1 className="text-white font-black text-lg leading-tight">{t('notificationsPage.title')}</h1>
            <p className="text-white/70 text-[12px] font-medium mt-0.5">
              {unread > 0 ? t('notificationsPage.unread', { count: unread }) : t('notificationsPage.allCaughtUp')}
            </p>
          </div>
          {notifications.length > 0 && (
            <button
              onClick={clearAll}
              className="w-9 h-9 rounded-[10px] bg-white/20 flex items-center justify-center"
            >
              <Trash2 size={16} className="text-white" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64">
            <div className="w-16 h-16 rounded-full bg-[#DC2626]/10 flex items-center justify-center mb-3">
              <Bell size={28} className="text-[#DC2626]" />
            </div>
            <p className="text-[14px] font-bold text-[#1C1C2E] dark:text-white">{t('notificationsPage.noNotifications')}</p>
            <p className="text-[12px] text-[#9CA3AF] dark:text-slate-400 mt-1">{t('notificationsPage.allCaughtUpDesc')}</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {notifications.map((n) => (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -80 }}
                transition={{ duration: 0.22 }}
                onClick={() => markRead(n.id)}
                className={`flex gap-3 p-4 rounded-2xl mb-3 border cursor-pointer ${
                  n.isRead
                    ? 'bg-white dark:bg-slate-900 border-[#F0F0F5] dark:border-slate-800'
                    : 'bg-[#DC2626]/[0.05] dark:bg-rose-950/20 border-[#DC2626]/20 dark:border-rose-900/40'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                    n.isRead ? 'bg-[#F2F4F8] dark:bg-slate-800' : 'bg-[#DC2626]/[0.12] dark:bg-rose-900/30'
                  }`}
                >
                  <Bell size={18} className={n.isRead ? 'text-[#9CA3AF] dark:text-slate-400' : 'text-[#DC2626]'} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className={`text-[13px] font-bold leading-tight ${n.isRead ? 'text-[#9CA3AF] dark:text-slate-400' : 'text-[#1C1C2E] dark:text-white'}`}>
                    {n.title}
                  </p>
                  <p className="text-[12px] text-[#6B7280] dark:text-slate-300 mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-[10px] text-[#9CA3AF] dark:text-slate-400 mt-1 font-medium">{formatTime(n.time)}</p>
                </div>

                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  {!n.isRead && <div className="w-2 h-2 rounded-full bg-[#DC2626]" />}
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteOne(n.id); }}
                    className="w-7 h-7 rounded-full bg-red-50 dark:bg-rose-950/40 flex items-center justify-center"
                  >
                    <Trash2 size={13} className="text-[#DC2626]" />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
