import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { RSVP_LIMITS, type RsvpRecord } from '../types/rsvp';

const RSVPS_CACHE_KEY = 'ny2570_rsvps_cache_v1';
const RSVPS_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes client cache for non-admin reads

interface SerializedTimestamp {
  seconds: number;
  nanoseconds: number;
}

interface SerializedRsvpRecord extends Omit<RsvpRecord, 'createdAt' | 'updatedAt'> {
  createdAt?: SerializedTimestamp | null;
  updatedAt?: SerializedTimestamp | null;
}

interface CachedRsvpsPayload {
  savedAt: number;
  records: Record<string, SerializedRsvpRecord>;
}

function serializeTimestamp(ts: Timestamp | null | undefined): SerializedTimestamp | null {
  if (!ts || typeof ts.seconds !== 'number') return null;
  return { seconds: ts.seconds, nanoseconds: ts.nanoseconds ?? 0 };
}

function deserializeTimestamp(ts: SerializedTimestamp | null | undefined): Timestamp | null {
  if (!ts || typeof ts.seconds !== 'number') return null;
  return new Timestamp(ts.seconds, ts.nanoseconds ?? 0);
}

function readRsvpsCache(): { data: Record<string, RsvpRecord>; isFresh: boolean } | null {
  try {
    const raw = window.localStorage.getItem(RSVPS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRsvpsPayload;
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.records) return null;

    const restored: Record<string, RsvpRecord> = {};
    for (const [id, rec] of Object.entries(parsed.records)) {
      restored[id] = {
        ...rec,
        createdAt: deserializeTimestamp(rec.createdAt),
        updatedAt: deserializeTimestamp(rec.updatedAt),
      };
    }

    const isFresh = Date.now() - parsed.savedAt < RSVPS_CACHE_TTL_MS;
    return { data: restored, isFresh };
  } catch {
    return null;
  }
}

function writeRsvpsCache(map: Record<string, RsvpRecord>): void {
  try {
    const serialized: Record<string, SerializedRsvpRecord> = {};
    for (const [id, rec] of Object.entries(map)) {
      serialized[id] = {
        ...rec,
        createdAt: serializeTimestamp(rec.createdAt),
        updatedAt: serializeTimestamp(rec.updatedAt),
      };
    }
    const payload: CachedRsvpsPayload = {
      savedAt: Date.now(),
      records: serialized,
    };
    window.localStorage.setItem(RSVPS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

interface UseRsvpsResult {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loading: boolean;
  error: Error | null;
  upsertLocalRsvp: (staffId: string, record: RsvpRecord) => void;
  removeLocalRsvp: (staffId: string) => void;
}

export function useRsvps(authReady: boolean, realtimeEnabled: boolean): UseRsvpsResult {
  const [rsvpsByStaffId, setRsvpsByStaffId] = useState<Record<string, RsvpRecord>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  const upsertLocalRsvp = useCallback((staffId: string, record: RsvpRecord) => {
    setRsvpsByStaffId((prev) => {
      const next = { ...prev, [staffId]: record };
      writeRsvpsCache(next);
      return next;
    });
  }, []);

  const removeLocalRsvp = useCallback((staffId: string) => {
    setRsvpsByStaffId((prev) => {
      if (!(staffId in prev)) return prev;
      const next = { ...prev };
      delete next[staffId];
      writeRsvpsCache(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!authReady) {
      return;
    }

    setError(null);
    const path = 'rsvps';
    const rsvpsQuery = query(
      collection(db, path),
      where('eventId', '==', RSVP_LIMITS.EVENT_ID),
      limit(200)
    );

    // Admin mode: keep real-time onSnapshot listener for live updates & notifications
    if (realtimeEnabled) {
      setLoading(true);
      const unsubscribe = onSnapshot(
        rsvpsQuery,
        (snapshot) => {
          const nextMap: Record<string, RsvpRecord> = {};
          snapshot.forEach((docSnap) => {
            nextMap[docSnap.id] = docSnap.data() as RsvpRecord;
          });
          setRsvpsByStaffId(nextMap);
          writeRsvpsCache(nextMap);
          setLoading(false);
        },
        (snapshotError) => {
          setLoading(false);
          const cached = readRsvpsCache();
          if (cached) {
            setRsvpsByStaffId(cached.data);
            return;
          }
          try {
            handleFirestoreError(snapshotError, OperationType.LIST, path);
          } catch (wrappedError) {
            setError(
              wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError))
            );
          }
        }
      );

      return unsubscribe;
    }

    // Regular staff / guest mode: serve fresh client cache or perform a single one-time getDocs
    const cached = readRsvpsCache();
    if (cached?.isFresh) {
      setRsvpsByStaffId(cached.data);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    getDocs(rsvpsQuery)
      .then((snapshot) => {
        if (cancelled) return;
        const nextMap: Record<string, RsvpRecord> = {};
        snapshot.forEach((docSnap) => {
          nextMap[docSnap.id] = docSnap.data() as RsvpRecord;
        });
        setRsvpsByStaffId(nextMap);
        writeRsvpsCache(nextMap);
        setLoading(false);
      })
      .catch((fetchError) => {
        if (cancelled) return;
        setLoading(false);
        // If quota is hit temporarily and we have stale cache, gracefully fall back to cached state
        if (cached) {
          setRsvpsByStaffId(cached.data);
          return;
        }
        try {
          handleFirestoreError(fetchError, OperationType.LIST, path);
        } catch (wrappedError) {
          setError(
            wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError))
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, realtimeEnabled]);

  return { rsvpsByStaffId, loading, error, upsertLocalRsvp, removeLocalRsvp };
}
