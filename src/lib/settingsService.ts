import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { RSVP_LIMITS } from '../types/rsvp';
import { db, handleFirestoreError, OperationType } from './firebase';

// Default closing deadline: Monday, 4 January 2027 (2570 B.E.) at 16:30 Bangkok Time (+07:00)
export const DEFAULT_RSVP_DEADLINE_ISO = '2027-01-04T16:30:00+07:00';

export const DEADLINE_ISO_PATTERN =
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(\+07:00|Z)$/;

export interface EventSettingsRecord {
  eventId: string;
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface SaveEventSettingsInput {
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
}

export async function saveEventSettings(
  input: SaveEventSettingsInput,
  user: User
): Promise<void> {
  if (!DEADLINE_ISO_PATTERN.test(input.rsvpDeadlineIso)) {
    throw new Error('รูปแบบวันและเวลาสิ้นสุดไม่ถูกต้อง');
  }
  if (!RSVP_LIMITS.UID_PATTERN.test(user.uid)) {
    throw new Error('รหัสผู้ดูแลระบบไม่ถูกต้อง');
  }

  const path = `settings/${RSVP_LIMITS.EVENT_ID}`;
  const docRef = doc(db, 'settings', RSVP_LIMITS.EVENT_ID);

  try {
    await setDoc(docRef, {
      eventId: RSVP_LIMITS.EVENT_ID,
      rsvpDeadlineIso: input.rsvpDeadlineIso,
      rsvpClosedManually: Boolean(input.rsvpClosedManually),
      updatedByUid: user.uid.slice(0, RSVP_LIMITS.SUBMITTED_BY_UID_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function formatThaiDeadlineFull(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return 'วันจันทร์ที่ 4 มกราคม 2570 เวลา 16:30 น.';
  }
  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${datePart} เวลา ${timePart} น.`;
}

export function formatThaiDeadlineDateTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '4 มกราคม 2570 เวลา 16:30 น.';
  }
  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${datePart} เวลา ${timePart} น.`;
}

export function formatThaiDeadlineShort(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return '4 ม.ค. 2570 เวลา 16:30 น.';
  }
  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${datePart} เวลา ${timePart} น.`;
}

export function extractBangkokDateAndTime(isoString: string): {
  dateValue: string;
  timeValue: string;
} {
  const match = isoString.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (match) {
    return { dateValue: match[1], timeValue: match[2] };
  }
  return { dateValue: '2027-01-04', timeValue: '16:30' };
}

export function buildBangkokDeadlineIso(dateValue: string, timeValue: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateValue) ? dateValue : '2027-01-04';
  const cleanTime = /^\d{2}:\d{2}$/.test(timeValue) ? timeValue : '16:30';
  return `${cleanDate}T${cleanTime}:00+07:00`;
}
