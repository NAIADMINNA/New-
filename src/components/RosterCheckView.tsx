import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  LogIn,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { STAFF_ROSTER } from '../data/staffRoster';
import { useAuth } from '../context/AuthContext';
import { toggleStaffCheckIn } from '../lib/rsvpService';
import {
  DIETARY_LABEL_MAP,
  DIETARY_OPTIONS,
  type RsvpRecord,
} from '../types/rsvp';
import { downloadRosterCsv, formatThaiTimestamp } from '../utils/exportCsv';
import {
  getAvatarColorClass,
  getThaiInitial,
  stripThaiPrefix,
  validateStaffSearchQuery,
} from '../utils/thaiName';

export type StatusFilterValue =
  | 'all'
  | 'attending'
  | 'not_attending'
  | 'pending'
  | 'checked_in';

interface RosterCheckViewProps {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loadingRsvps: boolean;
  statusFilter: StatusFilterValue;
  onStatusFilterChange: (value: StatusFilterValue) => void;
  onOpenStaffRsvp: (staffId: string) => void;
  adminModeEnabled: boolean;
}

const MAX_PUBLIC_RESULTS = 15;

export function RosterCheckView({
  rsvpsByStaffId,
  loadingRsvps,
  statusFilter,
  onStatusFilterChange,
  onOpenStaffRsvp,
  adminModeEnabled,
}: RosterCheckViewProps) {
  const { user, isAdmin, signingIn, signInWithGoogle } = useAuth();
  const isAdminActive = isAdmin && adminModeEnabled;

  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<string>('all');
  const [adminShowAll, setAdminShowAll] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  const counts = useMemo(() => {
    let attending = 0;
    let notAttending = 0;
    let checkedIn = 0;
    for (const staff of STAFF_ROSTER) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) continue;
      if (rsvp.status === 'attending') {
        attending++;
        if (rsvp.checkedIn) checkedIn++;
      } else {
        notAttending++;
      }
    }
    return {
      all: STAFF_ROSTER.length,
      attending,
      notAttending,
      pending: STAFF_ROSTER.length - attending - notAttending,
      checkedIn,
    };
  }, [rsvpsByStaffId]);

  const searchValidation = useMemo(
    () => validateStaffSearchQuery(searchQuery),
    [searchQuery]
  );

  const shouldDisplayRows =
    searchValidation.canSearch || (isAdminActive && adminShowAll);

  const filteredStaff = useMemo(() => {
    if (!shouldDisplayRows) return [];

    return STAFF_ROSTER.filter((staff) => {
      const rsvp = rsvpsByStaffId[staff.id];

      if (isAdminActive && adminShowAll && user) {
        if (statusFilter === 'attending' && rsvp?.status !== 'attending') {
          return false;
        }
        if (statusFilter === 'not_attending' && rsvp?.status !== 'not_attending') {
          return false;
        }
        if (statusFilter === 'pending' && rsvp) {
          return false;
        }
        if (
          statusFilter === 'checked_in' &&
          !(rsvp?.status === 'attending' && rsvp.checkedIn)
        ) {
          return false;
        }
        if (dietaryFilter !== 'all') {
          if (!rsvp || rsvp.status !== 'attending' || rsvp.dietary !== dietaryFilter) {
            return false;
          }
        }
      }

      if (!searchValidation.canSearch) return true;

      if (searchValidation.isNumeric) {
        return String(staff.seq) === searchValidation.normalized;
      }

      const coreName = stripThaiPrefix(staff.fullName).toLowerCase();
      return (
        coreName.includes(searchValidation.normalized) ||
        staff.fullName.toLowerCase().includes(searchValidation.normalized)
      );
    });
  }, [
    shouldDisplayRows,
    searchValidation,
    statusFilter,
    dietaryFilter,
    rsvpsByStaffId,
    user,
    isAdminActive,
    adminShowAll,
  ]);

  const displayedStaff = useMemo(() => {
    if (isAdminActive && adminShowAll) return filteredStaff;
    return filteredStaff.slice(0, MAX_PUBLIC_RESULTS);
  }, [filteredStaff, isAdminActive, adminShowAll]);

  const handleToggleCheckIn = async (staffId: string, current: boolean) => {
    if (!isAdmin) return;
    setTogglingId(staffId);
    setCheckInError(null);
    try {
      await toggleStaffCheckIn(staffId, !current);
    } catch {
      setCheckInError('ไม่สามารถอัปเดตสถานะเช็กอินหน้างานได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-5 animate-gentle-in">
      {!user && (
        <div className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-slate-900">
              เข้าสู่ระบบด้วย Google เพื่อตรวจสอบสถานะการลงชื่อแบบเรียลไทม์
            </h2>
            <p className="text-sm text-slate-600">
              พิมพ์ชื่อ-สกุลเพื่อค้นหา และเข้าสู่ระบบเพื่อตรวจสอบสถานะความประสงค์และอาหาร
            </p>
          </div>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E11D48] via-[#EC4899] to-[#F97316] text-white text-sm font-medium shadow-sm shadow-rose-500/25 hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}
          </button>
        </div>
      )}

      {/* Search & Verification Panel */}
      <section className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0EA5E9] via-[#8B5CF6] to-[#EC4899]" aria-hidden="true" />
        <div className="p-5 sm:p-6 border-b border-rose-100/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                ค้นหาและตรวจสอบสถานะรายชื่อ
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                พิมพ์ชื่อจริง นามสกุล หรือเลขลำดับ เพื่อตรวจสอบว่าลงชื่อเรียบร้อยแล้วหรือไม่
              </p>
            </div>

            {isAdminActive && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAdminShowAll((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                    adminShowAll
                      ? 'border-[#4F46E5] bg-[#4F46E5] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {adminShowAll ? (
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                  )}
                  {adminShowAll
                    ? 'ซ่อนรายชื่อทั้งหมด (โหมดค้นหา)'
                    : 'ดูรายชื่อทั้งหมด'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadRosterCsv(
                      adminShowAll ? filteredStaff : STAFF_ROSTER,
                      rsvpsByStaffId,
                      adminShowAll ? 'filtered' : 'all_177'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#0EA5E9]" aria-hidden="true" />
                  ส่งออก CSV
                </button>
              </div>
            )}
          </div>

          {/* Search Input */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className={`relative ${isAdminActive && adminShowAll ? 'md:col-span-8' : 'md:col-span-12'}`}>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="พิมพ์ชื่อจริงหรือนามสกุล (อย่างน้อย 2 ตัวอักษร) หรือเลขลำดับ..."
                aria-label="ค้นหารายชื่อเพื่อตรวจสอบสถานะ"
                autoComplete="off"
                className="w-full h-12 pl-11 pr-10 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#E11D48] focus:ring-2 focus:ring-[#E11D48]/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {isAdminActive && adminShowAll && (
              <div className="md:col-span-4">
                <select
                  value={dietaryFilter}
                  onChange={(e) => setDietaryFilter(e.target.value)}
                  disabled={!user}
                  aria-label="กรองตามประเภทอาหาร"
                  className="w-full h-12 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#E11D48] focus:ring-2 focus:ring-[#E11D48]/15 disabled:opacity-50"
                >
                  <option value="all">ความต้องการด้านอาหาร: ทั้งหมด</option>
                  {DIETARY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {searchValidation.hint && (
            <p className="text-xs text-amber-700">{searchValidation.hint}</p>
          )}

          {/* Admin-only Segmented Status Filters */}
          {isAdminActive && adminShowAll && user && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${counts.all})` },
                  { id: 'attending', label: `เข้าร่วม (${counts.attending})` },
                  { id: 'not_attending', label: `ไม่สะดวก (${counts.notAttending})` },
                  { id: 'pending', label: `ยังไม่แจ้ง (${counts.pending})` },
                  { id: 'checked_in', label: `เช็กอินแล้ว (${counts.checkedIn})` },
                ] as { id: StatusFilterValue; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onStatusFilterChange(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#E11D48] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {checkInError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {checkInError}
            </div>
          )}
        </div>

        {/* Search-First Body */}
        {!shouldDisplayRows ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-50 via-violet-50 to-rose-50 border border-sky-100 text-[#0284C7] flex items-center justify-center mb-4">
              <Search className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-slate-900 mb-1.5">
              พิมพ์ชื่อหรือนามสกุลเพื่อตรวจสอบสถานะ
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              ระบบจะไม่แสดงรายชื่อทั้งหมดโดยอัตโนมัติ กรุณาพิมพ์ชื่อจริงหรือนามสกุลอย่างน้อย 2 ตัวอักษร เพื่อค้นหาและตรวจสอบสถานะการลงทะเบียน
            </p>
          </div>
        ) : (
          <>
            {!adminShowAll && filteredStaff.length > MAX_PUBLIC_RESULTS && (
              <div className="px-6 py-2.5 bg-amber-50/70 border-b border-amber-100 text-xs text-amber-800">
                พบ {filteredStaff.length} รายชื่อ (แสดง {MAX_PUBLIC_RESULTS} รายการแรก) · พิมพ์ชื่อหรือนามสกุลเพิ่มเติมเพื่อเจาะจง
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 pl-6 pr-3 w-16 text-right font-mono">ลำดับ</th>
                    <th className="py-3.5 px-3 min-w-[250px]">ชื่อ-สกุล</th>
                    <th className="py-3.5 px-3 whitespace-nowrap min-w-[165px]">สถานะความประสงค์</th>
                    <th className="py-3.5 px-3 min-w-[200px]">อาหาร / หมายเหตุ</th>
                    <th className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {loadingRsvps ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="py-3.5 pl-6 pr-3 text-right">
                          <div className="h-3.5 bg-slate-200 rounded w-8 ml-auto" />
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-200" />
                            <div className="h-4 bg-slate-200 rounded w-40" />
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="h-3.5 bg-slate-100 rounded w-24" />
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="h-3.5 bg-slate-100 rounded w-28" />
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right">
                          <div className="h-7 bg-slate-100 rounded w-16 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : displayedStaff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-16 text-center">
                        <p className="text-sm font-medium text-slate-800 mb-1">
                          ไม่พบรายชื่อที่ตรงกับคำค้นหา
                        </p>
                        <p className="text-xs text-slate-500 mb-4">
                          ลองตรวจสอบตัวสะกด หรือค้นหาด้วยนามสกุลหรือเลขลำดับ
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            onStatusFilterChange('all');
                            setDietaryFilter('all');
                          }}
                          className="px-4 py-2 text-xs font-medium text-[#E11D48] border border-rose-200 rounded-xl hover:bg-rose-50 cursor-pointer"
                        >
                          ล้างคำค้นหา
                        </button>
                      </td>
                    </tr>
                  ) : (
                    displayedStaff.map((staff) => {
                      const rsvp = rsvpsByStaffId[staff.id];
                      const isOwnSubmission = Boolean(
                        user && rsvp && rsvp.submittedByUid === user.uid
                      );
                      return (
                        <tr
                          key={staff.id}
                          className="hover:bg-slate-50/80 transition-colors align-middle"
                        >
                          <td className="py-3.5 pl-6 pr-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                            {String(staff.seq).padStart(3, '0')}
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColorClass(
                                  staff.seq
                                )}`}
                              >
                                {getThaiInitial(staff.fullName)}
                              </div>
                              <span className="font-medium text-slate-900">
                                {staff.fullName}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 whitespace-nowrap">
                            {!user ? (
                              <span className="text-xs text-slate-400">เข้าสู่ระบบเพื่อดู</span>
                            ) : !rsvp ? (
                              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                ยังไม่แจ้งความประสงค์
                              </span>
                            ) : rsvp.status === 'attending' ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  เข้าร่วมงาน
                                </span>
                                {rsvp.checkedIn && (
                                  <div className="text-[11px] text-[#4F46E5] font-medium">
                                    เช็กอินหน้างานแล้ว
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600">
                                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                ไม่สะดวกเข้าร่วม
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 text-xs text-slate-600">
                            {!user || !rsvp ? (
                              <span className="text-slate-300">—</span>
                            ) : (
                              <div className="space-y-0.5">
                                {rsvp.status === 'attending' && (
                                  <div
                                    className={
                                      rsvp.dietary !== 'normal'
                                        ? 'font-medium text-amber-700'
                                        : 'text-slate-700'
                                    }
                                  >
                                    {DIETARY_LABEL_MAP[rsvp.dietary]}
                                  </div>
                                )}
                                {rsvp.note && (
                                  <div className="text-slate-500 break-words max-w-[260px]">
                                    {rsvp.note}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {formatThaiTimestamp(rsvp.updatedAt)}
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              {isAdminActive && rsvp?.status === 'attending' && (
                                <button
                                  type="button"
                                  disabled={togglingId === staff.id}
                                  onClick={() =>
                                    handleToggleCheckIn(staff.id, Boolean(rsvp.checkedIn))
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                    rsvp.checkedIn
                                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  {togglingId === staff.id
                                    ? '...'
                                    : rsvp.checkedIn
                                      ? 'เช็กอินแล้ว'
                                      : 'เช็กอิน'}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onOpenStaffRsvp(staff.id)}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  !rsvp
                                    ? 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
                                    : isOwnSubmission || isAdminActive
                                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                }`}
                              >
                                {!rsvp
                                  ? 'ลงชื่อ'
                                  : isOwnSubmission || isAdminActive
                                    ? 'แก้ไข'
                                    : 'ดูบัตร'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
