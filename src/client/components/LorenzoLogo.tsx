import React from 'react';

interface LorenzoLogoProps {
  className?: string;
}

/**
 * 輝煌的羅倫佐（Lorenzo il Magnifico）文藝復興紋章 Logo
 * 結合佛羅倫斯百花大教堂穹頂、梅第奇家族六球盾徽、月桂花環與深紅金邊緞帶捲軸
 */
export const LorenzoLogo: React.FC<LorenzoLogoProps> = ({ className = '' }) => {
  return (
    <div
      className={`inline-flex flex-col items-center select-none ${className}`}
      role="img"
      aria-label="輝煌的羅倫佐 Lorenzo il Magnifico"
    >
      <svg
        viewBox="0 0 560 206"
        className="w-[clamp(240px,36dvh*2.7,500px)] max-w-full h-auto drop-shadow-[0_14px_26px_rgba(8,3,1,0.82)] overflow-visible"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* 金屬浮雕黃金漸層 */}
          <linearGradient id="lorenzo-gold-v" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff7d1" />
            <stop offset="32%" stopColor="#f7cf68" />
            <stop offset="68%" stopColor="#c78822" />
            <stop offset="100%" stopColor="#8c5410" />
          </linearGradient>

          <linearGradient id="lorenzo-gold-h" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b5761c" />
            <stop offset="22%" stopColor="#f9d978" />
            <stop offset="50%" stopColor="#fff3bd" />
            <stop offset="78%" stopColor="#f4ca62" />
            <stop offset="100%" stopColor="#a66816" />
          </linearGradient>

          {/* 標題文字亮金漸層 */}
          <linearGradient id="lorenzo-title-gold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fffdf0" />
            <stop offset="38%" stopColor="#fde69b" />
            <stop offset="72%" stopColor="#eab343" />
            <stop offset="100%" stopColor="#c8841c" />
          </linearGradient>

          {/* 梅第奇深紅天鵝絨橫幅漸層 */}
          <linearGradient id="lorenzo-crimson" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#460d0c" />
            <stop offset="30%" stopColor="#7f1a16" />
            <stop offset="52%" stopColor="#94201a" />
            <stop offset="75%" stopColor="#6b1411" />
            <stop offset="100%" stopColor="#3a0908" />
          </linearGradient>

          {/* 緞帶側翼暗紅漸層 */}
          <linearGradient id="lorenzo-ribbon-wing" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3b0908" />
            <stop offset="55%" stopColor="#691411" />
            <stop offset="100%" stopColor="#4a0e0c" />
          </linearGradient>

          {/* 盾徽羊皮紙金底漸層 */}
          <linearGradient id="lorenzo-shield-bg" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fbf0cc" />
            <stop offset="55%" stopColor="#ecd08c" />
            <stop offset="100%" stopColor="#caa14e" />
          </linearGradient>

          {/* 穹頂磚紅漸層 */}
          <linearGradient id="lorenzo-dome" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#c96b3b" />
            <stop offset="60%" stopColor="#94391d" />
            <stop offset="100%" stopColor="#5c1f10" />
          </linearGradient>

          {/* 背後榮耀陽光放射漸層 */}
          <radialGradient id="lorenzo-sunburst" cx="50%" cy="62%" r="55%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>

          {/* 深胡桃副標牌漸層 */}
          <linearGradient id="lorenzo-plaque" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3d1f0e" />
            <stop offset="50%" stopColor="#2a1307" />
            <stop offset="100%" stopColor="#1b0b03" />
          </linearGradient>

          {/* 文字立體陰影 */}
          <filter id="lorenzo-text-shadow" x="-10%" y="-20%" width="120%" height="150%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="1.8" floodColor="#1c0503" floodOpacity="0.92" />
          </filter>
        </defs>

        {/* === 1. 榮耀金色光芒（輝煌象徵） === */}
        <g opacity="0.9">
          <ellipse cx="280" cy="72" rx="135" ry="62" fill="url(#lorenzo-sunburst)" />
          <g stroke="#fde68a" strokeLinecap="round" opacity="0.42">
            <line x1="280" y1="74" x2="280" y2="4" strokeWidth="1.5" />
            <line x1="280" y1="74" x2="242" y2="10" strokeWidth="1.2" />
            <line x1="280" y1="74" x2="318" y2="10" strokeWidth="1.2" />
            <line x1="280" y1="74" x2="206" y2="24" strokeWidth="1.2" />
            <line x1="280" y1="74" x2="354" y2="24" strokeWidth="1.2" />
            <line x1="280" y1="74" x2="176" y2="46" strokeWidth="1" />
            <line x1="280" y1="74" x2="384" y2="46" strokeWidth="1" />
          </g>
        </g>

        {/* === 2. 佛羅倫斯百花大教堂穹頂剪影（位於盾徽後方） === */}
        <g>
          {/* 穹頂主體 */}
          <path
            d="M 232 84 C 234 52, 250 32, 280 28 C 310 32, 326 52, 328 84 Z"
            fill="url(#lorenzo-dome)"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="1.6"
          />
          {/* 白色大理石肋條 */}
          <path
            d="M 254 84 C 256 56, 265 38, 280 29 M 306 84 C 304 56, 295 38, 280 29"
            fill="none"
            stroke="#f7e7c0"
            strokeWidth="1.4"
            opacity="0.72"
          />
          {/* 穹頂採光亭（Lantern） */}
          <path
            d="M 273 30 L 273 19 L 280 12 L 287 19 L 287 30 Z"
            fill="#f5e6c4"
            stroke="#8c5410"
            strokeWidth="1.2"
          />
          <circle cx="280" cy="10" r="2.6" fill="url(#lorenzo-gold-v)" />
          <line x1="280" y1="4.5" x2="280" y2="8.5" stroke="#fde68a" strokeWidth="1.3" />
          <line x1="278" y1="6.3" x2="282" y2="6.3" stroke="#fde68a" strokeWidth="1.3" />
        </g>

        {/* === 3. 雙側黃金月桂枝葉 === */}
        <g fill="url(#lorenzo-gold-v)" stroke="#5c3409" strokeWidth="0.7">
          {/* 左側月桂枝 */}
          <path
            d="M 244 82 C 216 79, 194 64, 184 42"
            fill="none"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <ellipse cx="228" cy="76" rx="8" ry="3.4" transform="rotate(-22 228 76)" />
          <ellipse cx="212" cy="69" rx="8.2" ry="3.4" transform="rotate(-34 212 69)" />
          <ellipse cx="198" cy="58" rx="8" ry="3.2" transform="rotate(-48 198 58)" />
          <ellipse cx="188" cy="45" rx="7.2" ry="3" transform="rotate(-64 188 45)" />
          <ellipse cx="222" cy="84" rx="7.2" ry="3" transform="rotate(14 222 84)" />
          <ellipse cx="204" cy="77" rx="7.2" ry="3" transform="rotate(4 204 77)" />
          <ellipse cx="189" cy="65" rx="6.8" ry="2.8" transform="rotate(-14 189 65)" />

          {/* 右側月桂枝（對稱） */}
          <path
            d="M 316 82 C 344 79, 366 64, 376 42"
            fill="none"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <ellipse cx="332" cy="76" rx="8" ry="3.4" transform="rotate(22 332 76)" />
          <ellipse cx="348" cy="69" rx="8.2" ry="3.4" transform="rotate(34 348 69)" />
          <ellipse cx="362" cy="58" rx="8" ry="3.2" transform="rotate(48 362 58)" />
          <ellipse cx="372" cy="45" rx="7.2" ry="3" transform="rotate(64 372 45)" />
          <ellipse cx="338" cy="84" rx="7.2" ry="3" transform="rotate(-14 338 84)" />
          <ellipse cx="356" cy="77" rx="7.2" ry="3" transform="rotate(-4 356 77)" />
          <ellipse cx="371" cy="65" rx="6.8" ry="2.8" transform="rotate(14 371 65)" />
        </g>

        {/* === 4. 中央梅第奇家族盾徽（Medici Palle Crest） === */}
        <g>
          {/* 盾徽外框與底色 */}
          <path
            d="M 255 34 Q 280 28 305 34 L 305 58 C 305 74, 293 83, 280 88 C 267 83, 255 74, 255 58 Z"
            fill="url(#lorenzo-shield-bg)"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="3"
          />
          <path
            d="M 259 37.5 Q 280 32.5 301 37.5 L 301 57.5 C 301 70.5, 291 78.5, 280 83 C 269 78.5, 259 70.5, 259 57.5 Z"
            fill="none"
            stroke="#8c5410"
            strokeWidth="1"
            opacity="0.7"
          />

          {/* 梅第奇六顆圓球（上方一藍球 + 其餘五紅球） */}
          {/* 頂部皇家藍球（含金色小百合） */}
          <circle cx="280" cy="44.5" r="5.6" fill="#1d4e89" stroke="#102c4f" strokeWidth="0.9" />
          <path
            d="M 280 41.2 L 281.4 44.5 L 280 47.4 L 278.6 44.5 Z M 277.2 44.6 Q 280 43.3 282.8 44.6"
            fill="#fde68a"
            stroke="#fde68a"
            strokeWidth="0.7"
          />
          {/* 左上紅球 */}
          <circle cx="268.5" cy="53.5" r="4.8" fill="#a61c1c" stroke="#590c0c" strokeWidth="0.8" />
          <circle cx="267" cy="52" r="1.4" fill="#fca5a5" opacity="0.65" />
          {/* 右上紅球 */}
          <circle cx="291.5" cy="53.5" r="4.8" fill="#a61c1c" stroke="#590c0c" strokeWidth="0.8" />
          <circle cx="290" cy="52" r="1.4" fill="#fca5a5" opacity="0.65" />
          {/* 左下紅球 */}
          <circle cx="272" cy="65.5" r="4.8" fill="#a61c1c" stroke="#590c0c" strokeWidth="0.8" />
          <circle cx="270.5" cy="64" r="1.4" fill="#fca5a5" opacity="0.65" />
          {/* 右下紅球 */}
          <circle cx="288" cy="65.5" r="4.8" fill="#a61c1c" stroke="#590c0c" strokeWidth="0.8" />
          <circle cx="286.5" cy="64" r="1.4" fill="#fca5a5" opacity="0.65" />
          {/* 底部紅球 */}
          <circle cx="280" cy="75.5" r="4.6" fill="#a61c1c" stroke="#590c0c" strokeWidth="0.8" />
          <circle cx="278.6" cy="74.2" r="1.3" fill="#fca5a5" opacity="0.65" />
        </g>

        {/* === 5. 左右燕尾捲軸緞帶側翼 === */}
        {/* 左側燕尾緞帶 */}
        <g>
          <path
            d="M 86 98 L 22 92 L 38 122 L 18 150 L 86 144 Z"
            fill="url(#lorenzo-ribbon-wing)"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* 緞帶折疊暗角 */}
          <path d="M 86 144 L 66 154 L 66 138 Z" fill="#230404" />
          <path
            d="M 32 100 L 76 104 M 28 142 L 76 138"
            stroke="#f5cf7b"
            strokeWidth="0.9"
            opacity="0.5"
          />
        </g>

        {/* 右側燕尾緞帶 */}
        <g>
          <path
            d="M 474 98 L 538 92 L 522 122 L 542 150 L 474 144 Z"
            fill="url(#lorenzo-ribbon-wing)"
            stroke="url(#lorenzo-gold-v)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* 緞帶折疊暗角 */}
          <path d="M 474 144 L 494 154 L 494 138 Z" fill="#230404" />
          <path
            d="M 528 100 L 484 104 M 532 142 L 484 138"
            stroke="#f5cf7b"
            strokeWidth="0.9"
            opacity="0.5"
          />
        </g>

        {/* === 6. 主標題文藝復興拱形紋章橫幅 === */}
        <g>
          {/* 外層深木影框 */}
          <path
            d="M 74 92
               Q 86 82, 102 82
               Q 280 71, 458 82
               Q 474 82, 486 92
               L 494 120
               L 486 148
               Q 474 158, 458 158
               Q 280 169, 102 158
               Q 86 158, 74 148
               L 66 120 Z"
            fill="url(#lorenzo-crimson)"
            stroke="url(#lorenzo-gold-h)"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />

          {/* 內層金色細線雕花框 */}
          <path
            d="M 82 97
               Q 92 89, 106 89
               Q 280 79, 454 89
               Q 468 89, 478 97
               L 484 120
               L 478 143
               Q 468 151, 454 151
               Q 280 161, 106 151
               Q 92 151, 82 143
               L 76 120 Z"
            fill="none"
            stroke="#f8d882"
            strokeWidth="1.2"
            opacity="0.72"
          />

          {/* 左右端點菱形金飾 */}
          <polygon points="88,120 96,113 104,120 96,127" fill="url(#lorenzo-gold-v)" />
          <polygon points="472,120 464,113 456,120 464,127" fill="url(#lorenzo-gold-v)" />

          {/* 主標題：輝煌的羅倫佐 */}
          <text
            x="280"
            y="136"
            textAnchor="middle"
            fill="url(#lorenzo-title-gold)"
            stroke="#3a1405"
            strokeWidth="1.2"
            paintOrder="stroke fill"
            filter="url(#lorenzo-text-shadow)"
            style={{
              fontFamily:
                "'LXGW WenKai TC', 'DFKai-SB', 'BiauKai', 'Kaiti TC', cursive",
              fontSize: '46px',
              fontWeight: 700,
              letterSpacing: '0.16em',
            }}
          >
            輝煌的羅倫佐
          </text>
        </g>

        {/* === 7. 底部副標銘牌（LORENZO IL MAGNIFICO） === */}
        <g>
          <path
            d="M 150 158 L 410 158 L 424 173 L 408 188 L 152 188 L 136 173 Z"
            fill="url(#lorenzo-plaque)"
            stroke="url(#lorenzo-gold-h)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* 底部小菱形飾釘 */}
          <polygon
            points="280,185 286,192 280,199 274,192"
            fill="url(#lorenzo-gold-v)"
            stroke="#3d1f0e"
            strokeWidth="1"
          />
          {/* 左右小菱形分隔符 */}
          <polygon points="154,173 158,169 162,173 158,177" fill="#f5cf7b" />
          <polygon points="406,173 402,169 398,173 402,177" fill="#f5cf7b" />

          <text
            x="280"
            y="177.5"
            textAnchor="middle"
            fill="#f7d788"
            style={{
              fontFamily: "'Cinzel', 'Georgia', serif",
              fontSize: '12.5px',
              fontWeight: 700,
              letterSpacing: '0.24em',
            }}
          >
            LORENZO IL MAGNIFICO
          </text>
        </g>
      </svg>
    </div>
  );
};

export default LorenzoLogo;
