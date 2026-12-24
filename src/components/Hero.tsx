import type { ReactNode } from 'react';
import { Clock, MapPin, Navigation } from 'lucide-react';
import { EVENT_INFO } from '../data/staffRoster';
import type { EventDeadlineState } from '../hooks/useEventSettings';

const HERO_BANNER_SRC = `${import.meta.env.BASE_URL}assets/aistudio/98ceea9d-cec3-4128-8acd-9e092e374e5e_7b4c991e.webp`;

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      fill="none"
      className={`hero-corner ${className}`}
    >
      <path
        d="M2 26V8C2 4.686 4.686 2 8 2H26"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M6 20V10C6 7.791 7.791 6 10 6H20"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      <path
        d="M10 10L12.2 12.2L10 14.4L7.8 12.2L10 10Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}

export function Hero({ deadline, children }: { deadline: EventDeadlineState; children: ReactNode }) {
  const hasMapLink = deadline.showVenueMap && Boolean(deadline.googleMapUrl);
  const hasFacebookLink = deadline.showVenueFacebook && Boolean(deadline.facebookUrl);

  return (
    <div className={`hero no-print${deadline.showVenueImage ? '' : ' no-photo'}`}>
      {deadline.showVenueImage && (
        <div className="hero-photo">
          <img
            src={HERO_BANNER_SRC}
            alt="สวัสดีปีใหม่ ๒๕๗๐ สำนักบริหารแรงงานต่างด้าว กรมการจัดหางาน กระทรวงแรงงาน"
          />
        </div>
      )}
      <div className="hero-card">
        <CornerOrnament className="hero-corner-tl" />
        <CornerOrnament className="hero-corner-tr" />
        <CornerOrnament className="hero-corner-bl" />
        <CornerOrnament className="hero-corner-br" />

        <div className="hero-card-inner">
          <p className="hero-org">
            <span className="hero-org-name">{EVENT_INFO.organization}</span>
            <span className="hero-org-invite">
              <i aria-hidden="true" className="hero-rule" />
              <span>ขอเชิญร่วม</span>
              <i aria-hidden="true" className="hero-rule" />
            </span>
          </p>

          <h1 className="hero-title">
            <span className="hero-title-main">
              <span className="nw">งานเลี้ยงสังสรรค์</span>
              <wbr />
              <span className="nw">ปีใหม่</span>
            </span>
            <span className="hero-year">2570</span>
          </h1>

          <div className="hero-when">
            <div className="hero-date" aria-label={EVENT_INFO.dateThai}>
              <span>ศุกร์</span>
              <strong className="tabular-nums">8</strong>
              <span>มกราคม</span>
            </div>

            {hasMapLink ? (
              <a
                className="hero-venue hero-venue-link"
                href={deadline.googleMapUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MapPin aria-hidden="true" />
                <span>
                  {deadline.venueName}
                  <small>
                    แตะเพื่อดูแผนที่ <Navigation aria-hidden="true" />
                  </small>
                </span>
              </a>
            ) : (
              <div className="hero-venue">
                <MapPin aria-hidden="true" />
                <span>{deadline.venueName}</span>
              </div>
            )}
          </div>

          <p className={`hero-deadline${deadline.isRsvpClosed ? ' is-closed' : ''}`}>
            <span className="hero-deadline-main">
              <Clock aria-hidden="true" />
              <span>ปิดรับคำตอบ วันที่ {deadline.deadlineDateTimeThai}</span>
            </span>
            {!deadline.isRsvpClosed ? (
              <small>{deadline.remainingLabel}</small>
            ) : deadline.isPastDeadline ? (
              <small>ครบกำหนดระยะเวลาการตอบรับแล้ว</small>
            ) : null}
          </p>

          {hasFacebookLink && (
            <a className="hero-page" href={deadline.facebookUrl} target="_blank" rel="noopener noreferrer">
              ดูเพจร้านอาหาร
            </a>
          )}
        </div>
      </div>
      <div className="hero-stats stats">{children}</div>
    </div>
  );
}
