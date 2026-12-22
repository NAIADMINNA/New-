import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_RSVP_DEADLINE_ISO,
  formatThaiDeadlineDateTime,
  formatThaiDeadlineFull,
  formatThaiDeadlineShort,
  type EventSettingsRecord,
} from '../lib/settingsService';
import { RSVP_LIMITS } from '../types/rsvp';

const SETTINGS_CACHE_KEY = 'ny2570_newyear2027_settings_cache_v1';
const SETTINGS_CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes cache for non-admin reads

interface CachedSettingsPayload {
  savedAt: number;
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
}

function readSettingsCache(): {
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  isFresh: boolean;
} | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSettingsPayload;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      typeof parsed.rsvpDeadlineIso !== 'string'
    ) {
      return null;
    }
    return {
      rsvpDeadlineIso: parsed.rsvpDeadlineIso,
      rsvpClosedManually: Boolean(parsed.rsvpClosedManually),
      isFresh: Date.now() - parsed.savedAt < SETTINGS_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeSettingsCache(rsvpDeadlineIso: string, rsvpClosedManually: boolean): void {
  try {
    const payload: CachedSettingsPayload = {
      savedAt: Date.now(),
      rsvpDeadlineIso,
      rsvpClosedManually,
    };
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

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

export function useEventSettings(
  authReady: boolean,
  realtimeEnabled = false
): EventDeadlineState {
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

    const applySnapshotData = (exists: boolean, rawData?: Partial<EventSettingsRecord>) => {
      const nextIso =
        exists &&
        typeof rawData?.rsvpDeadlineIso === 'string' &&
        rawData.rsvpDeadlineIso.length >= 16
          ? rawData.rsvpDeadlineIso
          : DEFAULT_RSVP_DEADLINE_ISO;
      const nextManualClosed = exists ? Boolean(rawData?.rsvpClosedManually) : false;

      setRsvpDeadlineIso(nextIso);
      setRsvpClosedManually(nextManualClosed);
      writeSettingsCache(nextIso, nextManualClosed);
      setLoading(false);
    };

    // Admin mode: keep live listener so deadline changes reflect immediately
    if (realtimeEnabled) {
      const unsubscribe = onSnapshot(
        docRef,
        (snap) => {
          applySnapshotData(snap.exists(), snap.data() as Partial<EventSettingsRecord> | undefined);
        },
        () => {
          const cached = readSettingsCache();
          if (cached) {
            setRsvpDeadlineIso(cached.rsvpDeadlineIso);
            setRsvpClosedManually(cached.rsvpClosedManually);
          }
          setLoading(false);
        }
      );
      return unsubscribe;
    }

    // Guest mode: serve fresh client cache or perform a single one-time getDoc
    const cached = readSettingsCache();
    if (cached?.isFresh) {
      setRsvpDeadlineIso(cached.rsvpDeadlineIso);
      setRsvpClosedManually(cached.rsvpClosedManually);
      setLoading(false);
      return;
    }

    let cancelled = false;
    getDoc(docRef)
      .then((snap) => {
        if (cancelled) return;
        applySnapshotData(snap.exists(), snap.data() as Partial<EventSettingsRecord> | undefined);
      })
      .catch(() => {
        if (cancelled) return;
        if (cached) {
          setRsvpDeadlineIso(cached.rsvpDeadlineIso);
          setRsvpClosedManually(cached.rsvpClosedManually);
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, realtimeEnabled]);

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
        ? ''
        : formatRemainingTime(diffMs),
      isRsvpClosed,
      isPastDeadline,
      loading,
    };
  }, [rsvpDeadlineIso, rsvpClosedManually, nowMs, loading]);
}
