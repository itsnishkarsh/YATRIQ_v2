export function MumbaiHeroBackdrop({ paused }) {
  return (
    <div className={`mumbai-scene ${paused ? "is-paused" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice" className="scene-svg">
        <defs>
          <linearGradient id="mumbaiSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b0d11" />
            <stop offset="52%" stopColor="#4c161e" />
            <stop offset="85%" stopColor="#9c4221" />
            <stop offset="100%" stopColor="#f4b400" />
          </linearGradient>
          <radialGradient id="sunsetGlow" cx="76%" cy="72%" r="36%">
            <stop offset="0%" stopColor="#ffd166" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#f4b400" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#4c161e" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Warm Marine Drive Sunset Sky */}
        <rect width="1440" height="520" fill="url(#mumbaiSky)" />
        <rect width="1440" height="520" fill="url(#sunsetGlow)" />

        {/* Subtle Floating City Glow Particles */}
        <circle cx="240" cy="110" r="2.5" fill="#ffd56b" className="twinkle t1" />
        <circle cx="520" cy="75" r="2" fill="#ffe7a3" className="twinkle t2" />
        <circle cx="960" cy="95" r="3" fill="#ffd56b" className="twinkle t3" />
        <circle cx="1220" cy="130" r="2" fill="#fff1c9" className="twinkle t1" />

        {/* Bandra-Worli Sea Link Silhouette */}
        <g stroke="#2a0f14" strokeWidth="2.2" fill="none" opacity="0.65">
          <path d="M 860 390 L 980 185 L 1110 390" strokeWidth="6" />
          <path d="M 980 185 L 910 390 M 980 185 L 945 390 M 980 185 L 1015 390 M 980 185 L 1055 390" opacity="0.7" />
          <line x1="780" y1="390" x2="1280" y2="390" strokeWidth="5" />
        </g>

        {/* CSMT Heritage Dome & Mumbai Skyline Silhouette */}
        <g fill="#1c0a0e" opacity="0.88">
          <rect x="0" y="340" width="1440" height="180" />
          <rect x="70" y="275" width="46" height="90" />
          <rect x="130" y="250" width="60" height="115" />
          <path d="M 240 345 L 240 280 L 265 255 L 290 280 L 290 345 Z" />
          <circle cx="265" cy="248" r="14" />
          <rect x="263" y="218" width="4" height="24" />
          <rect x="330" y="290" width="75" height="75" />
          <rect x="430" y="260" width="54" height="105" />
          <rect x="1220" y="265" width="62" height="100" />
          <rect x="1300" y="235" width="70" height="130" />
        </g>

        {/* Glowing Elevated Rail Viaduct */}
        <line x1="0" y1="432" x2="1440" y2="432" stroke="#f4b400" strokeWidth="3" opacity="0.75" />
        <line x1="0" y1="440" x2="1440" y2="440" stroke="#ffd56b" strokeWidth="1.5" strokeDasharray="18 14" opacity="0.55" />

        {/* Animated Mumbai Express / Local Gliding Left-to-Right */}
        <g className="hero-train-glide">
          <g transform="translate(0, 398)">
            {/* Headlight Beam */}
            <polygon points="445,22 570,6 570,38" fill="#ffd56b" opacity="0.28" />
            {/* Coaches */}
            {[0, 112, 224, 336].map((x, idx) => (
              <g key={x} transform={`translate(${x}, 0)`}>
                <rect x="0" y="4" width="106" height="28" rx="6" fill="#2c0b10" stroke="#f4b400" strokeWidth="1.5" />
                <rect x="6" y="18" width="94" height="4" fill="#f4b400" />
                <rect x="12" y="9" width="16" height="7" rx="1.5" fill="#ffe082" />
                <rect x="34" y="9" width="16" height="7" rx="1.5" fill="#ffe082" />
                <rect x="56" y="9" width="16" height="7" rx="1.5" fill="#ffe082" />
                <rect x="78" y="9" width="16" height="7" rx="1.5" fill="#ffe082" />
                {idx === 3 && <circle cx="102" cy="22" r="3.5" fill="#fff5cc" />}
              </g>
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}

export function StoryArtLocal() {
  return (
    <div className="art-canvas local-bg" aria-hidden="true">
      <svg viewBox="0 0 360 190" className="art-svg">
        {/* Signal Pole */}
        <rect x="300" y="34" width="6" height="122" fill="#2b211f" />
        <rect x="291" y="38" width="24" height="52" rx="8" fill="#181414" />
        <circle cx="303" cy="52" r="6" fill="#ef4444" opacity="0.35" />
        <circle cx="303" cy="66" r="6" fill="#f4b400" opacity="0.4" />
        <circle cx="303" cy="80" r="6" fill="#22c55e" className="signal-pulse" />
        {/* Track */}
        <line x1="0" y1="156" x2="360" y2="156" stroke="#7a1c24" strokeWidth="4" />
        {/* Moving Mumbai Local Coach */}
        <g className="mini-train-move">
          <rect x="20" y="98" width="230" height="54" rx="10" fill="#fffaf0" stroke="#7a1c24" strokeWidth="3" />
          <rect x="20" y="130" width="230" height="12" fill="#7a1c24" />
          <rect x="20" y="122" width="230" height="6" fill="#f4b400" />
          <rect x="38" y="108" width="28" height="13" rx="3" fill="#3a2326" />
          <rect x="76" y="108" width="28" height="13" rx="3" fill="#3a2326" />
          <rect x="114" y="108" width="28" height="13" rx="3" fill="#3a2326" />
          <rect x="152" y="108" width="28" height="13" rx="3" fill="#3a2326" />
          <rect x="190" y="108" width="42" height="13" rx="3" fill="#ffd56b" />
          <circle cx="55" cy="154" r="6" fill="#1c1917" />
          <circle cx="215" cy="154" r="6" fill="#1c1917" />
        </g>
      </svg>
    </div>
  );
}

export function StoryArtVadaPav() {
  return (
    <div className="art-canvas vadapav-bg" aria-hidden="true">
      <svg viewBox="0 0 360 190" className="art-svg">
        {/* Rising Steam Lines */}
        <path d="M 122 72 Q 114 55 124 40" stroke="#ffffff" strokeWidth="3.5" fill="none" strokeLinecap="round" className="steam s1" />
        <path d="M 148 68 Q 156 50 146 34" stroke="#ffffff" strokeWidth="3.5" fill="none" strokeLinecap="round" className="steam s2" />
        <path d="M 248 76 Q 240 60 250 45" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" className="steam s1" />

        {/* Plate */}
        <ellipse cx="145" cy="154" rx="82" ry="14" fill="#d8c3a5" />
        {/* Pav Bottom */}
        <rect x="85" y="122" width="120" height="28" rx="10" fill="#e9b976" stroke="#7c4a1d" strokeWidth="2.5" />
        {/* Hari Chutney & Red Lasun Chutney */}
        <path d="M 88 122 Q 115 114 145 122 T 202 122" fill="none" stroke="#157a4b" strokeWidth="6" strokeLinecap="round" />
        {/* Crispy Golden Vada */}
        <ellipse cx="145" cy="112" rx="46" ry="20" fill="#d97706" stroke="#7c2d12" strokeWidth="2.5" />
        {/* Pav Top */}
        <path d="M 85 106 Q 145 68 205 106 Z" fill="#f3c683" stroke="#7c4a1d" strokeWidth="2.5" />
        {/* Green Mirchi */}
        <path d="M 192 142 Q 214 134 226 146" stroke="#15803d" strokeWidth="7" strokeLinecap="round" fill="none" />

        {/* Cutting Chai Glass */}
        <g transform="translate(226, 86)">
          <polygon points="8,0 44,0 38,66 14,66" fill="#fef3c7" stroke="#7c4a1d" strokeWidth="2.5" />
          <polygon points="10,20 42,20 38,64 14,64" fill="#b45309" />
          <line x1="16" y1="24" x2="18" y2="58" stroke="#fde68a" strokeWidth="2" opacity="0.5" />
        </g>
      </svg>
    </div>
  );
}

export function StoryArtKaaliPeeli() {
  return (
    <div className="art-canvas taxi-bg" aria-hidden="true">
      <svg viewBox="0 0 360 190" className="art-svg">
        {/* Road */}
        <rect x="0" y="148" width="360" height="42" fill="#262220" />
        <line x1="0" y1="168" x2="360" y2="168" stroke="#f4b400" strokeWidth="3" strokeDasharray="24 18" className="road-scroll" />
        {/* Premier Padmini Kaali-Peeli */}
        <g className="taxi-bounce">
          {/* Headlight Glow */}
          <polygon points="274,116 355,100 355,142" fill="#ffe066" opacity="0.35" />
          {/* Yellow Roof */}
          <path d="M 105 94 L 128 66 L 214 66 L 236 94 Z" fill="#f4b400" stroke="#141414" strokeWidth="3" />
          {/* Windows */}
          <polygon points="134,72 168,72 168,92 118,92" fill="#e2e8f0" />
          <polygon points="176,72 208,72 222,92 176,92" fill="#e2e8f0" />
          {/* Black Body */}
          <rect x="78" y="94" width="196" height="42" rx="10" fill="#141414" stroke="#f4b400" strokeWidth="2.5" />
          {/* Classic Yellow Side Trim */}
          <rect x="82" y="114" width="188" height="8" fill="#f4b400" />
          {/* Wheels */}
          <circle cx="122" cy="138" r="16" fill="#141414" stroke="#e5e7eb" strokeWidth="4" />
          <circle cx="122" cy="138" r="5" fill="#f4b400" />
          <circle cx="232" cy="138" r="16" fill="#141414" stroke="#e5e7eb" strokeWidth="4" />
          <circle cx="232" cy="138" r="5" fill="#f4b400" />
        </g>
      </svg>
    </div>
  );
}
