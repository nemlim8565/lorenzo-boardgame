import React from 'react';

/**
 * 1A. 信仰軌與教廷開示頂部：教廷聖殿紅金哥德拱門簷飾 ＋ 中央彩繪玫瑰窗徽
 */
export const ChurchBasilicaCrown: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none select-none relative w-full h-[16px] bg-gradient-to-r from-[#5e1212] via-[#8c1d18] to-[#5e1212] border-b-2 border-[#d4a442] overflow-hidden flex items-center justify-center shrink-0"
  >
    <svg
      className="w-full h-full"
      viewBox="0 0 1200 16"
      preserveAspectRatio="none"
    >
      {/* 連續金色哥德式尖拱紋飾 */}
      <path
        d={Array.from({ length: 24 }, (_, i) => {
          const x = i * 50;
          return `M${x} 16 Q${x + 12} 3 ${x + 25} 1 Q${x + 38} 3 ${x + 50} 16`;
        }).join(' ')}
        fill="none"
        stroke="#f3cf7a"
        strokeWidth="1.6"
        opacity="0.7"
      />
      {/* 每格金色小十字點綴 */}
      {Array.from({ length: 12 }, (_, i) => {
        const cx = i * 100 + 50;
        return (
          <g key={i} stroke="#fde68a" strokeWidth="1.5" opacity="0.85">
            <line x1={cx} y1="3" x2={cx} y2="12" />
            <line x1={cx - 4} y1="7" x2={cx + 4} y2="7" />
          </g>
        );
      })}
    </svg>
  </div>
);

/**
 * 1B. 信仰軌與教廷開示底景：大理石大教堂柱廊 ＋ 彩色玫瑰玻璃斜射聖光
 */
export const ChurchBackdrop: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    viewBox="0 0 1200 240"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <linearGradient id="churchMarble" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ead5c3" stopOpacity="0.85" />
        <stop offset="50%" stopColor="#f5eadb" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#e8d2b0" stopOpacity="0.75" />
      </linearGradient>
      <linearGradient id="sunbeam" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0%" stopColor="#fde047" stopOpacity="0.14" />
        <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.05" />
        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="roseStained" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fef08a" stopOpacity="0.16" />
        <stop offset="45%" stopColor="#dc2626" stopOpacity="0.09" />
        <stop offset="78%" stopColor="#2563eb" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#7c2d12" stopOpacity="0" />
      </radialGradient>
    </defs>

    <rect width="1200" height="240" fill="url(#churchMarble)" />

    {/* 斜射進教堂大廳的金色聖光柱 */}
    <polygon points="180,0 320,0 240,240 60,240" fill="url(#sunbeam)" />
    <polygon points="520,0 680,0 620,240 440,240" fill="url(#sunbeam)" />
    <polygon points="880,0 1030,0 960,240 790,240" fill="url(#sunbeam)" />

    {/* 左右兩側彩色玫瑰玻璃窗（淡化半透明寶石紅／藍／金） */}
    {[110, 600, 1090].map((cx) => (
      <g key={cx} transform={`translate(${cx}, 56)`}>
        <circle r="64" fill="url(#roseStained)" />
        <g stroke="#7f1d1d" fill="none" opacity="0.1">
          <circle r="58" strokeWidth="2.4" />
          <circle r="40" strokeWidth="1.6" strokeDasharray="5 3" />
          <circle r="18" strokeWidth="1.8" />
          {[0, 30, 60, 90, 120, 150].map((deg) => (
            <line
              key={deg}
              x1="-56"
              y1="0"
              x2="56"
              y2="0"
              strokeWidth="1.4"
              transform={`rotate(${deg})`}
            />
          ))}
        </g>
      </g>
    ))}

    {/* 教堂大理石柱廊垂直陰影與拱門框 */}
    <g stroke="#7a2e22" fill="none" strokeWidth="2.2" opacity="0.22">
      {[0, 200, 400, 600, 800, 1000].map((x) => (
        <path
          key={x}
          d={`M${x + 12} 240 V68 A88 54 0 0 1 ${x + 188} 68 V240`}
        />
      ))}
    </g>

    {/* 大理石地板對角格紋（底部透出） */}
    <g stroke="#8c5a3c" strokeWidth="1" opacity="0.14">
      <line x1="0" y1="185" x2="1200" y2="185" />
      <line x1="0" y1="215" x2="1200" y2="215" />
    </g>
  </svg>
);

/**
 * 2. 收成區：托斯卡尼丘陵、柏樹剪影與淡金麥穗
 */
export const HarvestBackdrop: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    viewBox="0 0 360 160"
    preserveAspectRatio="xMidYMax slice"
  >
    <defs>
      <linearGradient id="harvestSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#eff6e6" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#c7deb8" stopOpacity="0.35" />
      </linearGradient>
    </defs>
    <rect width="360" height="160" fill="url(#harvestSky)" />

    {/* 遠方淡綠托斯卡尼雙層丘陵 */}
    <path
      d="M0 118 Q95 76 195 106 T360 94 V160 H0 Z"
      fill="#2d7a46"
      opacity="0.13"
    />
    <path
      d="M0 134 Q130 98 250 124 T360 116 V160 H0 Z"
      fill="#1b5930"
      opacity="0.15"
    />

    {/* 經典托斯卡尼細長柏樹剪影 */}
    <g fill="#1c542e" opacity="0.16">
      <ellipse cx="44" cy="96" rx="5.5" ry="20" />
      <rect x="42.5" y="112" width="3" height="10" />
      <ellipse cx="62" cy="102" rx="4.5" ry="16" />
      <rect x="60.8" y="114" width="2.4" height="9" />
      <ellipse cx="318" cy="88" rx="6" ry="22" />
      <rect x="316.5" y="106" width="3" height="11" />
      <ellipse cx="336" cy="96" rx="4.5" ry="17" />
      <rect x="334.8" y="110" width="2.4" height="9" />
    </g>

    {/* 右側淡金麥穗線條 */}
    <g stroke="#a17018" strokeWidth="1.8" fill="none" opacity="0.22">
      <path d="M276 156 Q284 118 298 92" />
      <path d="M286 130 L277 122 M290 118 L281 110 M294 106 L286 99" />
      <path d="M286 130 L296 124 M290 118 L300 112 M294 106 L303 101" />
    </g>
  </svg>
);

/**
 * 3. 生產區：佛羅倫斯工坊石牆、暖琥珀爐火微光與巨型工匠齒輪暗紋
 */
export const ProductionBackdrop: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    viewBox="0 0 360 160"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <radialGradient id="forgeGlow" cx="84%" cy="82%" r="60%">
        <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
        <stop offset="65%" stopColor="#d97706" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#92400e" stopOpacity="0" />
      </radialGradient>
    </defs>

    <rect width="360" height="160" fill="url(#forgeGlow)" />

    {/* 淡磚石工坊橫縫紋理 */}
    <g stroke="#8a5216" strokeWidth="1.2" opacity="0.11">
      <line x1="0" y1="36" x2="360" y2="36" />
      <line x1="0" y1="72" x2="360" y2="72" />
      <line x1="0" y1="108" x2="360" y2="108" />
      <line x1="64" y1="0" x2="64" y2="36" />
      <line x1="184" y1="0" x2="184" y2="36" />
      <line x1="120" y1="36" x2="120" y2="72" />
      <line x1="252" y1="36" x2="252" y2="72" />
      <line x1="78" y1="72" x2="78" y2="108" />
      <line x1="212" y1="72" x2="212" y2="108" />
    </g>

    {/* 右下角工匠大齒輪水印 */}
    <g transform="translate(318, 126)" fill="#9a5610" opacity="0.15">
      <rect x="-8" y="-54" width="16" height="108" rx="3" />
      <rect x="-54" y="-8" width="108" height="16" rx="3" />
      <rect x="-8" y="-54" width="16" height="108" rx="3" transform="rotate(45)" />
      <rect x="-8" y="-54" width="16" height="108" rx="3" transform="rotate(-45)" />
      <circle r="38" />
      <circle r="19" fill="#f4e4c4" />
    </g>
  </svg>
);

/**
 * 4. 議會宮殿：維奇奧宮皇家紫金菱格掛毯暗紋 ＋ 宮殿拱頂
 */
export const CouncilBackdrop: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    viewBox="0 0 360 160"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <pattern
        id="royalDiamond"
        width="32"
        height="32"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M16 2 L30 16 L16 30 L2 16 Z"
          fill="none"
          stroke="#4c2e78"
          strokeWidth="1.2"
          opacity="0.13"
        />
        <circle cx="16" cy="16" r="2" fill="#b47412" opacity="0.18" />
      </pattern>
      <radialGradient id="councilSheen" cx="50%" cy="20%" r="70%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#3b337a" stopOpacity="0.06" />
      </radialGradient>
    </defs>

    <rect width="360" height="160" fill="url(#royalDiamond)" />
    <rect width="360" height="160" fill="url(#councilSheen)" />

    {/* 頂部宮殿三連拱頂輪廓 */}
    <g stroke="#3b337a" strokeWidth="2" fill="none" opacity="0.16">
      <path d="M12 150 V52 A56 44 0 0 1 124 52 V150" />
      <path d="M124 150 V52 A56 44 0 0 1 236 52 V150" />
      <path d="M236 150 V52 A56 44 0 0 1 348 52 V150" />
    </g>
  </svg>
);

/**
 * 5A. 市集頂部經典文藝復興紅白條紋遮陽布篷簷
 */
export const MarketAwningStrip: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none select-none w-full h-[13px] flex overflow-hidden border-b-2 border-[#5c250b] shadow-sm shrink-0"
  >
    {Array.from({ length: 12 }).map((_, i) => (
      <div
        key={i}
        className={`flex-1 h-full rounded-b-full border-r last:border-r-0 border-[#5c250b]/45 ${
          i % 2 === 0
            ? 'bg-gradient-to-b from-[#b91c1c] to-[#991b1b]'
            : 'bg-gradient-to-b from-[#fef3c7] to-[#e9d5a3]'
        }`}
      />
    ))}
  </div>
);

/**
 * 5B. 市集廣場鵝卵石淡彩底紋
 */
export const MarketBackdrop: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    viewBox="0 0 360 160"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <pattern
        id="cobbleArc"
        width="44"
        height="28"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M0 28 A22 22 0 0 1 44 28"
          fill="none"
          stroke="#8a3e14"
          strokeWidth="1.2"
          opacity="0.14"
        />
        <path
          d="M-22 14 A22 22 0 0 1 22 14 M22 14 A22 22 0 0 1 66 14"
          fill="none"
          stroke="#8a3e14"
          strokeWidth="1.2"
          opacity="0.11"
        />
      </pattern>
      <radialGradient id="marketWarmth" cx="50%" cy="60%" r="65%">
        <stop offset="0%" stopColor="#fde68a" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#9a4416" stopOpacity="0.06" />
      </radialGradient>
    </defs>

    <rect width="360" height="160" fill="url(#cobbleArc)" />
    <rect width="360" height="160" fill="url(#marketWarmth)" />
  </svg>
);
