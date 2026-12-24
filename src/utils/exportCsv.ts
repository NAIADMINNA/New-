import type { Timestamp } from 'firebase/firestore';
import { EVENT_INFO, type StaffMember } from '../data/staffRoster';
import { DIETARY_LABEL_MAP, type RsvpRecord } from '../types/rsvp';

export function formatThaiTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '-';
  const date = ts.toDate();
  return new Intl.DateTimeFormat('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadRosterCsv(
  staffList: StaffMember[],
  rsvpsByStaffId: Record<string, RsvpRecord>,
  filenameSuffix: string
): void {
  const headers = [
    'ที่',
    'ชื่อ-สกุล',
    'สถานะการเข้าร่วม',
    'ความต้องการด้านอาหาร',
    'หมายเหตุ',
    'เช็กอินหน้างาน',
    'ผู้บันทึกข้อมูล',
    'อัปเดตล่าสุด',
  ];

  const rows = staffList.map((staff, index) => {
    const rsvp = rsvpsByStaffId[staff.id];
    const statusLabel = !rsvp
      ? 'ยังไม่แจ้งความประสงค์'
      : rsvp.status === 'attending'
        ? 'เข้าร่วมงาน'
        : 'ไม่สะดวกเข้าร่วม';

    const dietaryLabel =
      rsvp && rsvp.status === 'attending'
        ? DIETARY_LABEL_MAP[rsvp.dietary] ?? 'อาหารปกติ'
        : '-';

    const checkInLabel =
      rsvp && rsvp.status === 'attending'
        ? rsvp.checkedIn
          ? 'เช็กอินแล้ว'
          : 'ยังไม่เช็กอิน'
        : '-';

    return [
      index + 1,
      staff.fullName,
      statusLabel,
      dietaryLabel,
      rsvp?.note || '',
      checkInLabel,
      rsvp?.submittedByName || '-',
      formatThaiTimestamp(rsvp?.updatedAt),
    ].map(escapeCsvCell);
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `rsvp_${EVENT_INFO.id}_${filenameSuffix}_${todayStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
