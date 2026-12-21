import { useCallback, useEffect, useRef, useState } from 'react';
import type { DietaryPreference, RsvpRecord, RsvpStatus } from '../types/rsvp';

export interface AdminNotificationItem {
  id: string;
  staffId: string;
  staffSeq: number;
  staffName: string;
  status: RsvpStatus;
  dietary: DietaryPreference;
  note: string;
  timestampMs: number;
  isLive: boolean;
  read: boolean;
}

const SOUND_STORAGE_KEY = 'ny2570_admin_notif_sound';
const MAX_FEED_ITEMS = 25;
const MAX_TOAST_ITEMS = 3;
const TOAST_TTL_MS = 7500;

function getRecordTimestampMs(record: RsvpRecord): number {
  if (record.updatedAt && typeof record.updatedAt.toMillis === 'function') {
    return record.updatedAt.toMillis();
  }
  if (record.createdAt && typeof record.createdAt.toMillis === 'function') {
    return record.createdAt.toMillis();
  }
  return Date.now();
}

function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880]; // E5 -> A5 gentle pleasant chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Browser autoplay policy may block audio before user gesture
  }
}

export function useAdminRsvpNotifications(
  rsvpsByStaffId: Record<string, RsvpRecord>,
  loading: boolean,
  enabled: boolean
) {
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [toasts, setToasts] = useState<AdminNotificationItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const initializedRef = useRef(false);
  const prevSnapshotRef = useRef<Record<string, RsvpRecord>>({});
  const soundEnabledRef = useRef(soundEnabled);
  const toastTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, soundEnabled ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      for (const timerId of Object.values(toastTimersRef.current)) {
        window.clearTimeout(timerId);
      }
      toastTimersRef.current = {};
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    if (toastTimersRef.current[id]) {
      window.clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (!enabled) {
      initializedRef.current = false;
      prevSnapshotRef.current = {};
      setItems([]);
      setToasts([]);
      return;
    }

    if (loading) return;

    // First load after enabling: populate recent history without firing toasts or chime
    if (!initializedRef.current) {
      initializedRef.current = true;
      prevSnapshotRef.current = rsvpsByStaffId;

      const initialRecent: AdminNotificationItem[] = Object.entries(rsvpsByStaffId)
        .map(([staffId, rec]) => ({
          id: `init_${staffId}_${getRecordTimestampMs(rec)}`,
          staffId,
          staffSeq: rec.staffSeq,
          staffName: rec.staffName,
          status: rec.status,
          dietary: rec.dietary,
          note: rec.note || '',
          timestampMs: getRecordTimestampMs(rec),
          isLive: false,
          read: true,
        }))
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, MAX_FEED_ITEMS);

      setItems(initialRecent);
      return;
    }

    // Subsequent live snapshots: detect newly added or status-changed RSVPs
    const prevMap = prevSnapshotRef.current;
    const newlyDetected: AdminNotificationItem[] = [];

    for (const [staffId, rec] of Object.entries(rsvpsByStaffId)) {
      const prevRec = prevMap[staffId];
      const isNewSubmission = !prevRec;
      const isStatusChanged = Boolean(prevRec && prevRec.status !== rec.status);

      if (isNewSubmission || isStatusChanged) {
        const ts = Date.now();
        newlyDetected.push({
          id: `live_${staffId}_${ts}_${Math.random().toString(36).slice(2, 6)}`,
          staffId,
          staffSeq: rec.staffSeq,
          staffName: rec.staffName,
          status: rec.status,
          dietary: rec.dietary,
          note: rec.note || '',
          timestampMs: ts,
          isLive: true,
          read: false,
        });
      }
    }

    prevSnapshotRef.current = rsvpsByStaffId;

    if (newlyDetected.length === 0) return;

    setItems((prev) => [...newlyDetected, ...prev].slice(0, MAX_FEED_ITEMS));
    setToasts((prev) => [...newlyDetected, ...prev].slice(0, MAX_TOAST_ITEMS));

    if (soundEnabledRef.current) {
      playNotificationChime();
    }

    for (const entry of newlyDetected) {
      toastTimersRef.current[entry.id] = window.setTimeout(() => {
        delete toastTimersRef.current[entry.id];
        setToasts((prev) => prev.filter((t) => t.id !== entry.id));
      }, TOAST_TTL_MS);
    }
  }, [rsvpsByStaffId, loading, enabled]);

  const unreadCount = items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);

  const markAllRead = useCallback(() => {
    setItems((prev) => prev.map((item) => (item.read ? item : { ...item, read: true })));
  }, []);

  const markRead = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev);
  }, []);

  return {
    items,
    toasts,
    unreadCount,
    soundEnabled,
    toggleSound,
    markAllRead,
    markRead,
    dismissToast,
  };
}
