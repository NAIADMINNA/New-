import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  ExternalLink,
  LogOut,
  MapPin,
  Navigation,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CountdownClock } from './components/CountdownClock';
import { RsvpView } from './components/RsvpView';
import { RosterCheckView, type StatusFilterValue } from './components/RosterCheckView';
import { SummaryView } from './components/SummaryView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AdminNotificationCenter } from './components/AdminNotificationCenter';
import { EVENT_INFO, STAFF_ROSTER } from './data/staffRoster';
import { useRsvps } from './hooks/useRsvps';
import { useEventSettings } from './hooks/useEventSettings';

type ActiveTab = 'rsvp' | 'roster' | 'summary' | 'settings';

function MainAppContent() {
  const {
    user,
    authReady,
    isAdmin,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();
  const { rsvpsByStaffId, loading, error } = useRsvps(authReady);
  const deadlineState = useEventSettings(authReady);

  const [activeTab, setActiveTab] = useState<ActiveTab>('rsvp');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [rosterStatusFilter, setRosterStatusFilter] = useState<StatusFilterValue>('all');
  const [adminModeEnabled, setAdminModeEnabled] = useState(false);

  useEffect(() => {
    if (!user || !isAdmin) {
      setAdminModeEnabled(false);
      setActiveTab((prev) => (prev === 'settings' ? 'rsvp' : prev));
    }
  }, [user, isAdmin]);

  if (error) {
    throw error;
  }

  const quickSummary = useMemo(() => {
    let attending = 0;
    let notAttending = 0;
    for (const staff of STAFF_ROSTER) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) continue;
      if (rsvp.status === 'attending') attending++;
      else notAttending++;
    }
    const responded = attending + notAttending;
    return {
      attending,
      notAttending,
      pending: STAFF_ROSTER.length - responded,
      responded,
      respondedPct: Math.round((responded / STAFF_ROSTER.length) * 100),
    };
  }, [rsvpsByStaffId]);

  const handleOpenStaffRsvp = (staffId: string, enableAdminEdit = false) => {
    if (enableAdminEdit && isAdmin) {
      setAdminModeEnabled(true);
    }
    setSelectedStaffId(staffId);
    setActiveTab('rsvp');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navItems: { id: ActiveTab; label: string }[] = useMemo(() => {
    const base: { id: ActiveTab; label: string }[] = [
      { id: 'rsvp', label: 'ลงชื่อเข้าร่วมงาน' },
      { id: 'roster', label: 'ตรวจสอบรายชื่อ' },
      { id: 'summary', label: 'สรุปยอดและรายงาน' },
    ];
    if (user && isAdmin) {
      base.push({ id: 'settings', label: 'ตั้งค่า' });
    }
    return base;
  }, [user, isAdmin]);

  return (
    <div className="relative min-h-screen flex flex-col text-slate-900">
      {/* Full-Page Artistic Colorful Watercolor & Bokeh Background */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#FFE4EC] via-[#FFF5E1] to-[#E0F2FE] no-print"
      >
        <img
          src="/src/assets/images/festive_canvas_bg_1797765652172.jpg"
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover object-center opacity-90 scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/25 via-white/35 to-white/45" />
      </div>

      {/* Vibrant Festive Ribbon Accent */}
      <div
        className="h-1.5 w-full bg-gradient-to-r from-[#FF4D6D] via-[#F59E0B] via-50% to-[#0EA5E9] no-print"
        aria-hidden="true"
      />

      {/* Strict 3-Zone Minimalist Top Navigation Bar */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-white/70 shadow-xs shadow-rose-900/5 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('rsvp')}
            className="text-base sm:text-lg font-bold bg-gradient-to-r from-[#E11D48] via-[#EA580C] to-[#0284C7] bg-clip-text text-transparent whitespace-nowrap shrink-0 cursor-pointer"
          >
            {EVENT_INFO.shortTitle}
          </button>

          {/* Zone 2: Clean Single-Line Text Nav Links */}
          <nav
            aria-label="เมนูหลัก"
            className="hidden md:flex items-center gap-7 h-full"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-[#E11D48] text-[#E11D48]'
                      : 'border-transparent text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Optional Admin Sign-In / Signed-In Account Action */}
          <div className="flex items-center gap-2 shrink-0">
            {!authReady ? (
              <div className="h-9 w-24 bg-white/60 rounded-xl animate-pulse" />
            ) : !user ? (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200/90 bg-white/85 text-slate-700 text-xs font-medium hover:bg-white hover:text-[#4F46E5] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'สำหรับผู้ดูแลระบบ'}
              </button>
            ) : (
              <>
                {isAdmin && (
                  <AdminNotificationCenter
                    rsvpsByStaffId={rsvpsByStaffId}
                    loading={loading}
                    onOpenStaffRsvp={(id) => handleOpenStaffRsvp(id, true)}
                  />
                )}
                <button
                  type="button"
                  onClick={signOutUser}
                  title={user.displayName || user.email || 'ออกจากระบบ'}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-rose-200/80 bg-white/85 text-xs sm:text-sm font-medium text-slate-700 hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="max-w-[140px] truncate hidden sm:inline">
                    {user.displayName || 'ผู้ดูแลระบบ'}
                  </span>
                  <LogOut className="w-4 h-4 text-[#E11D48]" aria-hidden="true" />
                  <span className="sm:hidden">ออกจากระบบ</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Vibrant Colorful Celebration Hero Banner */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 no-print">
        <section className="relative overflow-hidden rounded-3xl bg-[#1E1B4B] text-white shadow-xl shadow-indigo-950/15 border border-white/40">
          <img
            src="/src/assets/images/hero_colorful_celebration_1797765653736.jpg"
            alt="บรรยากาศงานเลี้ยงปีใหม่พร้อมโคมไฟหลากสีสันท่ามกลางสวนอาหารยามค่ำคืน"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
          />

          {/* High-Contrast Scrims That Keep the Colorful Lanterns Vibrant While Ensuring Crisp Text Readability */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1026]/88 via-[#1E1B4B]/72 to-[#0F172A]/55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090D1F]/88 via-transparent to-[#0B1026]/40"
          />

          <div className="relative px-5 sm:px-8 lg:px-10 py-8 sm:py-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
              {/* Left: High-Contrast Frosted Event Headline Block */}
              <div className="lg:col-span-7 bg-[#0B1026]/65 backdrop-blur-md border border-white/15 rounded-2xl p-6 sm:p-7 space-y-4 shadow-xl shadow-black/25">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-[#FEF08A]">
                  <span>{EVENT_INFO.organization}</span>
                  <span aria-hidden="true" className="text-white/50">
                    ·
                  </span>
                  <span className="text-[#FECDD3]">ขอเชิญร่วมงานเลี้ยงสังสรรค์ประจำปี</span>
                </div>

                <h1
                  className="text-2xl sm:text-4xl lg:text-[2.5rem] font-bold text-white leading-[1.28] tracking-normal"
                  style={{ textWrap: 'balance' }}
                >
                  งานเลี้ยงสังสรรค์ปีใหม่ ประจำปี 2570
                </h1>

                <p className="text-sm sm:text-base text-slate-100 max-w-xl font-normal leading-relaxed">
                  ร่วมเฉลิมฉลองส่งท้ายปีเก่าต้อนรับปีใหม่ เติมเต็มความสุข รอยยิ้ม และมิตรภาพร่วมกันในค่ำคืนสุดพิเศษ
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm font-medium text-white">
                  <div className="inline-flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-[#FDE047] shrink-0" aria-hidden="true" />
                    <span>{EVENT_INFO.dateThai}</span>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                    <span>ณ {EVENT_INFO.venue}</span>
                  </div>
                  <div className="inline-flex items-center gap-2 tabular-nums">
                    <Users className="w-4 h-4 text-[#FDA4AF] shrink-0" aria-hidden="true" />
                    <span>รายชื่อทั้งหมด {EVENT_INFO.totalStaff} ท่าน</span>
                  </div>
                </div>

                {/* Prominent RSVP Submission Closing Deadline Callout */}
                <div
                  className={`flex items-start gap-3 px-4 py-3.5 rounded-2xl border-l-4 shadow-lg ${
                    deadlineState.isRsvpClosed
                      ? 'bg-gradient-to-r from-[#E11D48]/95 via-[#BE123C]/90 to-[#9F1239]/85 border-[#FDE047] text-white shadow-rose-950/35'
                      : 'bg-gradient-to-r from-[#F59E0B]/95 via-[#EA580C]/90 to-[#E11D48]/85 border-white text-white shadow-amber-950/30'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-5 h-5 text-white" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm sm:text-base font-bold text-white leading-snug">
                      ปิดรับคำตอบ วันที่ {deadlineState.deadlineDateTimeThai}
                    </div>
                    <div className="text-xs font-medium text-white/95 tabular-nums">
                      {deadlineState.isRsvpClosed
                        ? deadlineState.rsvpClosedManually
                          ? 'ปิดรับชั่วคราวโดยผู้ดูแลระบบ'
                          : 'ครบกำหนดระยะเวลาการตอบรับแล้ว'
                        : deadlineState.remainingLabel}
                    </div>
                  </div>
                </div>

                {/* Venue Quick Links: High-Contrast Google Maps & Facebook Page */}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <a
                    href={EVENT_INFO.googleMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <Navigation className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                    <span>นำทางไปร้าน (Google Maps)</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                  </a>

                  <a
                    href={EVENT_INFO.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="w-4 h-4 shrink-0"
                      aria-hidden="true"
                    >
                      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                    </svg>
                    <span>เพจร้านอาหารเพลินพอดี</span>
                    <ExternalLink className="w-3.5 h-3.5 text-white/85 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Right: Colorful Frosted Countdown Card */}
              <div className="lg:col-span-5">
                <div className="bg-[#0B1026]/75 border border-white/20 rounded-2xl p-5 sm:p-6 space-y-5 backdrop-blur-md shadow-xl shadow-black/25">
                  <CountdownClock />

                  <div className="pt-4 border-t border-white/15">
                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-white/85">ความคืบหน้าการตอบรับ</span>
                        <span className="font-mono font-semibold text-[#FDE047] tabular-nums">
                          {loading
                            ? '—'
                            : `${quickSummary.responded} / ${EVENT_INFO.totalStaff} ท่าน (${quickSummary.respondedPct}%)`}
                        </span>
                      </div>
                      <div className="h-2.5 w-full bg-white/15 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-gradient-to-r from-[#34D399] to-[#2DD4BF] transition-all duration-500"
                          style={{
                            width: `${(quickSummary.attending / EVENT_INFO.totalStaff) * 100}%`,
                          }}
                        />
                        <div
                          className="h-full bg-gradient-to-r from-[#FB7185] to-[#F43F5E] transition-all duration-500"
                          style={{
                            width: `${(quickSummary.notAttending / EVENT_INFO.totalStaff) * 100}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs tabular-nums pt-0.5">
                        <span className="text-[#6EE7B7]">
                          เข้าร่วม {loading ? '—' : quickSummary.attending} ท่าน
                        </span>
                        <span className="text-[#FDA4AF]">
                          ไม่สะดวก {loading ? '—' : quickSummary.notAttending} ท่าน
                        </span>
                        <span className="text-white/80">
                          ยังไม่แจ้ง {loading ? '—' : quickSummary.pending} ท่าน
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile Navigation & Auth Alert Bar */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-3 no-print">
        <nav
          aria-label="เมนูหลักสำหรับมือถือ"
          className="flex md:hidden items-center gap-1 p-1 bg-white/75 backdrop-blur-md border border-white/80 rounded-2xl shadow-sm shadow-rose-900/5 overflow-x-auto"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 px-3 py-2.5 text-xs font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#F97316] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {authError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-2xl bg-rose-50/95 backdrop-blur-md border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-rose-700 font-medium hover:underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </div>
        )}
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 print-full">
        {activeTab === 'rsvp' && (
          <RsvpView
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            selectedStaffId={selectedStaffId}
            onSelectStaff={setSelectedStaffId}
            adminModeEnabled={adminModeEnabled}
            deadlineState={deadlineState}
          />
        )}

        {activeTab === 'roster' && (
          <RosterCheckView
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            statusFilter={rosterStatusFilter}
            onStatusFilterChange={setRosterStatusFilter}
            onOpenStaffRsvp={(id) => handleOpenStaffRsvp(id, false)}
            adminModeEnabled={adminModeEnabled}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryView
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            adminModeEnabled={adminModeEnabled}
          />
        )}

        {activeTab === 'settings' && user && isAdmin && (
          <AdminSettingsView
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            adminModeEnabled={adminModeEnabled}
            onToggleAdminMode={setAdminModeEnabled}
            onOpenStaffRsvp={(id) => handleOpenStaffRsvp(id, true)}
            deadlineState={deadlineState}
          />
        )}
      </main>

      {/* Quiet Glassmorphic Footer */}
      <footer className="border-t border-white/70 bg-white/70 backdrop-blur-md mt-auto no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <span>
            {EVENT_INFO.organization} · {EVENT_INFO.dateThai} ณ {EVENT_INFO.venue}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={EVENT_INFO.googleMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-700 hover:text-[#E11D48] font-medium transition-colors whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              แผนที่ Google Maps
            </a>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <a
              href={EVENT_INFO.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-700 hover:text-[#1877F2] font-medium transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              เพจ Facebook ร้านเพลินพอดี
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MainAppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
