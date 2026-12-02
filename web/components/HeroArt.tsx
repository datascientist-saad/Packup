export function HeroArt() {
  return (
    <div className="relative min-h-[320px] overflow-hidden bg-[#F15A24] md:min-h-[560px]" aria-hidden>
      <svg viewBox="0 0 900 700" className="h-full w-full" role="img">
        <rect width="900" height="700" fill="#F15A24" />
        <g transform="translate(80 150)">
          <rect x="250" y="40" width="280" height="78" rx="6" fill="#FF7A45" />
          <path d="M250 40h140a90 90 0 0 1 0 78H250z" fill="#1C2744" />
          <rect x="270" y="130" width="280" height="78" rx="6" fill="#FF8A55" />
          <path d="M410 130h140a90 90 0 0 1 0 78H410z" fill="#1C2744" />
          <rect x="250" y="220" width="280" height="78" rx="6" fill="#F15A24" stroke="#E24E16" />
          <path d="M250 220h150a100 100 0 0 1 0 78H250z" fill="#243056" />
          <rect x="300" y="310" width="250" height="70" rx="6" fill="#FF8A55" />
          <rect x="40" y="250" width="120" height="150" rx="18" fill="#F15A24" stroke="#1C2744" strokeWidth="0" />
          <rect x="48" y="236" width="104" height="22" rx="11" fill="#F7F3EC" />
          <path d="M40 300c30 24 70 24 120 0v40c-40 20-80 8-120 0z" fill="#1C2744" />
          <g transform="translate(150 360)">
            <ellipse cx="90" cy="70" rx="120" ry="36" fill="#E7C89A" />
            <ellipse cx="40" cy="62" rx="28" ry="16" fill="#F3E2C4" />
            <ellipse cx="100" cy="58" rx="28" ry="16" fill="#F3E2C4" />
            <ellipse cx="155" cy="64" rx="26" ry="15" fill="#F3E2C4" />
          </g>
          <g transform="translate(430 390) rotate(-8)">
            <rect width="230" height="150" rx="8" fill="#F7F3EC" />
            <rect y="-8" width="230" height="70" rx="8" fill="#F15A24" />
            <path d="M0 -8h120a80 80 0 0 1 0 70H0z" fill="#1C2744" />
          </g>
        </g>
      </svg>
    </div>
  );
}
