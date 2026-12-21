/**
 * Payload-First Security Rule Test Suite (Dirty Dozen Specification)
 * Verifies all 12 adversarial payloads against the hardened ruleset invariants.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_BASE_RSVP = {
  eventId: 'ny2570',
  staffSeq: 1,
  staffName: 'นางสาวกัญญาณี ป้องแก้ว',
  groupCode: 4,
  groupName: 'กลุ่มงานพัฒนาระบบ',
  employeeType: 'ลูกจ้างชั่วคราว',
  status: 'attending',
  dietary: 'normal',
  note: '',
  checkedIn: false,
  submittedByUid: 'user_a',
  submittedByName: 'กัญญาณี',
  createdAt: 'REQUEST_TIME',
  updatedAt: 'REQUEST_TIME',
};

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create attempt',
    operation: 'create',
    path: '/rsvps/staff_1',
    auth: null,
    payload: VALID_BASE_RSVP,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified admin email spoofing on delete',
    operation: 'delete',
    path: '/rsvps/staff_1',
    auth: { uid: 'spoof_uid', email: 'adjeabna@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing via mismatched submittedByUid on create',
    operation: 'create',
    path: '/rsvps/staff_2',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 2, submittedByUid: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field injection (isVerified / isAdmin)',
    operation: 'create',
    path: '/rsvps/staff_3',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 3, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Staff ID poisoning outside 1..177 range',
    operation: 'create',
    path: '/rsvps/staff_999',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Document ID and staffSeq mismatch',
    operation: 'create',
    path: '/rsvps/staff_5',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 6 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Setting checkedIn: true on create',
    operation: 'create',
    path: '/rsvps/staff_7',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 7, checkedIn: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/rsvps/staff_8',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { ...VALID_BASE_RSVP, staffSeq: 8, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Non-admin peer overwrite of another user RSVP',
    operation: 'update',
    path: '/rsvps/staff_1',
    auth: { uid: 'user_b', email: 'b@example.com', email_verified: true },
    payload: { status: 'not_attending', updatedAt: 'REQUEST_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Submitter self-check-in privilege escalation',
    operation: 'update',
    path: '/rsvps/staff_1',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { checkedIn: true, updatedAt: 'REQUEST_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning via oversized note (>300 chars) and invalid dietary',
    operation: 'update',
    path: '/rsvps/staff_1',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: {
      dietary: 'invalid_option',
      note: 'x'.repeat(500),
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-assigned admin privilege escalation',
    operation: 'create',
    path: '/admins/user_a',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'user_a',
      displayName: 'Escalated User',
      role: 'admin',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
];
