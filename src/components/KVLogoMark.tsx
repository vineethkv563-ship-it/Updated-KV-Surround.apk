interface KVLogoMarkProps {
  className?: string;
}

export function KVLogoMark({ className = 'w-8 h-8' }: KVLogoMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="8" fill="#181c24" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="7.25" stroke="#262a33" strokeWidth="1.5" />
      {/* Outer acoustic wave arcs */}
      <path
        d="M9.5 14.5C7.2 17.6 7.2 22.4 9.5 25.5"
        stroke="#00e3fd"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M30.5 14.5C32.8 17.6 32.8 22.4 30.5 25.5"
        stroke="#ff7a00"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Inner core rings */}
      <circle cx="20" cy="20" r="9.5" stroke="#31353e" strokeWidth="1.25" strokeDasharray="2 2" />
      {/* Stylized K-V acoustic emblem */}
      <path
        d="M14.5 14V26M14.5 20L20 14.5M17 17.8L21.5 26M22 14.5L25.5 25.5L28 14.5"
        stroke="#dfe2ee"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20" r="1.75" fill="#ff7a00" />
    </svg>
  );
}
