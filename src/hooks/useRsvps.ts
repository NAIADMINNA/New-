import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { RSVP_LIMITS, type RsvpRecord } from '../types/rsvp';

interface UseRsvpsResult {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loading: boolean;
  error: Error | null;
}

export function useRsvps(authReady: boolean, uid: string | null): UseRsvpsResult {
  const [rsvpsByStaffId, setRsvpsByStaffId] = useState<Record<string, RsvpRecord>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!authReady || !uid) {
      setRsvpsByStaffId({});
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const path = 'rsvps';
    const liveQuery = query(
      collection(db, path),
      where('eventId', '==', RSVP_LIMITS.EVENT_ID),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const nextMap: Record<string, RsvpRecord> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as RsvpRecord;
          nextMap[docSnap.id] = data;
        });
        setRsvpsByStaffId(nextMap);
        setLoading(false);
      },
      (snapshotError) => {
        setLoading(false);
        try {
          handleFirestoreError(snapshotError, OperationType.LIST, path);
        } catch (wrappedError) {
          setError(wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  return { rsvpsByStaffId, loading, error };
}
