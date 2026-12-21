import type { Timestamp } from 'firebase/firestore';

export type RsvpStatus = 'attending' | 'not_attending';

export type DietaryPreference =
  | 'normal'
  | 'halal'
  | 'vegetarian'
  | 'no_pork'
  | 'seafood_allergy'
  | 'other';

export interface RsvpRecord {
  eventId: 'ny2570';
  staffSeq: number;
  staffName: string;
  groupCode: number;
  groupName: string;
  employeeType: string;
  status: RsvpStatus;
  dietary: DietaryPreference;
  note: string;
  checkedIn: boolean;
  submittedByUid: string;
  submittedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export const RSVP_LIMITS = {
  EVENT_ID: 'ny2570' as const,
  STAFF_SEQ_MIN: 1,
  STAFF_SEQ_MAX: 999,
  EXTRA_STAFF_SEQ_MIN: 178,
  GROUP_CODE_MIN: 2,
  GROUP_CODE_MAX: 8,
  STAFF_NAME_MAX: 150,
  GROUP_NAME_MAX: 200,
  EMPLOYEE_TYPE_MAX: 60,
  NOTE_MAX: 300,
  SUBMITTED_BY_UID_MAX: 128,
  SUBMITTED_BY_NAME_MAX: 120,
  UID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  STAFF_ID_PATTERN: /^staff_[1-9][0-9]{0,2}$/,
} as const;

export const DIETARY_OPTIONS: {
  value: DietaryPreference;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'normal', label: 'อาหารปกติ (รับประทานได้ทุกอย่าง)', shortLabel: 'อาหารปกติ' },
  { value: 'halal', label: 'อาหารอิสลาม (ฮาลาล)', shortLabel: 'ฮาลาล' },
  { value: 'no_pork', label: 'ไม่รับประทานเนื้อหมู', shortLabel: 'ไม่ทานหมู' },
  { value: 'vegetarian', label: 'อาหารมังสวิรัติ / เจ', shortLabel: 'มังสวิรัติ' },
  { value: 'seafood_allergy', label: 'แพ้อาหารทะเล', shortLabel: 'แพ้อาหารทะเล' },
  { value: 'other', label: 'อื่นๆ (โปรดระบุในหมายเหตุ)', shortLabel: 'อื่นๆ' },
];

export const DIETARY_LABEL_MAP: Record<DietaryPreference, string> = Object.fromEntries(
  DIETARY_OPTIONS.map((opt) => [opt.value, opt.shortLabel])
) as Record<DietaryPreference, string>;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'adjeabna@gmail.com';
