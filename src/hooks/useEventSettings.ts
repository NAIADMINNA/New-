import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { EVENT_INFO } from '../data/staffRoster';
import { db } from '../lib/firebase';
import {
  DEFAULT_RSVP_DEADLINE_ISO,
  formatThaiDeadlineDateTime,
  formatThaiDeadlineFull,
  formatThaiDeadlineShort,
  type EventSettingsRecord,
} from '../lib/settingsService';
import { RSVP_LIMITS } from '../types/rsvp';

const SETTINGS_CACHE_KEY = 'ny2570_newyear2027_settings_cache_v2';
const SETTINGS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache so venue & deadline updates reach guests promptly

interface NormalizedEventSettings {
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  venueName: string;
  showVenueImage: boolean;
  showVenueMap: boolean;
  showVenueFacebook: boolean;
  googleMapUrl: string;
  facebookUrl: string;
}

const DEFAULT_SETTINGS: NormalizedEventSettings = {
  rsvpDeadlineIso: DEFAULT_RSVP_DEADLINE_ISO,
  rsvpClosedManually: false,
  venueName: EVENT_INFO.venue,
  showVenueImage: true,
  showVenueMap: true,
  showVenueFacebook: true,
  googleMapUrl: EVENT_INFO.googleMapUrl,
  facebookUrl: EVENT_INFO.facebookUrl,
};

interface CachedSettingsPayload extends NormalizedEventSettings {
  savedAt: number;
}

function normalizeSettings(
  exists: boolean,
  rawData?: Partial<EventSettingsRecord>
): NormalizedEventSettings {
  if (!exists || !rawData) return DEFAULT_SETTINGS;

  const rsvpDeadlineIso =
    typeof rawData.rsvpDeadlineIso === 'string' && rawData.rsvpDeadlineIso.length >= 16
      ? rawData.rsvpDeadlineIso
      : DEFAULT_RSVP_DEADLINE_ISO;

  const venueName =
    typeof rawData.venueName === 'string' && rawData.venueName.trim().length > 0
      ? rawData.venueName.trim()
      : EVENT_INFO.venue;

  return {
    rsvpDeadlineIso,
    rsvpClosedManually: Boolean(rawData.rsvpClosedManually),
    venueName,
    showVenueImage:
      typeof rawData.showVenueImage === 'boolean' ? rawData.showVenueImage : true,
    showVenueMap:
      typeof rawData.showVenueMap === 'boolean' ? rawData.showVenueMap : true,
    showVenueFacebook:
      typeof rawData.showVenueFacebook === 'boolean' ? rawData.showVenueFacebook : true,
    googleMapUrl:
      typeof rawData.googleMapUrl === 'string'
        ? rawData.googleMapUrl.trim()
        : EVENT_INFO.googleMapUrl,
    facebookUrl:
      typeof rawData.facebookUrl === 'string'
        ? rawData.facebookUrl.trim()
        : EVENT_INFO.facebookUrl,
  };
}

function readSettingsCache(): (NormalizedEventSettings & { isFresh: boolean }) | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSettingsPayload>;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      typeof parsed.rsvpDeadlineIso !== 'string'
    ) {
      return null;
    }
    return {
      ...normalizeSettings(true, parsed),
      isFresh: Date.now() - parsed.savedAt < SETTINGS_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeSettingsCache(settings: NormalizedEventSettings): void {
  try {
    const payload: CachedSettingsPayload = {
      ...settings,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export interface EventDeadlineState extends NormalizedEventSettings {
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
  const [settings, setSettings] = useState<NormalizedEventSettings>(() => {
    const cached = readSettingsCache();
    return cached ? normalizeSettings(true, cached) : DEFAULT_SETTINGS;
  });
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
      const normalized = normalizeSettings(exists, rawData);
      setSettings(normalized);
      writeSettingsCache(normalized);
      setLoading(false);
    };

    // Admin mode: keep live listener so deadline & venue changes reflect immediately
    if (realtimeEnabled) {
      const unsubscribe = onSnapshot(
        docRef,
        (snap) => {
          applySnapshotData(snap.exists(), snap.data() as Partial<EventSettingsRecord> | undefined);
        },
        () => {
          const cached = readSettingsCache();
          if (cached) {
            setSettings(normalizeSettings(true, cached));
          }
          setLoading(false);
        }
      );
      return unsubscribe;
    }

    // Guest mode: serve fresh client cache or perform a single one-time getDoc
    const cached = readSettingsCache();
    if (cached?.isFresh) {
      setSettings(normalizeSettings(true, cached));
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
          setSettings(normalizeSettings(true, cached));
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, realtimeEnabled]);

  return useMemo(() => {
    const deadlineMs = new Date(settings.rsvpDeadlineIso).getTime();
    const validDeadlineMs = Number.isNaN(deadlineMs)
      ? new Date(DEFAULT_RSVP_DEADLINE_ISO).getTime()
      : deadlineMs;
    const diffMs = validDeadlineMs - nowMs;
    const isPastDeadline = diffMs <= 0;
    const isRsvpClosed = settings.rsvpClosedManually || isPastDeadline;

    return {
      ...settings,
      deadlineFullThai: formatThaiDeadlineFull(settings.rsvpDeadlineIso),
      deadlineDateTimeThai: formatThaiDeadlineDateTime(settings.rsvpDeadlineIso),
      deadlineShortThai: formatThaiDeadlineShort(settings.rsvpDeadlineIso),
      remainingLabel: settings.rsvpClosedManually ? '' : formatRemainingTime(diffMs),
      isRsvpClosed,
      isPastDeadline,
      loading,
    };
  }, [settings, nowMs, loading]);
}
