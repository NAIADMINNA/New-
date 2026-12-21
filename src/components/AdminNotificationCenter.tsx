import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { DIETARY_LABEL_MAP, type RsvpRecord } from '../types/rsvp';
import { getAvatarColorClass, getThaiInitial } from '../utils/thaiName';
import {
  useAdminRsvpNotifications,
  type AdminNotificationItem,
} from '../hooks/useAdminRsvpNotifications';

interface AdminNotificationCenterProps {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loading: boolean;
  onOpenStaffRsvp: (staffId: string) => void;
}

function formatRelativeThaiTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'เมื่อสักครู่';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชั่วโมงที่แล้ว`;

  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(timestampMs));
}

export function AdminNotificationCenter({
  rsvpsByStaffId,
  loading,
  onOpenStaffRsvp,
}: AdminNotificationCenterProps) {
  const {
    items,
    toasts,
    unreadCount,
    soundEnabled,
    toggleSound,
    markAllRead,
    markRead,
    dismissToast,
  } = useAdminRsvpNotifications(rsvpsByStaffId, loading, true);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleSelectItem = (item: AdminNotificationItem) => {
    markRead(item.id);
    dismissToast(item.id);
    setOpen(false);
    onOpenStaffRsvp(item.staffId);
  };

  return (
    <div ref={containerRef} className="relative no-print">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `การแจ้งเตือนผู้ดูแลระบบ มี ${unreadCount} รายการใหม่`
            : 'การแจ้งเตือนผู้ดูแลระบบ'
        }
        aria-expanded={open}
        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
          open || unreadCount > 0
            ? 'border-rose-200 bg-rose-50/90 text-[#E11D48]'
            : 'border-slate-200/90 bg-white/85 text-slate-600 hover:bg-white hover:text-slate-900'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-xs tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Activity Panel */}
      {open && (
        <div
          role="region"
          aria-label="รายการแจ้งเตือนการตอบรับล่าสุด"
          className="absolute right-0 mt-2 w-[320px] sm:w-[360px] max-w-[calc(100vw-2rem)] bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl shadow-2xl shadow-slate-900/15 overflow-hidden z-50 animate-gentle-in"
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                แจ้งเตือนการตอบรับล่าสุด
              </h3>
              <p className="text-[11px] text-slate-500">
                อัปเดตสดทันทีเมื่อมีผู้ลงชื่อเข้าร่วมงาน
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'ปิดเสียงแจ้งเตือน' : 'เปิดเสียงแจ้งเตือน'}
                aria-label={soundEnabled ? 'ปิดเสียงแจ้งเตือน' : 'เปิดเสียงแจ้งเตือน'}
                className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  soundEnabled
                    ? 'border-indigo-200 bg-indigo-50 text-[#4F46E5]'
                    : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  title="ทำเครื่องหมายว่าอ่านแล้วทั้งหมด"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#E11D48] hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  อ่านแล้ว
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-1">
                <p className="text-xs font-medium text-slate-700">
                  ยังไม่มีรายการตอบรับเข้ามา
                </p>
                <p className="text-[11px] text-slate-400">
                  เมื่อมีเจ้าหน้าที่ลงชื่อ ระบบจะเด้งแจ้งเตือนที่นี่ทันที
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                    !item.read ? 'bg-rose-50/55' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${getAvatarColorClass(
                      item.staffSeq
                    )}`}
                  >
                    {getThaiInitial(item.staffName)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {item.staffName}
                      </span>
                      {!item.read && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#E11D48] shrink-0"
                          aria-label="ยังไม่ได้อ่าน"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                      {item.status === 'attending' ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ยืนยันเข้าร่วมงาน
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                          <XCircle className="w-3 h-3" aria-hidden="true" />
                          ไม่สะดวกเข้าร่วม
                        </span>
                      )}
                      {item.status === 'attending' && (
                        <span className="text-slate-500">
                          · {DIETARY_LABEL_MAP[item.dietary] ?? 'อาหารปกติ'}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      ลำดับที่ {String(item.staffSeq).padStart(3, '0')} ·{' '}
                      {formatRelativeThaiTime(item.timestampMs)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Real-Time Floating Toast Popups (Bottom-Right) */}
      {toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            aria-label="การแจ้งเตือนรายชื่อใหม่แบบเรียลไทม์"
            className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 w-[320px] sm:w-[350px] max-w-[calc(100vw-2rem)] pointer-events-none"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="pointer-events-auto bg-white/95 backdrop-blur-xl border border-rose-200/90 shadow-2xl shadow-rose-950/15 rounded-2xl p-3.5 flex items-start gap-3 animate-gentle-in"
              >
                <button
                  type="button"
                  onClick={() => handleSelectItem(toast)}
                  className="flex-1 min-w-0 flex items-start gap-3 text-left cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      toast.status === 'attending'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    {toast.status === 'attending' ? (
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-semibold text-[#E11D48]">
                      มีผู้แจ้งคำตอบเข้ามาใหม่
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {toast.staffName}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {toast.status === 'attending'
                        ? `เข้าร่วมงาน · ${DIETARY_LABEL_MAP[toast.dietary] ?? 'อาหารปกติ'}`
                        : 'แจ้งไม่สะดวกเข้าร่วมงาน'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="ปิดการแจ้งเตือน"
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
