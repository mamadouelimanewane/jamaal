/**
 * Jamila, la conseillère JAMAAL : portrait original (femme noire au foulard noué), dessiné en SVG
 * aux couleurs de la marque. Aucune image externe : net à toutes les tailles, léger.
 */
export function ConseillereAvatar({ size = 40, className = "", speaking = false }: { size?: number; className?: string; speaking?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Jamila, conseillère JAMAAL" className={className}>
      <defs>
        <clipPath id="awa-clip">
          <circle cx="32" cy="32" r="32" />
        </clipPath>
        <linearGradient id="awa-skin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a4a2e" />
          <stop offset="1" stopColor="#5e3620" />
        </linearGradient>
        <linearGradient id="awa-wrap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b8664f" />
          <stop offset="1" stopColor="#7a4334" />
        </linearGradient>
      </defs>
      <g clipPath="url(#awa-clip)">
        <rect width="64" height="64" fill="#f6d3c4" />
        {/* Épaules et boubou */}
        <path d="M6 64c1.5-10 10-15.5 26-15.5S56.5 54 58 64z" fill="#1f2a44" />
        <path d="M24 49.5c2.4 3.4 5 5 8 5s5.6-1.6 8-5" fill="none" stroke="#e3ad4a" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="32" cy="55" r="1.6" fill="#e3ad4a" />
        {/* Cou */}
        <path d="M27 41h10v8.5c-1.6 1.6-3.3 2.3-5 2.3s-3.4-.7-5-2.3z" fill="#5a331e" />
        {/* Oreilles et boucles */}
        <ellipse cx="20.6" cy="33.5" rx="2" ry="3" fill="#6a3d24" />
        <ellipse cx="43.4" cy="33.5" rx="2" ry="3" fill="#6a3d24" />
        <circle cx="20.4" cy="39" r="2.6" fill="none" stroke="#e3ad4a" strokeWidth="1.3" />
        <circle cx="43.6" cy="39" r="2.6" fill="none" stroke="#e3ad4a" strokeWidth="1.3" />
        {/* Visage */}
        <path d="M21.5 30c0-7 4.6-11.5 10.5-11.5S42.5 23 42.5 30c0 8.2-4.4 14.5-10.5 14.5S21.5 38.2 21.5 30z" fill="url(#awa-skin)" />
        {/* Foulard noué */}
        <path d="M18.5 29c-1-9 4.8-17.5 13.5-17.5S46.5 20 45.5 29c-2.6-4.4-7.4-6.6-13.5-6.6S21.1 24.6 18.5 29z" fill="url(#awa-wrap)" />
        <path d="M23 13.5c1.8-5.6 6-8.5 10.6-7.6 5 1 7.8 5 7.3 10.2-2.6-2.5-5.6-3.6-9-3.6-3.3 0-6.3.4-8.9 1z" fill="#9c5a48" />
        <path d="M35.5 9.5c3.4-2.8 7.6-2.6 9.4.4 1.5 2.6.4 5.6-2.4 6.8-.6-3.2-3-5.6-7-7.2z" fill="#b8664f" />
        <path d="M21 22.5c3.4-2.6 7-3.6 11-3.6s7.6 1 11 3.6" fill="none" stroke="#e3ad4a" strokeWidth="1.1" strokeLinecap="round" strokeDasharray="0.1 2.6" />
        <path d="M24.5 15.5c2.4-.9 5-1.3 7.6-1.3" fill="none" stroke="#f6d3c4" strokeOpacity=".45" strokeWidth="1" strokeLinecap="round" />
        {/* Sourcils */}
        <path d="M25.2 28.2c1.3-1 2.9-1.2 4.4-.6M34.4 27.6c1.5-.6 3.1-.4 4.4.6" fill="none" stroke="#2a160c" strokeWidth="1" strokeLinecap="round" />
        {/* Yeux */}
        <ellipse cx="27.6" cy="31.4" rx="1.55" ry="1.75" fill="#1d0f08" />
        <ellipse cx="36.4" cy="31.4" rx="1.55" ry="1.75" fill="#1d0f08" />
        <circle cx="28.1" cy="30.8" r=".5" fill="#fff" />
        <circle cx="36.9" cy="30.8" r=".5" fill="#fff" />
        {/* Nez */}
        <path d="M31.2 32.6c-.2 1.5-.6 2.6-1.3 3.2.6.5 1.3.7 2.1.7s1.5-.2 2.1-.7c-.7-.6-1.1-1.7-1.3-3.2" fill="#4a2716" opacity=".45" />
        <circle cx="30.9" cy="35.9" r=".45" fill="#2a160c" opacity=".6" />
        <circle cx="33.1" cy="35.9" r=".45" fill="#2a160c" opacity=".6" />
        {/* Joues */}
        <ellipse cx="25" cy="36.2" rx="2.2" ry="1.3" fill="#b2533f" opacity=".35" />
        <ellipse cx="39" cy="36.2" rx="2.2" ry="1.3" fill="#b2533f" opacity=".35" />
        {/* Sourire (bouche ouverte quand elle parle) */}
        {speaking ? (
          <path d="M28.6 39.4c1 .4 2.1.6 3.4.6s2.4-.2 3.4-.6c-.3 2.2-1.6 3.4-3.4 3.4s-3.1-1.2-3.4-3.4z" fill="#7d2f2b" />
        ) : (
          <path d="M28.4 39.4c1.1 1.5 2.3 2.2 3.6 2.2s2.5-.7 3.6-2.2c-1.2.5-2.4.7-3.6.7s-2.4-.2-3.6-.7z" fill="#8a3b36" />
        )}
      </g>
    </svg>
  );
}
