import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Lock,
  MapPin,
  Navigation,
  Search,
  Ticket,
  Trash2,
  UserCheck,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { EVENT_INFO, STAFF_ROSTER, type StaffMember } from '../data/staffRoster';
import { useAuth } from '../context/AuthContext';
import {
  deleteStaffRsvp,
  getOrCreateGuestId,
  saveStaffRsvp,
} from '../lib/rsvpService';
import {
  DIETARY_LABEL_MAP,
  DIETARY_OPTIONS,
  RSVP_LIMITS,
  type DietaryPreference,
  type RsvpRecord,
  type RsvpStatus,
} from '../types/rsvp';
import { formatThaiTimestamp } from '../utils/exportCsv';
import {
  getAvatarColorClass,
  getThaiInitial,
  stripThaiPrefix,
  validateStaffSearchQuery,
} from '../utils/thaiName';

import type { EventDeadlineState } from '../hooks/useEventSettings';

interface RsvpViewProps {
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loadingRsvps: boolean;
  selectedStaffId: string | null;
  onSelectStaff: (staffId: string) => void;
  adminModeEnabled: boolean;
  deadlineState: EventDeadlineState;
}

const MAX_VISIBLE_RESULTS = 10;

export function RsvpView({
  rsvpsByStaffId,
  loadingRsvps,
  selectedStaffId,
  onSelectStaff,
  adminModeEnabled,
  deadlineState,
}: RsvpViewProps) {
  const { user, isAdmin } = useAuth();
  const isAdminActive = isAdmin && adminModeEnabled;
  const guestId = useMemo(() => getOrCreateGuestId(), []);

  const [searchQuery, setSearchQuery] = useState('');

  const [status, setStatus] = useState<RsvpStatus>('attending');
  const [dietary, setDietary] = useState<DietaryPreference>('normal');
  const [note, setNote] = useState('');

  const [isEditingPass, setIsEditingPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const formPanelRef = useRef<HTMLDivElement>(null);

  const selectedStaff: StaffMember | null = useMemo(() => {
    if (!selectedStaffId) return null;
    return STAFF_ROSTER.find((s) => s.id === selectedStaffId) ?? null;
  }, [selectedStaffId]);

  const selectedRsvp: RsvpRecord | undefined = selectedStaff
    ? rsvpsByStaffId[selectedStaff.id]
    : undefined;

  useEffect(() => {
    setFeedback(null);
    setConfirmDelete(false);
    if (selectedRsvp) {
      setStatus(selectedRsvp.status);
      setDietary(selectedRsvp.dietary || 'normal');
      setNote(selectedRsvp.note || '');
      setIsEditingPass(false);
    } else {
      setStatus('attending');
      setDietary('normal');
      setNote('');
      setIsEditingPass(true);
    }
  }, [selectedStaffId, selectedRsvp?.status, selectedRsvp?.dietary, selectedRsvp?.note]);

  const searchValidation = useMemo(
    () => validateStaffSearchQuery(searchQuery),
    [searchQuery]
  );

  const matchedStaff = useMemo(() => {
    if (!searchValidation.canSearch) return [];
    if (searchValidation.isNumeric) {
      return STAFF_ROSTER.filter((s) => String(s.seq) === searchValidation.normalized);
    }
    return STAFF_ROSTER.filter((staff) => {
      const coreName = stripThaiPrefix(staff.fullName).toLowerCase();
      return (
        coreName.includes(searchValidation.normalized) ||
        staff.fullName.toLowerCase().includes(searchValidation.normalized)
      );
    });
  }, [searchValidation]);

  const visibleMatches = useMemo(
    () => matchedStaff.slice(0, MAX_VISIBLE_RESULTS),
    [matchedStaff]
  );

  const activeSubmitterUid = user?.uid ?? guestId;

  const mySubmittedStaff = useMemo(() => {
    return STAFF_ROSTER.filter(
      (staff) => rsvpsByStaffId[staff.id]?.submittedByUid === activeSubmitterUid
    );
  }, [activeSubmitterUid, rsvpsByStaffId]);

  const isLockedByDeadline = deadlineState.isRsvpClosed && !isAdminActive;

  const canEditSelected = useMemo(() => {
    if (!selectedStaff) return false;
    if (!selectedRsvp) return !isLockedByDeadline;
    return isAdminActive;
  }, [selectedStaff, selectedRsvp, isAdminActive, isLockedByDeadline]);

  const handleChooseStaff = (staffId: string) => {
    onSelectStaff(staffId);
    if (window.innerWidth < 1024 && formPanelRef.current) {
      formPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    if (!canEditSelected) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      await saveStaffRsvp(
        selectedStaff,
        { status, dietary, note },
        user,
        selectedRsvp
      );
      setIsEditingPass(false);
      setFeedback({
        type: 'success',
        text:
          status === 'attending'
            ? `ยืนยันเข้าร่วมงานให้คุณ${selectedStaff.fullName} เรียบร้อยแล้ว`
            : `บันทึกข้อมูลไม่สะดวกเข้าร่วมงานให้คุณ${selectedStaff.fullName} เรียบร้อยแล้ว`,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Quota exceeded')) {
        setFeedback({
          type: 'error',
          text: 'โควตาการใช้งานฐานข้อมูลรายวันเต็มแล้ว กรุณาลองใหม่ในวันถัดไป',
        });
      } else {
        setFeedback({
          type: 'error',
          text: 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRsvp = async () => {
    if (!selectedStaff || !isAdmin || !selectedRsvp) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await deleteStaffRsvp(selectedStaff.id);
      setConfirmDelete(false);
      setIsEditingPass(true);
      setFeedback({
        type: 'success',
        text: `ล้างสถานะการลงชื่อของ ${selectedStaff.fullName} เรียบร้อยแล้ว`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'ไม่สามารถล้างข้อมูลการลงชื่อได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setDeleting(false);
    }
  };

  const showDigitalPass = Boolean(
    selectedStaff && selectedRsvp && !isEditingPass
  );

  return (
    <div className="space-y-6 animate-gentle-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Privacy-First Search Box */}
        <section
          aria-label="ค้นหารายชื่อเพื่อแจ้งความประสงค์"
          className="lg:col-span-7 bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl flex flex-col overflow-hidden"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-[#0EA5E9] via-[#8B5CF6] to-[#EC4899]" aria-hidden="true" />
          <div className="p-5 sm:p-6 border-b border-rose-100/80 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-slate-900">
                  1. ค้นหารายชื่อของคุณ
                </h2>
                <p className="text-xs text-slate-500">
                  ระบบไม่แสดงรายชื่อทั้งหมดเพื่อความเป็นส่วนตัว กรุณาพิมพ์ชื่อจริง นามสกุล หรือเลขลำดับเพื่อค้นหา
                </p>
              </div>
            </div>

            <div
              className={`px-4 py-3 rounded-2xl border-2 flex flex-wrap items-center justify-between gap-2.5 shadow-xs ${
                deadlineState.isRsvpClosed
                  ? 'bg-rose-50 border-rose-400 text-rose-950'
                  : 'bg-gradient-to-r from-amber-50 via-orange-50/90 to-rose-50/80 border-amber-400 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    deadlineState.isRsvpClosed
                      ? 'bg-rose-600 text-white'
                      : 'bg-gradient-to-br from-[#F59E0B] to-[#E11D48] text-white'
                  }`}
                >
                  <Clock className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-bold leading-snug">
                    ปิดรับคำตอบ วันที่ {deadlineState.deadlineDateTimeThai}
                  </div>
                  <div
                    className={`text-xs font-medium tabular-nums ${
                      deadlineState.isRsvpClosed ? 'text-rose-700' : 'text-amber-800'
                    }`}
                  >
                    {deadlineState.isRsvpClosed
                      ? deadlineState.rsvpClosedManually
                        ? 'ปิดรับชั่วคราวโดยผู้ดูแลระบบ'
                        : 'ครบกำหนดระยะเวลาการตอบรับแล้ว'
                      : deadlineState.remainingLabel}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="พิมพ์ชื่อจริงหรือนามสกุล เช่น กัญญาณี, ป้องแก้ว หรือเลขลำดับ..."
                aria-label="ค้นหารายชื่อ"
                autoComplete="off"
                className="w-full h-12 pl-11 pr-10 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#E11D48] focus:ring-2 focus:ring-[#E11D48]/15 transition-colors"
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

            {searchValidation.hint && (
              <p className="text-xs text-amber-700">{searchValidation.hint}</p>
            )}
          </div>

          <div className="flex-1 flex flex-col">
            {!searchValidation.canSearch ? (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-50 via-amber-50 to-sky-50 border border-rose-100 text-[#E11D48] flex items-center justify-center mb-4">
                  <Search className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-base font-semibold text-slate-900 mb-1.5">
                  เริ่มต้นด้วยการพิมพ์ชื่อของคุณด้านบน
                </p>
                <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                  พิมพ์ชื่อจริงหรือนามสกุลอย่างน้อย 2 ตัวอักษร ระบบจะแสดงเฉพาะรายชื่อที่ตรงกันเพื่อให้คุณกดเลือกลงทะเบียนได้ทันที
                </p>
              </div>
            ) : loadingRsvps ? (
              <div className="divide-y divide-slate-100">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-slate-200" />
                      <div className="h-4 bg-slate-200 rounded w-44" />
                    </div>
                    <div className="h-4 bg-slate-100 rounded w-20" />
                  </div>
                ))}
              </div>
            ) : matchedStaff.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center">
                <p className="text-sm font-medium text-slate-800 mb-1">
                  ไม่พบรายชื่อที่ตรงกับ "{searchQuery.trim()}"
                </p>
                <p className="text-xs text-slate-500 mb-4">
                  กรุณาตรวจสอบตัวสะกด หรือลองค้นหาด้วยนามสกุลแทน
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 text-xs font-medium text-[#E11D48] border border-rose-200 rounded-xl hover:bg-rose-50 cursor-pointer"
                >
                  ล้างคำค้นหา
                </button>
              </div>
            ) : (
              <div className="flex-1 flex flex-col">
                <div className="px-5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="tabular-nums">
                    พบที่ตรงกัน {matchedStaff.length} รายชื่อ
                  </span>
                  {matchedStaff.length > MAX_VISIBLE_RESULTS && (
                    <span className="text-amber-700">
                      แสดง {MAX_VISIBLE_RESULTS} รายการแรก · พิมพ์เพิ่มเพื่อเจาะจง
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-100">
                  {visibleMatches.map((staff) => {
                    const rsvp = rsvpsByStaffId[staff.id];
                    const isSelected = staff.id === selectedStaffId;
                    const initial = getThaiInitial(staff.fullName);
                    return (
                      <button
                        key={staff.id}
                        type="button"
                        onClick={() => handleChooseStaff(staff.id)}
                        className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-rose-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-3.5">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#E11D48] text-white'
                                : getAvatarColorClass(staff.seq)
                            }`}
                          >
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {staff.fullName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                              ลำดับที่ {String(staff.seq).padStart(3, '0')}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          {!rsvp ? (
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              ยังไม่แจ้ง
                            </span>
                          ) : rsvp.status === 'attending' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              เข้าร่วมงาน
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              ไม่สะดวก
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Colorful Minimalist Invitation & RSVP Card */}
        <section
          ref={formPanelRef}
          aria-label="บัตรเชิญและแบบฟอร์มแจ้งความประสงค์"
          className="lg:col-span-5 bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl flex flex-col overflow-hidden"
        >
          <div
            className="h-1.5 w-full bg-gradient-to-r from-[#FF4D6D] via-[#F59E0B] to-[#0EA5E9]"
            aria-hidden="true"
          />

          {!selectedStaff ? (
            <div className="flex-1 flex flex-col">
              <div className="relative h-44 bg-[#1E1B4B] overflow-hidden">
                <img
                  src="/src/assets/images/hero_colorful_celebration_1797765653736.jpg"
                  alt="บรรยากาศโคมไฟหลากสีและโต๊ะอาหารค่ำงานเลี้ยงปีใหม่ ณ ร้านอาหารเพลินพอดี"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/88 via-[#581C87]/35 to-transparent"
                />
                <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between text-white">
                  <div>
                    <div className="text-[11px] font-medium text-[#FDE047]">
                      บัตรเชิญงานเลี้ยงปีใหม่ 2570
                    </div>
                    <div className="text-base font-semibold">
                      ร้านอาหารเพลินพอดี
                    </div>
                  </div>
                  <span className="text-xs font-mono text-white/90 tabular-nums">
                    8 ม.ค. 2570
                  </span>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center p-7 sm:p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 text-[#0284C7] flex items-center justify-center mb-3.5">
                  <UserCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mb-1.5">
                  เปิดบัตรเชิญส่วนตัวของคุณ
                </h2>
                <p className="text-sm text-slate-500 max-w-xs leading-relaxed">
                  ค้นหาชื่อของคุณในช่องด้านซ้าย แล้วคลิกที่ชื่อเพื่อยืนยันการเข้าร่วมงานเลี้ยงปีใหม่ ณ ร้านอาหารเพลินพอดี
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 w-full flex flex-wrap items-center justify-center gap-2.5">
                  <a
                    href={EVENT_INFO.googleMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 text-teal-800 text-xs font-medium hover:bg-teal-50 transition-colors whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ดูแผนที่ Google Maps
                  </a>
                  <a
                    href={EVENT_INFO.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50/70 text-blue-800 text-xs font-medium hover:bg-blue-50 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    เพจร้านเพลินพอดี
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-5">
                {/* Personal Salutation Header */}
                <div className="pb-4 border-b border-slate-100 flex items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-semibold shrink-0 ${getAvatarColorClass(
                      selectedStaff.seq
                    )}`}
                  >
                    {getThaiInitial(selectedStaff.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#E11D48]">
                      เรียนเชิญ · ลำดับที่ {String(selectedStaff.seq).padStart(3, '0')}
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900 truncate">
                      {selectedStaff.fullName}
                    </h3>
                  </div>
                </div>

                {showDigitalPass && selectedRsvp ? (
                  <div className="space-y-4 animate-gentle-in">
                    {selectedRsvp.status === 'attending' ? (
                      <div className="relative overflow-hidden rounded-2xl bg-[#1E1B4B] text-white p-5 border border-indigo-400/30 space-y-4">
                        <img
                          src="/src/assets/images/gala_pass_backdrop_1797764613046.jpg"
                          alt="ฉากหลังบัตรยืนยันเข้าร่วมงานเลี้ยงปีใหม่"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="absolute inset-0 w-full h-full object-cover object-center opacity-40"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#1E1B4B]/90 via-[#4C1D95]/82 to-[#9D174D]/82"
                        />

                        <div className="relative space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FDE047]">
                              <Ticket className="w-4 h-4" aria-hidden="true" />
                              บัตรยืนยันเข้าร่วมงาน 2570
                            </span>
                            <span className="font-mono text-xs text-white/80 tabular-nums">
                              #{String(selectedStaff.seq).padStart(3, '0')}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="text-lg font-semibold text-white">
                              {selectedStaff.fullName}
                            </div>
                            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5EEAD4]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              ยืนยันเข้าร่วมงานเรียบร้อยแล้ว
                              {selectedRsvp.checkedIn ? ' · เช็กอินหน้างานแล้ว' : ''}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-dashed border-white/25 grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <div className="text-white/70">วันจัดงาน</div>
                              <div className="text-white font-medium mt-0.5 inline-flex items-center gap-1">
                                <CalendarDays className="w-3.5 h-3.5 text-[#FDE047]" aria-hidden="true" />
                                8 มกราคม 2570
                              </div>
                            </div>
                            <div>
                              <div className="text-white/70">สถานที่</div>
                              <div className="text-white font-medium mt-0.5 inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                                ร้านอาหารเพลินพอดี
                              </div>
                            </div>
                            <div className="col-span-2">
                              <div className="text-white/70">ความต้องการด้านอาหาร</div>
                              <div className="text-[#FDE047] font-medium mt-0.5">
                                {DIETARY_LABEL_MAP[selectedRsvp.dietary]}
                                {selectedRsvp.note ? ` — ${selectedRsvp.note}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-2.5 text-xs">
                            <a
                              href={EVENT_INFO.googleMapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium transition-colors whitespace-nowrap"
                            >
                              <Navigation className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                              แผนที่ร้าน (Google Maps)
                            </a>
                            <a
                              href={EVENT_INFO.facebookUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium transition-colors whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-[#93C5FD]" aria-hidden="true" />
                              เพจร้านเพลินพอดี
                            </a>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-5 space-y-3">
                        <div className="inline-flex items-center gap-2 text-sm font-semibold text-rose-700">
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          แจ้งไม่สะดวกเข้าร่วมงานแล้ว
                        </div>
                        {selectedRsvp.note && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            หมายเหตุ: {selectedRsvp.note}
                          </p>
                        )}
                      </div>
                    )}

                    {feedback && (
                      <div
                        role="status"
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-start gap-2 ${
                          feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border border-rose-200'
                        }`}
                      >
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feedback.text}</span>
                      </div>
                    )}

                    <div className="text-xs text-slate-500">
                      บันทึกโดย {selectedRsvp.submittedByName} · อัปเดตเมื่อ{' '}
                      {formatThaiTimestamp(selectedRsvp.updatedAt)}
                    </div>

                    {canEditSelected ? (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setFeedback(null);
                            setIsEditingPass(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          แก้ไขข้อมูลการลงชื่อ
                        </button>

                        {isAdminActive && !confirmDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            ล้างสถานะ
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 text-xs text-slate-500 pt-1">
                        <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          {isLockedByDeadline
                            ? `สิ้นสุดระยะเวลาการรับคำตอบแล้ว (${deadlineState.deadlineShortThai}) หากต้องการเปลี่ยนแปลงข้อมูลกรุณาติดต่อผู้จัดงาน`
                            : 'บันทึกการตอบรับเรียบร้อยแล้ว หากต้องการเปลี่ยนแปลงข้อมูลกรุณาติดต่อผู้จัดงาน'}
                        </span>
                      </div>
                    )}

                    {isAdminActive && confirmDelete && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
                        <span className="text-xs text-rose-900">
                          ยืนยันล้างสถานะรายชื่อนี้กลับเป็นยังไม่แจ้ง?
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={handleDeleteRsvp}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                          >
                            {deleting ? 'กำลังล้าง...' : 'ยืนยันล้าง'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : isLockedByDeadline ? (
                  <div className="py-5 space-y-4 animate-gentle-in">
                    <div className="p-5 rounded-2xl bg-rose-50/85 border border-rose-200 space-y-2.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-rose-800">
                        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ปิดรับการแจ้งความประสงค์แล้ว
                      </div>
                      <p className="text-xs text-rose-900/80 leading-relaxed">
                        ระบบได้สิ้นสุดการรับคำตอบเมื่อ {deadlineState.deadlineFullThai} แล้ว เพื่อสรุปยอดผู้เข้าร่วมงานและจำนวนอาหารกับ{EVENT_INFO.venue}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        หากมีความจำเป็นต้องแจ้งเข้าร่วมหรือแก้ไขข้อมูลเพิ่มเติม กรุณาติดต่อผู้ประสานงานจัดงานโดยตรง
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <fieldset className="space-y-2.5">
                      <legend className="text-xs font-semibold text-slate-700">
                        ความประสงค์ในการเข้าร่วมงาน
                      </legend>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setStatus('attending')}
                          className={`flex flex-col items-center justify-center gap-1.5 px-3 py-3.5 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                            status === 'attending'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-5 h-5 ${
                              status === 'attending' ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span>เข้าร่วมงาน</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setStatus('not_attending')}
                          className={`flex flex-col items-center justify-center gap-1.5 px-3 py-3.5 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                            status === 'not_attending'
                              ? 'border-rose-500 bg-rose-50 text-rose-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <XCircle
                            className={`w-5 h-5 ${
                              status === 'not_attending' ? 'text-rose-600' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span>ไม่สะดวกเข้าร่วม</span>
                        </button>
                      </div>
                    </fieldset>

                    {status === 'attending' && (
                      <fieldset className="space-y-2.5">
                        <legend className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <Utensils className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                          เลือกประเภทอาหารสำหรับร้านอาหารเพลินพอดี
                        </legend>
                        <div className="grid grid-cols-2 gap-2">
                          {DIETARY_OPTIONS.map((opt) => {
                            const active = dietary === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setDietary(opt.value)}
                                className={`px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                  active
                                    ? 'border-[#0EA5E9] bg-sky-50 text-sky-900'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <span className="truncate">{opt.shortLabel}</span>
                                {active && (
                                  <Check
                                    className="w-3.5 h-3.5 text-[#0284C7] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="rsvp-note"
                          className="text-xs font-semibold text-slate-700"
                        >
                          {status === 'attending'
                            ? 'หมายเหตุเพิ่มเติม / อาการแพ้อาหาร (ถ้ามี)'
                            : 'เหตุผลที่ไม่สะดวกเข้าร่วม (ไม่บังคับ)'}
                        </label>
                        <span className="text-xs text-slate-400 font-mono tabular-nums">
                          {note.length}/{RSVP_LIMITS.NOTE_MAX}
                        </span>
                      </div>
                      <textarea
                        id="rsvp-note"
                        rows={3}
                        maxLength={RSVP_LIMITS.NOTE_MAX}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={
                          status === 'attending'
                            ? 'เช่น แพ้กุ้ง, ไม่ทานเผ็ด หรือรายละเอียดเพิ่มเติม...'
                            : 'เช่น ติดราชการต่างจังหวัด หรือติดภารกิจส่วนตัว...'
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#E11D48] focus:ring-2 focus:ring-[#E11D48]/15 resize-none"
                      />
                    </div>

                    {feedback && (
                      <div
                        role="status"
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-start gap-2 ${
                          feedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border border-rose-200'
                        }`}
                      >
                        {feedback.type === 'success' ? (
                          <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <span>{feedback.text}</span>
                      </div>
                    )}

                    {!selectedRsvp && !isAdminActive && (
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        กรุณาตรวจสอบข้อมูลให้ถูกต้องก่อนกดยืนยัน เมื่อบันทึกคำตอบแล้วจะไม่สามารถแก้ไขด้วยตนเองได้
                      </p>
                    )}

                    <div className="flex items-center gap-2.5 pt-1">
                      {selectedRsvp && (
                        <button
                          type="button"
                          onClick={() => setIsEditingPass(false)}
                          className="px-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          ยกเลิก
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#F97316] text-white text-sm font-medium hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
                      >
                        {submitting
                          ? 'กำลังบันทึกข้อมูล...'
                          : selectedRsvp
                            ? 'บันทึกการแก้ไข'
                            : 'ยืนยันการแจ้งความประสงค์'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* User's Own Submitted RSVPs Strip */}
      {mySubmittedStaff.length > 0 && (
        <section className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-rose-100/80 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              รายการที่คุณได้ลงชื่อไว้ ({mySubmittedStaff.length} รายการ)
            </h3>
            <span className="text-xs text-slate-500">คลิกที่รายชื่อเพื่อดูบัตรยืนยัน</span>
          </div>
          <div className="divide-y divide-slate-100">
            {mySubmittedStaff.map((staff) => {
              const rsvp = rsvpsByStaffId[staff.id];
              return (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => handleChooseStaff(staff.id)}
                  className="w-full text-left px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {String(staff.seq).padStart(3, '0')}
                    </span>
                    <span className="text-sm font-medium text-slate-900">
                      {staff.fullName}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    {rsvp.status === 'attending' ? (
                      <span className="text-emerald-600 font-medium">
                        เข้าร่วมงาน · {DIETARY_LABEL_MAP[rsvp.dietary]}
                      </span>
                    ) : (
                      <span className="text-rose-600 font-medium">ไม่สะดวกเข้าร่วม</span>
                    )}
                    <span className="text-slate-400 tabular-nums">
                      {formatThaiTimestamp(rsvp.updatedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
