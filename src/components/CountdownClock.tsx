import { useEffect, useState } from 'react';

// Target: Friday, 8 January 2027 (2570 B.E.) at 18:00 Bangkok Time (+07:00)
const EVENT_TARGET_MS = new Date('2027-01-08T18:00:00+07:00').getTime();

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

function getTimeRemaining(nowMs: number): TimeRemaining {
  const diff = EVENT_TARGET_MS - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, isPast: false };
}

export function CountdownClock() {
  const [remaining, setRemaining] = useState<TimeRemaining>(() =>
    getTimeRemaining(Date.now())
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemaining(getTimeRemaining(Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (remaining.isPast) {
    return (
      <div className="text-center py-2">
        <div className="text-lg font-semibold text-[#FDE047]">
          ยินดีต้อนรับสู่งานเลี้ยงปีใหม่ 2570
        </div>
        <div className="text-xs text-white/80 mt-1">
          ณ ร้านอาหารเพลินพอดี
        </div>
      </div>
    );
  }

  const units = [
    {
      value: String(remaining.days).padStart(2, '0'),
      label: 'วัน',
      accent: 'text-[#FDA4AF]',
      bar: 'bg-[#FB7185]',
    },
    {
      value: String(remaining.hours).padStart(2, '0'),
      label: 'ชั่วโมง',
      accent: 'text-[#FDE047]',
      bar: 'bg-[#FBBF24]',
    },
    {
      value: String(remaining.minutes).padStart(2, '0'),
      label: 'นาที',
      accent: 'text-[#5EEAD4]',
      bar: 'bg-[#2DD4BF]',
    },
    {
      value: String(remaining.seconds).padStart(2, '0'),
      label: 'วินาที',
      accent: 'text-[#93C5FD]',
      bar: 'bg-[#60A5FA]',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="text-xs font-medium text-white/80">
        นับถอยหลังสู่วันงานเลี้ยง
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {units.map((unit) => (
          <div
            key={unit.label}
            className="bg-white/10 border border-white/15 rounded-xl overflow-hidden text-center"
          >
            <div className={`h-1 w-full ${unit.bar}`} aria-hidden="true" />
            <div className="px-2 py-3">
              <div
                className={`font-mono text-2xl sm:text-3xl font-semibold tabular-nums leading-none ${unit.accent}`}
              >
                {unit.value}
              </div>
              <div className="text-[11px] text-white/75 mt-1.5">{unit.label}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
