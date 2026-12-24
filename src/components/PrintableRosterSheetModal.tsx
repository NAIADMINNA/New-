import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import { EVENT_INFO, STAFF_ROSTER, type StaffMember } from '../data/staffRoster';
import { DIETARY_LABEL_MAP, type RsvpRecord } from '../types/rsvp';
import { downloadRosterCsv } from '../utils/exportCsv';

export type RosterPrintScope =
  | 'attending'
  | 'all'
  | 'pending'
  | 'not_attending'
  | 'filtered';

export type RosterPrintLayout = 'signin' | 'summary';

interface PrintableRosterSheetModalProps {
  open: boolean;
  onClose: () => void;
  rsvpsByStaffId: Record<string, RsvpRecord>;
  staffRoster?: StaffMember[];
  initialScope?: RosterPrintScope;
  filteredStaff?: StaffMember[];
  venueName?: string;
}

function formatPrintedDateThai(): string {
  const now = new Date();
  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return `${datePart} เวลา ${timePart} น.`;
}

export function PrintableRosterSheetModal({
  open,
  onClose,
  rsvpsByStaffId,
  staffRoster = STAFF_ROSTER,
  initialScope = 'attending',
  filteredStaff,
  venueName = EVENT_INFO.venue,
}: PrintableRosterSheetModalProps) {
  const [scope, setScope] = useState<RosterPrintScope>(initialScope);
  const [layout, setLayout] = useState<RosterPrintLayout>('signin');

  useEffect(() => {
    if (open) {
      setScope(initialScope);
    }
  }, [open, initialScope]);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('print-sheet-active');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('print-sheet-active');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const counts = useMemo(() => {
    let attending = 0;
    let notAttending = 0;
    let pending = 0;
    for (const staff of staffRoster) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) pending++;
      else if (rsvp.status === 'attending') attending++;
      else notAttending++;
    }
    return {
      all: staffRoster.length,
      attending,
      notAttending,
      pending,
    };
  }, [rsvpsByStaffId, staffRoster]);

  const hasCustomFilter = Boolean(
    filteredStaff && filteredStaff.length > 0 && filteredStaff.length < staffRoster.length
  );

  const selectedList = useMemo(() => {
    if (scope === 'filtered' && filteredStaff) return filteredStaff;
    if (scope === 'all') return staffRoster;
    if (scope === 'attending') {
      return staffRoster.filter((s) => rsvpsByStaffId[s.id]?.status === 'attending');
    }
    if (scope === 'not_attending') {
      return staffRoster.filter((s) => rsvpsByStaffId[s.id]?.status === 'not_attending');
    }
    return staffRoster.filter((s) => !rsvpsByStaffId[s.id]);
  }, [scope, filteredStaff, rsvpsByStaffId, staffRoster]);

  const scopeLabel = useMemo(() => {
    switch (scope) {
      case 'attending':
        return 'เฉพาะผู้ยืนยันเข้าร่วมงาน';
      case 'all':
        return `รายชื่อทั้งหมด ${staffRoster.length} ท่าน`;
      case 'pending':
        return 'ผู้ที่ยังไม่แจ้งความประสงค์';
      case 'not_attending':
        return 'ผู้ไม่สะดวกเข้าร่วมงาน';
      case 'filtered':
        return 'รายชื่อตามตัวกรองที่เลือก';
    }
  }, [scope, staffRoster.length]);

  const printedAt = useMemo(() => formatPrintedDateThai(), [open]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างใบรายชื่อสำหรับพิมพ์ขนาด A4"
      className="print-sheet-backdrop fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex flex-col items-center"
    >
      {/* Screen-Only Toolbar */}
      <div className="no-print w-full max-w-[210mm] mb-4 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 space-y-3 sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                พิมพ์ใบรายชื่อขนาด A4
              </h2>
              <p className="text-xs text-slate-500">
                จัดหน้าพร้อมพิมพ์หรือบันทึกเป็น PDF ({selectedList.length} รายชื่อ)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadRosterCsv(selectedList, rsvpsByStaffId, scope)}
              disabled={selectedList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ดาวน์โหลด CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={selectedList.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              สั่งพิมพ์ / บันทึก PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างตัวอย่างใบรายชื่อ"
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scope & Format Controls */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1">ชุดรายชื่อ:</span>
            {(
              [
                { id: 'attending', label: `ผู้เข้าร่วม (${counts.attending})` },
                { id: 'all', label: `ทั้งหมด (${counts.all})` },
                { id: 'pending', label: `ยังไม่แจ้ง (${counts.pending})` },
                { id: 'not_attending', label: `ไม่สะดวก (${counts.notAttending})` },
              ] as { id: RosterPrintScope; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  scope === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {hasCustomFilter && filteredStaff && (
              <button
                type="button"
                onClick={() => setScope('filtered')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'filtered'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                ตามตัวกรอง ({filteredStaff.length})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1">รูปแบบ:</span>
            <button
              type="button"
              onClick={() => setLayout('signin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                layout === 'signin'
                  ? 'bg-brand text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ใบเซ็นชื่อลงทะเบียน
            </button>
            <button
              type="button"
              onClick={() => setLayout('summary')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                layout === 'summary'
                  ? 'bg-brand text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ใบรายชื่อสรุปสถานะ
            </button>
          </div>
        </div>
      </div>

      {/* Formal A4 Printable Sheet */}
      <article className="print-sheet-document w-full max-w-[210mm] bg-white text-slate-950 rounded-2xl shadow-2xl border border-slate-200 p-6 sm:p-10">
        {/* Document Header */}
        <header className="text-center border-b-2 border-slate-800 pb-4 mb-5 space-y-1">
          <div className="text-xs font-semibold text-slate-600">
            {EVENT_INFO.organization}
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-950">
            {layout === 'signin'
              ? `ใบลงทะเบียนผู้เข้าร่วม${EVENT_INFO.title}`
              : `บัญชีรายชื่อ${EVENT_INFO.title}`}
          </h1>
          <p className="text-xs sm:text-sm text-slate-700">
            {EVENT_INFO.dateThai} · ณ {venueName}
          </p>
          <div className="pt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
            <span>
              ชุดข้อมูล: <strong className="text-slate-900">{scopeLabel}</strong>
            </span>
            <span aria-hidden="true">|</span>
            <span className="tabular-nums">
              จำนวน <strong className="text-slate-900">{selectedList.length}</strong> ท่าน
            </span>
            <span aria-hidden="true">|</span>
            <span>พิมพ์เมื่อ {printedAt}</span>
          </div>
        </header>

        {selectedList.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            ยังไม่มีรายชื่อในหมวด "{scopeLabel}"
          </div>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead className="print-table-header">
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 px-2 py-2 text-center font-semibold w-10">
                  ที่
                </th>
                <th className="border border-slate-400 px-2 py-2 text-center font-semibold w-16">
                  เลขลำดับ
                </th>
                <th className="border border-slate-400 px-3 py-2 text-left font-semibold">
                  ชื่อ - นามสกุล
                </th>
                {layout === 'summary' && (
                  <th className="border border-slate-400 px-2.5 py-2 text-center font-semibold w-28">
                    สถานะ
                  </th>
                )}
                <th className="border border-slate-400 px-2.5 py-2 text-left font-semibold w-44">
                  อาหาร / หมายเหตุ
                </th>
                {layout === 'signin' ? (
                  <th className="border border-slate-400 px-3 py-2 text-center font-semibold w-44">
                    ลายมือชื่อ
                  </th>
                ) : (
                  <th className="border border-slate-400 px-2 py-2 text-center font-semibold w-24">
                    เช็กอิน
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {selectedList.map((staff, index) => {
                const rsvp = rsvpsByStaffId[staff.id];
                const statusText = !rsvp
                  ? 'ยังไม่แจ้ง'
                  : rsvp.status === 'attending'
                    ? 'เข้าร่วมงาน'
                    : 'ไม่สะดวก';
                const dietaryAndNote =
                  rsvp && rsvp.status === 'attending'
                    ? [
                        DIETARY_LABEL_MAP[rsvp.dietary] ?? 'อาหารปกติ',
                        rsvp.note?.trim() ? rsvp.note.trim() : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : rsvp?.note?.trim() || '—';

                return (
                  <tr key={staff.id} className="print-row">
                    <td className="border border-slate-400 px-2 py-2.5 text-center font-mono tabular-nums text-slate-700">
                      {index + 1}
                    </td>
                    <td className="border border-slate-400 px-2 py-2.5 text-center font-mono tabular-nums text-slate-600">
                      {String(staff.seq).padStart(3, '0')}
                    </td>
                    <td className="border border-slate-400 px-3 py-2.5 font-medium text-slate-950">
                      {staff.fullName}
                    </td>
                    {layout === 'summary' && (
                      <td className="border border-slate-400 px-2.5 py-2.5 text-center text-slate-800">
                        {statusText}
                      </td>
                    )}
                    <td className="border border-slate-400 px-2.5 py-2.5 text-slate-700 leading-snug">
                      {dietaryAndNote}
                    </td>
                    {layout === 'signin' ? (
                      <td className="border border-slate-400 px-3 py-3 text-center">
                        <div className="h-4" />
                      </td>
                    ) : (
                      <td className="border border-slate-400 px-2 py-2.5 text-center text-slate-700">
                        {rsvp?.checkedIn ? 'เช็กอินแล้ว' : '☐'}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Footer Summary Line */}
        {selectedList.length > 0 && (
          <footer className="mt-6 pt-3 border-t border-slate-300 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>
              รวมรายชื่อในเอกสารฉบับนี้ทั้งสิ้น{' '}
              <strong className="text-slate-950 tabular-nums">{selectedList.length}</strong> ท่าน
            </span>
            <span>ลงชื่อผู้ตรวจสอบ ........................................................</span>
          </footer>
        )}
      </article>
    </div>,
    document.body
  );
}
