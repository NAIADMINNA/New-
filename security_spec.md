# Security Specification: New Year's Party RSVP System (สบต. 2570)

## 1. Data Invariants

1. **Master Source of Truth**: The 177-person staff roster is bundled read-only; Firestore stores attendance intentions in `/rsvps/{staffId}` keyed strictly by `staff_1` through `staff_177`, plus event administrators in `/admins/{adminUid}`.
2. **Shared-Link Guest RSVP & Verified Admin Isolation**: Staff members accessing via shared link can read, submit, and update RSVP intentions (`status`, `dietary`, `note`) for valid `staff_1`..`staff_177` records without Google Sign-In using a `guest_*` submitter ID. Administrative actions (`checkedIn` toggles, RSVP deletion, and `/admins/*` management) strictly require a verified Google admin (`request.auth.token.email_verified == true`).
3. **No PII in Shared Records**: `/rsvps/{staffId}` stores only organizational roster fields, RSVP status, dietary preference, note, check-in flag, and submitter UID/displayName. No email addresses, phone numbers, or home addresses are stored in Firestore.
4. **Staff ID Binding**: A document at `/rsvps/{staffId}` must match `^staff_([1-9]|[1-9][0-9]|1[0-6][0-9]|17[0-7])$` and `staffId == 'staff_' + string(incoming().staffSeq)`.
5. **Tiered Updates & Immutability**:
   - Creating a new RSVP requires `checkedIn == false`, `createdAt == request.time && updatedAt == request.time`, and either a `guest_*` ID (when unauthenticated) or `submittedByUid == request.auth.uid` (when verified).
   - Updating an RSVP preserves all immutable staff/identity fields (`eventId`, `staffSeq`, `staffName`, `groupCode`, `groupName`, `employeeType`, `submittedByUid`, `submittedByName`, `createdAt`).
   - Tier 2 (Guest / Original Submitter) may only modify `['status', 'dietary', 'note', 'updatedAt']`.
   - Tier 1 (Verified Admin) may modify `['status', 'dietary', 'note', 'updatedAt']`, toggle `['checkedIn', 'updatedAt']`, or delete an erroneous RSVP.
6. **Admin Registry Isolation**: Only the bootstrapped verified admin (`adjeabna@gmail.com`) can create, update, list, or delete documents in `/admins/{adminUid}`. Regular verified users can only `get` their own `/admins/{uid}` document to determine admin status.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)

1. **Unauthenticated Create**: Anonymous caller tries to create `/rsvps/staff_1`.
2. **Unverified Email Spoof**: Caller with `email: "adjeabna@gmail.com"` and `email_verified: false` tries to update or delete `/rsvps/staff_1`.
3. **Identity Spoofing on Create**: Authenticated user `uid_a` tries to create `/rsvps/staff_2` with `submittedByUid: "uid_b"`.
4. **Shadow / Ghost Field Injection**: Authenticated user creates `/rsvps/staff_3` with an extra field `isAdmin: true`.
5. **Staff ID Poisoning**: Caller attempts to create `/rsvps/staff_999` or `/rsvps/malicious_long_id`.
6. **Staff Seq Mismatch**: Caller attempts to create `/rsvps/staff_5` with `staffSeq: 6`.
7. **Pre-Checked-In Spoof on Create**: Non-admin creates `/rsvps/staff_7` with `checkedIn: true`.
8. **Backdated Timestamp Forge**: Caller creates `/rsvps/staff_8` with a client-supplied past timestamp instead of `request.time`.
9. **Unauthorized Peer Overwrite**: User `uid_b` (non-admin) tries to update `/rsvps/staff_1` originally submitted by `uid_a`.
10. **Non-Admin Check-In Escalation**: Original submitter `uid_a` (non-admin) tries to update `checkedIn: true` on `/rsvps/staff_1`.
11. **Value Poisoning / Oversized Note**: Original submitter tries to update `/rsvps/staff_1` with a 500-character `note` (exceeding `maxLength: 300`) or invalid `dietary: "vip_steak"`.
12. **Self-Assigned Admin Escalation**: Regular verified user tries to create `/admins/{theirUid}` with `role: "admin"`.
