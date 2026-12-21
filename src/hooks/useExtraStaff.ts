import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { STAFF_ROSTER, type StaffMember } from '../data/staffRoster';
import { db } from '../lib/firebase';
import {
  extraStaffRecordToMember,
  type ExtraStaffRecord,
} from '../lib/extraStaffService';
import { RSVP_LIMITS } from '../types/rsvp';

const EXTRA_STAFF_CACHE_KEY = 'ny2570_extra_staff_cache_v1';
const EXTRA_STAFF_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache for guests

interface CachedExtraStaffPayload {
  savedAt: number;
  items: ExtraStaffRecord[];
}

function readExtraStaffCache(): { items: StaffMember[]; isFresh: boolean } | null {
  try {
    const raw = window.localStorage.getItem(EXTRA_STAFF_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedExtraStaffPayload;
    if (!parsed || typeof parsed.savedAt !== 'number' || !Array.isArray(parsed.items)) {
      return null;
    }
    const members = parsed.items
      .filter((r) => r && typeof r.staffSeq === 'number' && typeof r.fullName === 'string')
      .map(extraStaffRecordToMember)
      .sort((a, b) => a.seq - b.seq);
    return {
      items: members,
      isFresh: Date.now() - parsed.savedAt < EXTRA_STAFF_CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

function writeExtraStaffCache(members: StaffMember[]): void {
  try {
    const items: ExtraStaffRecord[] = members.map((m) => ({
      eventId: RSVP_LIMITS.EVENT_ID,
      staffSeq: m.seq,
      fullName: m.fullName,
      addedByUid: 'admin',
    }));
    const payload: CachedExtraStaffPayload = {
      savedAt: Date.now(),
      items,
    };
    window.localStorage.setItem(EXTRA_STAFF_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function useExtraStaff(authReady: boolean, realtimeEnabled: boolean) {
  const [extraStaff, setExtraStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const addLocalExtraStaff = useCallback((member: StaffMember) => {
    setExtraStaff((prev) => {
      const filtered = prev.filter((m) => m.id !== member.id);
      const next = [...filtered, member].sort((a, b) => a.seq - b.seq);
      writeExtraStaffCache(next);
      return next;
    });
  }, []);

  const removeLocalExtraStaff = useCallback((staffId: string) => {
    setExtraStaff((prev) => {
      const next = prev.filter((m) => m.id !== staffId);
      writeExtraStaffCache(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!authReady) return;

    const extraQuery = query(
      collection(db, 'extraStaff'),
      where('eventId', '==', RSVP_LIMITS.EVENT_ID),
      limit(200)
    );

    if (realtimeEnabled) {
      const unsubscribe = onSnapshot(
        extraQuery,
        (snapshot) => {
          const list: StaffMember[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as ExtraStaffRecord;
            if (typeof data.staffSeq === 'number' && typeof data.fullName === 'string') {
              list.push(extraStaffRecordToMember(data));
            }
          });
          list.sort((a, b) => a.seq - b.seq);
          setExtraStaff(list);
          writeExtraStaffCache(list);
          setLoading(false);
        },
        () => {
          const cached = readExtraStaffCache();
          if (cached) setExtraStaff(cached.items);
          setLoading(false);
        }
      );
      return unsubscribe;
    }

    const cached = readExtraStaffCache();
    if (cached?.isFresh) {
      setExtraStaff(cached.items);
      setLoading(false);
      return;
    }

    let cancelled = false;
    getDocs(extraQuery)
      .then((snapshot) => {
        if (cancelled) return;
        const list: StaffMember[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ExtraStaffRecord;
          if (typeof data.staffSeq === 'number' && typeof data.fullName === 'string') {
            list.push(extraStaffRecordToMember(data));
          }
        });
        list.sort((a, b) => a.seq - b.seq);
        setExtraStaff(list);
        writeExtraStaffCache(list);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (cached) setExtraStaff(cached.items);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, realtimeEnabled]);

  const allStaff = useMemo(() => {
    if (extraStaff.length === 0) return STAFF_ROSTER;
    return [...STAFF_ROSTER, ...extraStaff].sort((a, b) => a.seq - b.seq);
  }, [extraStaff]);

  return {
    extraStaff,
    allStaff,
    loading,
    addLocalExtraStaff,
    removeLocalExtraStaff,
  };
}
