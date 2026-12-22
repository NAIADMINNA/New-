import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { RSVP_LIMITS, type RsvpRecord } from '../types/rsvp';

const RSVPS_CACHE_KEY = 'ny2570_newyear2027_rsvps_cache_v1';
const RSVPS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes cache for non-admin full-list reads

const COUNTS_CACHE_KEY = 'ny2570_newyear2027_counts_cache_v1';
const COUNTS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes cache for lightweight homepage counts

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

export interface RsvpSummaryCounts {
  attending: number;
  notAttending: number;
  responded: number;
  exactBreakdown: boolean;
}

interface CachedCountsPayload extends RsvpSummaryCounts {
  savedAt: number;
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  const code =
    typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'resource-exhausted' ||
    msg.includes('Quota exceeded') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

function serializeTimestamp(ts: Timestamp | null | undefined): SerializedTimestamp | null {
  if (!ts || typeof ts.seconds !== 'number') return null;
  return { seconds: ts.seconds, nanoseconds: ts.nanoseconds ?? 0 };
}

function deserializeTimestamp(ts: SerializedTimestamp | null | undefined): Timestamp | null {
  if (!ts || typeof ts.seconds !== 'number') return null;
  return new Timestamp(ts.seconds, ts.nanoseconds ?? 0);
}

function computeCountsFromMap(map: Record<string, RsvpRecord>): RsvpSummaryCounts {
  let attending = 0;
  let notAttending = 0;
  for (const rec of Object.values(map)) {
    if (rec.status === 'attending') attending++;
    else notAttending++;
  }
  return {
    attending,
    notAttending,
    responded: attending + notAttending,
    exactBreakdown: true,
  };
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
    writeCountsCache(computeCountsFromMap(map));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readCountsCache(): { counts: RsvpSummaryCounts; isFresh: boolean } | null {
  try {
    const raw = window.localStorage.getItem(COUNTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCountsPayload;
    if (!parsed || typeof parsed.savedAt !== 'number' || typeof parsed.responded !== 'number') {
      return null;
    }
    return {
      counts: {
        attending: parsed.attending ?? 0,
        notAttending: parsed.notAttending ?? 0,
        responded: parsed.responded,
        exactBreakdown: Boolean(parsed.exactBreakdown),
      },
      isFresh: Date.now() - parsed.savedAt < COUNTS_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeCountsCache(counts: RsvpSummaryCounts): void {
  try {
    const payload: CachedCountsPayload = {
      ...counts,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(COUNTS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

interface UseRsvpsResult {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  summaryCounts: RsvpSummaryCounts | null;
  fullListLoaded: boolean;
  loading: boolean;
  loadingStaffId: string | null;
  quotaExceeded: boolean;
  error: Error | null;
  loadStaffRsvp: (staffId: string) => Promise<void>;
  loadStaffRsvps: (staffIds: string[]) => Promise<void>;
  upsertLocalRsvp: (staffId: string, record: RsvpRecord) => void;
  removeLocalRsvp: (staffId: string) => void;
}

export function useRsvps(
  authReady: boolean,
  realtimeEnabled: boolean,
  needFullList: boolean
): UseRsvpsResult {
  const [rsvpsByStaffId, setRsvpsByStaffId] = useState<Record<string, RsvpRecord>>({});
  const [summaryCounts, setSummaryCounts] = useState<RsvpSummaryCounts | null>(null);
  const [fullListLoaded, setFullListLoaded] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingStaffId, setLoadingStaffId] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchedSingleIdsRef = useRef<Set<string>>(new Set());

  const upsertLocalRsvp = useCallback((staffId: string, record: RsvpRecord) => {
    fetchedSingleIdsRef.current.add(staffId);
    setRsvpsByStaffId((prev) => {
      const existed = prev[staffId];
      const next = { ...prev, [staffId]: record };
      if (fullListLoaded) {
        writeRsvpsCache(next);
        setSummaryCounts(computeCountsFromMap(next));
      } else {
        setSummaryCounts((prevCounts) => {
          if (!prevCounts) return prevCounts;
          let attending = prevCounts.attending;
          let notAttending = prevCounts.notAttending;
          let responded = prevCounts.responded;

          if (!existed) {
            responded += 1;
            if (record.status === 'attending') attending += 1;
            else notAttending += 1;
          } else if (existed.status !== record.status) {
            if (record.status === 'attending') {
              attending += 1;
              notAttending = Math.max(0, notAttending - 1);
            } else {
              notAttending += 1;
              attending = Math.max(0, attending - 1);
            }
          }
          const updated = { ...prevCounts, attending, notAttending, responded };
          writeCountsCache(updated);
          return updated;
        });
      }
      return next;
    });
  }, [fullListLoaded]);

  const removeLocalRsvp = useCallback((staffId: string) => {
    fetchedSingleIdsRef.current.add(staffId);
    setRsvpsByStaffId((prev) => {
      if (!(staffId in prev)) return prev;
      const removed = prev[staffId];
      const next = { ...prev };
      delete next[staffId];
      if (fullListLoaded) {
        writeRsvpsCache(next);
        setSummaryCounts(computeCountsFromMap(next));
      } else {
        setSummaryCounts((prevCounts) => {
          if (!prevCounts) return prevCounts;
          const attending =
            removed.status === 'attending'
              ? Math.max(0, prevCounts.attending - 1)
              : prevCounts.attending;
          const notAttending =
            removed.status === 'not_attending'
              ? Math.max(0, prevCounts.notAttending - 1)
              : prevCounts.notAttending;
          const responded = Math.max(0, prevCounts.responded - 1);
          const updated = { ...prevCounts, attending, notAttending, responded };
          writeCountsCache(updated);
          return updated;
        });
      }
      return next;
    });
  }, [fullListLoaded]);

  const loadStaffRsvp = useCallback(
    async (staffId: string): Promise<void> => {
      if (!authReady || fullListLoaded || fetchedSingleIdsRef.current.has(staffId)) {
        return;
      }
      if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staffId)) {
        return;
      }

      setLoadingStaffId(staffId);
      const docPath = `rsvps/${staffId}`;
      try {
        const snap = await getDoc(doc(db, 'rsvps', staffId));
        fetchedSingleIdsRef.current.add(staffId);
        setQuotaExceeded(false);
        if (snap.exists()) {
          const data = snap.data() as RsvpRecord;
          setRsvpsByStaffId((prev) => ({ ...prev, [staffId]: data }));
        }
      } catch (fetchError) {
        if (isQuotaExceededError(fetchError)) {
          console.warn('Firestore single RSVP quota limit reached:', fetchError);
          setQuotaExceeded(true);
        } else {
          try {
            handleFirestoreError(fetchError, OperationType.GET, docPath);
          } catch (wrappedError) {
            setError(
              wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError))
            );
          }
        }
      } finally {
        setLoadingStaffId((prev) => (prev === staffId ? null : prev));
      }
    },
    [authReady, fullListLoaded]
  );

  const loadStaffRsvps = useCallback(
    async (staffIds: string[]): Promise<void> => {
      if (!authReady || fullListLoaded || staffIds.length === 0) return;
      const toFetch = staffIds
        .filter((id) => RSVP_LIMITS.STAFF_ID_PATTERN.test(id) && !fetchedSingleIdsRef.current.has(id))
        .slice(0, 15);
      if (toFetch.length === 0) return;

      for (const id of toFetch) {
        fetchedSingleIdsRef.current.add(id);
      }

      try {
        const results = await Promise.all(
          toFetch.map(async (id) => {
            const snap = await getDoc(doc(db, 'rsvps', id));
            return snap.exists() ? ([id, snap.data() as RsvpRecord] as const) : null;
          })
        );
        setQuotaExceeded(false);
        const found = results.filter(
          (entry): entry is readonly [string, RsvpRecord] => entry !== null
        );
        if (found.length > 0) {
          setRsvpsByStaffId((prev) => {
            const next = { ...prev };
            for (const [id, rec] of found) {
              next[id] = rec;
            }
            return next;
          });
        }
      } catch (fetchError) {
        for (const id of toFetch) {
          fetchedSingleIdsRef.current.delete(id);
        }
        if (isQuotaExceededError(fetchError)) {
          console.warn('Firestore batch single RSVP quota limit reached:', fetchError);
          setQuotaExceeded(true);
        }
      }
    },
    [authReady, fullListLoaded]
  );

  useEffect(() => {
    if (!authReady) {
      return;
    }

    setError(null);
    const path = 'rsvps';
    const rsvpsQuery = query(
      collection(db, path),
      where('eventId', '==', RSVP_LIMITS.EVENT_ID),
      limit(250)
    );

    // 1. Admin mode: keep real-time onSnapshot listener for live updates & notifications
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
          setSummaryCounts(computeCountsFromMap(nextMap));
          setFullListLoaded(true);
          setQuotaExceeded(false);
          writeRsvpsCache(nextMap);
          setLoading(false);
        },
        (snapshotError) => {
          setLoading(false);
          const cached = readRsvpsCache();
          if (cached) {
            setRsvpsByStaffId(cached.data);
            setSummaryCounts(computeCountsFromMap(cached.data));
            setFullListLoaded(true);
          }
          if (isQuotaExceededError(snapshotError)) {
            console.warn('Firestore admin snapshot quota limit reached:', snapshotError);
            setQuotaExceeded(true);
            return;
          }
          if (cached) return;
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

    const cachedFull = readRsvpsCache();

    // 2. Lightweight Homepage Mode (non-admin on RSVP tab):
    // Avoid reading 177+ full documents; only read 2 aggregate counts (2 read units) + single getDoc on click.
    if (!needFullList) {
      if (cachedFull?.isFresh) {
        setRsvpsByStaffId(cachedFull.data);
        setSummaryCounts(computeCountsFromMap(cachedFull.data));
        setFullListLoaded(true);
        setLoading(false);
        return;
      }

      const cachedCounts = readCountsCache();
      if (cachedCounts?.isFresh) {
        setSummaryCounts(cachedCounts.counts);
        setLoading(false);
        return;
      }

      let cancelled = false;
      setLoading(true);

      const loadAggregateCounts = async () => {
        try {
          const attendingQ = query(
            collection(db, path),
            where('eventId', '==', RSVP_LIMITS.EVENT_ID),
            where('status', '==', 'attending')
          );
          const notAttendingQ = query(
            collection(db, path),
            where('eventId', '==', RSVP_LIMITS.EVENT_ID),
            where('status', '==', 'not_attending')
          );

          const [attSnap, notAttSnap] = await Promise.all([
            getCountFromServer(attendingQ),
            getCountFromServer(notAttendingQ),
          ]);
          if (cancelled) return;

          const attending = attSnap.data().count;
          const notAttending = notAttSnap.data().count;
          const counts: RsvpSummaryCounts = {
            attending,
            notAttending,
            responded: attending + notAttending,
            exactBreakdown: true,
          };
          setSummaryCounts(counts);
          writeCountsCache(counts);
          setQuotaExceeded(false);
          setLoading(false);
        } catch (countErr) {
          if (cancelled) return;

          // If composite index is missing, fall back to single-field total count (1 read unit)
          const errCode =
            typeof countErr === 'object' && countErr !== null && 'code' in countErr
              ? String((countErr as { code?: string }).code)
              : '';
          if (errCode === 'failed-precondition') {
            try {
              const totalSnap = await getCountFromServer(
                query(collection(db, path), where('eventId', '==', RSVP_LIMITS.EVENT_ID))
              );
              if (cancelled) return;
              const counts: RsvpSummaryCounts = {
                attending: 0,
                notAttending: 0,
                responded: totalSnap.data().count,
                exactBreakdown: false,
              };
              setSummaryCounts(counts);
              writeCountsCache(counts);
              setQuotaExceeded(false);
              setLoading(false);
              return;
            } catch (fallbackErr) {
              if (cancelled) return;
              countErr = fallbackErr;
            }
          }

          setLoading(false);
          if (cachedFull) {
            setRsvpsByStaffId(cachedFull.data);
            setSummaryCounts(computeCountsFromMap(cachedFull.data));
            setFullListLoaded(true);
          } else if (cachedCounts) {
            setSummaryCounts(cachedCounts.counts);
          }

          if (isQuotaExceededError(countErr)) {
            console.warn('Firestore count quota limit reached:', countErr);
            setQuotaExceeded(true);
            return;
          }

          if (cachedFull || cachedCounts) return;
          try {
            handleFirestoreError(countErr, OperationType.LIST, path);
          } catch (wrappedError) {
            setError(
              wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError))
            );
          }
        }
      };

      void loadAggregateCounts();
      return () => {
        cancelled = true;
      };
    }

    // 3. Full-List Mode (non-admin visiting Roster / Summary / Settings):
    // Serve fresh 30-min client cache or perform a single one-time getDocs
    if (cachedFull?.isFresh) {
      setRsvpsByStaffId(cachedFull.data);
      setSummaryCounts(computeCountsFromMap(cachedFull.data));
      setFullListLoaded(true);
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
        setSummaryCounts(computeCountsFromMap(nextMap));
        setFullListLoaded(true);
        setQuotaExceeded(false);
        writeRsvpsCache(nextMap);
        setLoading(false);
      })
      .catch((fetchError) => {
        if (cancelled) return;
        setLoading(false);
        if (cachedFull) {
          setRsvpsByStaffId(cachedFull.data);
          setSummaryCounts(computeCountsFromMap(cachedFull.data));
          setFullListLoaded(true);
        }
        if (isQuotaExceededError(fetchError)) {
          console.warn('Firestore full list quota limit reached:', fetchError);
          setQuotaExceeded(true);
          return;
        }
        if (cachedFull) return;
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
  }, [authReady, realtimeEnabled, needFullList]);

  return {
    rsvpsByStaffId,
    summaryCounts,
    fullListLoaded,
    loading,
    loadingStaffId,
    quotaExceeded,
    error,
    loadStaffRsvp,
    loadStaffRsvps,
    upsertLocalRsvp,
    removeLocalRsvp,
  };
}
