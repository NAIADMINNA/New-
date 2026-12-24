import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { EVENT_INFO } from '../data/staffRoster';
import { RSVP_LIMITS } from '../types/rsvp';
import { db, handleFirestoreError, OperationType } from './firebase';

// Default closing deadline: Monday, 4 January 2027 (2570 B.E.) at 16:30 Bangkok Time (+07:00)
export const DEFAULT_RSVP_DEADLINE_ISO = '2027-01-04T16:30:00+07:00';

export const DEADLINE_ISO_PATTERN =
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?(\+07:00|Z)$/;

export const OPTIONAL_HTTP_URL_PATTERN = /^$|^https?:\/\/.*/i;

export const VENUE_LIMITS = {
  NAME_MAX: 150,
  URL_MAX: 300,
} as const;

export interface EventSettingsRecord {
  eventId: string;
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  venueName?: string;
  showVenueImage?: boolean;
  showVenueMap?: boolean;
  showVenueFacebook?: boolean;
  googleMapUrl?: string;
  facebookUrl?: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface SaveEventSettingsInput {
  rsvpDeadlineIso: string;
  rsvpClosedManually: boolean;
  venueName: string;
  showVenueImage: boolean;
  showVenueMap: boolean;
  showVenueFacebook: boolean;
  googleMapUrl: string;
  facebookUrl: string;
}

export function sanitizeOptionalUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, VENUE_LIMITS.URL_MAX);
  if (!trimmed) return '';
  if (!OPTIONAL_HTTP_URL_PATTERN.test(trimmed)) {
    throw new Error('ลิงก์ต้องขึ้นต้นด้วย https:// หรือ http://');
  }
  return trimmed;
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

  const cleanVenueName = input.venueName.trim().slice(0, VENUE_LIMITS.NAME_MAX);
  if (cleanVenueName.length < 1) {
    throw new Error('กรุณากรอกชื่อสถานที่จัดเลี้ยง');
  }

  const cleanMapUrl = sanitizeOptionalUrl(input.googleMapUrl);
  const cleanFbUrl = sanitizeOptionalUrl(input.facebookUrl);

  const path = `settings/${RSVP_LIMITS.EVENT_ID}`;
  const docRef = doc(db, 'settings', RSVP_LIMITS.EVENT_ID);

  try {
    await setDoc(docRef, {
      eventId: RSVP_LIMITS.EVENT_ID,
      rsvpDeadlineIso: input.rsvpDeadlineIso,
      rsvpClosedManually: Boolean(input.rsvpClosedManually),
      venueName: cleanVenueName || EVENT_INFO.venue,
      showVenueImage: Boolean(input.showVenueImage),
      showVenueMap: Boolean(input.showVenueMap),
      showVenueFacebook: Boolean(input.showVenueFacebook),
      googleMapUrl: cleanMapUrl,
      facebookUrl: cleanFbUrl,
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
