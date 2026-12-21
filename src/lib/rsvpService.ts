import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { StaffMember } from '../data/staffRoster';
import {
  RSVP_LIMITS,
  type DietaryPreference,
  type RsvpRecord,
  type RsvpStatus,
} from '../types/rsvp';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface RsvpSubmissionInput {
  status: RsvpStatus;
  dietary: DietaryPreference;
  note: string;
}

const VALID_STATUSES: ReadonlySet<RsvpStatus> = new Set([
  'attending',
  'not_attending',
]);

const VALID_DIETARY: ReadonlySet<DietaryPreference> = new Set([
  'normal',
  'halal',
  'vegetarian',
  'no_pork',
  'seafood_allergy',
  'other',
]);

function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

const GUEST_ID_STORAGE_KEY = 'ny2570_guest_uid';
let fallbackGuestId: string | null = null;

export function getOrCreateGuestId(): string {
  const generate = (): string => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let suffix = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < bytes.length; i++) {
        suffix += chars[bytes[i] % chars.length];
      }
    } else {
      for (let i = 0; i < 16; i++) {
        suffix += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    return `guest_${suffix}`;
  };

  try {
    const existing = window.localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{8,50}$/.test(existing)) {
      return existing;
    }
    const created = generate();
    window.localStorage.setItem(GUEST_ID_STORAGE_KEY, created);
    return created;
  } catch {
    if (!fallbackGuestId) {
      fallbackGuestId = generate();
    }
    return fallbackGuestId;
  }
}

export async function saveStaffRsvp(
  staff: StaffMember,
  input: RsvpSubmissionInput,
  user: User | null,
  existingRecord: RsvpRecord | undefined
): Promise<RsvpRecord> {
  if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staff.id)) {
    throw new Error('รหัสเจ้าหน้าที่ไม่ถูกต้อง');
  }

  const submitterUid = user ? user.uid : getOrCreateGuestId();
  if (!RSVP_LIMITS.UID_PATTERN.test(submitterUid)) {
    throw new Error('รหัสผู้ใช้งานไม่ถูกต้อง');
  }

  const status: RsvpStatus = VALID_STATUSES.has(input.status)
    ? input.status
    : 'attending';

  const dietary: DietaryPreference =
    status === 'attending' && VALID_DIETARY.has(input.dietary)
      ? input.dietary
      : 'normal';

  const note = sanitizeString(input.note, RSVP_LIMITS.NOTE_MAX);
  const path = `rsvps/${staff.id}`;
  const docRef = doc(db, 'rsvps', staff.id);
  const localNow = Timestamp.now();

  if (!existingRecord) {
    const submittedByName = user
      ? sanitizeString(user.displayName || 'เจ้าหน้าที่ สบต.', RSVP_LIMITS.SUBMITTED_BY_NAME_MAX) ||
        'เจ้าหน้าที่ สบต.'
      : 'ลงชื่อด้วยตนเอง';

    const cleanUid = submitterUid.slice(0, RSVP_LIMITS.SUBMITTED_BY_UID_MAX);
    const cleanStaffName = sanitizeString(staff.fullName, RSVP_LIMITS.STAFF_NAME_MAX);
    const cleanGroupName = sanitizeString(staff.groupName, RSVP_LIMITS.GROUP_NAME_MAX);
    const cleanEmployeeType = sanitizeString(staff.employeeType, RSVP_LIMITS.EMPLOYEE_TYPE_MAX);

    try {
      await setDoc(docRef, {
        eventId: RSVP_LIMITS.EVENT_ID,
        staffSeq: staff.seq,
        staffName: cleanStaffName,
        groupCode: staff.groupCode,
        groupName: cleanGroupName,
        employeeType: cleanEmployeeType,
        status,
        dietary,
        note,
        checkedIn: false,
        submittedByUid: cleanUid,
        submittedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return {
      eventId: RSVP_LIMITS.EVENT_ID,
      staffSeq: staff.seq,
      staffName: cleanStaffName,
      groupCode: staff.groupCode,
      groupName: cleanGroupName,
      employeeType: cleanEmployeeType,
      status,
      dietary,
      note,
      checkedIn: false,
      submittedByUid: cleanUid,
      submittedByName,
      createdAt: localNow,
      updatedAt: localNow,
    };
  }

  try {
    await updateDoc(docRef, {
      status,
      dietary,
      note,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...existingRecord,
    status,
    dietary,
    note,
    updatedAt: localNow,
  };
}

export async function toggleStaffCheckIn(
  staffId: string,
  nextCheckedIn: boolean
): Promise<void> {
  if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staffId)) {
    throw new Error('รหัสเจ้าหน้าที่ไม่ถูกต้อง');
  }
  const path = `rsvps/${staffId}`;
  try {
    await updateDoc(doc(db, 'rsvps', staffId), {
      checkedIn: Boolean(nextCheckedIn),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffRsvp(staffId: string): Promise<void> {
  if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staffId)) {
    throw new Error('รหัสเจ้าหน้าที่ไม่ถูกต้อง');
  }
  const path = `rsvps/${staffId}`;
  try {
    await deleteDoc(doc(db, 'rsvps', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
