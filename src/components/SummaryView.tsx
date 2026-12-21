import { useMemo } from 'react';
import { Download, LogIn, Printer, Utensils } from 'lucide-react';
import { EVENT_INFO, STAFF_ROSTER } from '../data/staffRoster';
import { useAuth } from '../context/AuthContext';
import {
  DIETARY_LABEL_MAP,
  DIETARY_OPTIONS,
  type DietaryPreference,
  type RsvpRecord,
} from '../types/rsvp';
import { downloadRosterCsv } from '../utils/exportCsv';

interface SummaryViewProps {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loadingRsvps: boolean;
  adminModeEnabled: boolean;
}

const DIETARY_BAR_COLORS: Record<DietaryPreference, string> = {
  normal: 'bg-[#0EA5E9]',
  halal: 'bg-[#10B981]',
  no_pork: 'bg-[#F59E0B]',
  vegetarian: 'bg-[#8B5CF6]',
  seafood_allergy: 'bg-[#EC4899]',
  other: 'bg-[#6366F1]',
};

function formatPercent(count: number, total: number): string {
  if (total === 0) return '0.0%';
  return `${((count / total) * 100).toFixed(1)}%`;
}

export function SummaryView({
  rsvpsByStaffId,
  loadingRsvps,
  adminModeEnabled,
}: SummaryViewProps) {
  const { user, isAdmin, signingIn, signInWithGoogle } = useAuth();
  const isAdminActive = isAdmin && adminModeEnabled;

  const stats = useMemo(() => {
    const total = STAFF_ROSTER.length;
    let attending = 0;
    let notAttending = 0;
    let checkedIn = 0;

    const dietaryCounts: Record<DietaryPreference, number> = {
      normal: 0,
      halal: 0,
      no_pork: 0,
      vegetarian: 0,
      seafood_allergy: 0,
      other: 0,
    };

    const specialDietaryList: {
      seq: number;
      fullName: string;
      dietary: DietaryPreference;
      note: string;
    }[] = [];

    const attendingStaffList = [];

    for (const staff of STAFF_ROSTER) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) continue;

      if (rsvp.status === 'attending') {
        attending++;
        attendingStaffList.push(staff);
        if (rsvp.checkedIn) checkedIn++;

        const dKey: DietaryPreference =
          rsvp.dietary in dietaryCounts ? rsvp.dietary : 'normal';
        dietaryCounts[dKey]++;

        if (dKey !== 'normal' || (rsvp.note && rsvp.note.trim().length > 0)) {
          specialDietaryList.push({
            seq: staff.seq,
            fullName: staff.fullName,
            dietary: dKey,
            note: rsvp.note || '',
          });
        }
      } else {
        notAttending++;
      }
    }

    const pending = total - attending - notAttending;
    const responded = attending + notAttending;

    return {
      total,
      attending,
      notAttending,
      pending,
      responded,
      checkedIn,
      dietaryCounts,
      specialDietaryList,
      attendingStaffList,
    };
  }, [rsvpsByStaffId]);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const attendingArc = (stats.attending / stats.total) * circumference;
  const declinedArc = (stats.notAttending / stats.total) * circumference;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-gentle-in">
      {/* Print-Only Formal Header */}
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-6">
        <h1 className="text-xl font-bold text-slate-900">
          สรุปยอดผู้เข้าร่วม{EVENT_INFO.title}
        </h1>
        <p className="text-sm text-slate-700 mt-1">
          {EVENT_INFO.dateThai} · ณ {EVENT_INFO.venue} · รายชื่อทั้งหมด {EVENT_INFO.totalStaff} ท่าน
        </p>
      </div>

      {!user && (
        <div className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-slate-900">
              เข้าสู่ระบบด้วย Google เพื่อดูสรุปยอดผู้เข้าร่วมงานแบบเรียลไทม์
            </h2>
            <p className="text-sm text-slate-600">
              ข้อมูลสรุปยอดผู้เข้าร่วมงานและความต้องการด้านอาหารสำหรับร้านอาหารเพลินพอดีจะแสดงทันทีหลังเข้าสู่ระบบ
            </p>
          </div>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E11D48] via-[#EC4899] to-[#F97316] text-white text-sm font-medium shadow-sm shadow-rose-500/25 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
          </button>
        </div>
      )}

      {/* Action Bar */}
      <div className="bg-white/80 backdrop-blur-md border border-white/80 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            สรุปยอดผู้เข้าร่วมงานและรายงาน
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {EVENT_INFO.dateThai} · ณ {EVENT_INFO.venue}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdminActive && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadRosterCsv(stats.attendingStaffList, rsvpsByStaffId, 'attending')
                }
                disabled={!user || stats.attending === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                ส่งออกเฉพาะผู้เข้าร่วม ({stats.attending})
              </button>
              <button
                type="button"
                onClick={() => downloadRosterCsv(STAFF_ROSTER, rsvpsByStaffId, 'all_177')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#0EA5E9]" aria-hidden="true" />
                ส่งออกทั้งหมด 177 ท่าน (CSV)
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] text-white text-xs font-medium shadow-sm shadow-indigo-500/20 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            พิมพ์สรุปยอด
          </button>
        </div>
      </div>

      {/* Visual Attendance Overview: Colorful SVG Donut Ring + 4 KPI Tiles */}
      <section
        aria-label="ภาพรวมจำนวนผู้เข้าร่วมงาน"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        <div className="lg:col-span-4 bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl p-6 flex flex-col items-center justify-center text-center">
          <div className="relative w-40 h-40">
            <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
              <circle
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="14"
              />
              {stats.notAttending > 0 && (
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth="14"
                  strokeDasharray={`${declinedArc} ${circumference}`}
                  strokeDashoffset={-attendingArc}
                  strokeLinecap="butt"
                />
              )}
              {stats.attending > 0 && (
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="14"
                  strokeDasharray={`${attendingArc} ${circumference}`}
                  strokeLinecap="butt"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-3xl font-semibold text-emerald-600 tabular-nums">
                {loadingRsvps ? '—' : stats.attending}
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5">
                ยืนยันเข้าร่วม
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              เข้าร่วม ({formatPercent(stats.attending, stats.total)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              ไม่สะดวก ({formatPercent(stats.notAttending, stats.total)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
              รอตอบรับ
            </span>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rose-100/70 overflow-hidden">
          <div className="divide-y divide-rose-100/70">
            <div className="p-6 bg-gradient-to-br from-emerald-50/75 to-white/40">
              <div className="text-xs font-medium text-emerald-800">ยืนยันเข้าร่วมงาน</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-semibold text-emerald-600 font-mono tabular-nums">
                  {loadingRsvps ? '—' : stats.attending}
                </span>
                <span className="text-sm text-slate-600">ท่าน</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                คิดเป็น {formatPercent(stats.attending, stats.total)} ของรายชื่อทั้งหมด
              </div>
            </div>

            <div className="p-6 bg-gradient-to-br from-amber-50/75 to-white/40">
              <div className="text-xs font-medium text-amber-800">ยังไม่แจ้งความประสงค์</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-semibold text-amber-600 font-mono tabular-nums">
                  {loadingRsvps ? '—' : stats.pending}
                </span>
                <span className="text-sm text-slate-600">ท่าน</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                รอติดตามอีก {formatPercent(stats.pending, stats.total)}
              </div>
            </div>
          </div>

          <div className="divide-y divide-rose-100/70">
            <div className="p-6 bg-gradient-to-br from-rose-50/75 to-white/40">
              <div className="text-xs font-medium text-rose-800">ไม่สะดวกเข้าร่วม</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-semibold text-rose-600 font-mono tabular-nums">
                  {loadingRsvps ? '—' : stats.notAttending}
                </span>
                <span className="text-sm text-slate-600">ท่าน</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                คิดเป็น {formatPercent(stats.notAttending, stats.total)} ของรายชื่อทั้งหมด
              </div>
            </div>

            <div className="p-6 bg-gradient-to-br from-indigo-50/75 to-sky-50/40">
              <div className="text-xs font-medium text-indigo-800">ความคืบหน้าการตอบรับทั้งหมด</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-semibold text-[#4F46E5] font-mono tabular-nums">
                  {loadingRsvps ? '—' : stats.responded}
                </span>
                <span className="text-sm text-slate-600 font-mono tabular-nums">
                  / {stats.total} ท่าน
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full bg-white/80 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF4D6D] via-[#F59E0B] to-[#0EA5E9] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (stats.responded / stats.total) * 100)}%`,
                  }}
                />
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                ตอบรับแล้ว {formatPercent(stats.responded, stats.total)}
                {stats.checkedIn > 0 ? ` · เช็กอินหน้างาน ${stats.checkedIn} ท่าน` : ''}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catering / Dietary Breakdown (+ Special Dietary Names List when Admin Mode is enabled) */}
      <div className={isAdminActive ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch' : ''}>
        <section
          className={`${
            isAdminActive ? 'lg:col-span-5' : ''
          } bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden flex flex-col`}
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สรุปความต้องการด้านอาหาร
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                สำหรับร้านอาหารเพลินพอดี (เฉพาะผู้เข้าร่วม {stats.attending} ท่าน)
              </p>
            </div>
            <Utensils className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {DIETARY_OPTIONS.map((opt) => {
              const count = stats.dietaryCounts[opt.value] || 0;
              const pct = stats.attending > 0 ? (count / stats.attending) * 100 : 0;
              return (
                <div
                  key={opt.value}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="text-sm font-medium text-slate-800">
                    {opt.shortLabel}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                      <div
                        className={`h-full rounded-full ${DIETARY_BAR_COLORS[opt.value]}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums w-14 text-right">
                      {count} ท่าน
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {isAdminActive && (
          <section className="lg:col-span-7 bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-baseline justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  รายชื่อผู้แจ้งอาหารพิเศษหรือมีหมายเหตุเพิ่มเติม
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  สำหรับประสานงานการจัดโต๊ะและเมนูอาหารกับร้านอาหารเพลินพอดี
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {stats.specialDietaryList.length} รายการ
              </span>
            </div>

            {stats.specialDietaryList.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500 flex-1 flex items-center justify-center">
                ยังไม่มีผู้เข้าร่วมงานที่แจ้งอาหารพิเศษหรือหมายเหตุเพิ่มเติม
              </div>
            ) : (
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 pl-5 pr-3 w-16 text-right font-mono">ลำดับ</th>
                      <th className="py-3 px-3">ชื่อ-สกุล</th>
                      <th className="py-3 px-3">ประเภทอาหาร</th>
                      <th className="py-3 pl-3 pr-5">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {stats.specialDietaryList.map((item) => (
                      <tr key={item.seq}>
                        <td className="py-3 pl-5 pr-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {String(item.seq).padStart(3, '0')}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900">
                          {item.fullName}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium text-amber-700 whitespace-nowrap">
                          {DIETARY_LABEL_MAP[item.dietary]}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-xs text-slate-600">
                          {item.note || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
