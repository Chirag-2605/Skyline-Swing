import { PowerUpType } from '../game/types';

export function TitleLockup() {
  return (
    <svg
      viewBox="0 0 640 164"
      className="w-full max-w-[300px] sm:max-w-[380px] md:max-w-[440px] [@media(max-height:500px)]:max-w-[230px] mx-auto h-auto hud-title-shadow select-none"
      role="img"
      aria-label="Skyline Swing"
    >
      {/* Dynamic web-arc silhouette behind typography */}
      <path
        d="M16 142 Q 168 22 390 12 Q 520 6 624 58"
        fill="none"
        stroke="#fef08a"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M36 146 Q 190 42 405 32 Q 525 26 608 72"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="1.6"
        strokeDasharray="10 8"
        opacity="0.7"
      />
      {/* Anchor beacon diamond node */}
      <polygon
        points="612,52 624,64 612,76 600,64"
        fill="#f59e0b"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Main Display Wordmark */}
      <text
        x="20"
        y="86"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="84"
        letterSpacing="2"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="8"
        paintOrder="stroke fill"
      >
        SKYLINE
      </text>
      <text
        x="126"
        y="148"
        fontFamily="Chakra Petch, sans-serif"
        fontWeight="700"
        fontStyle="italic"
        fontSize="74"
        letterSpacing="6"
        fill="#ef4444"
        stroke="#0f172a"
        strokeWidth="8"
        paintOrder="stroke fill"
      >
        SWING
      </text>

      {/* Stylized geometric speed accent wedge */}
      <polygon
        points="22,108 112,108 100,126 22,126"
        fill="#f59e0b"
        stroke="#0f172a"
        strokeWidth="3"
      />
      <polygon
        points="22,132 82,132 74,144 22,144"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="2.5"
      />
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
      <circle cx="12" cy="12" r="6.5" fill="#fde047" stroke="#b45309" strokeWidth="1.2" />
      <path d="M12 7.8v8.4M9.8 10.2h4.4" stroke="#b45309" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function PowerUpIcon({
  type,
  className = 'w-5 h-5',
}: {
  type: PowerUpType;
  className?: string;
}) {
  if (type === 'magnet') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M6 4v8a6 6 0 0 0 12 0V4h-3.5v8a2.5 2.5 0 0 1-5 0V4H6z"
          fill="#10b981"
          stroke="#0f172a"
          strokeWidth="1.8"
        />
        <rect x="6" y="4" width="3.5" height="3.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="14.5" y="4" width="3.5" height="3.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
      </svg>
    );
  }
  if (type === 'speed') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon
          points="13.5,2 4.5,13.5 11.2,13.5 10,22 19.5,10 12.8,10"
          fill="#f59e0b"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (type === 'shield') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 2.5l8 3.2v5.8c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10V5.7l8-3.2z"
          fill="#38bdf8"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M12 6.5v10.5M8.5 10.5h7" stroke="#f8fafc" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'slowmo') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#818cf8" stroke="#0f172a" strokeWidth="1.8" />
        <path d="M12 7v5.5l3.8 2.2" stroke="#f8fafc" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.8" fill="#f43f5e" stroke="#0f172a" strokeWidth="1.8" />
      <path d="M6.5 16.5Q12 6 18 7.5" fill="none" stroke="#fef08a" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="17.5" cy="7.5" r="2.2" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
    </svg>
  );
}
