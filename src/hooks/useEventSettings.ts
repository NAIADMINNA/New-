import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_RSVP_DEADLINE_ISO,
  formatThaiDeadlineDateTime,
  formatThaiDeadlineFull,
  formatThaiDeadlineShort,
  type EventSettingsRecord,
} from '../lib/settingsService';
import { RSVP_LIMITS } from '../types/rsvp';

export interface EventDeadlineState {
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  deadlineFullThai: string;
  deadlineDateTimeThai: string;
  deadlineShortThai: string;
  remainingLabel: string;
  isRsvpClosed: boolean;
  isPastDeadline: boolean;
  loading: boolean;
}

function formatRemainingTime(diffMs: number): string {
  if (diffMs <= 0) return 'สิ้นสุดเวลาการรับคำตอบแล้ว';
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return hours > 0
      ? `เหลือเวลาอีก ${days} วัน ${hours} ชั่วโมง`
      : `เหลือเวลาอีก ${days} วัน`;
  }
  if (hours >= 1) {
    return minutes > 0
      ? `เหลือเวลาอีก ${hours} ชั่วโมง ${minutes} นาที`
      : `เหลือเวลาอีก ${hours} ชั่วโมง`;
  }
  return `เหลือเวลาอีก ${Math.max(1, minutes)} นาที`;
}

export function useEventSettings(authReady: boolean): EventDeadlineState {
  const [rsvpDeadlineIso, setRsvpDeadlineIso] = useState<string>(DEFAULT_RSVP_DEADLINE_ISO);
  const [rsvpClosedManually, setRsvpClosedManually] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const docRef = doc(db, 'settings', RSVP_LIMITS.EVENT_ID);
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<EventSettingsRecord>;
          if (typeof data.rsvpDeadlineIso === 'string' && data.rsvpDeadlineIso.length >= 16) {
            setRsvpDeadlineIso(data.rsvpDeadlineIso);
          }
          setRsvpClosedManually(Boolean(data.rsvpClosedManually));
        } else {
          setRsvpDeadlineIso(DEFAULT_RSVP_DEADLINE_ISO);
          setRsvpClosedManually(false);
        }
        setLoading(false);
      },
      () => {
        // Fallback gracefully to default deadline if settings doc is unreachable
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [authReady]);

  return useMemo(() => {
    const deadlineMs = new Date(rsvpDeadlineIso).getTime();
    const validDeadlineMs = Number.isNaN(deadlineMs)
      ? new Date(DEFAULT_RSVP_DEADLINE_ISO).getTime()
      : deadlineMs;
    const diffMs = validDeadlineMs - nowMs;
    const isPastDeadline = diffMs <= 0;
    const isRsvpClosed = rsvpClosedManually || isPastDeadline;

    return {
      rsvpDeadlineIso,
      rsvpClosedManually,
      deadlineFullThai: formatThaiDeadlineFull(rsvpDeadlineIso),
      deadlineDateTimeThai: formatThaiDeadlineDateTime(rsvpDeadlineIso),
      deadlineShortThai: formatThaiDeadlineShort(rsvpDeadlineIso),
      remainingLabel: rsvpClosedManually
        ? 'ปิดรับชั่วคราวโดยผู้ดูแลระบบ'
        : formatRemainingTime(diffMs),
      isRsvpClosed,
      isPastDeadline,
      loading,
    };
  }, [rsvpDeadlineIso, rsvpClosedManually, nowMs, loading]);
}
