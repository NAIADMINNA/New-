import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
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

export async function saveStaffRsvp(
  staff: StaffMember,
  input: RsvpSubmissionInput,
  user: User,
  existingRecord: RsvpRecord | undefined
): Promise<void> {
  if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staff.id)) {
    throw new Error('รหัสเจ้าหน้าที่ไม่ถูกต้อง');
  }
  if (!RSVP_LIMITS.UID_PATTERN.test(user.uid)) {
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

  if (!existingRecord) {
    const submittedByName =
      sanitizeString(user.displayName || 'เจ้าหน้าที่ สบต.', RSVP_LIMITS.SUBMITTED_BY_NAME_MAX) ||
      'เจ้าหน้าที่ สบต.';

    try {
      await setDoc(docRef, {
        eventId: RSVP_LIMITS.EVENT_ID,
        staffSeq: staff.seq,
        staffName: sanitizeString(staff.fullName, RSVP_LIMITS.STAFF_NAME_MAX),
        groupCode: staff.groupCode,
        groupName: sanitizeString(staff.groupName, RSVP_LIMITS.GROUP_NAME_MAX),
        employeeType: sanitizeString(staff.employeeType, RSVP_LIMITS.EMPLOYEE_TYPE_MAX),
        status,
        dietary,
        note,
        checkedIn: false,
        submittedByUid: user.uid.slice(0, RSVP_LIMITS.SUBMITTED_BY_UID_MAX),
        submittedByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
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
