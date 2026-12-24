import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Image as ImageIcon,
  LogOut,
  MapPin,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { type StaffMember } from '../data/staffRoster';
import { useAuth } from '../context/AuthContext';
import { toggleStaffCheckIn } from '../lib/rsvpService';
import { addExtraStaffMember, deleteExtraStaffMember } from '../lib/extraStaffService';
import {
  buildBangkokDeadlineIso,
  extractBangkokDateAndTime,
  formatThaiDeadlineFull,
  saveEventSettings,
  VENUE_LIMITS,
} from '../lib/settingsService';
import type { EventDeadlineState } from '../hooks/useEventSettings';
import {
  DIETARY_LABEL_MAP,
  DIETARY_OPTIONS,
  type DietaryPreference,
  type RsvpRecord,
} from '../types/rsvp';
import { downloadRosterCsv, formatThaiTimestamp } from '../utils/exportCsv';
import {
  getAvatarColorClass,
  getThaiInitial,
  stripThaiPrefix,
} from '../utils/thaiName';
import type { StatusFilterValue } from './RosterCheckView';
import { PrintableRosterSheetModal } from './PrintableRosterSheetModal';

interface AdminSettingsViewProps {
  staffRoster: StaffMember[];
  extraStaff: StaffMember[];
  rsvpsByStaffId: Record<string, RsvpRecord>;
  loadingRsvps: boolean;
  adminModeEnabled: boolean;
  onToggleAdminMode: (enabled: boolean) => void;
  onOpenStaffRsvp: (staffId: string) => void;
  deadlineState: EventDeadlineState;
  onExtraStaffAdded: (member: StaffMember) => void;
  onExtraStaffDeleted: (staffId: string) => void;
}

export function AdminSettingsView({
  staffRoster,
  extraStaff,
  rsvpsByStaffId,
  loadingRsvps,
  adminModeEnabled,
  onToggleAdminMode,
  onOpenStaffRsvp,
  deadlineState,
  onExtraStaffAdded,
  onExtraStaffDeleted,
}: AdminSettingsViewProps) {
  const { user, isAdmin, signingIn, signInWithGoogle, signOutUser } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [dietaryFilter, setDietaryFilter] = useState<string>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [visibleRows, setVisibleRows] = useState(30);
  const [showPrintSheet, setShowPrintSheet] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  const [newStaffName, setNewStaffName] = useState('');
  const [addingStaff, setAddingStaff] = useState(false);
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);
  const [staffFeedback, setStaffFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const initialParts = extractBangkokDateAndTime(deadlineState.rsvpDeadlineIso);
  const [deadlineDate, setDeadlineDate] = useState(initialParts.dateValue);
  const [deadlineTime, setDeadlineTime] = useState(initialParts.timeValue);
  const [manualClosed, setManualClosed] = useState(deadlineState.rsvpClosedManually);
  const [savingDeadline, setSavingDeadline] = useState(false);
  const [deadlineFeedback, setDeadlineFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [venueName, setVenueName] = useState(deadlineState.venueName);
  const [showVenueImage, setShowVenueImage] = useState(deadlineState.showVenueImage);
  const [showVenueMap, setShowVenueMap] = useState(deadlineState.showVenueMap);
  const [showVenueFacebook, setShowVenueFacebook] = useState(deadlineState.showVenueFacebook);
  const [googleMapUrl, setGoogleMapUrl] = useState(deadlineState.googleMapUrl);
  const [facebookUrl, setFacebookUrl] = useState(deadlineState.facebookUrl);
  const [savingVenue, setSavingVenue] = useState(false);
  const [venueFeedback, setVenueFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const parts = extractBangkokDateAndTime(deadlineState.rsvpDeadlineIso);
    setDeadlineDate(parts.dateValue);
    setDeadlineTime(parts.timeValue);
    setManualClosed(deadlineState.rsvpClosedManually);
  }, [deadlineState.rsvpDeadlineIso, deadlineState.rsvpClosedManually]);

  useEffect(() => {
    setVenueName(deadlineState.venueName);
    setShowVenueImage(deadlineState.showVenueImage);
    setShowVenueMap(deadlineState.showVenueMap);
    setShowVenueFacebook(deadlineState.showVenueFacebook);
    setGoogleMapUrl(deadlineState.googleMapUrl);
    setFacebookUrl(deadlineState.facebookUrl);
  }, [
    deadlineState.venueName,
    deadlineState.showVenueImage,
    deadlineState.showVenueMap,
    deadlineState.showVenueFacebook,
    deadlineState.googleMapUrl,
    deadlineState.facebookUrl,
  ]);

  const summary = useMemo(() => {
    let attending = 0;
    let notAttending = 0;
    let checkedIn = 0;
    const attendingStaffList = [];
    const specialDietaryList: {
      seq: number;
      fullName: string;
      dietary: DietaryPreference;
      note: string;
    }[] = [];

    for (const staff of staffRoster) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) continue;
      if (rsvp.status === 'attending') {
        attending++;
        attendingStaffList.push(staff);
        if (rsvp.checkedIn) checkedIn++;

        const dKey: DietaryPreference =
          rsvp.dietary in DIETARY_LABEL_MAP ? rsvp.dietary : 'normal';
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

    return {
      all: staffRoster.length,
      attending,
      notAttending,
      pending: staffRoster.length - attending - notAttending,
      checkedIn,
      attendingStaffList,
      specialDietaryList,
    };
  }, [rsvpsByStaffId, staffRoster]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staffRoster.filter((staff) => {
      const rsvp = rsvpsByStaffId[staff.id];

      if (statusFilter === 'attending' && rsvp?.status !== 'attending') return false;
      if (statusFilter === 'not_attending' && rsvp?.status !== 'not_attending') return false;
      if (statusFilter === 'pending' && rsvp) return false;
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

      if (!q) return true;
      if (/^\d+$/.test(q)) {
        return String(staff.seq) === q;
      }

      const coreName = stripThaiPrefix(staff.fullName).toLowerCase();
      return coreName.includes(q) || staff.fullName.toLowerCase().includes(q);
    });
  }, [searchQuery, statusFilter, dietaryFilter, rsvpsByStaffId, staffRoster]);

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

  const previewDeadlineIso = buildBangkokDeadlineIso(deadlineDate, deadlineTime);

  const formatSettingsError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : '';
    if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
      return 'สิทธิ์ฐานข้อมูลยังไม่อนุญาตฟิลด์สถานที่ใหม่ กรุณาอัปเดตและกด Publish Firestore Rules ใน Firebase Console ก่อนครับ';
    }
    if (raw && !raw.startsWith('{')) {
      return raw;
    }
    return fallback;
  };

  const handleSaveDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setSavingDeadline(true);
    setDeadlineFeedback(null);
    try {
      await saveEventSettings(
        {
          rsvpDeadlineIso: previewDeadlineIso,
          rsvpClosedManually: manualClosed,
          venueName: deadlineState.venueName,
          showVenueImage: deadlineState.showVenueImage,
          showVenueMap: deadlineState.showVenueMap,
          showVenueFacebook: deadlineState.showVenueFacebook,
          googleMapUrl: deadlineState.googleMapUrl,
          facebookUrl: deadlineState.facebookUrl,
        },
        user
      );
      setDeadlineFeedback({
        type: 'success',
        text: `บันทึกกำหนดวันสิ้นสุด (${formatThaiDeadlineFull(previewDeadlineIso)}) เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setDeadlineFeedback({
        type: 'error',
        text: formatSettingsError(
          err,
          'ไม่สามารถบันทึกวันสิ้นสุดในการรับคำตอบได้ กรุณาลองใหม่อีกครั้ง'
        ),
      });
    } finally {
      setSavingDeadline(false);
    }
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setSavingVenue(true);
    setVenueFeedback(null);
    try {
      await saveEventSettings(
        {
          rsvpDeadlineIso: deadlineState.rsvpDeadlineIso,
          rsvpClosedManually: deadlineState.rsvpClosedManually,
          venueName,
          showVenueImage,
          showVenueMap,
          showVenueFacebook,
          googleMapUrl,
          facebookUrl,
        },
        user
      );
      setVenueFeedback({
        type: 'success',
        text: `บันทึกข้อมูลสถานที่จัดเลี้ยง ("${venueName.trim()}") และการแสดงผลเรียบร้อยแล้ว`,
      });
    } catch (err) {
      setVenueFeedback({
        type: 'error',
        text: formatSettingsError(
          err,
          'ไม่สามารถบันทึกข้อมูลสถานที่จัดเลี้ยงได้ กรุณาลองใหม่อีกครั้ง'
        ),
      });
    } finally {
      setSavingVenue(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setAddingStaff(true);
    setStaffFeedback(null);
    try {
      const created = await addExtraStaffMember(newStaffName, staffRoster, user);
      onExtraStaffAdded(created);
      setNewStaffName('');
      setStaffFeedback({
        type: 'success',
        text: `เพิ่มรายชื่อ "${created.fullName}" (ลำดับที่ ${String(created.seq).padStart(3, '0')}) เรียบร้อยแล้ว`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setStaffFeedback({
        type: 'error',
        text:
          msg && !msg.startsWith('{')
            ? msg
            : 'ไม่สามารถเพิ่มรายชื่อเจ้าหน้าที่ได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setAddingStaff(false);
    }
  };

  const handleDeleteExtraStaff = async (member: StaffMember) => {
    if (!user || !isAdmin) return;
    setDeletingStaffId(member.id);
    setStaffFeedback(null);
    try {
      await deleteExtraStaffMember(member.id);
      onExtraStaffDeleted(member.id);
      setStaffFeedback({
        type: 'success',
        text: `ลบรายชื่อ "${member.fullName}" เรียบร้อยแล้ว`,
      });
    } catch {
      setStaffFeedback({
        type: 'error',
        text: 'ไม่สามารถลบรายชื่อเพิ่มเติมได้ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setDeletingStaffId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white/95 backdrop-blur-md border border-white/85 shadow-lg rounded-3xl p-8 text-center space-y-5 animate-gentle-in">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 text-brand flex items-center justify-center">
          <ShieldCheck className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">
            เมนูตั้งค่าสำหรับผู้ดูแลระบบ
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            กรุณาเข้าสู่ระบบด้วยบัญชี Google ของผู้ดูแลระบบ เพื่อจัดการรายชื่อเจ้าหน้าที่ กำหนดวันปิดรับคำตอบ เช็กอินหน้างาน และพิมพ์ใบรายชื่อ
          </p>
        </div>
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={signingIn}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-brand text-white text-sm font-semibold hover:bg-brandstrong transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบผู้ดูแลด้วย Google'}
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-white/95 backdrop-blur-md border border-white/85 shadow-lg rounded-3xl p-8 text-center space-y-4 animate-gentle-in">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900">
            เมนูนี้สงวนสิทธิ์สำหรับผู้ดูแลระบบเท่านั้น
          </h2>
          <p className="text-xs text-slate-600">
            บัญชีที่เข้าสู่ระบบอยู่ ({user.email}) ไม่มีสิทธิ์ผู้ดูแลระบบ
          </p>
        </div>
        <button
          type="button"
          onClick={signOutUser}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          ออกจากระบบเพื่อเปลี่ยนบัญชี
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-gentle-in">
      {/* Admin Mode Settings & Quick Export Panel */}
      <section className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden no-print">
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-brand flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900">
                ตั้งค่าและโหมดผู้ดูแลระบบ
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                บัญชีผู้ดูแล: {user.email} · จัดการรายชื่อทั้งหมด {staffRoster.length} ท่าน เช็กอินหน้างาน และส่งออกไฟล์สรุปสำหรับ{deadlineState.venueName}
              </p>
            </div>
          </div>

          {/* Toggle Switch for Admin Tools on Public Tabs */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={adminModeEnabled}
              onClick={() => onToggleAdminMode(!adminModeEnabled)}
              className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="text-xs font-medium text-slate-800 whitespace-nowrap">
                แสดงเครื่องมือแก้ไขในหน้าหลัก
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  adminModeEnabled ? 'bg-brand' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    adminModeEnabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        {/* Configurable RSVP Submission Deadline Section */}
        <form
          onSubmit={handleSaveDeadline}
          className="px-5 sm:px-6 py-5 border-t border-rose-100/70 bg-white/60 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                กำหนดวันสิ้นสุดในการรับคำตอบ
              </h3>
            </div>
            <span
              className={`text-xs font-medium ${
                deadlineState.isRsvpClosed ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {deadlineState.isRsvpClosed
                ? `สถานะปัจจุบัน: ปิดรับคำตอบ วันที่ ${deadlineState.deadlineDateTimeThai}`
                : `สถานะปัจจุบัน: เปิดรับคำตอบ (${deadlineState.remainingLabel})`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor="rsvp-deadline-date"
                className="block text-xs font-medium text-slate-700"
              >
                วันที่ปิดรับคำตอบ (ค.ศ.)
              </label>
              <input
                id="rsvp-deadline-date"
                type="date"
                required
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <label
                htmlFor="rsvp-deadline-time"
                className="block text-xs font-medium text-slate-700"
              >
                เวลาปิดรับ (น.)
              </label>
              <input
                id="rsvp-deadline-time"
                type="time"
                required
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="button"
                role="switch"
                aria-checked={manualClosed}
                onClick={() => setManualClosed((prev) => !prev)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  ปิดรับคำตอบทันที
                </span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    manualClosed ? 'bg-rose-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      manualClosed ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingDeadline}
                className="w-full h-10 px-4 rounded-xl bg-brand hover:bg-brandstrong text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {savingDeadline ? 'กำลังบันทึก...' : 'บันทึกกำหนดการ'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              ตัวอย่างที่แสดงหน้าเว็บ: <strong className="font-medium text-slate-800">{formatThaiDeadlineFull(previewDeadlineIso)}</strong>
            </span>
          </div>

          {deadlineFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                deadlineFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border border-rose-200'
              }`}
            >
              {deadlineFeedback.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{deadlineFeedback.text}</span>
            </div>
          )}
        </form>

        {/* Configurable Venue & Display Options Section */}
        <form
          onSubmit={handleSaveVenue}
          className="px-5 sm:px-6 py-5 border-t border-rose-100/70 bg-white/60 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                ตั้งค่าสถานที่จัดเลี้ยงและการแสดงผล
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              ปรับชื่อสถานที่ หรือเปิด-ปิดรูปภาพ แผนที่ และเพจร้านได้ทันที
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="event-venue-name"
              className="block text-xs font-medium text-slate-700"
            >
              ชื่อสถานที่จัดเลี้ยง
            </label>
            <input
              id="event-venue-name"
              type="text"
              required
              maxLength={VENUE_LIMITS.NAME_MAX}
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="เช่น ห้องประชุม / โรงแรม / ชื่อร้านอาหาร"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={showVenueImage}
              onClick={() => setShowVenueImage((prev) => !prev)}
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
                <ImageIcon className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                แสดงรูปภาพสถานที่
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  showVenueImage ? 'bg-brand' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    showVenueImage ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={showVenueMap}
              onClick={() => setShowVenueMap((prev) => !prev)}
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                แสดงแผนที่ (Map)
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  showVenueMap ? 'bg-brand' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    showVenueMap ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={showVenueFacebook}
              onClick={() => setShowVenueFacebook((prev) => !prev)}
              className="h-11 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate">
                <ExternalLink className="w-3.5 h-3.5 text-[#1877F2] shrink-0" aria-hidden="true" />
                แสดงเพจร้านอาหาร
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  showVenueFacebook ? 'bg-brand' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    showVenueFacebook ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>

          {(showVenueMap || showVenueFacebook) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {showVenueMap && (
                <div className="space-y-1">
                  <label
                    htmlFor="event-venue-map-url"
                    className="block text-xs font-medium text-slate-700"
                  >
                    ลิงก์แผนที่ Google Maps (เว้นว่างได้)
                  </label>
                  <input
                    id="event-venue-map-url"
                    type="url"
                    maxLength={VENUE_LIMITS.URL_MAX}
                    value={googleMapUrl}
                    onChange={(e) => setGoogleMapUrl(e.target.value)}
                    placeholder="https://maps.app.goo.gl/..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>
              )}

              {showVenueFacebook && (
                <div className="space-y-1">
                  <label
                    htmlFor="event-venue-fb-url"
                    className="block text-xs font-medium text-slate-700"
                  >
                    ลิงก์เพจร้านอาหาร / Facebook (เว้นว่างได้)
                  </label>
                  <input
                    id="event-venue-fb-url"
                    type="url"
                    maxLength={VENUE_LIMITS.URL_MAX}
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    placeholder="https://www.facebook.com/..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="submit"
              disabled={savingVenue || venueName.trim().length < 1}
              className="h-10 px-5 rounded-xl bg-brand hover:bg-brandstrong text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {savingVenue ? 'กำลังบันทึก...' : 'บันทึกข้อมูลสถานที่'}
            </button>
          </div>

          {venueFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                venueFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border border-rose-200'
              }`}
            >
              {venueFeedback.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{venueFeedback.text}</span>
            </div>
          )}
        </form>

        {/* Add Extra Staff Member Section */}
        <div className="px-5 sm:px-6 py-4 border-t border-rose-100/70 bg-white/60 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                เพิ่มรายชื่อเจ้าหน้าที่ใหม่
              </h3>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              รายชื่อในระบบ {staffRoster.length} ท่าน (เพิ่มเติม {extraStaff.length} ท่าน)
            </span>
          </div>

          <form onSubmit={handleAddStaff} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newStaffName}
              onChange={(e) => setNewStaffName(e.target.value)}
              placeholder="กรอกคำนำหน้า ชื่อ-นามสกุล เช่น นางสาวสมหญิง ใจดี"
              aria-label="ชื่อ-นามสกุลเจ้าหน้าที่ที่ต้องการเพิ่ม"
              maxLength={150}
              className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <button
              type="submit"
              disabled={addingStaff || newStaffName.trim().length < 2}
              className="h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold hover:bg-brandstrong transition-colors disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              {addingStaff ? 'กำลังเพิ่ม...' : 'เพิ่มรายชื่อ'}
            </button>
          </form>

          {staffFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
                staffFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-900 border border-rose-200'
              }`}
            >
              {staffFeedback.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{staffFeedback.text}</span>
            </div>
          )}

          {extraStaff.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500">
                รายชื่อที่เพิ่มเข้ามาใหม่
              </div>
              <div className="flex flex-wrap gap-2">
                {extraStaff.map((member) => (
                  <div
                    key={member.id}
                    className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800"
                  >
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      #{String(member.seq).padStart(3, '0')}
                    </span>
                    <span className="font-medium">{member.fullName}</span>
                    <button
                      type="button"
                      disabled={deletingStaffId === member.id}
                      onClick={() => handleDeleteExtraStaff(member)}
                      title={`ลบรายชื่อ ${member.fullName}`}
                      aria-label={`ลบรายชื่อ ${member.fullName}`}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Export & Print Toolbar */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50/70 border-t border-rose-100/70 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            ส่งออกข้อมูลรายชื่อ (CSV) · เข้าร่วม {summary.attending} ท่าน · เช็กอินแล้ว {summary.checkedIn} ท่าน
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadRosterCsv(summary.attendingStaffList, rsvpsByStaffId, 'attending')
              }
              disabled={summary.attending === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              เฉพาะผู้เข้าร่วม ({summary.attending})
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRosterCsv(staffRoster, rsvpsByStaffId, `all_${staffRoster.length}`)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              ทั้งหมด {staffRoster.length} ท่าน (CSV)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRosterCsv(filteredStaff, rsvpsByStaffId, 'filtered')
              }
              disabled={filteredStaff.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              ตามที่กรอง ({filteredStaff.length})
            </button>
            <button
              type="button"
              onClick={() => setShowPrintSheet(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-medium hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              พิมพ์ใบรายชื่อ (A4)
            </button>
          </div>
        </div>
      </section>

      {/* Special Dietary & Notes Table */}
      <section className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-rose-100/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Utensils className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                รายชื่อผู้แจ้งอาหารพิเศษหรือมีหมายเหตุเพิ่มเติม
              </h3>
              <p className="text-xs text-slate-500">
                สำหรับประสานงานการจัดโต๊ะและเมนูอาหารกับ{deadlineState.venueName}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
            {summary.specialDietaryList.length} รายการ
          </span>
        </div>

        {summary.specialDietaryList.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            ยังไม่มีผู้เข้าร่วมงานที่แจ้งอาหารพิเศษหรือหมายเหตุเพิ่มเติม
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="rtable w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-6 pr-3 w-16 text-right font-mono">ลำดับ</th>
                  <th className="py-3 px-3">ชื่อ-สกุล</th>
                  <th className="py-3 px-3">ประเภทอาหาร</th>
                  <th className="py-3 pl-3 pr-6">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.specialDietaryList.map((item) => (
                  <tr key={item.seq}>
                    <td className="py-3 pl-6 pr-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {String(item.seq).padStart(3, '0')}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {item.fullName}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-amber-700 whitespace-nowrap">
                      {DIETARY_LABEL_MAP[item.dietary]}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-xs text-slate-600">
                      {item.note || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Full Roster Management & Check-in Table */}
      <section className="bg-white/88 backdrop-blur-md border border-white/85 shadow-lg shadow-rose-950/6 rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-rose-100/80 space-y-4 no-print">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                จัดการรายชื่อทั้งหมดและเช็กอินหน้างาน
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ค้นหา กรองสถานะ กดเช็กอินหน้างาน หรือเข้าไปแก้ไข/ล้างสถานะรายชื่อได้โดยตรง
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              แสดง {filteredStaff.length} / {summary.all} ท่าน
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="relative md:col-span-8">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ-สกุล หรือเลขลำดับในรายชื่อทั้งหมด..."
                aria-label="ค้นหารายชื่อในระบบจัดการผู้ดูแล"
                className="w-full h-11 pl-11 pr-10 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="md:col-span-4">
              <select
                value={dietaryFilter}
                onChange={(e) => setDietaryFilter(e.target.value)}
                aria-label="กรองตามประเภทอาหาร"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-brand focus:ring-2 focus:ring-brand/15"
              >
                <option value="all">ประเภทอาหาร: ทั้งหมด</option>
                {DIETARY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(
              [
                { id: 'all', label: `ทั้งหมด (${summary.all})` },
                { id: 'attending', label: `เข้าร่วม (${summary.attending})` },
                { id: 'not_attending', label: `ไม่สะดวก (${summary.notAttending})` },
                { id: 'pending', label: `ยังไม่แจ้ง (${summary.pending})` },
                { id: 'checked_in', label: `เช็กอินแล้ว (${summary.checkedIn})` },
              ] as { id: StatusFilterValue; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-white text-brand shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {checkInError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {checkInError}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="rtable w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 pl-6 pr-3 w-16 text-right font-mono">ลำดับ</th>
                <th className="py-3.5 px-3 min-w-[240px]">ชื่อ-สกุล</th>
                <th className="py-3.5 px-3 whitespace-nowrap min-w-[165px]">สถานะความประสงค์</th>
                <th className="py-3.5 px-3 min-w-[200px]">อาหาร / หมายเหตุ</th>
                <th className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap no-print">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingRsvps ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 pl-6 pr-3 text-right">
                      <div className="h-3.5 bg-slate-200 rounded w-8 ml-auto" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-4 bg-slate-200 rounded w-44" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-3.5 bg-slate-100 rounded w-24" />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="h-3.5 bg-slate-100 rounded w-28" />
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right no-print">
                      <div className="h-7 bg-slate-100 rounded w-20 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-slate-500">
                    ไม่พบรายชื่อที่ตรงกับเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff, rowIndex) => {
                  const rsvp = rsvpsByStaffId[staff.id];
                  return (
                    <tr
                      key={staff.id}
                      className={`hover:bg-slate-50/80 transition-colors align-middle ${
                        rowIndex >= visibleRows ? '!hidden print:!table-row' : ''
                      }`}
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
                        {!rsvp ? (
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
                              <div className="text-[11px] text-brand font-medium">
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

                      <td data-empty={rsvp ? undefined : true} className="py-3.5 px-3 text-xs text-slate-600">
                        {!rsvp ? (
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

                      <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap no-print">
                        <div className="inline-flex items-center justify-end gap-2">
                          {rsvp?.status === 'attending' && (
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
                                ? 'bg-brand text-white hover:bg-brandstrong'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {!rsvp ? 'ลงชื่อแทน' : 'แก้ไข / ล้าง'}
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
        {filteredStaff.length > visibleRows && (
          <div className="p-4 border-t border-slate-100 flex justify-center no-print">
            <button
              type="button"
              onClick={() => setVisibleRows((n) => n + 30)}
              className="min-h-11 px-5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              แสดงเพิ่ม (เหลืออีก {filteredStaff.length - visibleRows} ท่าน)
            </button>
          </div>
        )}
      </section>

      <PrintableRosterSheetModal
        open={showPrintSheet}
        onClose={() => setShowPrintSheet(false)}
        rsvpsByStaffId={rsvpsByStaffId}
        staffRoster={staffRoster}
        initialScope={summary.attending > 0 ? 'attending' : 'all'}
        filteredStaff={filteredStaff}
        venueName={deadlineState.venueName}
      />
    </div>
  );
}
