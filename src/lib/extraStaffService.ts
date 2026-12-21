import type { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { StaffMember } from '../data/staffRoster';
import { RSVP_LIMITS } from '../types/rsvp';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface ExtraStaffRecord {
  eventId: 'ny2570';
  staffSeq: number;
  fullName: string;
  addedByUid: string;
  createdAt?: unknown;
}

export function extraStaffRecordToMember(record: ExtraStaffRecord): StaffMember {
  return {
    id: `staff_${record.staffSeq}`,
    seq: record.staffSeq,
    fullName: record.fullName,
    position: '',
    employeeType: 'เพิ่มเติม',
    role: '',
    groupCode: 2,
    groupName: 'รายชื่อเพิ่มเติม',
    subUnit: '',
    actualLocation: '',
  };
}

export async function addExtraStaffMember(
  rawFullName: string,
  allStaff: StaffMember[],
  user: User
): Promise<StaffMember> {
  const fullName = rawFullName.trim().replace(/\s+/g, ' ').slice(0, RSVP_LIMITS.STAFF_NAME_MAX);
  if (fullName.length < 2) {
    throw new Error('กรุณากรอกชื่อ-นามสกุลอย่างน้อย 2 ตัวอักษร');
  }
  if (!RSVP_LIMITS.UID_PATTERN.test(user.uid)) {
    throw new Error('รหัสผู้ดูแลระบบไม่ถูกต้อง');
  }

  const normalizedIncoming = fullName.toLowerCase();
  const duplicate = allStaff.find((s) => s.fullName.trim().toLowerCase() === normalizedIncoming);
  if (duplicate) {
    throw new Error(`มีรายชื่อ "${duplicate.fullName}" (ลำดับที่ ${duplicate.seq}) อยู่ในระบบแล้ว`);
  }

  const maxExistingSeq = allStaff.reduce((max, s) => Math.max(max, s.seq), 177);
  const nextSeq = Math.max(RSVP_LIMITS.EXTRA_STAFF_SEQ_MIN, maxExistingSeq + 1);
  if (nextSeq > RSVP_LIMITS.STAFF_SEQ_MAX) {
    throw new Error('จำนวนรายชื่อเพิ่มเติมเต็มขีดจำกัดของระบบแล้ว');
  }

  const staffId = `staff_${nextSeq}`;
  const path = `extraStaff/${staffId}`;
  const docRef = doc(db, 'extraStaff', staffId);

  try {
    await setDoc(docRef, {
      eventId: RSVP_LIMITS.EVENT_ID,
      staffSeq: nextSeq,
      fullName,
      addedByUid: user.uid.slice(0, RSVP_LIMITS.SUBMITTED_BY_UID_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return extraStaffRecordToMember({
    eventId: RSVP_LIMITS.EVENT_ID,
    staffSeq: nextSeq,
    fullName,
    addedByUid: user.uid,
  });
}

export async function deleteExtraStaffMember(staffId: string): Promise<void> {
  if (!RSVP_LIMITS.STAFF_ID_PATTERN.test(staffId)) {
    throw new Error('รหัสเจ้าหน้าที่ไม่ถูกต้อง');
  }
  const path = `extraStaff/${staffId}`;
  try {
    await deleteDoc(doc(db, 'extraStaff', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
