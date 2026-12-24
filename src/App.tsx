import { useEffect, useMemo, useState } from 'react';
import {
  ChartPie,
  ExternalLink,
  LogOut,
  MapPin,
  Navigation,
  PenLine,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CountdownClock } from './components/CountdownClock';
import { Hero } from './components/Hero';
import { RsvpView } from './components/RsvpView';
import { RosterCheckView, type StatusFilterValue } from './components/RosterCheckView';
import { SummaryView } from './components/SummaryView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AdminNotificationCenter } from './components/AdminNotificationCenter';
import { EVENT_INFO } from './data/staffRoster';
import { useRsvps } from './hooks/useRsvps';
import { useEventSettings } from './hooks/useEventSettings';
import { useExtraStaff } from './hooks/useExtraStaff';

type ActiveTab = 'rsvp' | 'roster' | 'summary' | 'settings';

const tabFromHash = (): ActiveTab => {
  const hash = window.location.hash.slice(1);
  return hash === 'roster' || hash === 'summary' || hash === 'settings' ? hash : 'rsvp';
};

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
  const [activeTab, setActiveTab] = useState<ActiveTab>(tabFromHash);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [rosterStatusFilter, setRosterStatusFilter] = useState<StatusFilterValue>('all');
  const [adminModeEnabled, setAdminModeEnabled] = useState(false);

  const needFullList = isAdmin || activeTab === 'summary';
  const {
    rsvpsByStaffId,
    summaryCounts,
    fullListLoaded,
    loading,
    loadingStaffId,
    quotaExceeded,
    error,
    loadStaffRsvp,
    loadStaffRsvps,
    upsertLocalRsvp,
    removeLocalRsvp,
  } = useRsvps(authReady, isAdmin, needFullList);
  const deadlineState = useEventSettings(authReady, isAdmin);
  const {
    extraStaff,
    allStaff,
    addLocalExtraStaff,
    removeLocalExtraStaff,
  } = useExtraStaff(authReady, isAdmin);

  // Keep the tab in the URL so the phone's back button and shared links work.
  useEffect(() => {
    const onHashChange = () => setActiveTab(tabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const goToTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.location.hash = tab;
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!authReady) return;
    if (!user || !isAdmin) {
      setAdminModeEnabled(false);
    }
  }, [authReady, user, isAdmin]);

  if (error) {
    throw error;
  }

  const totalStaffCount = allStaff.length;

  const quickSummary = useMemo(() => {
    if (!fullListLoaded && summaryCounts) {
      const responded = summaryCounts.responded;
      return {
        attending: summaryCounts.attending,
        notAttending: summaryCounts.notAttending,
        pending: Math.max(0, totalStaffCount - responded),
        responded,
        respondedPct: totalStaffCount > 0 ? Math.round((responded / totalStaffCount) * 100) : 0,
        exactBreakdown: summaryCounts.exactBreakdown,
      };
    }

    let attending = 0;
    let notAttending = 0;
    for (const staff of allStaff) {
      const rsvp = rsvpsByStaffId[staff.id];
      if (!rsvp) continue;
      if (rsvp.status === 'attending') attending++;
      else notAttending++;
    }
    const responded = attending + notAttending;
    return {
      attending,
      notAttending,
      pending: Math.max(0, totalStaffCount - responded),
      responded,
      respondedPct: totalStaffCount > 0 ? Math.round((responded / totalStaffCount) * 100) : 0,
      exactBreakdown: true,
    };
  }, [rsvpsByStaffId, allStaff, totalStaffCount, fullListLoaded, summaryCounts]);

  const handleOpenStaffRsvp = (staffId: string, enableAdminEdit = false) => {
    if (enableAdminEdit && isAdmin) {
      setAdminModeEnabled(true);
    }
    setSelectedStaffId(staffId);
    goToTab('rsvp');
  };

  const navItems = useMemo(
    () =>
      [
        { id: 'rsvp', label: 'ลงชื่อเข้าร่วมงาน', short: 'ลงชื่อ', Icon: PenLine },
        { id: 'roster', label: 'ตรวจสอบรายชื่อ', short: 'ตรวจสอบ', Icon: Search },
        { id: 'summary', label: 'สรุปยอดและรายงาน', short: 'สรุปยอด', Icon: ChartPie },
        { id: 'settings', label: 'ตั้งค่า', short: 'ตั้งค่า', Icon: Settings },
      ] as { id: ActiveTab; label: string; short: string; Icon: typeof PenLine }[],
    []
  );

  const statsPanel = (
    <>
      <CountdownClock venueName={deadlineState.venueName} />

      <div className="pt-3 sm:pt-4 border-t border-white/15 space-y-2">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-white/85">ตอบรับแล้ว</span>
          <span className="font-semibold text-goldlight tabular-nums">
            {loading
              ? '—'
              : `${quickSummary.responded} / ${totalStaffCount} ท่าน (${quickSummary.respondedPct}%)`}
          </span>
        </div>
        <div className="h-2.5 w-full bg-white/15 rounded-full overflow-hidden flex">
          {quickSummary.exactBreakdown ? (
            <>
              <div
                className="h-full bg-gradient-to-r from-[#34D399] to-[#2DD4BF] transition-all duration-500"
                style={{ width: `${totalStaffCount > 0 ? (quickSummary.attending / totalStaffCount) * 100 : 0}%` }}
              />
              <div
                className="h-full bg-gradient-to-r from-[#FB7185] to-[#F43F5E] transition-all duration-500"
                style={{ width: `${totalStaffCount > 0 ? (quickSummary.notAttending / totalStaffCount) * 100 : 0}%` }}
              />
            </>
          ) : (
            <div
              className="h-full bg-gradient-to-r from-[#34D399] to-[#FBBF24] transition-all duration-500"
              style={{ width: `${totalStaffCount > 0 ? (quickSummary.responded / totalStaffCount) * 100 : 0}%` }}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs tabular-nums">
          {quickSummary.exactBreakdown ? (
            <>
              <span className="text-[#6EE7B7]">เข้าร่วม {loading ? '—' : quickSummary.attending}</span>
              <span className="text-[#FDA4AF]">ไม่สะดวก {loading ? '—' : quickSummary.notAttending}</span>
              <span className="text-white/80">ยังไม่แจ้ง {loading ? '—' : quickSummary.pending}</span>
            </>
          ) : (
            <>
              <span className="text-[#6EE7B7]">แจ้งแล้ว {loading ? '—' : quickSummary.responded}</span>
              <span className="text-white/80">ยังไม่แจ้ง {loading ? '—' : quickSummary.pending}</span>
            </>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="app relative min-h-screen flex flex-col text-slate-900">
      {/* Strict 3-Zone Minimalist Top Navigation Bar */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-white/70 shadow-xs shadow-rose-900/5 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => goToTab('rsvp')}
            className="wordmark text-base sm:text-lg font-semibold whitespace-nowrap min-w-0 truncate cursor-pointer"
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
                  onClick={() => goToTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-brand text-brand'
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200/90 bg-white/85 text-slate-700 text-xs font-medium hover:bg-white hover:text-brand transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-brand" aria-hidden="true" />
                <span className="sm:hidden">{signingIn ? 'รอสักครู่' : 'แอดมิน'}</span>
                <span className="hidden sm:inline">
                  {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'สำหรับผู้ดูแลระบบ'}
                </span>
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
                  <LogOut className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span className="sr-only sm:hidden">ออกจากระบบ</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {activeTab === 'rsvp' && (
        <Hero deadline={deadlineState}>{statsPanel}</Hero>
      )}

      {authError && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3 no-print">
          <div
            role="alert"
            className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="min-h-10 px-2 text-rose-700 font-medium hover:underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </div>
        </div>
      )}

      {quotaExceeded && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3 no-print">
          <div
            role="alert"
            className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 leading-relaxed flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              ขณะนี้โควตาการอ่านข้อมูลรายวันของฐานข้อมูลเต็มชั่วคราว (ระบบจะรีเซ็ตอัตโนมัติเวลาประมาณ 14:00–15:00 น. ตามเวลาประเทศไทย)
            </span>
            {isAdmin && (
              <a
                href="https://console.firebase.google.com/project/newyear2027-98df7/firestore/databases/-default-/data"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-amber-950 underline underline-offset-2 hover:text-brand shrink-0"
              >
                เปิด Firebase Console
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-7 print-full">
        {activeTab === 'rsvp' && (
          <RsvpView
            staffRoster={allStaff}
            rsvpsByStaffId={rsvpsByStaffId}
            fullListLoaded={fullListLoaded}
            loadingRsvps={loading}
            loadingStaffId={loadingStaffId}
            selectedStaffId={selectedStaffId}
            onSelectStaff={setSelectedStaffId}
            onLoadStaffRsvp={loadStaffRsvp}
            adminModeEnabled={adminModeEnabled}
            deadlineState={deadlineState}
            onRsvpSaved={upsertLocalRsvp}
            onRsvpDeleted={removeLocalRsvp}
          />
        )}

        {activeTab === 'roster' && (
          <RosterCheckView
            staffRoster={allStaff}
            rsvpsByStaffId={rsvpsByStaffId}
            fullListLoaded={fullListLoaded}
            summaryCounts={summaryCounts}
            loadingRsvps={loading}
            statusFilter={rosterStatusFilter}
            onStatusFilterChange={setRosterStatusFilter}
            onOpenStaffRsvp={(id) => handleOpenStaffRsvp(id, false)}
            onLoadStaffRsvps={loadStaffRsvps}
            adminModeEnabled={adminModeEnabled}
            isRsvpClosed={deadlineState.isRsvpClosed}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryView
            staffRoster={allStaff}
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            adminModeEnabled={adminModeEnabled}
            venueName={deadlineState.venueName}
          />
        )}

        {activeTab === 'settings' && (
          <AdminSettingsView
            staffRoster={allStaff}
            extraStaff={extraStaff}
            rsvpsByStaffId={rsvpsByStaffId}
            loadingRsvps={loading}
            adminModeEnabled={adminModeEnabled}
            onToggleAdminMode={setAdminModeEnabled}
            onOpenStaffRsvp={(id) => handleOpenStaffRsvp(id, true)}
            deadlineState={deadlineState}
            onExtraStaffAdded={addLocalExtraStaff}
            onExtraStaffDeleted={removeLocalExtraStaff}
          />
        )}
      </main>

      {activeTab === 'rsvp' && (
        <div className="lg:hidden w-full max-w-7xl mx-auto px-3 sm:px-6 pb-4 no-print">
          <div className="stats rounded-2xl p-4 space-y-3">{statsPanel}</div>
        </div>
      )}

      {/* Quiet Glassmorphic Footer */}
      <footer className="border-t border-white/70 bg-white/70 backdrop-blur-md mt-auto pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <span>
            {EVENT_INFO.organization} · {EVENT_INFO.dateThai} ณ {deadlineState.venueName}
          </span>
          {((deadlineState.showVenueMap && deadlineState.googleMapUrl) ||
            (deadlineState.showVenueFacebook && deadlineState.facebookUrl)) && (
            <div className="flex flex-wrap items-center gap-4">
              {deadlineState.showVenueMap && deadlineState.googleMapUrl && (
                <a
                  href={deadlineState.googleMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-700 hover:text-brand font-medium transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  แผนที่ Google Maps
                </a>
              )}
              {deadlineState.showVenueMap &&
                deadlineState.googleMapUrl &&
                deadlineState.showVenueFacebook &&
                deadlineState.facebookUrl && (
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                )}
              {deadlineState.showVenueFacebook && deadlineState.facebookUrl && (
                <a
                  href={deadlineState.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-700 hover:text-[#1877F2] font-medium transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  เพจ Facebook ร้านอาหาร
                </a>
              )}
            </div>
          )}
        </div>
      </footer>

      {/* Thumb-reach navigation on phones */}
      <nav
        aria-label="เมนูหลักสำหรับมือถือ"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 flex bg-white/95 backdrop-blur-xl border-t border-gold/40 shadow-[0_-4px_16px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom)] no-print"
      >
        {navItems.map(({ id, short, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => goToTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-h-16 flex flex-col items-center justify-center gap-0.5 text-xs font-medium cursor-pointer ${
                isActive ? 'text-brand' : 'text-slate-500'
              }`}
            >
              <span className={`px-4 py-1 rounded-full ${isActive ? 'bg-brand/10' : ''}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              {short}
            </button>
          );
        })}
      </nav>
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
