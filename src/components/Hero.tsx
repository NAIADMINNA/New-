import type { ReactNode } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { EVENT_INFO } from '../data/staffRoster';
import type { EventDeadlineState } from '../hooks/useEventSettings';

const HERO_BANNER_SRC = `${import.meta.env.BASE_URL}assets/aistudio/98ceea9d-cec3-4128-8acd-9e092e374e5e_7b4c991e.webp`;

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
        <p className="hero-org">{EVENT_INFO.organization}<span>ขอเชิญร่วม</span></p>
        <h1 className="hero-title">
          <span><span className="nw">งานเลี้ยงสังสรรค์</span><wbr /><span className="nw">ปีใหม่</span></span>
          <span className="hero-year">2570</span>
        </h1>
        <div className="hero-when">
          <div className="hero-date" aria-label={EVENT_INFO.dateThai}>
            <span>ศุกร์</span><strong>8</strong><span>มกราคม</span>
          </div>
          {hasMapLink ? (
            <a className="hero-venue" href={deadline.googleMapUrl} target="_blank" rel="noopener noreferrer">
              <MapPin aria-hidden="true" />
              <span>{deadline.venueName}<small>แตะเพื่อดูแผนที่ <Navigation aria-hidden="true" /></small></span>
            </a>
          ) : (
            <div className="hero-venue">
              <MapPin aria-hidden="true" />
              <span>{deadline.venueName}</span>
            </div>
          )}
        </div>
        <p className={`hero-deadline${deadline.isRsvpClosed ? ' is-closed' : ''}`}>
          <span>ปิดรับคำตอบ วันที่ {deadline.deadlineDateTimeThai}</span>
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
      <div className="hero-stats stats">{children}</div>
    </div>
  );
}
