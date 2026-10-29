// Ikon Moo-coins: koin emas kepala sapi dengan tulisan "CIMORY EMPLOYEE GATHERING 2026" melingkar di
// tepinya — pengganti emoji 🪙 di seluruh situs. Ukuran mengikuti teks di sekitarnya (1em, seperti emoji);
// perbesar lewat className (mis. className="h-6 w-6") untuk tampilan saldo yang lebih besar.
export function MooCoin({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`inline-block h-[1em] w-[1em] shrink-0 align-[-0.15em] ${className}`}>
      <defs>
        <radialGradient id="mc-face" cx="38%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#fff6d2" />
          <stop offset="45%" stopColor="#ffd84a" />
          <stop offset="100%" stopColor="#c6900f" />
        </radialGradient>
        <path id="mc-top" d="M 13,54 A 37,37 0 0 1 87,54" fill="none" />
        <path id="mc-bottom" d="M 87,58 A 37,37 0 0 1 13,58" fill="none" />
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#mc-face)" stroke="#7a4e05" strokeWidth="3" />
      <circle cx="50" cy="50" r="41" fill="none" stroke="#a9710c" strokeWidth="1.2" />
      <text fontSize="8.2" fontWeight="800" letterSpacing="0.2" fill="#8a5c0a">
        <textPath href="#mc-top" startOffset="50%" textAnchor="middle">
          CIMORY EMPLOYEE
        </textPath>
      </text>
      <text fontSize="8.2" fontWeight="800" letterSpacing="0.2" fill="#8a5c0a">
        <textPath href="#mc-bottom" startOffset="50%" textAnchor="middle">
          GATHERING 2026
        </textPath>
      </text>
      <g fill="#8a5c0a">
        <path d="M43,37 Q50,28 57,37 Q50,33 43,37 Z" />
        <ellipse cx="29" cy="47" rx="8.5" ry="11.5" transform="rotate(-24 29 47)" />
        <ellipse cx="71" cy="47" rx="8.5" ry="11.5" transform="rotate(24 71 47)" />
        <ellipse cx="50" cy="55" rx="22" ry="19" />
        <ellipse cx="50" cy="67" rx="13" ry="9" fill="#fff6d2" />
        <ellipse cx="45" cy="67" rx="1.6" ry="2.3" fill="#8a5c0a" />
        <ellipse cx="55" cy="67" rx="1.6" ry="2.3" fill="#8a5c0a" />
        <circle cx="41" cy="51" r="2.4" fill="#5a3a06" />
        <circle cx="59" cy="51" r="2.4" fill="#5a3a06" />
      </g>
    </svg>
  );
}
